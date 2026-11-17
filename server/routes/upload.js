import crypto from 'node:crypto';
import path from 'node:path';
import { unlink } from 'node:fs/promises';
import express from 'express';
import multer from 'multer';

import { asyncHandler, requireId } from '../ids.js';
import { publicProblem } from '../problem.js';
import { saveSession } from '../session.js';
import { createPhotivoClient } from '../photivo/http.js';
import { finalizeBatch, registerMedia, signUploads } from '../photivo/resources.js';
import { hasScope } from '../photivo/scopes.js';
import { getStudio } from '../photivo/studio.js';
import {
  ABSOLUTE_MAX_BYTES,
  hasJpegMagic,
  judgeFile,
  putToSignedUrl,
  runUploadPipeline,
  safeUploadUrl,
} from '../photivo/uploads.js';

function fileBaseName(name) {
  const parts = String(name || '').split(/[/\\]/);
  return parts[parts.length - 1] || '';
}

function photoUpload(root) {
  return multer({
    storage: multer.diskStorage({
      destination(req, file, cb) {
        cb(null, path.join(root, 'tmp', 'uploads'));
      },
      filename(req, file, cb) {
        cb(null, crypto.randomBytes(16).toString('hex'));
      },
    }),
    limits: {
      files: 10,
      fileSize: ABSOLUTE_MAX_BYTES,
    },
  });
}

function receivePhotos(upload) {
  return (req, res, next) => {
    upload.array('photos', 10)(req, res, (err) => {
      if (!err) {
        next();
        return;
      }

      if (err.code === 'LIMIT_FILE_SIZE') {
        err.status = 400;
        err.code = 'invalid_request';
        err.message = 'One of those files is larger than 50 MB.';
      } else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        err.status = 400;
        err.code = 'invalid_request';
        err.message = 'Choose 1 to 10 JPEG files.';
      } else {
        err.status = 400;
        err.message = 'Could not read those files.';
      }

      next(err);
    });
  };
}

async function removeUploads(files) {
  await Promise.all((files || []).map((file) => unlink(file.path).catch(() => {})));
}

function uploadSteps({ rejected, result, failedAt }) {
  const steps = [
    {
      id: 'validate',
      label: 'Checked the files',
      status: rejected.length && !result && failedAt !== 'sign' ? 'failed' : 'complete',
      detail: rejected.length
        ? 'Skipped files were not signed.'
        : 'Every file is a JPEG inside the studio limit.',
      files: rejected,
    },
  ];

  if (!result) {
    if (failedAt === 'sign') {
      steps.push({
        id: 'sign',
        label: 'Signed upload URLs',
        status: 'failed',
        detail: 'Photivo did not sign the upload.',
      });
    }
    return steps;
  }

  const anyUploaded = result.files.some((file) => file.ok);
  const putFailed = result.files.some((file) => !file.ok);

  steps.push(
    {
      id: 'sign',
      label: 'Signed upload URLs',
      status: 'complete',
      detail: 'Photivo returned a URL for each file that passed the check.',
    },
    {
      id: 'put',
      label: 'Sent each file to storage',
      status: anyUploaded && !putFailed ? 'complete' : 'failed',
      detail: putFailed
        ? 'Files that failed here were left out of the next steps.'
        : 'Every file reached storage.',
      files: result.files,
    },
    {
      id: 'register',
      label: 'Recorded the uploads',
      status: !anyUploaded ? 'skipped' : (result.registered ? 'complete' : 'failed'),
      detail: result.registered
        ? 'Photivo has a media row for each uploaded file.'
        : 'Recording runs only for files that reached storage.',
    },
    {
      id: 'finalize',
      label: 'Finalized the batch',
      status: result.finalized ? 'complete' : (result.registered ? 'failed' : 'skipped'),
      detail: result.finalized
        ? 'The batch was finalized.'
        : 'The batch was not finalized.',
    },
  );

  return steps;
}

export function uploadRouter(config) {
  const router = express.Router();
  const upload = photoUpload(config.root);

  router.post(
    '/galleries/:galleryId/upload',
    receivePhotos(upload),
    asyncHandler(async (req, res) => {
      const files = req.files || [];
      req.calls = [];
      let rejected = [];

      try {
        const galleryId = requireId(req.params.galleryId, 'Gallery');

        if (!req.session.tokens?.accessToken) {
          res.status(401).json({
            problem: { status: 401, code: 'reauth', detail: 'Connect to Photivo first.' },
            calls: [],
          });
          return;
        }

        if (!hasScope(req.session.tokens.scope, 'media.write')) {
          res.status(403).json({
            problem: {
              status: 403,
              code: 'insufficient_scope',
              detail: 'This connection is missing media.write.',
            },
            calls: [],
          });
          return;
        }

        if (!files.length) {
          res.status(400).json({
            problem: { status: 400, code: 'invalid_request', detail: 'Choose at least one JPEG.' },
            steps: uploadSteps({ rejected: [], result: null, failedAt: null }),
            calls: [],
          });
          return;
        }

        const client = createPhotivoClient(req, config, req.calls);

        if (!req.session.studio?.uploads?.maxBytes) {
          if (!hasScope(req.session.tokens.scope, 'studio.read')) {
            res.status(403).json({
              problem: {
                status: 403,
                code: 'insufficient_scope',
                detail: 'This connection is missing studio.read.',
              },
              calls: req.calls,
            });
            return;
          }
          req.session.studio = await getStudio(client);
          await saveSession(req);
        }

        const maxBytes = Math.min(Number(req.session.studio.uploads.maxBytes) || ABSOLUTE_MAX_BYTES, ABSOLUTE_MAX_BYTES);
        const accepted = [];
        rejected = [];

        for (const file of files) {
          const filename = fileBaseName(file.originalname);
          const magicOk = await hasJpegMagic(file.path);
          const judgment = judgeFile({
            filename,
            size: file.size,
            magicOk,
            maxBytes,
          });

          if (!judgment.ok) {
            rejected.push({ name: filename || 'file', ok: false, detail: judgment.reason });
            continue;
          }

          accepted.push({
            filename,
            originalName: filename,
            contentLength: file.size,
            path: file.path,
          });
        }

        if (!accepted.length) {
          res.status(400).json({
            problem: {
              status: 400,
              code: 'invalid_request',
              detail: 'None of those files can be uploaded.',
            },
            steps: uploadSteps({ rejected, result: null, failedAt: null }),
            calls: req.calls,
          });
          return;
        }

        const setId = typeof req.body?.setId === 'string' ? req.body.setId.trim() : '';
        const result = await runUploadPipeline({
          files: accepted,
          setId,
          sign: (request) => signUploads(client, galleryId, request),
          register: (body) => registerMedia(client, galleryId, body),
          finalize: (batchId, body) => finalizeBatch(client, galleryId, batchId, body),
          putFile: async (signed, file) => {
            const started = Date.now();
            try {
              await putToSignedUrl(signed, file.path);
              req.calls.push({
                method: 'PUT',
                path: safeUploadUrl(signed.uploadUrl),
                status: 200,
                ms: Date.now() - started,
              });
            } catch (err) {
              let logged = signed.uploadUrl;
              try {
                logged = safeUploadUrl(signed.uploadUrl);
              } catch {
                logged = 'storage';
              }
              req.calls.push({
                method: 'PUT',
                path: logged,
                status: err.status || 0,
                ms: Date.now() - started,
              });
              throw err;
            }
          },
        });

        res.status(result.finalized ? 201 : 200).json({
          ok: result.finalized,
          uploadBatchId: result.uploadBatchId,
          setId: result.setId,
          steps: uploadSteps({ rejected, result, failedAt: null }),
          calls: req.calls,
        });
      } catch (err) {
        if (!err.partial && err.code === 'invalid_request') {
          throw err;
        }

        const result = err.partial && err.partial.signed !== false && Array.isArray(err.partial.files)
          ? err.partial
          : null;
        const failedAt = !result
          ? 'sign'
          : result.registered
            ? 'finalize'
            : (result.files.some((file) => file.ok) ? 'register' : 'put');

        if (!err.status || err.status >= 500) {
          console.error(err.message);
        }

        res.status(err.status || 500).json({
          problem: publicProblem(err),
          steps: uploadSteps({
            rejected,
            result,
            failedAt,
          }),
          calls: req.calls || [],
        });
      } finally {
        await removeUploads(files);
      }
    }),
  );

  return router;
}

import crypto from 'node:crypto';
import express from 'express';

import { asyncHandler, optionalCursor, requireId, requireIdList } from '../ids.js';
import { sendProblem, publicProblem } from '../problem.js';
import { destroySession, saveSession } from '../session.js';
import { createPhotivoClient, expireAccessToken, forgetSession, PhotivoError, ReauthError } from '../photivo/http.js';
import {
  createGallery,
  createSet,
  deleteGallery,
  deleteMedia,
  deleteSet,
  getGallery,
  listGalleries,
  listGalleryTypes,
  listMedia,
  listSets,
  moveMedia,
  publishGallery,
  unpublishGallery,
  updateGallery,
  updateSet,
} from '../photivo/resources.js';
import { galleryAccess, hasScope, missingScopes, grantedScopes, SCOPE_DETAILS } from '../photivo/scopes.js';
import { getStudio, presentStudio } from '../photivo/studio.js';
import { presentGalleryDetail, presentGalleryList, presentGalleryTypes, presentMedia, presentSets } from '../present.js';
import { statesMatch } from '../photivo/oauth.js';
import { uploadRouter } from './upload.js';

const PAGE_LIMIT = 24;
const MEDIA_LIMIT = 100;

function clientFor(req, config) {
  req.calls = [];
  return createPhotivoClient(req, config, req.calls);
}

function ensureCsrf(req) {
  if (!req.session.csrf) {
    req.session.csrf = crypto.randomBytes(32).toString('base64url');
  }
}

function requireCsrf(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') {
    next();
    return;
  }

  if (!statesMatch(req.session.csrf, req.get('x-csrf-token') || '')) {
    res.status(403).json({
      problem: {
        status: 403,
        code: 'csrf',
        detail: 'Reload the page and try that again.',
      },
      calls: [],
    });
    return;
  }

  next();
}

function requireConnection(req, res, next) {
  if (!req.session.tokens?.accessToken) {
    res.status(401).json({
      problem: {
        status: 401,
        code: 'reauth',
        detail: 'Connect to Photivo first.',
      },
      calls: [],
    });
    return;
  }

  next();
}

function requireScope(req, res, scope) {
  if (hasScope(req.session.tokens?.scope, scope)) {
    return true;
  }

  res.status(403).json({
    problem: {
      status: 403,
      code: 'insufficient_scope',
      detail: `This connection is missing ${scope}.`,
    },
    calls: req.calls || [],
  });
  return false;
}

function cleanText(raw) {
  return typeof raw === 'string' ? raw.trim() : '';
}

function sendInvalid(res, detail) {
  res.status(400).json({
    problem: { status: 400, code: 'invalid_request', detail },
    calls: [],
  });
}

function sessionPayload(req, config) {
  const tokens = req.session.tokens;
  const startupCalls = req.session.startupCalls || [];
  const notice = req.session.notice || null;

  if (req.session.startupCalls) {
    delete req.session.startupCalls;
  }

  if (req.session.notice) {
    delete req.session.notice;
  }

  return {
    connected: Boolean(tokens?.accessToken),
    csrf: req.session.csrf,
    notice,
    startupCalls,
    studio: presentStudio(req.session.studio),
    grantedScopes: grantedScopes(tokens?.scope),
    galleryAccess: tokens ? galleryAccess(tokens.scope) : null,
    missingScopes: tokens ? missingScopes(tokens.scope) : [],
    requestedScopes: SCOPE_DETAILS,
    expiresAt: tokens?.expiresAt || null,
    docsUrl: config.docsUrl,
    openApiUrl: config.openApiUrl,
    debug: !config.isProd,
    calls: [],
  };
}

export function apiRouter(config) {
  const router = express.Router();

  router.use((req, res, next) => {
    ensureCsrf(req);
    next();
  });
  router.use(requireCsrf);
  router.use(uploadRouter(config));

  router.get('/session', asyncHandler(async (req, res) => {
    const payload = sessionPayload(req, config);
    await saveSession(req);
    res.json(payload);
  }));

  router.post('/disconnect', asyncHandler(async (req, res) => {
    const sessionId = req.sessionID;
    forgetSession(sessionId);
    await destroySession(req);
    res.json({ connected: false, calls: [] });
  }));

  router.post('/studio/reload', requireConnection, asyncHandler(async (req, res) => {
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'studio.read')) {
      return;
    }

    req.session.studio = await getStudio(client);
    await saveSession(req);
    res.json({
      studio: presentStudio(req.session.studio),
      calls: req.calls,
    });
  }));

  router.post('/debug/expire', requireConnection, asyncHandler(async (req, res) => {
    if (config.isProd) {
      res.status(404).json({
        problem: { status: 404, code: 'not_found', detail: 'Not found.' },
        calls: [],
      });
      return;
    }

    expireAccessToken(req);
    await saveSession(req);
    res.json({ expiresAt: req.session.tokens.expiresAt, calls: [] });
  }));

  router.get('/galleries', requireConnection, asyncHandler(async (req, res) => {
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.read')) {
      return;
    }

    const payload = await listGalleries(client, {
      limit: PAGE_LIMIT,
      cursor: optionalCursor(req.query.cursor),
    });
    res.json({ ...presentGalleryList(payload), calls: req.calls });
  }));

  router.get('/gallery-types', requireConnection, asyncHandler(async (req, res) => {
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.read')) {
      return;
    }

    const payload = await listGalleryTypes(client);
    res.json({ ...presentGalleryTypes(payload), calls: req.calls });
  }));

  router.post('/galleries', requireConnection, asyncHandler(async (req, res) => {
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.write')) {
      return;
    }

    const name = cleanText(req.body?.name);
    const setName = cleanText(req.body?.setName);
    const eventLocation = cleanText(req.body?.eventLocation);
    const eventDate = cleanText(req.body?.eventDate);
    const galleryTypeId = cleanText(req.body?.galleryTypeId);

    if (name.length < 1 || name.length > 200) {
      res.status(400).json({
        problem: {
          status: 400,
          code: 'invalid_request',
          detail: 'Gallery name must be 1 to 200 characters.',
        },
        calls: [],
      });
      return;
    }

    if (setName.length > 35) {
      res.status(400).json({
        problem: {
          status: 400,
          code: 'invalid_request',
          detail: 'Set names can be at most 35 characters.',
        },
        calls: [],
      });
      return;
    }

    if (eventDate && Number.isNaN(new Date(eventDate).getTime())) {
      res.status(400).json({
        problem: {
          status: 400,
          code: 'invalid_request',
          detail: 'Event date must be a date.',
        },
        calls: [],
      });
      return;
    }

    const body = { name };

    if (eventDate) {
      body.eventDate = eventDate;
    }

    if (eventLocation) {
      body.eventLocation = eventLocation;
    }

    if (setName) {
      body.sets = [setName];
    }

    if (galleryTypeId) {
      body.galleryTypeId = requireId(galleryTypeId, 'Gallery type');
    }

    const created = await createGallery(client, body);
    res.status(201).json({
      gallery: presentGalleryDetail(created),
      calls: req.calls,
    });
  }));

  router.get('/galleries/:galleryId', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.read')) {
      return;
    }

    const gallery = await getGallery(client, galleryId);
    res.json({ gallery: presentGalleryDetail(gallery), calls: req.calls });
  }));

  router.get('/galleries/:galleryId/view', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.read') || !requireScope(req, res, 'sets.read') || !requireScope(req, res, 'media.read')) {
      return;
    }

    const gallery = await getGallery(client, galleryId);
    const setId = optionalCursor(req.query.set);
    const [setsPayload, mediaResult] = await Promise.all([
      listSets(client, galleryId, { limit: MEDIA_LIMIT, cursor: '' }),
      listMedia(client, galleryId, {
        setId,
        limit: MEDIA_LIMIT,
        cursor: '',
      }).then(
        (payload) => ({ media: presentMedia(req.session.studio, payload), mediaProblem: null }),
        (err) => {
          if (err instanceof PhotivoError && (err.status === 404 || err.status === 409)) {
            return { media: null, mediaProblem: publicProblem(err) };
          }
          throw err;
        },
      ),
    ]);

    res.json({
      gallery: presentGalleryDetail(gallery),
      ...presentSets(setsPayload),
      media: mediaResult.media,
      mediaProblem: mediaResult.mediaProblem,
      calls: req.calls,
    });
  }));

  router.get('/galleries/:galleryId/sets', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'sets.read')) {
      return;
    }

    const payload = await listSets(client, galleryId, {
      limit: MEDIA_LIMIT,
      cursor: optionalCursor(req.query.cursor),
    });
    res.json({ ...presentSets(payload), calls: req.calls });
  }));

  router.post('/galleries/:galleryId/sets', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'sets.write')) {
      return;
    }

    const name = cleanText(req.body?.name);

    if (name.length < 1 || name.length > 35) {
      res.status(400).json({
        problem: {
          status: 400,
          code: 'invalid_request',
          detail: 'Set names must be 1 to 35 characters.',
        },
        calls: [],
      });
      return;
    }

    const created = await createSet(client, galleryId, { name });
    res.status(201).json({
      set: { setId: created.setId, name: created.name || name },
      calls: req.calls,
    });
  }));

  router.get('/galleries/:galleryId/media', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'media.read')) {
      return;
    }

    const payload = await listMedia(client, galleryId, {
      setId: optionalCursor(req.query.set),
      limit: MEDIA_LIMIT,
      cursor: optionalCursor(req.query.cursor),
    });
    res.json({ ...presentMedia(req.session.studio, payload), calls: req.calls });
  }));

  function publishStateHandler(changeState) {
    return asyncHandler(async (req, res) => {
      const galleryId = requireId(req.params.galleryId, 'Gallery');
      const client = clientFor(req, config);

      if (!requireScope(req, res, 'galleries.write')) {
        return;
      }

      const gallery = await changeState(client, galleryId);
      res.json({ gallery: presentGalleryDetail(gallery), calls: req.calls });
    });
  }

  router.post('/galleries/:galleryId/publish', requireConnection, publishStateHandler(publishGallery));
  router.post('/galleries/:galleryId/unpublish', requireConnection, publishStateHandler(unpublishGallery));

  router.patch('/galleries/:galleryId', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.write')) {
      return;
    }

    const name = cleanText(req.body?.name);

    if (name.length < 1 || name.length > 200) {
      sendInvalid(res, 'Gallery name must be 1 to 200 characters.');
      return;
    }

    const gallery = await updateGallery(client, galleryId, { name });
    res.json({ gallery: presentGalleryDetail(gallery), calls: req.calls });
  }));

  router.delete('/galleries/:galleryId', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'galleries.delete')) {
      return;
    }

    await deleteGallery(client, galleryId);
    res.json({ deleted: true, calls: req.calls });
  }));

  router.patch('/galleries/:galleryId/sets/:setId', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const setId = requireId(req.params.setId, 'Set');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'sets.write')) {
      return;
    }

    const name = cleanText(req.body?.name);

    if (name.length < 1 || name.length > 35) {
      sendInvalid(res, 'Set names must be 1 to 35 characters.');
      return;
    }

    const updated = await updateSet(client, galleryId, setId, { name });
    res.json({
      set: { setId: updated.setId || setId, name: updated.name || name },
      calls: req.calls,
    });
  }));

  router.delete('/galleries/:galleryId/sets/:setId', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const setId = requireId(req.params.setId, 'Set');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'sets.delete')) {
      return;
    }

    await deleteSet(client, galleryId, setId);
    res.json({ deleted: true, calls: req.calls });
  }));

  router.delete('/galleries/:galleryId/media', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const mediaIds = requireIdList(req.body?.mediaIds, 'Photos');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'media.delete')) {
      return;
    }

    await deleteMedia(client, galleryId, { mediaIds });
    res.json({ deletedCount: mediaIds.length, calls: req.calls });
  }));

  router.post('/galleries/:galleryId/media/move', requireConnection, asyncHandler(async (req, res) => {
    const galleryId = requireId(req.params.galleryId, 'Gallery');
    const mediaIds = requireIdList(req.body?.mediaIds, 'Photos');
    const fromSetId = requireId(req.body?.fromSetId, 'Source set');
    const toSetId = requireId(req.body?.toSetId, 'Target set');
    const client = clientFor(req, config);

    if (!requireScope(req, res, 'media.write')) {
      return;
    }

    if (fromSetId === toSetId) {
      sendInvalid(res, 'Pick a different set to move photos into.');
      return;
    }

    const moved = await moveMedia(client, galleryId, { mediaIds, fromSetId, toSetId });
    res.json({
      movedCount: moved.movedCount,
      fromSetId: moved.fromSetId,
      toSetId: moved.toSetId,
      calls: req.calls,
    });
  }));

  router.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    if (!(err instanceof PhotivoError) && !(err instanceof ReauthError) && (!err.status || err.status >= 500)) {
      console.error(err.message);
    }

    sendProblem(res, err, req.calls);
  });

  return router;
}

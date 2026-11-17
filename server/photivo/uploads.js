import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';

export const JPEG_NAME = /\.jpe?g$/i;
export const ABSOLUTE_MAX_BYTES = 52428800;

export function judgeFile({ filename, size, magicOk, maxBytes }) {
  if (typeof filename !== 'string' || !JPEG_NAME.test(filename)) {
    return { ok: false, reason: 'Choose a .jpg or .jpeg file.' };
  }

  if (!Number.isInteger(size) || size < 1) {
    return { ok: false, reason: 'The file is empty.' };
  }

  if (size > maxBytes) {
    return { ok: false, reason: 'The file is larger than the studio limit.' };
  }

  if (!magicOk) {
    return { ok: false, reason: 'The file is not a JPEG.' };
  }

  return { ok: true, reason: null };
}

export async function hasJpegMagic(filePath) {
  const handle = await open(filePath, 'r');

  try {
    const buffer = Buffer.alloc(3);
    const { bytesRead } = await handle.read(buffer, 0, 3, 0);
    return bytesRead === 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  } finally {
    await handle.close();
  }
}

export function signRequest(files, setId) {
  const set = setId ? { setId } : {};

  if (files.length === 1) {
    return {
      path: '/uploads',
      body: {
        filename: files[0].filename,
        contentLength: files[0].contentLength,
        ...set,
      },
    };
  }

  return {
    path: '/uploads/batch',
    body: {
      files: files.map((file) => ({
        filename: file.filename,
        contentLength: file.contentLength,
      })),
      ...set,
    },
  };
}

export function buildPutInit(upload) {
  const headers = { ...(upload.headers || {}) };
  delete headers.Authorization;
  delete headers.authorization;

  return {
    method: upload.method || 'PUT',
    headers,
  };
}

export function buildRegisterBody({ uploadBatchId, setId, uploaded }) {
  return {
    uploadBatchId,
    items: uploaded.map((file) => ({
      s3Name: file.s3Name,
      originalName: file.originalName,
      setId,
    })),
  };
}

export function buildFinalizeBody(mediaIds) {
  return {
    mediaIds,
    expectedCount: mediaIds.length,
  };
}

export function safeUploadUrl(raw) {
  const url = new URL(raw);
  return `${url.origin}${url.pathname}`;
}

export async function putToSignedUrl(upload, filePath, fetchImpl = fetch) {
  const init = buildPutInit(upload);
  const response = await fetchImpl(upload.uploadUrl, {
    method: init.method,
    headers: init.headers,
    body: createReadStream(filePath),
    duplex: 'half',
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const text = await response.text();
    const error = new Error(`Storage returned ${response.status}. ${text.slice(0, 180)}`.trim());
    error.status = response.status;
    throw error;
  }
}

export async function runUploadPipeline({ files, setId, sign, register, finalize, putFile }) {
  const request = signRequest(files, setId);
  const signed = await sign(request);
  const uploads = Array.isArray(signed?.uploads) ? signed.uploads : [];
  const fileResults = [];
  const succeeded = [];

  if (!signed?.uploadBatchId || !signed?.setId || uploads.length !== files.length) {
    const error = new Error('Photivo did not return a signed URL and a set for every file.');
    error.status = 502;
    error.code = 'sign_failed';
    error.partial = { signed: false, files: fileResults };
    throw error;
  }

  for (let index = 0; index < uploads.length; index += 1) {
    const upload = uploads[index];
    const file = files[index];

    try {
      await putFile(upload, file);
      const item = {
        name: file.originalName,
        ok: true,
        detail: 'Uploaded.',
        s3Name: upload.s3Name,
        originalName: file.originalName,
      };
      fileResults.push(item);
      succeeded.push(item);
    } catch (err) {
      fileResults.push({
        name: file.originalName,
        ok: false,
        detail: err.message || 'Upload failed.',
      });
    }
  }

  if (!succeeded.length) {
    return {
      uploadBatchId: signed.uploadBatchId,
      setId: signed.setId || null,
      files: fileResults,
      registered: false,
      finalized: false,
    };
  }

  let registered;

  try {
    registered = await register(buildRegisterBody({
      uploadBatchId: signed.uploadBatchId,
      setId: signed.setId,
      uploaded: succeeded,
    }));
  } catch (err) {
    err.partial = {
      uploadBatchId: signed.uploadBatchId,
      setId: signed.setId || null,
      files: fileResults,
      registered: false,
      finalized: false,
    };
    throw err;
  }

  const mediaIds = (registered?.data || []).map((row) => row.mediaId).filter(Boolean);

  if (mediaIds.length !== succeeded.length) {
    const error = new Error('Photivo did not return a media id for every uploaded file.');
    error.status = 502;
    error.code = 'register_failed';
    error.partial = {
      uploadBatchId: signed.uploadBatchId,
      setId: signed.setId || null,
      files: fileResults,
      registered: false,
      finalized: false,
    };
    throw error;
  }

  try {
    await finalize(signed.uploadBatchId, buildFinalizeBody(mediaIds));
  } catch (err) {
    err.partial = {
      uploadBatchId: signed.uploadBatchId,
      setId: signed.setId || null,
      files: fileResults,
      registered: true,
      finalized: false,
    };
    throw err;
  }

  return {
    uploadBatchId: signed.uploadBatchId,
    setId: signed.setId || null,
    files: fileResults,
    registered: true,
    finalized: true,
  };
}

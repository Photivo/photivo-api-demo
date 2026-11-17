import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildFinalizeBody,
  buildPutInit,
  buildRegisterBody,
  judgeFile,
  runUploadPipeline,
  safeUploadUrl,
  signRequest,
} from '../server/photivo/uploads.js';

test('judgeFile accepts a JPEG inside the limit and rejects the rest', () => {
  assert.deepEqual(judgeFile({
    filename: 'photo.JPEG',
    size: 1200,
    magicOk: true,
    maxBytes: 50,
  }), { ok: false, reason: 'The file is larger than the studio limit.' });

  assert.equal(judgeFile({
    filename: 'photo.png',
    size: 10,
    magicOk: true,
    maxBytes: 50,
  }).ok, false);
  assert.equal(judgeFile({
    filename: 'photo.jpg',
    size: 0,
    magicOk: true,
    maxBytes: 50,
  }).reason, 'The file is empty.');
  assert.equal(judgeFile({
    filename: 'photo.jpg',
    size: 1.5,
    magicOk: true,
    maxBytes: 50,
  }).reason, 'The file is empty.');
  assert.equal(judgeFile({
    filename: 'photo.jpg',
    size: 10,
    magicOk: false,
    maxBytes: 50,
  }).reason, 'The file is not a JPEG.');
  assert.deepEqual(judgeFile({
    filename: 'photo.jpeg',
    size: 10,
    magicOk: true,
    maxBytes: 50,
  }), { ok: true, reason: null });
});

test('signRequest uses one route for a single file and batch for more', () => {
  const one = signRequest([{ filename: 'a.jpg', contentLength: 4 }], '');
  assert.equal(one.path, '/uploads');
  assert.deepEqual(one.body, { filename: 'a.jpg', contentLength: 4 });

  const two = signRequest([
    { filename: 'a.jpg', contentLength: 4 },
    { filename: 'b.jpg', contentLength: 8 },
  ], 'set-from-form');
  assert.equal(two.path, '/uploads/batch');
  assert.equal(two.body.setId, 'set-from-form');
  assert.equal(two.body.files.length, 2);
});

test('buildPutInit copies storage headers and drops Authorization', () => {
  const init = buildPutInit({
    method: 'PUT',
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': '4',
      'x-amz-tagging': 'keep=this',
      Authorization: 'Bearer no',
      authorization: 'Bearer also-no',
    },
  });

  assert.equal(init.method, 'PUT');
  assert.equal(init.headers.Authorization, undefined);
  assert.equal(init.headers.authorization, undefined);
  assert.equal(init.headers['x-amz-tagging'], 'keep=this');
  assert.equal(init.headers['Content-Length'], '4');
});

test('pipeline registers the signed set and leaves a failed PUT out', async () => {
  let registerCalls = 0;
  const result = await runUploadPipeline({
    files: [
      { filename: 'a.jpg', originalName: 'a.jpg', contentLength: 4 },
      { filename: 'b.jpg', originalName: 'b.jpg', contentLength: 8 },
    ],
    setId: 'form-set',
    sign: async (request) => {
      assert.equal(request.path, '/uploads/batch');
      assert.equal(request.body.setId, 'form-set');
      return {
        uploadBatchId: 'batch-1',
        setId: 'signed-set',
        uploads: [
          { s3Name: 's3-a', uploadUrl: 'https://storage.example/a?X-Amz-Signature=secret' },
          { s3Name: 's3-b', uploadUrl: 'https://storage.example/b?X-Amz-Signature=secret' },
        ],
      };
    },
    putFile: async (upload, file) => {
      if (file.originalName === 'b.jpg') {
        throw new Error('storage rejected b.jpg');
      }
      assert.equal(safeUploadUrl(upload.uploadUrl).includes('X-Amz-Signature'), false);
    },
    register: async (body) => {
      registerCalls += 1;
      assert.deepEqual(body, buildRegisterBody({
        uploadBatchId: 'batch-1',
        setId: 'signed-set',
        uploaded: [{
          s3Name: 's3-a',
          originalName: 'a.jpg',
        }],
      }));
      return { data: [{ mediaId: 'media-a' }] };
    },
    finalize: async (batchId, body) => {
      assert.equal(batchId, 'batch-1');
      assert.deepEqual(body, buildFinalizeBody(['media-a']));
      assert.equal(body.expectedCount, body.mediaIds.length);
    },
  });

  assert.equal(registerCalls, 1);
  assert.equal(result.setId, 'signed-set');
  assert.equal(result.registered, true);
  assert.equal(result.finalized, true);
  assert.equal(result.files[1].ok, false);
  assert.equal(result.files[1].s3Name, undefined);
});

test('a sign response without a set fails before register', async () => {
  let registered = false;
  await assert.rejects(
    () => runUploadPipeline({
      files: [{ filename: 'a.jpg', originalName: 'a.jpg', contentLength: 4 }],
      setId: 'form-set',
      sign: async () => ({
        uploadBatchId: '',
        uploads: [{ s3Name: 's3-a' }],
      }),
      putFile: async () => {
        throw new Error('put should not run');
      },
      register: async () => {
        registered = true;
      },
      finalize: async () => {
        throw new Error('finalize should not run');
      },
    }),
    (err) => {
      assert.equal(err.code, 'sign_failed');
      assert.equal(err.partial.signed, false);
      return true;
    },
  );
  assert.equal(registered, false);
});

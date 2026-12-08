import assert from 'node:assert/strict';
import test from 'node:test';

import {
  deleteGallery,
  deleteMedia,
  deleteSet,
  moveMedia,
  publishGallery,
  unpublishGallery,
  updateGallery,
  updateSet,
} from '../server/photivo/resources.js';

function recorder() {
  const seen = [];
  return {
    seen,
    request(path, options) {
      seen.push({ path, options });
      return Promise.resolve(null);
    },
  };
}

test('updateGallery PATCHes the gallery with the new name', async () => {
  const client = recorder();
  await updateGallery(client, 'g/1', { name: 'New' });
  assert.deepEqual(client.seen[0], {
    path: '/galleries/g%2F1',
    options: { method: 'PATCH', body: { name: 'New' } },
  });
});

test('deleteGallery sends DELETE with no body', async () => {
  const client = recorder();
  await deleteGallery(client, 'g1');
  assert.deepEqual(client.seen[0], { path: '/galleries/g1', options: { method: 'DELETE' } });
});

test('publishGallery and unpublishGallery POST with no body', async () => {
  const client = recorder();
  await publishGallery(client, 'g1');
  await unpublishGallery(client, 'g1');
  assert.deepEqual(client.seen, [
    { path: '/galleries/g1/publish', options: { method: 'POST' } },
    { path: '/galleries/g1/unpublish', options: { method: 'POST' } },
  ]);
});

test('updateSet and deleteSet address the set under its gallery', async () => {
  const client = recorder();
  await updateSet(client, 'g1', 's 1', { name: 'Ceremony' });
  await deleteSet(client, 'g1', 's 1');
  assert.deepEqual(client.seen[0], {
    path: '/galleries/g1/sets/s%201',
    options: { method: 'PATCH', body: { name: 'Ceremony' } },
  });
  assert.deepEqual(client.seen[1], {
    path: '/galleries/g1/sets/s%201',
    options: { method: 'DELETE' },
  });
});

test('deleteMedia sends DELETE with mediaIds and moveMedia POSTs to /media/move', async () => {
  const client = recorder();
  await deleteMedia(client, 'g1', { mediaIds: ['m1', 'm2'] });
  await moveMedia(client, 'g1', { mediaIds: ['m1'], fromSetId: 'a', toSetId: 'b' });
  assert.deepEqual(client.seen[0], {
    path: '/galleries/g1/media',
    options: { method: 'DELETE', body: { mediaIds: ['m1', 'm2'] } },
  });
  assert.deepEqual(client.seen[1], {
    path: '/galleries/g1/media/move',
    options: { method: 'POST', body: { mediaIds: ['m1'], fromSetId: 'a', toSetId: 'b' } },
  });
});

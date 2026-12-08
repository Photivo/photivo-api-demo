import assert from 'node:assert/strict';
import test from 'node:test';

import express from 'express';

import { forgetSession } from '../server/photivo/http.js';
import { apiRouter } from '../server/routes/api.js';
import { REQUESTED_SCOPE } from '../server/photivo/scopes.js';

const API_BASE = 'https://photivo.test/api/v1';
const config = { apiBase: API_BASE, clientId: 'c', clientSecret: 's', isProd: false };

async function startApp(scope) {
  const sessionID = `routes-${Math.random().toString(36).slice(2)}`;
  const session = {
    csrf: 'csrf-token',
    tokens: {
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
      scope,
    },
    save(callback) {
      callback();
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.session = session;
    req.sessionID = sessionID;
    next();
  });
  app.use('/api', apiRouter(config));

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close() {
      forgetSession(sessionID);
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

// Intercepts only calls to the fake Photivo API; local calls pass through.
function stubPhotivo(handler) {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, init = {}) => {
    const href = String(url);

    if (!href.startsWith(API_BASE)) {
      return originalFetch(url, init);
    }

    const call = {
      method: init.method || 'GET',
      path: href.slice(API_BASE.length),
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const result = handler(call);

    return new Response(result.body === undefined ? null : JSON.stringify(result.body), {
      status: result.status,
      headers: { 'content-type': 'application/json' },
    });
  };

  return { calls, restore: () => { globalThis.fetch = originalFetch; } };
}

function send(app, method, path, body) {
  return fetch(`${app.base}/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-csrf-token': 'csrf-token' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const GALLERY = {
  galleryId: 'g1',
  name: 'Renamed',
  published: false,
  dateCreated: '2026-01-01T00:00:00Z',
  url: 'https://x.test/g',
  setCount: 1,
  mediaCount: 0,
};

test('session payload reports owned vs all gallery access', async () => {
  const owned = await startApp(REQUESTED_SCOPE);
  const all = await startApp(`${REQUESTED_SCOPE} galleries.all`);

  try {
    const ownedBody = await (await fetch(`${owned.base}/api/session`)).json();
    const allBody = await (await fetch(`${all.base}/api/session`)).json();
    assert.equal(ownedBody.galleryAccess, 'owned');
    assert.equal(allBody.galleryAccess, 'all');
    assert.equal(allBody.grantedScopes.includes('galleries.all'), true);
    assert.deepEqual(ownedBody.missingScopes, []);
  } finally {
    await owned.close();
    await all.close();
  }
});

test('PATCH gallery renames and DELETE gallery returns deleted', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo((call) => (call.method === 'PATCH'
    ? { status: 200, body: GALLERY }
    : { status: 204 }));

  try {
    const patched = await send(app, 'PATCH', '/galleries/g1', { name: '  Renamed  ' });
    assert.equal(patched.status, 200);
    assert.equal((await patched.json()).gallery.name, 'Renamed');

    const deleted = await send(app, 'DELETE', '/galleries/g1');
    assert.equal(deleted.status, 200);
    assert.equal((await deleted.json()).deleted, true);

    assert.deepEqual(stub.calls.map((c) => `${c.method} ${c.path}`), [
      'PATCH /galleries/g1',
      'DELETE /galleries/g1',
    ]);
    assert.deepEqual(stub.calls[0].body, { name: 'Renamed' });
  } finally {
    stub.restore();
    await app.close();
  }
});

test('gallery rename rejects an empty name before calling Photivo', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo(() => ({ status: 200, body: GALLERY }));

  try {
    const response = await send(app, 'PATCH', '/galleries/g1', { name: '   ' });
    assert.equal(response.status, 400);
    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('set rename and delete use the nested set path', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo((call) => (call.method === 'PATCH'
    ? { status: 200, body: { setId: 's1', galleryId: 'g1', name: 'Ceremony' } }
    : { status: 204 }));

  try {
    const patched = await send(app, 'PATCH', '/galleries/g1/sets/s1', { name: 'Ceremony' });
    assert.deepEqual((await patched.json()).set, { setId: 's1', name: 'Ceremony' });

    const tooLong = await send(app, 'PATCH', '/galleries/g1/sets/s1', { name: 'x'.repeat(36) });
    assert.equal(tooLong.status, 400);

    const deleted = await send(app, 'DELETE', '/galleries/g1/sets/s1');
    assert.equal((await deleted.json()).deleted, true);

    assert.deepEqual(stub.calls.map((c) => `${c.method} ${c.path}`), [
      'PATCH /galleries/g1/sets/s1',
      'DELETE /galleries/g1/sets/s1',
    ]);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('media delete and move validate input and forward the OpenAPI body', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo((call) => (call.method === 'DELETE'
    ? { status: 204 }
    : { status: 200, body: { movedCount: 2, fromSetId: 'a', toSetId: 'b' } }));

  try {
    const deleted = await send(app, 'DELETE', '/galleries/g1/media', { mediaIds: ['m1', 'm2', 'm1'] });
    assert.equal((await deleted.json()).deletedCount, 2);

    const moved = await send(app, 'POST', '/galleries/g1/media/move', {
      mediaIds: ['m1', 'm2'],
      fromSetId: 'a',
      toSetId: 'b',
    });
    const movedBody = await moved.json();
    assert.equal(movedBody.movedCount, 2);
    assert.equal(movedBody.toSetId, 'b');

    assert.deepEqual(stub.calls[0].body, { mediaIds: ['m1', 'm2'] });
    assert.deepEqual(stub.calls[1].body, { mediaIds: ['m1', 'm2'], fromSetId: 'a', toSetId: 'b' });

    const empty = await send(app, 'DELETE', '/galleries/g1/media', { mediaIds: [] });
    assert.equal(empty.status, 400);

    const same = await send(app, 'POST', '/galleries/g1/media/move', {
      mediaIds: ['m1'],
      fromSetId: 'a',
      toSetId: 'a',
    });
    assert.equal(same.status, 400);
    assert.equal(stub.calls.length, 2);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('publish and unpublish return the updated gallery', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo((call) => ({
    status: 200,
    body: { ...GALLERY, published: call.path.endsWith('/publish') },
  }));

  try {
    for (const [action, published] of [['publish', true], ['unpublish', false]]) {
      const response = await send(app, 'POST', `/galleries/g1/${action}`);
      assert.equal(response.status, 200, action);
      const { gallery } = await response.json();
      assert.equal(gallery.galleryId, 'g1');
      assert.equal(gallery.published, published);
    }

    assert.deepEqual(stub.calls.map((c) => `${c.method} ${c.path}`), [
      'POST /galleries/g1/publish',
      'POST /galleries/g1/unpublish',
    ]);
    assert.deepEqual(stub.calls.map((c) => c.body), [undefined, undefined]);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('publish and unpublish need galleries.write', async () => {
  const app = await startApp('galleries.read');
  const stub = stubPhotivo(() => ({ status: 200, body: GALLERY }));

  try {
    for (const action of ['publish', 'unpublish']) {
      const response = await send(app, 'POST', `/galleries/g1/${action}`);
      assert.equal(response.status, 403, action);
      const json = await response.json();
      assert.equal(json.problem.code, 'insufficient_scope');
      assert.match(json.problem.detail, /galleries\.write/);
    }

    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('Photivo 404 on publish and unpublish passes through as a problem', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo(() => ({
    status: 404,
    body: { status: 404, code: 'not_found', detail: 'Gallery not found.' },
  }));

  try {
    for (const action of ['publish', 'unpublish']) {
      const response = await send(app, 'POST', `/galleries/missing/${action}`);
      assert.equal(response.status, 404, action);
      assert.equal((await response.json()).problem.code, 'not_found');
    }
  } finally {
    stub.restore();
    await app.close();
  }
});

test('delete routes need their delete scope', async () => {
  const app = await startApp('galleries.read galleries.write sets.write media.write');
  const stub = stubPhotivo(() => ({ status: 204 }));

  try {
    for (const [path, body, scope] of [
      ['/galleries/g1', undefined, 'galleries.delete'],
      ['/galleries/g1/sets/s1', undefined, 'sets.delete'],
      ['/galleries/g1/media', { mediaIds: ['m1'] }, 'media.delete'],
    ]) {
      const response = await send(app, 'DELETE', path, body);
      assert.equal(response.status, 403, path);
      const json = await response.json();
      assert.equal(json.problem.code, 'insufficient_scope');
      assert.match(json.problem.detail, new RegExp(scope.replace('.', '\\.')));
    }

    assert.equal(stub.calls.length, 0);
  } finally {
    stub.restore();
    await app.close();
  }
});

test('Photivo 404 on delete passes through as a problem', async () => {
  const app = await startApp(REQUESTED_SCOPE);
  const stub = stubPhotivo(() => ({
    status: 404,
    body: { status: 404, code: 'not_found', detail: 'Gallery not found.' },
  }));

  try {
    const response = await send(app, 'DELETE', '/galleries/missing');
    assert.equal(response.status, 404);
    assert.equal((await response.json()).problem.code, 'not_found');
  } finally {
    stub.restore();
    await app.close();
  }
});

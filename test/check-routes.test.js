import assert from 'node:assert/strict';
import test from 'node:test';

import { checkDocument } from '../scripts/check-routes.js';
import { OPERATIONS } from '../server/photivo/operations.js';
import { REQUESTED } from '../server/photivo/scopes.js';

function documentFor(operations, scopes = REQUESTED) {
  const paths = {};

  for (const { method, path, scope } of operations) {
    paths[path] = paths[path] || {};
    paths[path][method] = scope ? { security: [{ oauth2: [scope] }] } : {};
  }

  return {
    paths,
    components: {
      securitySchemes: {
        oauth2: {
          flows: {
            authorizationCode: {
              scopes: Object.fromEntries(scopes.map((name) => [name, name])),
            },
          },
        },
      },
    },
  };
}

test('a matching document has no problems', () => {
  assert.deepEqual(checkDocument(documentFor(OPERATIONS)), []);
});

test('the operation list covers the new gallery, set, and media operations', () => {
  const keys = OPERATIONS.map((op) => `${op.method} ${op.path}`);

  for (const key of [
    'patch /galleries/{galleryId}',
    'delete /galleries/{galleryId}',
    'patch /galleries/{galleryId}/sets/{setId}',
    'delete /galleries/{galleryId}/sets/{setId}',
    'delete /galleries/{galleryId}/media',
    'post /galleries/{galleryId}/media/move',
  ]) {
    assert.equal(keys.includes(key), true, key);
  }
});

test('a missing method on an existing path is reported', () => {
  const operations = OPERATIONS.filter(
    (op) => !(op.method === 'delete' && op.path === '/galleries/{galleryId}'),
  );
  const document = documentFor(operations);
  document.paths['/galleries/{galleryId}'].get = { security: [{ oauth2: ['galleries.read'] }] };

  const problems = checkDocument(document);
  assert.deepEqual(problems, ['missing method for DELETE /galleries/{galleryId}']);
});

test('a missing path is reported', () => {
  const operations = OPERATIONS.filter((op) => op.path !== '/galleries/{galleryId}/media/move');
  assert.deepEqual(checkDocument(documentFor(operations)), [
    'missing path for POST /galleries/{galleryId}/media/move',
  ]);
});

test('an operation that requires a different scope is reported', () => {
  const document = documentFor(OPERATIONS);
  document.paths['/galleries/{galleryId}/media'].delete = { security: [{ oauth2: ['media.write'] }] };
  assert.deepEqual(checkDocument(document), [
    'DELETE /galleries/{galleryId}/media does not require scope media.delete',
  ]);
});

test('a requested scope missing from the oauth2 scheme is reported', () => {
  const document = documentFor(OPERATIONS, REQUESTED.filter((name) => name !== 'sets.delete'));
  assert.deepEqual(checkDocument(document), [
    'scope sets.delete is not declared in the oauth2 security scheme',
  ]);
});

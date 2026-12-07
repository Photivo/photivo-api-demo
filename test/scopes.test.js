import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GALLERIES_ALL,
  REQUESTED,
  REQUESTED_SCOPE,
  REQUIRED_BY,
  SCOPE_DETAILS,
  galleryAccess,
  hasScope,
  missingScopes,
} from '../server/photivo/scopes.js';

test('the demo requests the ten partner scopes and never galleries.all', () => {
  assert.deepEqual([...REQUESTED].sort(), [
    'galleries.delete',
    'galleries.read',
    'galleries.write',
    'media.delete',
    'media.read',
    'media.write',
    'sets.delete',
    'sets.read',
    'sets.write',
    'studio.read',
  ]);
  assert.equal(REQUESTED.length, 10);
  assert.equal(REQUESTED_SCOPE.split(' ').includes(GALLERIES_ALL), false);
  assert.deepEqual(SCOPE_DETAILS.map((item) => item.scope), REQUESTED);
});

test('every operation maps to a requested scope', () => {
  for (const scope of Object.values(REQUIRED_BY)) {
    assert.equal(REQUESTED.includes(scope), true, scope);
  }
});

test('galleryAccess reflects the consent choice', () => {
  assert.equal(galleryAccess('galleries.read sets.read'), 'owned');
  assert.equal(galleryAccess('galleries.read galleries.all'), 'all');
  assert.equal(galleryAccess(''), 'owned');
  assert.equal(galleryAccess(undefined), 'owned');
});

test('hasScope and missingScopes read the granted string', () => {
  assert.equal(hasScope('media.read media.delete', 'media.delete'), true);
  assert.equal(hasScope('media.read', 'media.delete'), false);
  assert.deepEqual(missingScopes(REQUESTED_SCOPE), []);
  assert.deepEqual(missingScopes('studio.read'), REQUESTED.filter((name) => name !== 'studio.read'));
});

import assert from 'node:assert/strict';
import test from 'node:test';

import { imageUrl } from '../server/photivo/studio.js';

const studio = {
  urls: {
    imageHost: 'https://images.example/',
    imagePath: '/{s3Name}/{size}.jpg',
    imageSizes: ['m320', 'm1280'],
  },
};

test('imageUrl fills the studio template', () => {
  assert.equal(
    imageUrl(studio, 'folder/photo name', 'm320'),
    'https://images.example/folder%2Fphoto%20name/m320.jpg',
  );
});

test('imageUrl rejects an unknown size and a missing name', () => {
  assert.equal(imageUrl(studio, 'photo', 'original'), null);
  assert.equal(imageUrl(studio, '', 'm320'), null);
  assert.equal(imageUrl({}, 'photo', 'm320'), null);
  assert.equal(imageUrl(null, 'photo', 'm320'), null);
});

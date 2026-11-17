export const REQUESTED = [
  'studio.read',
  'galleries.read',
  'galleries.write',
  'sets.read',
  'sets.write',
  'media.read',
  'media.write',
];

export const REQUESTED_SCOPE = REQUESTED.join(' ');

export const SCOPE_DETAILS = [
  { scope: 'studio.read', description: 'Read the studio host, image URL recipe, and upload limits.' },
  { scope: 'galleries.read', description: 'List galleries, read one gallery, and list gallery types.' },
  { scope: 'galleries.write', description: 'Create a gallery and publish it.' },
  { scope: 'sets.read', description: 'List sets in a gallery.' },
  { scope: 'sets.write', description: 'Create a set.' },
  { scope: 'media.read', description: 'List photos in one set.' },
  { scope: 'media.write', description: 'Sign upload URLs, record a missed upload, and finalize a batch.' },
];

export const REQUIRED_BY = {
  getStudio: 'studio.read',
  listGalleries: 'galleries.read',
  getGallery: 'galleries.read',
  listGalleryTypes: 'galleries.read',
  createGallery: 'galleries.write',
  publishGallery: 'galleries.write',
  listSets: 'sets.read',
  createSet: 'sets.write',
  listMedia: 'media.read',
  signUploads: 'media.write',
  registerMedia: 'media.write',
  finalizeBatch: 'media.write',
};

export function grantedScopes(scope) {
  if (typeof scope !== 'string' || !scope.trim()) {
    return [];
  }

  return scope.split(/\s+/).filter(Boolean);
}

export function missingScopes(scope) {
  const granted = new Set(grantedScopes(scope));
  return REQUESTED.filter((name) => !granted.has(name));
}

export function hasScope(scope, name) {
  return grantedScopes(scope).includes(name);
}

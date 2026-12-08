// The ten scopes a partner can request. `galleries.all` is deliberately not
// here: Photivo strips it from partner authorize URLs, and the studio user
// picks "Owned galleries only" or "All studio galleries" on the consent screen.
export const REQUESTED = [
  'studio.read',
  'galleries.read',
  'galleries.write',
  'galleries.delete',
  'sets.read',
  'sets.write',
  'sets.delete',
  'media.read',
  'media.write',
  'media.delete',
];

export const REQUESTED_SCOPE = REQUESTED.join(' ');

// Granted only at consent. Never sent in the authorize request.
export const GALLERIES_ALL = 'galleries.all';

export const SCOPE_DETAILS = [
  { scope: 'studio.read', description: 'Read the studio host, image URL recipe, and upload limits.' },
  { scope: 'galleries.read', description: 'List galleries, read one gallery, and list gallery types.' },
  { scope: 'galleries.write', description: 'Create, rename, publish, and unpublish galleries.' },
  { scope: 'galleries.delete', description: 'Delete galleries.' },
  { scope: 'sets.read', description: 'List sets in a gallery.' },
  { scope: 'sets.write', description: 'Create and rename sets.' },
  { scope: 'sets.delete', description: 'Delete sets.' },
  { scope: 'media.read', description: 'List photos in one set.' },
  { scope: 'media.write', description: 'Sign upload URLs, record a missed upload, finalize a batch, and move photos between sets.' },
  { scope: 'media.delete', description: 'Delete photos.' },
];

export const REQUIRED_BY = {
  getStudio: 'studio.read',
  listGalleries: 'galleries.read',
  getGallery: 'galleries.read',
  listGalleryTypes: 'galleries.read',
  createGallery: 'galleries.write',
  updateGallery: 'galleries.write',
  publishGallery: 'galleries.write',
  unpublishGallery: 'galleries.write',
  deleteGallery: 'galleries.delete',
  listSets: 'sets.read',
  createSet: 'sets.write',
  updateSet: 'sets.write',
  deleteSet: 'sets.delete',
  listMedia: 'media.read',
  signUploads: 'media.write',
  registerMedia: 'media.write',
  moveMedia: 'media.write',
  finalizeBatch: 'media.write',
  deleteMedia: 'media.delete',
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

// 'all' when the studio user chose "All studio galleries" at consent,
// otherwise 'owned' (only galleries this OAuth client created).
export function galleryAccess(scope) {
  return hasScope(scope, GALLERIES_ALL) ? 'all' : 'owned';
}

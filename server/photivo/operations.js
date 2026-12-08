// Every Photivo API operation this demo calls. scripts/check-routes.js checks
// each method + path against the live OpenAPI document and each scope against
// the oauth2 security scheme.
export const OPERATIONS = [
  { method: 'get', path: '/oauth/authorize' },
  { method: 'post', path: '/oauth/token' },
  { method: 'post', path: '/oauth/refresh' },
  { method: 'get', path: '/studio', scope: 'studio.read' },
  { method: 'get', path: '/galleries', scope: 'galleries.read' },
  { method: 'post', path: '/galleries', scope: 'galleries.write' },
  { method: 'get', path: '/gallery-types', scope: 'galleries.read' },
  { method: 'get', path: '/galleries/{galleryId}', scope: 'galleries.read' },
  { method: 'patch', path: '/galleries/{galleryId}', scope: 'galleries.write' },
  { method: 'delete', path: '/galleries/{galleryId}', scope: 'galleries.delete' },
  { method: 'post', path: '/galleries/{galleryId}/publish', scope: 'galleries.write' },
  { method: 'post', path: '/galleries/{galleryId}/unpublish', scope: 'galleries.write' },
  { method: 'get', path: '/galleries/{galleryId}/sets', scope: 'sets.read' },
  { method: 'post', path: '/galleries/{galleryId}/sets', scope: 'sets.write' },
  { method: 'patch', path: '/galleries/{galleryId}/sets/{setId}', scope: 'sets.write' },
  { method: 'delete', path: '/galleries/{galleryId}/sets/{setId}', scope: 'sets.delete' },
  { method: 'get', path: '/galleries/{galleryId}/media', scope: 'media.read' },
  { method: 'post', path: '/galleries/{galleryId}/media', scope: 'media.write' },
  { method: 'delete', path: '/galleries/{galleryId}/media', scope: 'media.delete' },
  { method: 'post', path: '/galleries/{galleryId}/media/move', scope: 'media.write' },
  { method: 'post', path: '/galleries/{galleryId}/uploads', scope: 'media.write' },
  { method: 'post', path: '/galleries/{galleryId}/uploads/batch', scope: 'media.write' },
  {
    method: 'post',
    path: '/galleries/{galleryId}/upload-batches/{uploadBatchId}/finalize',
    scope: 'media.write',
  },
];

function idPath(galleryId, suffix) {
  return `/galleries/${encodeURIComponent(galleryId)}${suffix || ''}`;
}

export function listGalleries(client, { limit, cursor }) {
  const query = new URLSearchParams({ limit: String(limit) });

  if (cursor) {
    query.set('cursor', cursor);
  }

  return client.request(`/galleries?${query}`);
}

export function getGallery(client, galleryId) {
  return client.request(idPath(galleryId));
}

export function createGallery(client, body) {
  return client.request('/galleries', { method: 'POST', body });
}

export function updateGallery(client, galleryId, body) {
  return client.request(idPath(galleryId), { method: 'PATCH', body });
}

export function deleteGallery(client, galleryId) {
  return client.request(idPath(galleryId), { method: 'DELETE' });
}

export function listGalleryTypes(client) {
  return client.request('/gallery-types');
}

export function publishGallery(client, galleryId) {
  return client.request(idPath(galleryId, '/publish'), { method: 'POST' });
}

export function unpublishGallery(client, galleryId) {
  return client.request(idPath(galleryId, '/unpublish'), { method: 'POST' });
}

export function listSets(client, galleryId, { limit, cursor }) {
  const query = new URLSearchParams({ limit: String(limit) });

  if (cursor) {
    query.set('cursor', cursor);
  }

  return client.request(`${idPath(galleryId, '/sets')}?${query}`);
}

export function createSet(client, galleryId, body) {
  return client.request(idPath(galleryId, '/sets'), { method: 'POST', body });
}

export function updateSet(client, galleryId, setId, body) {
  return client.request(idPath(galleryId, `/sets/${encodeURIComponent(setId)}`), {
    method: 'PATCH',
    body,
  });
}

export function deleteSet(client, galleryId, setId) {
  return client.request(idPath(galleryId, `/sets/${encodeURIComponent(setId)}`), {
    method: 'DELETE',
  });
}

export function deleteMedia(client, galleryId, body) {
  return client.request(idPath(galleryId, '/media'), { method: 'DELETE', body });
}

export function moveMedia(client, galleryId, body) {
  return client.request(idPath(galleryId, '/media/move'), { method: 'POST', body });
}

export function listMedia(client, galleryId, { setId, limit, cursor }) {
  const query = new URLSearchParams({ limit: String(limit) });

  if (setId) {
    query.set('setId', setId);
  }

  if (cursor) {
    query.set('cursor', cursor);
  }

  return client.request(`${idPath(galleryId, '/media')}?${query}`);
}

export function signUploads(client, galleryId, request) {
  return client.request(idPath(galleryId, request.path), {
    method: 'POST',
    body: request.body,
  });
}

export function registerMedia(client, galleryId, body) {
  return client.request(idPath(galleryId, '/media'), { method: 'POST', body });
}

export function finalizeBatch(client, galleryId, uploadBatchId, body) {
  return client.request(
    idPath(galleryId, `/upload-batches/${encodeURIComponent(uploadBatchId)}/finalize`),
    { method: 'POST', body },
  );
}

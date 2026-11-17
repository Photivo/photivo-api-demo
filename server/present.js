import { imageUrl } from './photivo/studio.js';

export function presentGalleryList(payload) {
  return {
    galleries: (payload?.data || []).map((gallery) => ({
      galleryId: gallery.galleryId,
      name: gallery.name || '',
      dateCreated: gallery.dateCreated || null,
      published: Boolean(gallery.published),
    })),
    nextCursor: payload?.next_cursor || null,
  };
}

export function presentGalleryDetail(gallery) {
  return {
    galleryId: gallery.galleryId,
    name: gallery.name || '',
    published: Boolean(gallery.published),
    dateCreated: gallery.dateCreated || null,
    eventDate: gallery.eventDate || null,
    eventLocation: gallery.eventLocation || null,
    url: typeof gallery.url === 'string' ? gallery.url : '',
    setCount: Number(gallery.setCount) || 0,
    mediaCount: Number(gallery.mediaCount) || 0,
  };
}

export function presentGalleryTypes(payload) {
  return {
    galleryTypes: (payload?.data || [])
      .filter((type) => typeof type.galleryTypeId === 'string' && type.galleryTypeId)
      .map((type) => ({
        galleryTypeId: type.galleryTypeId,
        name: type.name || 'Untitled type',
        groupName: type.groupName || 'Other',
      })),
  };
}

export function presentSets(payload) {
  return {
    sets: (payload?.data || []).map((set) => ({
      setId: set.setId,
      name: set.name || '',
    })),
    nextCursor: payload?.next_cursor || null,
  };
}

export function presentMedia(studio, payload) {
  return {
    setId: payload?.setId || null,
    nextCursor: payload?.next_cursor || null,
    media: (payload?.data || []).map((item) => ({
      mediaId: item.mediaId,
      mediaReady: Boolean(item.mediaReady),
      width: Number.isInteger(item.width) ? item.width : null,
      height: Number.isInteger(item.height) ? item.height : null,
      dateTaken: item.dateTaken || null,
      dateCreated: item.dateCreated || null,
      thumbUrl: item.mediaReady ? imageUrl(studio, item.s3Name, 'm320') : null,
      largeUrl: item.mediaReady ? imageUrl(studio, item.s3Name, 'm1280') : null,
    })),
  };
}

export function imageUrl(studio, s3Name, size) {
  const urls = studio && studio.urls;

  if (!urls?.imageHost || !urls?.imagePath || !s3Name) {
    return null;
  }

  if (!Array.isArray(urls.imageSizes) || !urls.imageSizes.includes(size)) {
    return null;
  }

  const host = String(urls.imageHost).replace(/\/$/, '');
  const template = urls.imagePath.startsWith('/') ? urls.imagePath : `/${urls.imagePath}`;
  const path = template
    .replaceAll('{s3Name}', encodeURIComponent(s3Name))
    .replaceAll('{size}', encodeURIComponent(size));

  return `${host}${path}`;
}

export function getStudio(client) {
  return client.request('/studio');
}

export function presentStudio(studio) {
  if (!studio) {
    return null;
  }

  return {
    name: studio.name || '',
    subdomain: studio.subdomain || '',
    uploads: studio.uploads || null,
    urls: studio.urls
      ? {
          imageSizes: studio.urls.imageSizes || [],
        }
      : null,
  };
}

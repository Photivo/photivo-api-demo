const REQUIRED = [
  '/oauth/authorize',
  '/oauth/token',
  '/oauth/refresh',
  '/studio',
  '/galleries',
  '/galleries/{galleryId}',
  '/gallery-types',
  '/galleries/{galleryId}/sets',
  '/galleries/{galleryId}/media',
  '/galleries/{galleryId}/publish',
  '/galleries/{galleryId}/uploads',
  '/galleries/{galleryId}/uploads/batch',
  '/galleries/{galleryId}/upload-batches/{uploadBatchId}/finalize',
];

const base = String(process.env.PHOTIVO_API_BASE_URL || 'https://app.photivo.com/api/v1')
  .trim()
  .replace(/\/$/, '');

let response;

try {
  response = await fetch(`${base}/openapi.json`);
} catch (err) {
  console.error(`Could not fetch ${base}/openapi.json. ${err.message}`);
  process.exit(1);
}

if (!response.ok) {
  console.error(`OpenAPI request failed with ${response.status}.`);
  process.exit(1);
}

const document = await response.json();
const paths = document.paths || {};
const missing = REQUIRED.filter((path) => !paths[path]);

if (missing.length) {
  console.error(`OpenAPI at ${base} is missing:\n${missing.join('\n')}`);
  process.exit(1);
}

console.log(`OpenAPI at ${base} has the ${REQUIRED.length} paths this demo calls.`);

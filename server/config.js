import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function invalid(message) {
  const err = new Error(message);
  err.code = 'INVALID_CONFIG';
  throw err;
}

function readPort(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return 5178;
  }

  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    invalid('PORT must be an integer from 1 to 65535.');
  }

  return port;
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

export function resolveConfig(env, { root: configRoot, envFileExists = true } = {}) {
  const clientId = isBlank(env.PHOTIVO_CLIENT_ID) ? '' : String(env.PHOTIVO_CLIENT_ID).trim();
  const clientSecret = isBlank(env.PHOTIVO_CLIENT_SECRET) ? '' : String(env.PHOTIVO_CLIENT_SECRET).trim();
  const missingClientId = !envFileExists || !clientId;
  const missingClientSecret = !envFileExists || !clientSecret;
  const setupRequired = missingClientId || missingClientSecret;
  const port = readPort(env.PORT);

  if (setupRequired) {
    return {
      root: configRoot,
      setupRequired: true,
      envFileExists,
      missingClientId,
      missingClientSecret,
      port,
      isProd: env.NODE_ENV === 'production',
    };
  }

  const required = [
    'PHOTIVO_CLIENT_ID',
    'PHOTIVO_CLIENT_SECRET',
    'PHOTIVO_REDIRECT_URI',
    'SESSION_SECRET',
  ];

  for (const name of required) {
    if (isBlank(env[name])) {
      invalid(`Set ${name} in .env.`);
    }
  }

  const redirectUri = String(env.PHOTIVO_REDIRECT_URI).trim();
  let redirect;

  try {
    redirect = new URL(redirectUri);
  } catch {
    invalid('PHOTIVO_REDIRECT_URI is not a valid URL.');
  }

  if (redirect.hash) {
    invalid('PHOTIVO_REDIRECT_URI must not include a fragment.');
  }

  if (redirect.pathname.length > 1 && redirect.pathname.endsWith('/')) {
    invalid('PHOTIVO_REDIRECT_URI must not have a trailing slash.');
  }

  const redirectPort = redirect.port
    ? Number(redirect.port)
    : redirect.protocol === 'https:'
      ? 443
      : 80;

  if (redirectPort !== port) {
    invalid(`PORT (${port}) must match the port in PHOTIVO_REDIRECT_URI (${redirectPort}).`);
  }

  const apiBase = String(
    env.PHOTIVO_API_BASE_URL || 'https://app.photivo.com/api/v1',
  ).replace(/\/$/, '');

  if (!apiBase.endsWith('/api/v1')) {
    console.error('Warning: PHOTIVO_API_BASE_URL does not end in /api/v1.');
  }

  return {
    root: configRoot,
    setupRequired: false,
    port,
    apiBase,
    clientId,
    clientSecret,
    redirectUri,
    redirectPath: redirect.pathname,
    sessionSecret: env.SESSION_SECRET,
    secureCookie: redirect.protocol === 'https:',
    isProd: env.NODE_ENV === 'production',
    docsUrl: `${apiBase}/docs`,
    openApiUrl: `${apiBase}/openapi.json`,
  };
}

export function loadConfig() {
  const envPath = path.join(root, '.env');
  let envFileExists = true;

  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      envFileExists = false;
    } else {
      throw err;
    }
  }

  try {
    return resolveConfig(process.env, { root, envFileExists });
  } catch (err) {
    if (err && err.code === 'INVALID_CONFIG') {
      fail(err.message);
    }

    throw err;
  }
}

export function assertBuild(config) {
  if (!config.isProd || config.setupRequired) {
    return;
  }

  if (!fs.existsSync(path.join(config.root, 'dist', 'index.html'))) {
    fail('Run npm run build before npm start.');
  }
}

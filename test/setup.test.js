import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveConfig } from '../server/config.js';
import { createSetupApp, renderSetupPage, SUPPORT_EMAIL } from '../server/setup-page.js';

const root = '/tmp/photivo-api-demo';

const readyEnv = {
  PHOTIVO_CLIENT_ID: ' client-id ',
  PHOTIVO_CLIENT_SECRET: ' client-secret ',
  PHOTIVO_REDIRECT_URI: 'http://localhost:5178/oauth/callback',
  SESSION_SECRET: 'session-secret',
  PORT: '5178',
  PHOTIVO_API_BASE_URL: 'https://app.photivo.com/api/v1',
};

function setupConfig(overrides = {}) {
  return {
    root,
    envFileExists: true,
    missingClientId: false,
    missingClientSecret: true,
    ...overrides,
  };
}

test('missing client id or secret returns setup mode', () => {
  const missingId = resolveConfig({
    ...readyEnv,
    PHOTIVO_CLIENT_ID: '  ',
  }, { root, envFileExists: true });
  const missingSecret = resolveConfig({
    ...readyEnv,
    PHOTIVO_CLIENT_SECRET: '',
  }, { root, envFileExists: true });
  const missingFile = resolveConfig(readyEnv, { root, envFileExists: false });

  assert.equal(missingId.setupRequired, true);
  assert.equal(missingId.missingClientId, true);
  assert.equal(missingId.missingClientSecret, false);
  assert.equal(missingSecret.missingClientSecret, true);
  assert.equal(missingSecret.port, 5178);
  assert.equal(missingFile.envFileExists, false);
  assert.equal(missingFile.setupRequired, true);
  assert.equal(missingFile.missingClientId, true);
  assert.equal(missingFile.missingClientSecret, true);
});

test('a complete env still builds the demo config', () => {
  const config = resolveConfig(readyEnv, { root, envFileExists: true });

  assert.equal(config.setupRequired, false);
  assert.equal(config.clientId, 'client-id');
  assert.equal(config.clientSecret, 'client-secret');
  assert.equal(config.sessionSecret, 'session-secret');
  assert.equal(config.redirectPath, '/oauth/callback');
  assert.equal(config.docsUrl, 'https://app.photivo.com/api/v1/docs');
});

test('keys do not skip the other required checks', () => {
  assert.throws(
    () => resolveConfig({ ...readyEnv, SESSION_SECRET: '' }, { root }),
    /Set SESSION_SECRET in \.env\./,
  );
  assert.throws(
    () => resolveConfig({
      ...readyEnv,
      PHOTIVO_REDIRECT_URI: 'http://localhost:3000/oauth/callback',
    }, { root }),
    /PORT \(5178\) must match the port in PHOTIVO_REDIRECT_URI \(3000\)\./,
  );
});

test('the helper page names every env value and the invite email', () => {
  const html = renderSetupPage(setupConfig({ envFileExists: false }));

  assert.match(html, new RegExp(SUPPORT_EMAIL));
  assert.match(html, /mailto:support@photivo\.com/);
  assert.match(html, /invite URL/);
  assert.match(html, /no \.env file/);
  assert.match(html, /cp \.env_example \.env/);
  assert.match(html, /\/tmp\/photivo-api-demo\/\.env/);

  for (const name of [
    'PHOTIVO_API_BASE_URL',
    'PHOTIVO_CLIENT_ID',
    'PHOTIVO_CLIENT_SECRET',
    'PHOTIVO_REDIRECT_URI',
    'SESSION_SECRET',
    'PORT',
  ]) {
    assert.match(html, new RegExp(name));
  }

  const onlySecret = renderSetupPage(setupConfig());
  assert.doesNotMatch(onlySecret, /cp \.env_example \.env/);
  assert.match(onlySecret, /PHOTIVO_CLIENT_SECRET is empty/);
  assert.doesNotMatch(onlySecret, /PHOTIVO_CLIENT_ID is empty/);
  assert.match(onlySecret, /PHOTIVO_CLIENT_SECRET[\s\S]*This value is empty\./);
  assert.match(html, /SESSION_SECRET[\s\S]*randomBytes[\s\S]*<dt><code>PORT<\/code>/);
});

test('every path on the setup app returns the helper page', async () => {
  const app = createSetupApp(setupConfig());
  const server = app.listen(0);

  try {
    const { port } = server.address();

    for (const path of ['/', '/galleries', '/api/session']) {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      const body = await response.text();

      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /html/);
      assert.match(body, /Add your API keys/);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';

import { createPhotivoClient, forgetSession } from '../server/photivo/http.js';

function requestWith(sessionID, tokens) {
  return {
    sessionID,
    session: {
      tokens: { ...tokens },
      save(callback) {
        callback();
      },
    },
  };
}

test('two concurrent expired requests refresh once and share the new pair', async () => {
  const sessionID = `concurrent-${Date.now()}`;
  forgetSession(sessionID);
  const originalFetch = globalThis.fetch;
  let refreshCount = 0;
  const authorizations = [];

  globalThis.fetch = async (url, init) => {
    const href = String(url);

    if (href.endsWith('/oauth/refresh')) {
      refreshCount += 1;
      await new Promise((resolve) => {
        setTimeout(resolve, 40);
      });
      return new Response(JSON.stringify({
        access_token: 'new-access',
        refresh_token: 'new-refresh',
        expires_in: 3600,
        token_type: 'Bearer',
        scope: 'studio.read galleries.read',
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    authorizations.push(init.headers.Authorization);
    return new Response(JSON.stringify({ name: 'Studio' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const config = {
      apiBase: 'https://example.test/api/v1',
      clientId: 'client-1',
      clientSecret: 'secret',
    };
    const tokens = {
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      expiresAt: Date.now() - 5000,
      scope: 'studio.read',
    };
    const first = requestWith(sessionID, tokens);
    const second = requestWith(sessionID, tokens);
    const callsA = [];
    const callsB = [];
    const clientA = createPhotivoClient(first, config, callsA);
    const clientB = createPhotivoClient(second, config, callsB);

    await Promise.all([
      clientA.request('/studio'),
      clientB.request('/studio'),
    ]);

    assert.equal(refreshCount, 1);
    assert.equal(authorizations.length, 2);
    assert.equal(authorizations.every((value) => value === 'Bearer new-access'), true);
    assert.equal(first.session.tokens.accessToken, 'new-access');
    assert.equal(second.session.tokens.accessToken, 'new-access');
    assert.equal(first.session.tokens.refreshToken, 'new-refresh');
    assert.equal(second.session.tokens.refreshToken, 'new-refresh');
    assert.equal(first.session.tokens.refreshToken !== tokens.refreshToken, true);
    assert.equal(callsA.some((call) => call.path === '/oauth/refresh' && call.status === 200), true);
    assert.equal(callsB.some((call) => call.path === '/oauth/refresh' && call.status === 200), true);
  } finally {
    globalThis.fetch = originalFetch;
    forgetSession(sessionID);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAuthorizeUrl,
  codeChallengeFor,
  createCodeVerifier,
  createState,
  exchangeAuthorizationCode,
  isVerifier,
  statesMatch,
} from '../server/photivo/oauth.js';

const APPENDIX_B_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const APPENDIX_B_CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

test('RFC 7636 appendix B challenge', () => {
  assert.equal(codeChallengeFor(APPENDIX_B_VERIFIER), APPENDIX_B_CHALLENGE);
});

test('generated verifier and state are long and unreserved', () => {
  const verifier = createCodeVerifier();
  const again = createCodeVerifier();
  const state = createState();
  const other = createState();

  assert.equal(isVerifier(verifier), true);
  assert.equal(isVerifier(again), true);
  assert.notEqual(verifier, again);
  assert.equal(state.length >= 43, true);
  assert.notEqual(state, other);
  assert.equal(isVerifier('short'), false);
  assert.equal(isVerifier(`${'a'.repeat(42)}`), false);
  assert.equal(isVerifier('a'.repeat(129)), false);
  assert.equal(isVerifier(`${'a'.repeat(43)}+`), false);
  assert.equal(isVerifier('a'.repeat(43)), true);
  assert.equal(isVerifier('a'.repeat(128)), true);
});

test('authorize URL carries the seven OAuth parameters', () => {
  const url = new URL(buildAuthorizeUrl({
    apiBase: 'https://app.photivo.com/api/v1',
    clientId: 'client-1',
    redirectUri: 'http://localhost:5178/oauth/callback',
    scope: 'studio.read galleries.read',
    state: 'state-1',
    codeChallenge: APPENDIX_B_CHALLENGE,
  }));

  assert.equal(url.origin + url.pathname, 'https://app.photivo.com/api/v1/oauth/authorize');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('client_id'), 'client-1');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:5178/oauth/callback');
  assert.equal(url.searchParams.get('scope'), 'studio.read galleries.read');
  assert.equal(url.searchParams.get('state'), 'state-1');
  assert.equal(url.searchParams.get('code_challenge'), APPENDIX_B_CHALLENGE);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal([...url.searchParams.keys()].length, 7);
});

test('state mismatch does not call the token endpoint', async () => {
  let called = false;
  const result = await exchangeAuthorizationCode({
    expectedState: 'stored-state',
    state: 'other-state',
    code: 'auth-code',
    codeVerifier: APPENDIX_B_VERIFIER,
    apiBase: 'https://app.photivo.com/api/v1',
    clientId: 'client-1',
    clientSecret: 'secret',
    redirectUri: 'http://localhost:5178/oauth/callback',
    fetchImpl() {
      called = true;
      throw new Error('fetch should not run');
    },
  });

  assert.equal(called, false);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'state_mismatch');
  assert.equal(statesMatch('stored-state', 'stored-state'), true);
  assert.equal(statesMatch('stored-state', 'other-state'), false);
  assert.equal(statesMatch('short', 'longer'), false);
});

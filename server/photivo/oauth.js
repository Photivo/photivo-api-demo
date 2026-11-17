import crypto from 'node:crypto';

import { readPayload, redact } from '../problem.js';

const VERIFIER_CHARS = /^[A-Za-z0-9\-._~]+$/;

export function createCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

export function codeChallengeFor(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

export function createState() {
  return crypto.randomBytes(32).toString('base64url');
}

export function statesMatch(stored, received) {
  if (typeof stored !== 'string' || typeof received !== 'string') {
    return false;
  }

  const left = Buffer.from(stored);
  const right = Buffer.from(received);

  if (left.length === 0 || left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

export function isVerifier(value) {
  return typeof value === 'string' && value.length >= 43 && value.length <= 128 && VERIFIER_CHARS.test(value);
}

export function buildAuthorizeUrl({ apiBase, clientId, redirectUri, scope, state, codeChallenge }) {
  const url = new URL(`${apiBase}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export function basicAuthHeader(clientId, clientSecret) {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
}

export async function exchangeAuthorizationCode(input) {
  if (!statesMatch(input.expectedState, input.state) || !input.code || !input.codeVerifier) {
    return {
      ok: false,
      status: 400,
      code: 'state_mismatch',
      detail: 'State did not match. No token was requested.',
    };
  }

  const fetchImpl = input.fetchImpl || fetch;
  const response = await fetchImpl(`${input.apiBase}/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: basicAuthHeader(input.clientId, input.clientSecret),
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    }),
  });
  const payload = await readPayload(response);

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      code: payload?.code || payload?.error || 'token_error',
      detail: payload?.detail || payload?.error_description || 'Token exchange failed.',
      payload: redact(payload),
    };
  }

  if (!payload?.access_token || !payload?.refresh_token) {
    return {
      ok: false,
      status: 502,
      code: 'token_error',
      detail: 'Photivo did not return tokens.',
    };
  }

  return { ok: true, status: 200, payload };
}

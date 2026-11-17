import { basicAuthHeader } from './oauth.js';
import { readPayload, redact } from '../problem.js';
import { saveSession } from '../session.js';

// Refresh tokens are single-use. Parallel requests share one refresh and then
// copy the new pair from this map, because a second redeem revokes the grant.
const tokenCache = new Map();
const refreshFlights = new Map();

const REFRESH_SKEW_MS = 60_000;

export class PhotivoError extends Error {
  constructor(status, payload, meta) {
    const detail = payload?.detail || payload?.error_description || payload?.title;
    super(detail || `Photivo returned ${status}`);
    this.status = status;
    this.payload = payload;
    this.method = meta.method;
    this.path = meta.path;
  }
}

export class ReauthError extends Error {
  constructor(message) {
    super(message);
    this.status = 401;
    this.code = 'reauth';
    this.reauth = true;
  }
}

export function forgetSession(sessionId) {
  tokenCache.delete(sessionId);
  refreshFlights.delete(sessionId);
}

export function expireAccessToken(req) {
  if (!req.session.tokens) {
    return false;
  }

  const tokens = {
    ...req.session.tokens,
    expiresAt: Date.now() - 1000,
  };
  req.session.tokens = tokens;
  tokenCache.set(req.sessionID, tokens);
  return true;
}

function storeTokens(req, payload) {
  const expiresIn = Number(payload.expires_in);
  const tokens = {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000,
    scope: typeof payload.scope === 'string' ? payload.scope : '',
  };
  req.session.tokens = tokens;
  tokenCache.set(req.sessionID, tokens);
  return tokens;
}

function clearTokens(req) {
  delete req.session.tokens;
  tokenCache.delete(req.sessionID);
}

function syncTokens(req) {
  const cached = tokenCache.get(req.sessionID);

  if (!cached) {
    return;
  }

  const current = req.session.tokens;
  if (
    !current
    || current.refreshToken !== cached.refreshToken
    || current.expiresAt !== cached.expiresAt
    || current.accessToken !== cached.accessToken
  ) {
    req.session.tokens = cached;
  }
}

function tokenIsDue(tokens) {
  if (!tokens?.expiresAt) {
    return false;
  }

  return Date.now() >= tokens.expiresAt - REFRESH_SKEW_MS;
}

function tokenIsExpired(tokens) {
  if (!tokens?.expiresAt) {
    return true;
  }

  return Date.now() >= tokens.expiresAt;
}

function record(calls, method, path, status, started) {
  calls.push({
    method,
    path,
    status,
    ms: Date.now() - started,
  });
}

async function doRefresh(req, config) {
  const refreshToken = req.session.tokens?.refreshToken;
  const started = Date.now();

  if (!refreshToken) {
    return { ok: false, call: { method: 'POST', path: '/oauth/refresh', status: 0, ms: 0 } };
  }

  let response;

  try {
    response = await fetch(`${config.apiBase}/oauth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: basicAuthHeader(config.clientId, config.clientSecret),
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });
  } catch {
    return {
      ok: false,
      network: true,
      call: { method: 'POST', path: '/oauth/refresh', status: 0, ms: Date.now() - started },
    };
  }

  const call = {
    method: 'POST',
    path: '/oauth/refresh',
    status: response.status,
    ms: Date.now() - started,
  };
  const payload = await readPayload(response);

  if (response.status === 400 || response.status === 401) {
    clearTokens(req);
    req.session.notice = 'Reconnect to Photivo.';
    await saveSession(req);
    return { ok: false, reauth: true, payload: redact(payload), call };
  }

  if (!response.ok || !payload?.access_token || !payload?.refresh_token) {
    return { ok: false, payload: redact(payload), call, status: response.status };
  }

  storeTokens(req, payload);
  await saveSession(req);
  return { ok: true, call };
}

async function refreshTokens(req, config, calls) {
  syncTokens(req);

  let flight = refreshFlights.get(req.sessionID);

  if (!flight) {
    flight = doRefresh(req, config).finally(() => {
      if (refreshFlights.get(req.sessionID) === flight) {
        refreshFlights.delete(req.sessionID);
      }
    });
    refreshFlights.set(req.sessionID, flight);
  }

  const result = await flight;
  if (result.call) {
    calls.push(result.call);
  }

  if (tokenCache.has(req.sessionID)) {
    req.session.tokens = tokenCache.get(req.sessionID);
  } else {
    delete req.session.tokens;
  }

  if (result.network) {
    const error = new Error('Could not reach Photivo to refresh. Try the request again.');
    error.status = 502;
    error.code = 'network';
    throw error;
  }

  if (result.reauth) {
    throw new ReauthError('Reconnect to Photivo.');
  }

  if (!result.ok) {
    const error = new PhotivoError(result.status || 502, result.payload, {
      method: 'POST',
      path: '/oauth/refresh',
    });
    throw error;
  }

  return true;
}

function joinUrl(apiBase, path) {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  return `${apiBase}${path.startsWith('/') ? path : `/${path}`}`;
}

export function createPhotivoClient(req, config, calls) {
  async function request(path, options = {}) {
    syncTokens(req);
    const method = options.method || 'GET';
    const tokens = req.session.tokens;

    if (!tokens?.accessToken) {
      throw new ReauthError('Connect to Photivo first.');
    }

    if (tokenIsDue(tokens)) {
      await refreshTokens(req, config, calls);
    }

    const started = Date.now();
    const headers = {
      Accept: 'application/json',
      Authorization: `Bearer ${req.session.tokens.accessToken}`,
    };
    let body;

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    let response;

    try {
      response = await fetch(joinUrl(config.apiBase, path), { method, headers, body });
    } catch {
      record(calls, method, path, 0, started);
      const error = new Error('Could not reach Photivo.');
      error.status = 502;
      error.code = 'network';
      error.method = method;
      error.path = path;
      throw error;
    }

    record(calls, method, path, response.status, started);

    if (response.status === 401 && !tokenIsExpired(req.session.tokens)) {
      clearTokens(req);
      req.session.notice = 'Reconnect to Photivo.';
      await saveSession(req);
      throw new ReauthError('Reconnect to Photivo.');
    }

    if (response.status === 401) {
      await refreshTokens(req, config, calls);
      const retryStarted = Date.now();
      const retryHeaders = {
        ...headers,
        Authorization: `Bearer ${req.session.tokens.accessToken}`,
      };

      try {
        response = await fetch(joinUrl(config.apiBase, path), {
          method,
          headers: retryHeaders,
          body,
        });
      } catch {
        record(calls, method, path, 0, retryStarted);
        const error = new Error('Could not reach Photivo.');
        error.status = 502;
        error.code = 'network';
        error.method = method;
        error.path = path;
        throw error;
      }

      record(calls, method, path, response.status, retryStarted);
    }

    const payload = await readPayload(response);

    if (!response.ok) {
      throw new PhotivoError(response.status, payload, { method, path });
    }

    return payload;
  }

  return { request, calls };
}

export function applyTokenResponse(req, payload) {
  return storeTokens(req, payload);
}

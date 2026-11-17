import express from 'express';

import { exchangeAuthorizationCode, buildAuthorizeUrl, codeChallengeFor, createCodeVerifier, createState, statesMatch } from '../photivo/oauth.js';
import { REQUESTED_SCOPE } from '../photivo/scopes.js';
import { applyTokenResponse, createPhotivoClient, forgetSession } from '../photivo/http.js';
import { getStudio } from '../photivo/studio.js';
import { regenerateSession, saveSession } from '../session.js';

function oneQuery(value) {
  const raw = Array.isArray(value) ? value[0] : value;

  if (typeof raw !== 'string') {
    return '';
  }

  return raw.slice(0, 500);
}

function redirectError(res, code, detail) {
  const query = new URLSearchParams({
    oauth_error: String(code || 'oauth_error').slice(0, 80),
    oauth_error_description: String(detail || 'Photivo returned an error.').slice(0, 300),
  });
  res.redirect(302, `/?${query}`);
}

function tokenDetail(result) {
  if (result.code === 'invalid_client') {
    return 'Check PHOTIVO_CLIENT_ID and PHOTIVO_CLIENT_SECRET.';
  }

  if (result.code === 'invalid_grant') {
    return 'The code expired or the redirect URI does not match.';
  }

  return result.detail || 'Token exchange failed.';
}

export function authRouter(config) {
  const router = express.Router();

  router.get('/connect', (req, res) => {
    const codeVerifier = createCodeVerifier();
    const state = createState();
    req.session.oauth = { state, codeVerifier };

    const url = buildAuthorizeUrl({
      apiBase: config.apiBase,
      clientId: config.clientId,
      redirectUri: config.redirectUri,
      scope: REQUESTED_SCOPE,
      state,
      codeChallenge: codeChallengeFor(codeVerifier),
    });

    req.session.save((err) => {
      if (err) {
        redirectError(res, 'session', 'Could not start the connection. Try again.');
        return;
      }
      res.redirect(302, url);
    });
  });

  router.get(config.redirectPath, async (req, res) => {
    const oauthError = oneQuery(req.query.error);

    if (oauthError) {
      redirectError(res, oauthError, oneQuery(req.query.error_description) || 'Photivo returned an error.');
      return;
    }

    const state = oneQuery(req.query.state);
    const code = oneQuery(req.query.code);
    const expected = req.session.oauth?.state;
    const codeVerifier = req.session.oauth?.codeVerifier;

    if (!statesMatch(expected, state) || !codeVerifier || !code) {
      redirectError(res, 'state_mismatch', 'State did not match. No token was requested.');
      return;
    }

    const started = Date.now();
    let result;

    try {
      result = await exchangeAuthorizationCode({
        apiBase: config.apiBase,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        redirectUri: config.redirectUri,
        code,
        codeVerifier,
        state,
        expectedState: expected,
      });
    } catch {
      redirectError(res, 'network', 'Could not reach Photivo to exchange the code.');
      return;
    }

    const startupCalls = [{
      method: 'POST',
      path: '/oauth/token',
      status: result.status,
      ms: Date.now() - started,
    }];

    if (!result.ok) {
      redirectError(res, result.code, tokenDetail(result));
      return;
    }

    const previousId = req.sessionID;
    await regenerateSession(req);
    forgetSession(previousId);
    applyTokenResponse(req, result.payload);
    req.session.csrf = createState();

    try {
      const client = createPhotivoClient(req, config, startupCalls);
      req.session.studio = await getStudio(client);
    } catch {
      req.session.notice = 'Connected, but the studio could not be loaded. Reload it from this page.';
    }

    req.session.startupCalls = startupCalls;
    await saveSession(req);
    res.redirect(302, '/galleries');
  });

  return router;
}

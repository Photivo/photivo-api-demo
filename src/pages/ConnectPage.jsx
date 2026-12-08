import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { api } from '../api.js';
import { AccessNote } from '../components/AccessNote.jsx';
import { CallLog } from '../components/CallLog.jsx';
import { Problem } from '../components/Problem.jsx';
import { bytesLabel, minutesLeft } from '../format.js';
import { useSession } from '../session.jsx';
import { cardClass, leadClass, primaryButtonClass, secondaryButtonClass, sectionTitleClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function ConnectPage() {
  const { status, session, reload } = useSession();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [busy, setBusy] = useState(false);
  usePageTitle('Connection');

  if (status === 'loading') {
    return (
      <div>
        <h1 className={titleClass}>Connect a studio</h1>
        <p className={leadClass}>Loading your connection.</p>
      </div>
    );
  }

  if (status !== 'ready') {
    return null;
  }

  const oauthError = params.get('oauth_error');
  const oauthDetail = params.get('oauth_error_description');
  const uploads = session.studio?.uploads;
  const expiry = minutesLeft(session.expiresAt);

  async function handleDisconnect() {
    setBusy(true);
    setProblem(null);
    try {
      await api('/api/disconnect', { method: 'POST', csrf: session.csrf });
      await reload();
    } catch (err) {
      setProblem(err.problem);
      setCalls(err.calls || []);
    } finally {
      setBusy(false);
    }
  }

  async function handleReloadStudio() {
    setBusy(true);
    setProblem(null);
    try {
      const body = await api('/api/studio/reload', { method: 'POST', csrf: session.csrf });
      setCalls(body.calls || []);
      await reload();
    } catch (err) {
      setProblem(err.problem);
      setCalls(err.calls || []);
      if (err.status === 401) {
        await reload();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleExpire() {
    setBusy(true);
    setProblem(null);
    try {
      await api('/api/debug/expire', { method: 'POST', csrf: session.csrf });
      await reload();
    } catch (err) {
      setProblem(err.problem);
      setCalls(err.calls || []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className={titleClass}>
        {session.connected ? (session.studio?.name || 'Connected studio') : 'Connect a studio'}
      </h1>
      <p className={leadClass}>
        This app lists, creates, renames, and deletes galleries and sets, uploads JPEGs, moves or deletes photos, and publishes or unpublishes. It calls the public Photivo API only. On the Photivo consent screen you choose Owned galleries only or All studio galleries.
      </p>
      {oauthError ? (
        <Problem
          problem={{
            status: 400,
            code: oauthError,
            detail: oauthDetail || 'Photivo returned an error.',
          }}
        />
      ) : null}
      <Problem problem={problem} />
      {session.connected ? (
        <section className={`${cardClass} mt-6 p-5 sm:p-6`}>
          <h2 className={sectionTitleClass}>This connection</h2>
          {session.studio?.subdomain ? (
            <p className="mt-2 text-sm text-muted">{session.studio.subdomain}</p>
          ) : (
            <p className="mt-2 text-sm">The studio record has not loaded.</p>
          )}
          <h3 className="mt-5 text-xs font-semibold text-muted">Granted scopes</h3>
          {session.grantedScopes.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {session.grantedScopes.map((scope) => (
                <li key={scope} className="rounded-md border border-line bg-sheet px-2 py-0.5 font-mono text-xs">{scope}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm">Photivo did not grant any scopes.</p>
          )}
          <h3 className="mt-5 text-xs font-semibold text-muted">Gallery access</h3>
          <AccessNote access={session.galleryAccess} />
          {session.missingScopes.length ? (
            <p className="mt-4 text-sm text-danger">
              Missing
              {' '}
              {session.missingScopes.join(', ')}
              . Actions that need a missing scope stay off until you connect again.
            </p>
          ) : null}
          <h3 className="mt-5 text-xs font-semibold text-muted">Upload limits</h3>
          {uploads ? (
            <p className="mt-2 text-sm leading-6">
              {uploads.contentType}
              {'. Up to '}
              {uploads.maxUrlsPerRequest}
              {' files per request. Up to '}
              {bytesLabel(uploads.maxBytes)}
              {' each. Signed URLs last '}
              {uploads.urlTtlSeconds}
              {' seconds.'}
            </p>
          ) : (
            <p className="mt-2 text-sm">Upload limits appear after the studio loads.</p>
          )}
          <p className="mt-4 text-sm">
            {expiry == null
              ? 'Access token expiry is unknown.'
              : expiry < 1
                ? 'Access token expires in less than a minute.'
                : `Access token expires in ${expiry} min.`}
          </p>
          <p className="mt-4 text-sm leading-6 text-muted">
            Disconnect drops the tokens stored in this server process. Photivo v1 has no revoke endpoint, so the grant stays active until it expires.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
            <button type="button" className={secondaryButtonClass} onClick={handleDisconnect} disabled={busy}>
              Disconnect
            </button>
            {!session.studio ? (
              <button type="button" className={secondaryButtonClass} onClick={handleReloadStudio} disabled={busy}>
                Reload studio
              </button>
            ) : null}
            {session.debug ? (
              <button type="button" className={secondaryButtonClass} onClick={handleExpire} disabled={busy}>
                Expire access token
              </button>
            ) : null}
          </div>
        </section>
      ) : (
        <section className={`${cardClass} mt-6 p-5 sm:p-6`}>
          <h2 className={sectionTitleClass}>Scopes this demo asks for</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {session.requestedScopes.map((item) => (
              <li key={item.scope} className="py-2.5">
                <p className="font-mono text-xs font-semibold text-heading">{item.scope}</p>
                <p className="text-sm text-muted">{item.description}</p>
              </li>
            ))}
          </ul>
          <a href="/connect" className={`${primaryButtonClass} mt-5`}>Connect to Photivo</a>
        </section>
      )}
      <CallLog calls={[...(session.startupCalls || []), ...calls]} />
    </div>
  );
}

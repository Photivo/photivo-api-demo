import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { api } from '../api.js';
import { AccessNote } from '../components/AccessNote.jsx';
import { CallLog } from '../components/CallLog.jsx';
import { ConnectPrompt } from '../components/ConnectPrompt.jsx';
import { Problem } from '../components/Problem.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { formatWhen, initialFor } from '../format.js';
import { useSession } from '../session.jsx';
import { cardClass, leadClass, primaryButtonClass, secondaryButtonClass, sectionTitleClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function GalleriesPage() {
  const { status, session, reload } = useSession();
  const [galleries, setGalleries] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  usePageTitle('Galleries');
  const canWrite = session?.grantedScopes?.includes('galleries.write');

  useEffect(() => {
    if (status !== 'ready' || !session.connected) {
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);

    api('/api/galleries', { signal: controller.signal })
      .then((body) => {
        setGalleries(body.galleries || []);
        setNextCursor(body.nextCursor || null);
        setCalls(body.calls || []);
        setProblem(null);
      })
      .catch((err) => {
        if (err.name === 'AbortError') {
          return;
        }
        setProblem(err.problem);
        setCalls(err.calls || []);
        if (err.status === 401) {
          reload();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [status, session, reload]);

  async function handleLoadMore() {
    if (!nextCursor) {
      return;
    }

    setLoading(true);
    try {
      const body = await api(`/api/galleries?cursor=${encodeURIComponent(nextCursor)}`, { csrf: session.csrf });
      setGalleries((current) => current.concat(body.galleries || []));
      setNextCursor(body.nextCursor || null);
      setCalls((current) => current.concat(body.calls || []));
    } catch (err) {
      setProblem(err.problem);
      setCalls((current) => current.concat(err.calls || []));
    } finally {
      setLoading(false);
    }
  }

  if (status === 'loading') {
    return (
      <div>
        <h1 className={titleClass}>Galleries</h1>
        <p className={leadClass}>Loading your connection.</p>
      </div>
    );
  }

  if (status !== 'ready') {
    return null;
  }

  if (!session.connected) {
    return <ConnectPrompt />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={titleClass}>Galleries</h1>
          <p className={leadClass}>Galleries this connection can reach.</p>
          <AccessNote access={session.galleryAccess} />
        </div>
        {canWrite ? (
          <Link to="/galleries/new" className={primaryButtonClass}>New gallery</Link>
        ) : (
          <p className="text-sm text-danger">Creating a gallery needs galleries.write.</p>
        )}
      </div>
      <Problem problem={problem} />
      {loading && !galleries.length ? <p className="mt-6 text-sm text-muted">Loading galleries.</p> : null}
      {!loading && !problem && !galleries.length ? (
        <div className={`${cardClass} mt-6 max-w-xl p-6`}>
          <h2 className={sectionTitleClass}>No galleries yet</h2>
          <p className="mt-2 text-sm text-muted">Create one in this studio, then upload JPEGs into a set.</p>
          {canWrite ? (
            <Link to="/galleries/new" className={`${primaryButtonClass} mt-5`}>Create your first gallery</Link>
          ) : null}
        </div>
      ) : null}
      {galleries.length ? (
        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {galleries.map((gallery) => (
            <li key={gallery.galleryId}>
              <Link
                to={`/galleries/${encodeURIComponent(gallery.galleryId)}`}
                className="flex h-full items-start gap-3 rounded-card border border-line bg-card p-4 text-ink no-underline shadow-card transition hover:border-line-strong hover:shadow-raised"
              >
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-sheet text-base font-bold text-heading">
                  {initialFor(gallery.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug break-words text-heading">{gallery.name || 'Untitled gallery'}</span>
                  <span className="mt-1 block text-xs text-muted">{formatWhen(gallery.dateCreated)}</span>
                  <span className="mt-2.5 block"><StatusPill published={gallery.published} /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {nextCursor ? (
        <button type="button" className={`${secondaryButtonClass} mt-6`} onClick={handleLoadMore} disabled={loading}>
          Load more galleries
        </button>
      ) : null}
      <CallLog calls={calls} />
    </div>
  );
}

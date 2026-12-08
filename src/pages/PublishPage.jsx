import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { api } from '../api.js';
import { CallLog } from '../components/CallLog.jsx';
import { ConnectPrompt } from '../components/ConnectPrompt.jsx';
import { Problem } from '../components/Problem.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { useSession } from '../session.jsx';
import { cardClass, dangerButtonClass, leadClass, primaryButtonClass, secondaryButtonClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

const MODES = {
  publish: {
    title: 'Publish',
    targetPublished: true,
    explanation: 'Publishing makes this gallery visible at its link. You can unpublish it later.',
    warning: 'Use a test studio. This publishes a real gallery.',
    done: 'This gallery is already published.',
    submit: 'Publish gallery',
    submitting: 'Publishing…',
    buttonClass: primaryButtonClass,
  },
  unpublish: {
    title: 'Unpublish',
    targetPublished: false,
    explanation: 'Visitors with the link lose access until you publish this gallery again. Its photos and sets stay.',
    warning: 'Use a test studio. This unpublishes a real gallery.',
    done: 'This gallery is already unpublished.',
    submit: 'Unpublish gallery',
    submitting: 'Unpublishing…',
    buttonClass: dangerButtonClass,
  },
};

export function PublishPage({ mode = 'publish' }) {
  const copy = MODES[mode];
  const { galleryId } = useParams();
  const navigate = useNavigate();
  const { status, session, reload } = useSession();
  const [gallery, setGallery] = useState(null);
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  usePageTitle(copy.title);

  useEffect(() => {
    if (status !== 'ready' || !session.connected || !galleryId) {
      return undefined;
    }

    const controller = new AbortController();
    api(`/api/galleries/${encodeURIComponent(galleryId)}`, { signal: controller.signal })
      .then((body) => {
        setGallery(body.gallery);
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
  }, [status, session, galleryId, reload]);

  if (status === 'loading' || (status === 'ready' && session.connected && loading && !problem)) {
    return (
      <div>
        <h1 className={titleClass}>{copy.title}</h1>
        <p className={leadClass}>Loading this gallery.</p>
      </div>
    );
  }

  if (status !== 'ready') {
    return null;
  }

  if (!session.connected) {
    return <ConnectPrompt />;
  }

  if (!gallery) {
    return (
      <div>
        <h1 className={titleClass}>Gallery not found</h1>
        <Problem problem={problem} />
        <Link to="/galleries" className={`${secondaryButtonClass} mt-6`}>Back to galleries</Link>
        <CallLog calls={calls} />
      </div>
    );
  }

  const canPublish = session.grantedScopes.includes('galleries.write');
  const alreadyDone = gallery.published === copy.targetPublished;

  async function handleSubmit() {
    setBusy(true);
    setProblem(null);
    try {
      const body = await api(`/api/galleries/${encodeURIComponent(galleryId)}/${mode}`, {
        method: 'POST',
        csrf: session.csrf,
      });
      setCalls((current) => current.concat(body.calls || []));
      navigate(`/galleries/${encodeURIComponent(galleryId)}`);
    } catch (err) {
      setProblem(err.problem);
      setCalls((current) => current.concat(err.calls || []));
      if (err.status === 401) {
        await reload();
      }
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className={`${titleClass} break-words`}>{copy.title} {gallery.name || 'this gallery'}</h1>
      <div className="mt-2"><StatusPill published={gallery.published} /></div>
      <section className={`${cardClass} mt-5 p-5 sm:p-6`}>
        {alreadyDone ? (
          <p className="text-sm leading-6" role="status">{copy.done}</p>
        ) : (
          <>
            <p className="text-sm leading-6">{copy.explanation}</p>
            <p className="mt-3 rounded-md border border-gold-line bg-gold-soft px-3 py-2 text-sm text-ink">{copy.warning}</p>
          </>
        )}
        <Problem problem={problem} />
        <div className="mt-5 flex flex-wrap gap-2">
          {alreadyDone ? (
            <Link to={`/galleries/${encodeURIComponent(galleryId)}`} className={primaryButtonClass}>Back to the gallery</Link>
          ) : canPublish ? (
            <button type="button" className={copy.buttonClass} onClick={handleSubmit} disabled={busy}>
              {busy ? copy.submitting : copy.submit}
            </button>
          ) : (
            <p className="text-sm text-danger">This connection is missing galleries.write.</p>
          )}
          {alreadyDone ? null : (
            <Link to={`/galleries/${encodeURIComponent(galleryId)}`} className={secondaryButtonClass}>Cancel</Link>
          )}
        </div>
      </section>
      <CallLog calls={calls} />
    </div>
  );
}

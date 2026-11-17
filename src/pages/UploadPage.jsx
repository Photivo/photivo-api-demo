import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { api } from '../api.js';
import { CallLog } from '../components/CallLog.jsx';
import { ConnectPrompt } from '../components/ConnectPrompt.jsx';
import { Problem } from '../components/Problem.jsx';
import { bytesLabel } from '../format.js';
import { useSession } from '../session.jsx';
import { cardClass, fieldClass, labelClass, leadClass, linkClass, primaryButtonClass, secondaryButtonClass, sectionTitleClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function UploadPage() {
  const { galleryId } = useParams();
  const [params] = useSearchParams();
  const { status, session, reload } = useSession();
  const [sets, setSets] = useState([]);
  const [setId, setSetId] = useState(params.get('set') || '');
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [steps, setSteps] = useState(null);
  const [resultSetId, setResultSetId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  usePageTitle('Upload photos');

  useEffect(() => {
    if (status !== 'ready' || !session.connected || !galleryId) {
      return undefined;
    }

    const controller = new AbortController();
    api(`/api/galleries/${encodeURIComponent(galleryId)}/sets`, { signal: controller.signal })
      .then((body) => {
        setSets(body.sets || []);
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

  if (status === 'loading') {
    return (
      <div>
        <h1 className={titleClass}>Upload photos</h1>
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

  const canUpload = session.grantedScopes.includes('media.write');
  const uploads = session.studio?.uploads;
  const limitLabel = uploads ? bytesLabel(uploads.maxBytes) : '50 MB';

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!setId) {
      data.delete('setId');
    }
    setBusy(true);
    setProblem(null);
    setSteps(null);

    try {
      const body = await api(`/api/galleries/${encodeURIComponent(galleryId)}/upload`, {
        method: 'POST',
        csrf: session.csrf,
        body: data,
      });
      setSteps(body.steps || []);
      setResultSetId(body.setId || setId);
      setCalls((current) => current.concat(body.calls || []));
      if (!body.ok) {
        setProblem({
          status: 200,
          code: 'upload_incomplete',
          detail: 'The upload did not finish every step. The list below shows where it stopped.',
        });
      }
      form.reset();
    } catch (err) {
      setProblem(err.problem);
      setSteps(err.steps);
      setCalls((current) => current.concat(err.calls || []));
      if (err.status === 401) {
        await reload();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className={titleClass}>Upload photos</h1>
      <p className={leadClass}>
        JPEG only, up to 10 files, each up to
        {' '}
        {limitLabel}
        . This server signs a URL, sends the file, records it, and finalizes the batch.
      </p>
      <Problem problem={problem} />
      {loading ? <p className="mt-6 text-sm text-muted">Loading sets.</p> : null}
      {!loading && !sets.length ? (
        <div className={`${cardClass} mt-6 p-6`}>
          <h2 className={sectionTitleClass}>This gallery has no sets yet</h2>
          <p className="mt-1 text-sm text-muted">Add one before you upload.</p>
          <Link to={`/galleries/${encodeURIComponent(galleryId)}#add-set`} className={`${primaryButtonClass} mt-4`}>
            Add a set
          </Link>
        </div>
      ) : null}
      {!loading && sets.length ? (
        <form className={`${cardClass} mt-6 space-y-4 p-5 sm:p-6`} onSubmit={handleSubmit}>
          <div>
            <label htmlFor="set" className={labelClass}>Set</label>
            <select
              id="set"
              name="setId"
              className={fieldClass}
              value={setId}
              onChange={(event) => setSetId(event.target.value)}
              disabled={!canUpload || busy}
            >
              <option value="">Default set</option>
              {sets.map((set) => (
                <option key={set.setId} value={set.setId}>{set.name || 'Untitled set'}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="photos" className={labelClass}>JPEG files</label>
            <input
              id="photos"
              name="photos"
              className="mt-1.5 block w-full text-sm text-muted"
              type="file"
              accept=".jpg,.jpeg,image/jpeg"
              multiple
              required
              disabled={!canUpload || busy}
            />
          </div>
          {!canUpload ? <p className="text-sm text-danger">This connection is missing media.write.</p> : null}
          <button type="submit" className={primaryButtonClass} disabled={!canUpload || busy} aria-busy={busy}>
            {busy ? 'Uploading' : 'Upload photos'}
          </button>
        </form>
      ) : null}
      {steps?.length ? (
        <ol className={`${cardClass} mt-6 divide-y divide-line`}>
          {steps.map((step) => (
            <li key={step.id} className="px-4 py-3">
              <p className="text-sm font-semibold">
                {step.label}
                {' · '}
                <span className={step.status === 'complete' ? 'text-ok' : step.status === 'skipped' ? 'text-muted' : 'text-danger'}>
                  {step.status}
                </span>
              </p>
              {step.detail ? <p className="mt-0.5 text-sm text-muted">{step.detail}</p> : null}
              {step.files?.length ? (
                <ul className="mt-1.5 space-y-0.5 font-mono text-xs">
                  {step.files.map((file) => (
                    <li key={`${step.id}:${file.name}:${file.detail}`}>
                      {file.name}
                      {': '}
                      {file.detail}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {resultSetId ? (
        <Link
          to={`/galleries/${encodeURIComponent(galleryId)}?set=${encodeURIComponent(resultSetId)}`}
          className={`${secondaryButtonClass} mt-6`}
        >
          View photos in this set
        </Link>
      ) : null}
      <p className="mt-6 text-sm">
        <Link to={`/galleries/${encodeURIComponent(galleryId)}`} className={linkClass}>Back to the gallery</Link>
      </p>
      <CallLog calls={calls} />
    </div>
  );
}

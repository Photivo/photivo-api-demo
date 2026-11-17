import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { api } from '../api.js';
import { CallLog } from '../components/CallLog.jsx';
import { ConnectPrompt } from '../components/ConnectPrompt.jsx';
import { Problem } from '../components/Problem.jsx';
import { useSession } from '../session.jsx';
import { cardClass, fieldClass, labelClass, leadClass, linkClass, primaryButtonClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function NewGalleryPage() {
  const { status, session, reload } = useSession();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [firstSetName, setFirstSetName] = useState('');
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [busy, setBusy] = useState(false);
  const [galleryTypeId, setGalleryTypeId] = useState('');
  const [galleryTypes, setGalleryTypes] = useState([]);
  const [typesStatus, setTypesStatus] = useState('loading');
  usePageTitle('Create a gallery');
  const canReadTypes = Boolean(session?.grantedScopes?.includes('galleries.read'));

  useEffect(() => {
    if (status !== 'ready' || !session.connected || !canReadTypes) {
      return undefined;
    }

    const controller = new AbortController();
    setTypesStatus('loading');

    api('/api/gallery-types', { signal: controller.signal })
      .then((body) => {
        setGalleryTypes(body.galleryTypes || []);
        setCalls((current) => current.concat(body.calls || []));
        setTypesStatus('ready');
      })
      .catch((err) => {
        if (err.name === 'AbortError') {
          return;
        }
        setCalls((current) => current.concat(err.calls || []));
        setTypesStatus('error');
        if (err.status === 401) {
          reload();
        }
      });

    return () => controller.abort();
  }, [status, session, canReadTypes, reload]);

  if (status === 'loading') {
    return (
      <div>
        <h1 className={titleClass}>Create a gallery</h1>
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

  const canWrite = session.grantedScopes.includes('galleries.write');

  async function handleSubmit(event) {
    event.preventDefault();
    setProblem(null);
    setBusy(true);

    try {
      const body = await api('/api/galleries', {
        method: 'POST',
        csrf: session.csrf,
        body: {
          name,
          eventDate,
          eventLocation,
          setName: firstSetName,
          galleryTypeId,
        },
      });
      setCalls((current) => current.concat(body.calls || []));
      navigate(`/galleries/${encodeURIComponent(body.gallery.galleryId)}`);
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
      <h1 className={titleClass}>Create a gallery</h1>
      <p className={leadClass}>
        The gallery stays unpublished until you publish it. Leave the set name blank and Photivo names the first set Photos.
      </p>
      {!canWrite ? <p className="mt-4 text-sm text-danger">This connection is missing galleries.write.</p> : null}
      <Problem problem={problem} />
      <form className={`${cardClass} mt-6 space-y-4 p-5 sm:p-6`} onSubmit={handleSubmit}>
        <div>
          <label htmlFor="gallery-name" className={labelClass}>Name</label>
          <input
            id="gallery-name"
            className={fieldClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={200}
            disabled={!canWrite || busy}
          />
        </div>
        <div>
          <label htmlFor="gallery-type" className={labelClass}>Gallery type</label>
          <select
            id="gallery-type"
            className={fieldClass}
            value={galleryTypeId}
            onChange={(event) => setGalleryTypeId(event.target.value)}
            disabled={!canWrite || busy || typesStatus !== 'ready'}
            aria-describedby="gallery-type-hint"
          >
            <option value="">{typesStatus === 'loading' && canReadTypes ? 'Loading types' : 'No type'}</option>
            {groupTypes(galleryTypes).map((group) => (
              <optgroup key={group.name} label={group.name}>
                {group.types.map((type) => (
                  <option key={type.galleryTypeId} value={type.galleryTypeId}>{type.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <p id="gallery-type-hint" className="mt-1.5 text-xs text-muted">
            {!canReadTypes
              ? 'Listing types needs galleries.read. The gallery is created without a type.'
              : typesStatus === 'error'
                ? 'Could not load gallery types. The gallery is created without a type.'
                : 'Optional. Types come from GET /gallery-types.'}
          </p>
        </div>
        <div>
          <label htmlFor="event-date" className={labelClass}>Event date</label>
          <input
            id="event-date"
            className={fieldClass}
            type="date"
            value={eventDate}
            onChange={(event) => setEventDate(event.target.value)}
            disabled={!canWrite || busy}
          />
        </div>
        <div>
          <label htmlFor="event-location" className={labelClass}>Location</label>
          <input
            id="event-location"
            className={fieldClass}
            value={eventLocation}
            onChange={(event) => setEventLocation(event.target.value)}
            disabled={!canWrite || busy}
          />
        </div>
        <div>
          <label htmlFor="set-name" className={labelClass}>First set name</label>
          <input
            id="set-name"
            className={fieldClass}
            value={firstSetName}
            onChange={(event) => setFirstSetName(event.target.value)}
            maxLength={35}
            placeholder="Photos"
            disabled={!canWrite || busy}
          />
        </div>
        <button type="submit" className={primaryButtonClass} disabled={!canWrite || busy}>
          {busy ? 'Creating gallery' : 'Create gallery'}
        </button>
      </form>
      <p className="mt-6 text-sm">
        <Link to="/galleries" className={linkClass}>Back to galleries</Link>
      </p>
      <CallLog calls={calls} />
    </div>
  );
}

function groupTypes(types) {
  const groups = [];
  const byName = new Map();

  for (const type of types) {
    let group = byName.get(type.groupName);
    if (!group) {
      group = { name: type.groupName, types: [] };
      byName.set(type.groupName, group);
      groups.push(group);
    }
    group.types.push(type);
  }

  return groups;
}

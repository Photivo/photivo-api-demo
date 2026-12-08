import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';

import { api } from '../api.js';
import { AccessNote } from '../components/AccessNote.jsx';
import { CallLog } from '../components/CallLog.jsx';
import { ConnectPrompt } from '../components/ConnectPrompt.jsx';
import { PhotoGrid } from '../components/PhotoGrid.jsx';
import { Problem } from '../components/Problem.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { formatWhen, httpUrl } from '../format.js';
import { useSession } from '../session.jsx';
import { dangerButtonClass, fieldClass, labelClass, leadClass, linkClass, primaryButtonClass, secondaryButtonClass, sectionTitleClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function GalleryPage() {
  const { galleryId } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedSet = params.get('set') || '';
  const { status, session, reload } = useSession();
  const [view, setView] = useState(null);
  const [problem, setProblem] = useState(null);
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [setName, setSetName] = useState('');
  const [setError, setSetError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pollNote, setPollNote] = useState('');
  const [paged, setPaged] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [renamingGallery, setRenamingGallery] = useState(false);
  const [galleryName, setGalleryName] = useState('');
  const [renamingSet, setRenamingSet] = useState(false);
  const [renameSetName, setRenameSetName] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [moveTo, setMoveTo] = useState('');
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState('');
  const setInputRef = useRef(null);
  usePageTitle(view?.gallery?.name || 'Gallery');

  useEffect(() => {
    if (status !== 'ready' || !session.connected || !galleryId) {
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setPaged(false);
    setPollNote('');
    const query = new URLSearchParams();

    if (requestedSet) {
      query.set('set', requestedSet);
    }

    api(`/api/galleries/${encodeURIComponent(galleryId)}/view?${query}`, { signal: controller.signal })
      .then((body) => {
        setView(body);
        setCalls(body.calls || []);
        setProblem(null);
      })
      .catch((err) => {
        if (err.name === 'AbortError') {
          return;
        }
        setView(null);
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
  }, [status, session, galleryId, requestedSet, reload, refresh]);

  useEffect(() => {
    if (window.location.hash === '#add-set') {
      setInputRef.current?.focus();
    }
  }, [view]);

  const mediaItems = view?.media?.media || [];
  const needsPoll = Boolean(mediaItems.some((item) => !item.mediaReady) && !paged);
  const activeSetId = requestedSet || view?.media?.setId || '';

  useEffect(() => {
    if (!needsPoll || !galleryId) {
      return undefined;
    }

    let stopped = false;
    let timer;
    const started = Date.now();
    let delay = 2000;

    async function tick() {
      if (Date.now() - started > 180000) {
        setPollNote('Still processing. Refresh later.');
        return;
      }

      if (Date.now() - started > 30000) {
        delay = 5000;
      }

      try {
        const query = new URLSearchParams();
        if (activeSetId) {
          query.set('set', activeSetId);
        }
        const body = await api(`/api/galleries/${encodeURIComponent(galleryId)}/media?${query}`);

        if (stopped) {
          return;
        }

        setView((current) => (current ? { ...current, media: body } : current));
        setCalls((current) => current.concat(body.calls || []));

        if ((body.media || []).every((item) => item.mediaReady)) {
          return;
        }
      } catch (err) {
        if (stopped || err.name === 'AbortError') {
          return;
        }
        setPollNote('Polling stopped because the media list failed.');
        return;
      }

      timer = setTimeout(tick, delay);
    }

    timer = setTimeout(tick, delay);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [needsPoll, galleryId, activeSetId]);

  async function handleAddSet(event) {
    event.preventDefault();
    setSetError(null);
    setBusy(true);

    try {
      const body = await api(`/api/galleries/${encodeURIComponent(galleryId)}/sets`, {
        method: 'POST',
        csrf: session.csrf,
        body: { name: setName },
      });
      setCalls((current) => current.concat(body.calls || []));
      setSetName('');
      setBusy(false);
      navigate(`/galleries/${encodeURIComponent(galleryId)}?set=${encodeURIComponent(body.set.setId)}`);
    } catch (err) {
      setSetError(err.problem);
      setCalls((current) => current.concat(err.calls || []));
      if (err.status === 401) {
        await reload();
      }
      setBusy(false);
    }
  }

  async function runAction(path, options, onDone) {
    setActionError(null);
    setNotice('');
    setBusy(true);

    try {
      const body = await api(path, { ...options, csrf: session.csrf });
      setCalls((current) => current.concat(body.calls || []));
      onDone(body);
    } catch (err) {
      setActionError(err.problem);
      setCalls((current) => current.concat(err.calls || []));
      if (err.status === 401) {
        await reload();
      }
    } finally {
      setBusy(false);
    }
  }

  const galleryPath = `/api/galleries/${encodeURIComponent(galleryId)}`;

  function handleRenameGallery(event) {
    event.preventDefault();
    runAction(galleryPath, { method: 'PATCH', body: { name: galleryName } }, () => {
      setRenamingGallery(false);
      setRefresh((n) => n + 1);
    });
  }

  function handleDeleteGallery(name) {
    if (!window.confirm(`Delete "${name || 'this gallery'}" and all of its sets and photos? This cannot be undone from this app.`)) {
      return;
    }

    runAction(galleryPath, { method: 'DELETE' }, () => navigate('/galleries'));
  }

  function handleRenameSet(event) {
    event.preventDefault();
    runAction(`${galleryPath}/sets/${encodeURIComponent(activeSetId)}`, { method: 'PATCH', body: { name: renameSetName } }, () => {
      setRenamingSet(false);
      setRefresh((n) => n + 1);
    });
  }

  function handleDeleteSet(name) {
    if (!window.confirm(`Delete the set "${name || 'Untitled set'}" and its photos?`)) {
      return;
    }

    runAction(`${galleryPath}/sets/${encodeURIComponent(activeSetId)}`, { method: 'DELETE' }, () => {
      setRenamingSet(false);
      setSelecting(false);
      setSelected(new Set());
      navigate(`/galleries/${encodeURIComponent(galleryId)}`);
      setRefresh((n) => n + 1);
    });
  }

  function toggleSelected(mediaId) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(mediaId)) {
        next.delete(mediaId);
      } else {
        next.add(mediaId);
      }
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
    setMoveTo('');
  }

  function handleMoveSelected() {
    const count = selected.size;
    runAction(
      `${galleryPath}/media/move`,
      { method: 'POST', body: { mediaIds: [...selected], fromSetId: activeSetId, toSetId: moveTo } },
      () => {
        stopSelecting();
        setNotice(`Moved ${count} ${count === 1 ? 'photo' : 'photos'}.`);
        setRefresh((n) => n + 1);
      },
    );
  }

  function handleDeleteSelected() {
    const count = selected.size;

    if (!window.confirm(`Delete ${count} ${count === 1 ? 'photo' : 'photos'}?`)) {
      return;
    }

    runAction(`${galleryPath}/media`, { method: 'DELETE', body: { mediaIds: [...selected] } }, () => {
      stopSelecting();
      setNotice(`Deleted ${count} ${count === 1 ? 'photo' : 'photos'}.`);
      setRefresh((n) => n + 1);
    });
  }

  async function handleLoadMore() {
    if (!view?.media?.nextCursor) {
      return;
    }

    try {
      const query = new URLSearchParams({ cursor: view.media.nextCursor });
      if (activeSetId) {
        query.set('set', activeSetId);
      }
      const body = await api(`/api/galleries/${encodeURIComponent(galleryId)}/media?${query}`);
      setPaged(true);
      setView((current) => ({
        ...current,
        media: {
          ...body,
          media: (current.media?.media || []).concat(body.media || []),
        },
      }));
      setCalls((current) => current.concat(body.calls || []));
    } catch (err) {
      setProblem(err.problem);
      setCalls((current) => current.concat(err.calls || []));
    }
  }

  if (status === 'loading' || (status === 'ready' && session.connected && loading && !view && !problem)) {
    return (
      <div>
        <h1 className={titleClass}>Gallery</h1>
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

  if (problem?.status === 404 || (!view && problem)) {
    return (
      <div>
        <h1 className={titleClass}>Gallery not found</h1>
        <Problem problem={problem} />
        <Link to="/galleries" className={`${secondaryButtonClass} mt-6`}>Back to galleries</Link>
        <CallLog calls={calls} />
      </div>
    );
  }

  if (!view) {
    return (
      <div>
        <h1 className={titleClass}>Gallery</h1>
        <p className={leadClass}>Loading this gallery.</p>
      </div>
    );
  }

  const { gallery, sets, media, mediaProblem } = view;
  const noSet = mediaProblem?.code === 'no_set';
  const missingSet = Boolean(requestedSet) && mediaProblem?.status === 404;
  const canWriteSets = session.grantedScopes.includes('sets.write');
  const canUpload = session.grantedScopes.includes('media.write');
  const canPublish = session.grantedScopes.includes('galleries.write');
  const canRenameGallery = canPublish;
  const canDeleteGallery = session.grantedScopes.includes('galleries.delete');
  const canDeleteSet = session.grantedScopes.includes('sets.delete');
  const canMove = canUpload;
  const canDeleteMedia = session.grantedScopes.includes('media.delete');
  const activeSet = (sets || []).find((set) => set.setId === activeSetId);
  const otherSets = (sets || []).filter((set) => set.setId !== activeSetId);
  const publicUrl = httpUrl(gallery.url);
  const uploadTo = `/galleries/${encodeURIComponent(galleryId)}/upload${activeSetId ? `?set=${encodeURIComponent(activeSetId)}` : ''}`;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`${titleClass} break-words`}>{gallery.name || 'Untitled gallery'}</h1>
          <p className="mt-2 text-sm text-muted">
            {formatWhen(gallery.dateCreated)}
            {gallery.eventDate ? ` · Event ${formatWhen(gallery.eventDate)}` : ''}
            {gallery.eventLocation ? ` · ${gallery.eventLocation}` : ''}
          </p>
          <p className="mt-1 text-sm text-muted">
            {gallery.mediaCount}
            {' photos · '}
            {gallery.setCount}
            {' sets'}
          </p>
          <AccessNote access={session.galleryAccess} />
        </div>
        <StatusPill published={gallery.published} />
      </div>
      <div className="mt-4 max-w-2xl">
        {gallery.published ? (
          publicUrl ? (
            <a href={publicUrl} target="_blank" rel="noreferrer" className={`${linkClass} break-all`}>Open gallery</a>
          ) : (
            <p className="break-all text-sm">{gallery.url}</p>
          )
        ) : (
          <>
            <p className="text-sm">Not public yet. The link works for visitors after you publish.</p>
            {gallery.url ? <p className="mt-1 break-all text-sm text-muted">{gallery.url}</p> : null}
          </>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {noSet ? (
          <a href="#add-set" className={secondaryButtonClass}>Add a set before uploading</a>
        ) : canUpload ? (
          <Link to={uploadTo} className={primaryButtonClass}>Upload photos</Link>
        ) : (
          <p className="text-sm text-danger">Uploading needs media.write.</p>
        )}
        {canPublish ? (
          <Link to={`/galleries/${encodeURIComponent(galleryId)}/${gallery.published ? 'unpublish' : 'publish'}`} className={secondaryButtonClass}>
            {gallery.published ? 'Unpublish gallery' : 'Publish gallery'}
          </Link>
        ) : (
          <p className="text-sm text-danger">Publishing and unpublishing need galleries.write.</p>
        )}
        {canRenameGallery ? (
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => {
              setGalleryName(gallery.name || '');
              setRenamingGallery((open) => !open);
            }}
            disabled={busy}
          >
            Rename gallery
          </button>
        ) : null}
        {canDeleteGallery ? (
          <button type="button" className={dangerButtonClass} onClick={() => handleDeleteGallery(gallery.name)} disabled={busy}>
            Delete gallery
          </button>
        ) : (
          <p className="text-sm text-danger">Deleting a gallery needs galleries.delete.</p>
        )}
      </div>
      {renamingGallery ? (
        <form className="mt-4 flex max-w-md flex-wrap items-end gap-2" onSubmit={handleRenameGallery}>
          <div className="min-w-0 flex-1">
            <label htmlFor="rename-gallery" className={labelClass}>Gallery name</label>
            <input
              id="rename-gallery"
              className={fieldClass}
              value={galleryName}
              onChange={(event) => setGalleryName(event.target.value)}
              maxLength={200}
              required
              disabled={busy}
            />
          </div>
          <button type="submit" className={`${primaryButtonClass} h-10!`} disabled={busy}>Save name</button>
        </form>
      ) : null}
      {notice ? <p className="mt-4 text-sm" role="status">{notice}</p> : null}
      <Problem problem={actionError} />
      <div className="mt-8 flex flex-wrap items-center gap-1.5 border-t border-line pt-6">
        {(sets || []).map((set) => {
          const selected = set.setId === activeSetId;
          return (
            <Link
              key={set.setId}
              to={`/galleries/${encodeURIComponent(galleryId)}?set=${encodeURIComponent(set.setId)}`}
              className={`inline-flex h-8 items-center rounded-md border px-3 text-sm no-underline transition-colors ${selected ? 'border-gold-line bg-gold-soft font-semibold text-heading' : 'border-line bg-card text-muted hover:border-line-strong hover:text-ink'}`}
              aria-current={selected ? 'true' : undefined}
            >
              {set.name || 'Untitled set'}
            </Link>
          );
        })}
      </div>
      {activeSet ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {canWriteSets ? (
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => {
                setRenameSetName(activeSet.name || '');
                setRenamingSet((open) => !open);
              }}
              disabled={busy}
            >
              Rename set
            </button>
          ) : null}
          {canDeleteSet ? (
            <button type="button" className={dangerButtonClass} onClick={() => handleDeleteSet(activeSet.name)} disabled={busy}>
              Delete set
            </button>
          ) : (
            <p className="text-sm text-danger">Deleting a set needs sets.delete.</p>
          )}
        </div>
      ) : null}
      {renamingSet && activeSet ? (
        <form className="mt-3 flex max-w-md flex-wrap items-end gap-2" onSubmit={handleRenameSet}>
          <div className="min-w-0 flex-1">
            <label htmlFor="rename-set" className={labelClass}>Set name</label>
            <input
              id="rename-set"
              className={fieldClass}
              value={renameSetName}
              onChange={(event) => setRenameSetName(event.target.value)}
              maxLength={35}
              required
              disabled={busy}
            />
          </div>
          <button type="submit" className={`${primaryButtonClass} h-10!`} disabled={busy}>Save name</button>
        </form>
      ) : null}
      <form className="mt-4 flex max-w-md flex-wrap items-end gap-2" onSubmit={handleAddSet}>
        <div className="min-w-0 flex-1">
          <label htmlFor="add-set" className={labelClass}>New set name</label>
          <input
            id="add-set"
            ref={setInputRef}
            className={fieldClass}
            value={setName}
            onChange={(event) => setSetName(event.target.value)}
            maxLength={35}
            required
            disabled={!canWriteSets || busy}
          />
        </div>
        <button type="submit" className={`${secondaryButtonClass} h-10!`} disabled={!canWriteSets || busy}>
          {busy ? 'Adding set' : 'Add set'}
        </button>
      </form>
      {!canWriteSets ? <p className="mt-2 text-sm text-danger">Adding a set needs sets.write.</p> : null}
      <Problem problem={setError} />
      {missingSet ? (
        <div className="mt-6">
          <h2 className={sectionTitleClass}>Set not found</h2>
          <Link to={`/galleries/${encodeURIComponent(galleryId)}`} className={`${secondaryButtonClass} mt-4`}>Show the default set</Link>
          <Problem problem={mediaProblem} />
        </div>
      ) : null}
      {noSet ? (
        <div className="mt-6 max-w-xl">
          <h2 className={sectionTitleClass}>This gallery has no sets yet</h2>
          <p className="mt-1 text-sm text-muted">Add one to upload. The name can be at most 35 characters.</p>
          <Problem problem={mediaProblem} />
        </div>
      ) : null}
      {!noSet && !missingSet && !mediaItems.length ? (
        <div className="mt-6 max-w-xl">
          <h2 className={sectionTitleClass}>No photos in this set yet</h2>
          {canUpload ? <Link to={uploadTo} className={`${primaryButtonClass} mt-4`}>Upload photos</Link> : null}
        </div>
      ) : null}
      {!noSet && !missingSet && mediaItems.length ? (
        <div className="mt-6">
          {canMove || canDeleteMedia ? (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
                disabled={busy}
              >
                {selecting ? 'Cancel selection' : 'Select photos'}
              </button>
              {selecting ? (
                <>
                  <span className="text-sm text-muted" role="status">{selected.size} selected</span>
                  {canMove ? (
                    <>
                      <label htmlFor="move-to" className="sr-only">Move to set</label>
                      <select
                        id="move-to"
                        className="h-9 rounded-md border border-line-strong bg-card px-2 text-sm text-ink"
                        value={moveTo}
                        onChange={(event) => setMoveTo(event.target.value)}
                        disabled={busy || !otherSets.length}
                      >
                        <option value="">Move to set</option>
                        {otherSets.map((set) => (
                          <option key={set.setId} value={set.setId}>{set.name || 'Untitled set'}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className={primaryButtonClass}
                        onClick={handleMoveSelected}
                        disabled={busy || !selected.size || !moveTo}
                      >
                        Move
                      </button>
                    </>
                  ) : null}
                  {canDeleteMedia ? (
                    <button type="button" className={dangerButtonClass} onClick={handleDeleteSelected} disabled={busy || !selected.size}>
                      Delete selected
                    </button>
                  ) : (
                    <p className="text-sm text-danger">Deleting photos needs media.delete.</p>
                  )}
                </>
              ) : null}
            </div>
          ) : null}
          <PhotoGrid media={mediaItems} selectable={selecting} selected={selected} onToggle={toggleSelected} />
          {pollNote ? <p className="mt-4 text-sm" role="status">{pollNote}</p> : null}
          {paged && mediaItems.some((item) => !item.mediaReady) ? (
            <p className="mt-4 text-sm">Refresh the page to keep watching photos that are still processing.</p>
          ) : null}
          {view.media?.nextCursor ? (
            <button type="button" className={`${secondaryButtonClass} mt-4`} onClick={handleLoadMore}>
              Load more photos
            </button>
          ) : null}
        </div>
      ) : null}
      <CallLog calls={calls} />
    </div>
  );
}

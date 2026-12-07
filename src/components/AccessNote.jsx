// Shows which galleries this connection can reach. Photivo only adds
// galleries.all when the studio user picks "All studio galleries" at consent.
export function AccessNote({ access }) {
  if (!access) {
    return null;
  }

  const all = access === 'all';

  return (
    <p className="mt-3 inline-flex items-center gap-2 rounded-md border border-line bg-sheet px-2.5 py-1 text-xs text-ink" data-access={access}>
      <span className="font-semibold text-heading">{all ? 'All studio galleries' : 'Demo-created galleries only'}</span>
      <span className="text-muted">
        {all
          ? 'The studio granted galleries.all.'
          : 'Reconnect and choose "All studio galleries" on Photivo to see the rest.'}
      </span>
    </p>
  );
}

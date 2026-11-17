export function StatusPill({ published }) {
  if (published) {
    return (
      <span className="inline-flex items-center rounded-full border border-gold-line bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold-ink">
        Published
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-line bg-sheet px-2 py-0.5 text-xs font-semibold text-muted">
      Not published
    </span>
  );
}

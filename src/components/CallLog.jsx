export function CallLog({ calls }) {
  if (!calls?.length) {
    return null;
  }

  return (
    <section className="mt-12 rounded-card border border-line bg-card" aria-labelledby="call-log-title">
      <h2 id="call-log-title" className="border-b border-line px-4 py-2.5 text-xs font-semibold text-muted">
        API calls on this page
      </h2>
      <ol className="divide-y divide-line font-mono text-xs text-ink">
        {calls.map((call, index) => {
          const ok = call.status >= 200 && call.status < 300;
          return (
            <li key={`${call.method}:${call.path}:${index}`} className="flex items-baseline gap-3 px-4 py-2">
              <span className="w-12 shrink-0 font-semibold">{call.method}</span>
              <span className="min-w-0 flex-1 break-all">{call.path}</span>
              <span className={`shrink-0 font-semibold ${ok ? 'text-ok' : 'text-danger'}`}>{call.status || 'failed'}</span>
              <span className="w-14 shrink-0 text-right text-muted">
                {call.ms}
                {' ms'}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

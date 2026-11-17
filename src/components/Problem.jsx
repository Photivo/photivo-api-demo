export function Problem({ problem }) {
  if (!problem) {
    return null;
  }

  const code = problem.code || problem.error || 'error';

  return (
    <section role="alert" className="mt-5 rounded-md border border-danger-line bg-danger-soft px-4 py-3 text-ink">
      <h2 className="text-sm font-bold text-danger">
        {problem.status || 'Error'}
        {' · '}
        {code}
      </h2>
      <p className="mt-1 text-sm">{problem.detail || problem.error_description || 'Request failed.'}</p>
      {problem.method && problem.path ? (
        <p className="mt-1 font-mono text-xs text-muted">
          {problem.method}
          {' '}
          {problem.path}
        </p>
      ) : null}
      {problem.body ? (
        <details className="mt-2">
          <summary className="text-xs font-semibold">Response body</summary>
          <pre className="mt-2 max-w-full overflow-x-auto font-mono text-xs">{JSON.stringify(problem.body, null, 2)}</pre>
        </details>
      ) : null}
    </section>
  );
}

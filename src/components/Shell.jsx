import { Link, NavLink } from 'react-router';

import { useSession } from '../session.jsx';
import { titleClass } from '../styles.js';

const NAV = [
  { to: '/galleries', label: 'Galleries', end: true },
  { to: '/galleries/new', label: 'New gallery', end: false },
  { to: '/', label: 'Connection', end: true },
];

function navClass(isActive) {
  return `inline-flex h-14 items-center border-b-2 px-3 text-sm no-underline transition-colors ${isActive ? 'border-gold font-semibold text-heading' : 'border-transparent text-muted hover:text-ink'}`;
}

const docLinkClass = 'inline-flex h-14 items-center gap-1 px-2 text-sm text-muted no-underline transition-colors hover:text-ink';

function ExternalLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={docLinkClass}>
      {children}
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 2.5h4v4" />
        <path d="M13.5 2.5 7 9" />
        <path d="M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
      </svg>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function bottomNavClass(isActive) {
  return `inline-flex min-h-12 flex-1 items-center justify-center border-t-2 text-xs no-underline ${isActive ? 'border-gold font-semibold text-heading' : 'border-transparent text-muted'}`;
}

export function Shell({ children }) {
  const { status, session, error, reload } = useSession();

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" className="flex items-baseline gap-2 text-ink no-underline">
            <span className="text-base font-bold tracking-tight text-heading">Photivo</span>
            <span className="text-sm text-muted">API Demo</span>
          </Link>
          <div className="flex items-center">
            <nav className="hidden items-center sm:flex" aria-label="Pages">
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => navClass(isActive)}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
            {session?.docsUrl || session?.openApiUrl ? (
              <>
                <span aria-hidden="true" className="mx-3 hidden h-5 w-px bg-line-strong sm:block" />
                <nav className="flex items-center" aria-label="API reference">
                  {session.docsUrl ? <ExternalLink href={session.docsUrl}>API docs</ExternalLink> : null}
                  {session.openApiUrl ? <ExternalLink href={session.openApiUrl}>OpenAPI spec</ExternalLink> : null}
                </nav>
              </>
            ) : null}
          </div>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-24 pt-8 sm:pb-16 sm:pt-10">
        {session?.notice ? (
          <p role="status" className="mb-6 rounded-md border border-gold-line bg-gold-soft px-4 py-3 text-sm text-ink">{session.notice}</p>
        ) : null}
        {status === 'error' ? (
          <div role="alert" className="mb-6">
            <h1 className={titleClass}>Connection unavailable</h1>
            <p className="mt-1.5 text-sm">{error?.problem?.detail || 'Could not load the connection.'}</p>
            <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-gold-ink underline underline-offset-4" onClick={() => reload()}>Try again</button>
          </div>
        ) : null}
        {children}
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-24 text-xs text-muted sm:pb-8">
        <p>The client secret and the tokens stay on this server.</p>
      </footer>
      <nav
        className="fixed inset-x-0 bottom-0 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:hidden"
        aria-label="Pages"
      >
        <div className="mx-auto flex max-w-6xl items-stretch">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => bottomNavClass(isActive)}>
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

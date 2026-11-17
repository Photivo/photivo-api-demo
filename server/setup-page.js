import path from 'node:path';

import express from 'express';

export const SUPPORT_EMAIL = 'support@photivo.com';

const ENV_FIELDS = [
  {
    name: 'PHOTIVO_API_BASE_URL',
    text: 'Base URL of the Photivo REST API, including /api/v1, with no trailing slash. The default is https://app.photivo.com/api/v1.',
  },
  {
    name: 'PHOTIVO_CLIENT_ID',
    key: 'missingClientId',
    text: 'Client id from the invite page. It is public. Required.',
  },
  {
    name: 'PHOTIVO_CLIENT_SECRET',
    key: 'missingClientSecret',
    text: 'Client secret from the invite page. It is shown once and stays on this server. Required. Do not commit it.',
  },
  {
    name: 'PHOTIVO_REDIRECT_URI',
    text: 'Must match a redirect URI you entered on the invite, byte for byte: scheme, host, port, and path. No fragment and no trailing slash. Photivo accepts http only for localhost and 127.0.0.1. The example value is http://localhost:5178/oauth/callback.',
  },
  {
    name: 'SESSION_SECRET',
    text: 'A random string that signs the session cookie. Required. Generate one with:',
    command: 'node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64url\'))"',
  },
  {
    name: 'PORT',
    text: 'Port this demo listens on. It must match the port in PHOTIVO_REDIRECT_URI. The default is 5178.',
  },
];

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function setupStatus(config) {
  if (!config.envFileExists) {
    return 'This folder has no .env file, so the client id and client secret are missing.';
  }

  if (config.missingClientId && config.missingClientSecret) {
    return 'PHOTIVO_CLIENT_ID and PHOTIVO_CLIENT_SECRET are empty in .env.';
  }

  if (config.missingClientId) {
    return 'PHOTIVO_CLIENT_ID is empty in .env.';
  }

  return 'PHOTIVO_CLIENT_SECRET is empty in .env.';
}

function fieldItem(field, config) {
  const missing = field.key && config[field.key]
    ? ' <span class="missing">This value is empty.</span>'
    : '';
  const command = field.command
    ? `<pre><code>${escapeHtml(field.command)}</code></pre>`
    : '';

  return `<div class="field"><dt><code>${field.name}</code></dt><dd>${escapeHtml(field.text)}${missing}${command}</dd></div>`;
}

export function renderSetupPage(config) {
  const envPath = path.join(config.root, '.env');
  const fields = ENV_FIELDS.map((field) => fieldItem(field, config)).join('');
  const copyBlock = config.envFileExists
    ? ''
    : `<p>If it is not there yet, copy the example from this folder:</p>
    <pre><code>cp .env_example .env</code></pre>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Add your API keys · Photivo API Demo</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Mulish:wght@400;600;700&amp;display=swap" rel="stylesheet" />
  <style>
    :root {
      color-scheme: light;
      --canvas: #f7f7f8;
      --card: #fff;
      --ink: #18191a;
      --heading: #111827;
      --muted: #616466;
      --line: #e6e9eb;
      --line-strong: #d1d5db;
      --sheet: #f1f2f3;
      --gold-ink: #8a6526;
      --gold-soft: #f7f2e9;
      --gold-line: #e7d6b8;
      --gold-ring: #a37a33;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      background: var(--canvas);
      color: var(--ink);
      font-family: Mulish, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    :focus-visible { outline: 2px solid var(--gold-ring); outline-offset: 2px; }
    header { border-bottom: 1px solid var(--line); background: var(--card); }
    .bar {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      height: 3.5rem;
      max-width: 72rem;
      margin: 0 auto;
      padding: 0 1rem;
    }
    .brand { font-size: 1rem; font-weight: 700; color: var(--heading); }
    .product { color: var(--muted); }
    main { max-width: 40rem; margin: 0 auto; padding: 2.5rem 1rem 4rem; }
    h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; letter-spacing: -0.01em; color: var(--heading); }
    h2 { margin: 2rem 0 0.5rem; font-size: 1rem; color: var(--heading); }
    p { margin: 0.5rem 0 0; }
    .lead { color: var(--muted); }
    .status {
      margin-top: 1.25rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--gold-line);
      border-radius: 6px;
      background: var(--gold-soft);
    }
    a { color: var(--gold-ink); font-weight: 600; }
    code, pre {
      font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
      font-size: 0.8125rem;
    }
    code {
      padding: 0.1rem 0.3rem;
      border-radius: 4px;
      background: var(--sheet);
    }
    pre {
      margin: 0.75rem 0 0;
      padding: 0.75rem 1rem;
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--card);
      color: var(--ink);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      box-shadow: 0 1px 2px rgb(17 24 39 / 0.04);
    }
    pre code { padding: 0; background: transparent; }
    dl { margin: 1rem 0 0; }
    .field { margin-top: 1rem; }
    dt { font-weight: 700; color: var(--heading); }
    dd { margin: 0.25rem 0 0; color: var(--muted); }
    .missing { color: var(--ink); font-weight: 600; }
  </style>
</head>
<body>
  <header>
    <div class="bar">
      <span class="brand">Photivo</span>
      <span class="product">API Demo</span>
    </div>
  </header>
  <main>
    <h1>Add your API keys</h1>
    <p class="lead">The demo connects a studio only after the client id and client secret are in the .env file.</p>
    <p class="status" role="status">${escapeHtml(setupStatus(config))}</p>

    <h2>Ask Photivo for an invite</h2>
    <p>Keys come from a one-time invite URL. Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> and ask for an invite. Open the link to sign up. Copy the client id and client secret from that page. The secret is shown once.</p>

    <h2>Edit .env</h2>
    <p>Edit this file:</p>
    <pre><code>${escapeHtml(envPath)}</code></pre>
    ${copyBlock}
    <dl>${fields}</dl>
    <p>Save the file and restart this process. The gallery screens replace this page once both keys are set.</p>
  </main>
</body>
</html>`;
}

export function createSetupApp(config) {
  const app = express();
  const page = renderSetupPage(config);

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use((req, res) => {
    res.status(200).type('html').send(page);
  });

  return app;
}

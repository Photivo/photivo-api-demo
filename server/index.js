import fs from 'node:fs';
import path from 'node:path';

import express from 'express';
import session from 'express-session';

import { assertBuild, loadConfig } from './config.js';
import { sendProblem } from './problem.js';
import { authRouter } from './routes/auth.js';
import { apiRouter } from './routes/api.js';
import { createSetupApp } from './setup-page.js';

const config = loadConfig();

if (config.setupRequired) {
  const setupApp = createSetupApp(config);
  setupApp.listen(config.port, () => {
    console.log(`Photivo API demo setup at http://localhost:${config.port}`);
  });
} else {
  await startDemo(config);
}

async function startDemo(config) {
  assertBuild(config);
  fs.mkdirSync(path.join(config.root, 'tmp', 'uploads'), { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(session({
    name: 'photivo.demo.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.secureCookie,
      maxAge: 12 * 60 * 60 * 1000,
    },
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(authRouter(config));
  app.use('/api', apiRouter(config));

  if (config.isProd) {
    const dist = path.join(config.root, 'dist');
    app.use(express.static(dist, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }

      if (path.extname(req.path)) {
        res.status(404).type('text/plain').send('Not found.');
        return;
      }

      res.sendFile(path.join(dist, 'index.html'), (err) => {
        if (err) {
          next(err);
        }
      });
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: config.root,
      configFile: path.join(config.root, 'vite.config.js'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    if (!err.status || err.status >= 500) {
      console.error(err.message);
    }

    if (req.path.startsWith('/api')) {
      sendProblem(res, err, req.calls);
      return;
    }

    res.status(err.status || 500).type('text/plain').send('Something went wrong.');
  });

  app.listen(config.port, () => {
    console.log(`Photivo API demo at http://localhost:${config.port}`);
  });
}
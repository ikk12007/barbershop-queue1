'use strict';
const express = require('express');
const helmet = require('helmet');
const env = require('./config/env');
const { requestLogger } = require('./middleware/requestLogger');
const { query } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Caddy/Nginx/Cloud load balancer
app.use(helmet());

// Optional CORS allow-list when backend is deployed on a separate domain (e.g. Render/Railway + Vercel).
// When deployed same-origin behind Nginx/Caddy, leave CORS_ORIGIN unset so headers are never duplicated.
if (env.CORS_ORIGIN) {
  const allowed = new Set(env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean));
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowed.has('*') || allowed.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    return next();
  });
}

app.use(express.json({ limit: '2mb' }));
if (env.NODE_ENV !== 'test') app.use(requestLogger(env.NODE_ENV)); // path only: never logs ?lat=&lng=

app.get('/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Live queue data and locations must never be cached by a browser, proxy or app WebView.
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, require('./routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;

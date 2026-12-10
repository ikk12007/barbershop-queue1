'use strict';
const express = require('express');
const helmet = require('helmet');
const env = require('./config/env');
const { requestLogger } = require('./middleware/requestLogger');
const { query } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // behind nginx: real client IP for logs / IP rate limits
app.use(helmet());
// CORS is handled by nginx (see nginx/nginx.conf), not here, so headers are never duplicated.
app.use(express.json({ limit: '1mb' }));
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

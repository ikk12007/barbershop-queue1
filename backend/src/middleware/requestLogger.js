'use strict';
const morgan = require('morgan');

// GET /api/barbers/nearby?lat=..&lng=.. carries the customer's GPS position in its query string.
// The API promises not to keep customer coordinates, so request logs record the PATH only.
morgan.token('path', (req) => String(req.originalUrl || req.url || '').split('?')[0]);

const FORMATS = {
  production: ':remote-addr - :remote-user [:date[clf]] ":method :path HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent"',
  development: ':method :path :status :response-time ms - :res[content-length]',
};

/** Access-log middleware (morgan) that never writes a query string. `options` is passed to morgan (tests use `stream`). */
const requestLogger = (mode, options = {}) =>
  morgan(mode === 'production' ? FORMATS.production : FORMATS.development, options);

module.exports = { requestLogger, FORMATS };

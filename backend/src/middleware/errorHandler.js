'use strict';
const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const env = require('../config/env');

function notFound(req, _res, next) {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
}

// The database is the last line of defence for the queue rules; translate its violations into clean 4xx answers.
const CONSTRAINTS = {
  uq_users_gmail: [409, 'GMAIL_TAKEN', 'This Gmail address is already registered'],
  uq_one_active_per_customer: [409, 'ALREADY_IN_QUEUE', 'You are already waiting in a queue'],
  uq_one_in_chair: [409, 'CHAIR_BUSY', 'Finish or cancel the customer currently in the chair first'],
  uq_queue_number: [409, 'CONCURRENT_UPDATE', 'The queue changed at the same moment, please try again'],
  uq_haircuts_name: [409, 'HAIRCUT_EXISTS', 'A haircut with this name already exists'],
  chk_is_barber: [400, 'NOT_A_BARBER', 'That user is not a barber'],
};

function mapPgError(err) {
  if (CONSTRAINTS[err.constraint]) return CONSTRAINTS[err.constraint];
  switch (err.code) {
    case '23505': return [409, 'DUPLICATE_RESOURCE', 'Resource already exists'];
    case '23503': return /is not present/.test(err.detail || '')
      ? [400, 'INVALID_REFERENCE', 'A referenced resource does not exist']
      : [409, 'RESOURCE_IN_USE', 'Resource is still referenced by other records'];
    case '23514': return [400, 'CONSTRAINT_VIOLATION', 'Data violates a database constraint'];
    case '23502': return [400, 'MISSING_FIELD', 'A required field is missing'];
    case '22P02': case '22007': case '22008': case '22003': return [400, 'INVALID_INPUT', 'Invalid input value'];
    case '40001': case '40P01': return [409, 'CONCURRENT_UPDATE', 'Concurrent update detected, please retry'];
    default: return null;
  }
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details;
  const pg = typeof err.code === 'string' ? mapPgError(err) : null;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400; code = 'VALIDATION_ERROR'; message = 'Request validation failed';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'INVALID_JSON'; message = 'Malformed JSON body';
  } else if (err.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body too large';
  } else if (pg) {
    [status, code, message] = pg;
  }

  if (status >= 500) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
    if (env.NODE_ENV !== 'production') details = { stack: err.stack };
  }
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });
}

module.exports = { notFound, errorHandler };

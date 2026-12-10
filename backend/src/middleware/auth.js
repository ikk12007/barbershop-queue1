'use strict';
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const ISSUER = 'barbershop-queue-api';

/** Stateless HS256 token; the role is read back from the signed payload, never from the client. */
function signToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user.id),
    issuer: ISSUER,
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

function authenticate(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Missing or malformed Authorization header', 'UNAUTHENTICATED');
  }
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: ISSUER });
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    throw new AppError(401, expired ? 'Token expired' : 'Invalid token', expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN');
  }
  req.user = { id: Number(payload.sub), role: payload.role };
  next();
}

/** RBAC guard; use after `authenticate`. */
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) throw new AppError(401, 'Authentication required', 'UNAUTHENTICATED');
  if (!roles.includes(req.user.role)) {
    throw new AppError(403, 'You do not have permission to perform this action', 'FORBIDDEN');
  }
  next();
};

module.exports = { signToken, authenticate, authorize };

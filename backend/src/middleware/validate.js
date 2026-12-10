'use strict';

/** validate({ body, query, params }) with zod schemas. ZodErrors are mapped to HTTP 400 by errorHandler. */
const validate = (schemas) => (req, _res, next) => {
  if (schemas.params) req.params = schemas.params.parse(req.params);
  if (schemas.query) req.query = schemas.query.parse(req.query);
  if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
  next();
};

module.exports = validate;

'use strict';
const AppError = require('./AppError');

/** Partial UPDATE. Column names come from the `allowed` whitelist only; values are bound parameters. */
function buildUpdate(table, id, data, allowed) {
  const keys = allowed.filter((k) => data[k] !== undefined);
  if (!keys.length) throw new AppError(400, 'No updatable fields provided', 'NO_FIELDS');
  const sets = keys.map((k, i) => `${k} = $${i + 1}`);
  return {
    text: `UPDATE ${table} SET ${sets.join(', ')} WHERE id = $${keys.length + 1} RETURNING *`,
    values: [...keys.map((k) => data[k]), id],
  };
}

module.exports = { buildUpdate };

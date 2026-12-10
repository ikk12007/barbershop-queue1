'use strict';
const { ALMOST_DONE_REMAINING_MIN, MIN_REMAINING_WHILE_CUTTING_MIN } = require('../config/constants');

/**
 * Minutes still needed for one queue entry.
 *  waiting      -> the full duration of its haircut
 *  cutting      -> duration minus time already spent (never below a small floor: a cut that overran still needs a moment)
 *  almost_done  -> a fixed few minutes
 */
function remainingMinutes(entry, now = new Date()) {
  switch (entry.status) {
    case 'waiting':
      return entry.duration_minutes;
    case 'cutting': {
      const startedAt = entry.started_at ? new Date(entry.started_at) : now;
      const elapsed = Math.max(0, (now - startedAt) / 60000);
      return Math.max(entry.duration_minutes - elapsed, MIN_REMAINING_WHILE_CUTTING_MIN);
    }
    case 'almost_done':
      return Math.min(ALMOST_DONE_REMAINING_MIN, entry.duration_minutes);
    default:
      return 0;
  }
}

/** Whole minutes (rounded up) for a list of entries that must be served first. */
function estimateWaitMinutes(entries, now = new Date()) {
  const total = entries.reduce((sum, e) => sum + remainingMinutes(e, now), 0);
  return Math.max(0, Math.ceil(total - 1e-6)); // max() also turns -0 into 0
}

module.exports = { remainingMinutes, estimateWaitMinutes };

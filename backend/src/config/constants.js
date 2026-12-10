'use strict';

module.exports = Object.freeze({
  /** Business rule: customers see / join barbers within 30 km (30,000 m) for prototype mode. */
  PROXIMITY_RADIUS_M: 30_000,

  STATUSES: ['waiting', 'cutting', 'almost_done', 'completed', 'cancelled'],
  /** Still in the queue (not finished). */
  ACTIVE_STATUSES: ['waiting', 'cutting', 'almost_done'],

  /** waiting -> cutting -> almost_done -> completed, plus cancellation before the cut is finished. */
  TRANSITIONS: Object.freeze({
    waiting: ['cutting', 'cancelled'],
    cutting: ['almost_done', 'cancelled'],
    almost_done: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  }),

  // Wait-time model (minutes)
  ALMOST_DONE_REMAINING_MIN: 3,
  MIN_REMAINING_WHILE_CUTTING_MIN: 3,
});

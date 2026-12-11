'use strict';
const router = require('express').Router();
const c = require('../controllers/customer.controller');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

// Proximity radar (any signed-in role may look; only customers may join a queue).
router.get('/barbers/nearby', validate({ query: s.nearbyQuery }), c.nearby);

router.post('/bookings', authorize('customer'), validate({ body: s.joinQueue }), c.joinQueue);
router.get('/bookings/active', authorize('customer'), c.active);          // must stay above /:id
router.get('/bookings/history', authorize('customer'), c.history);        // must stay above /:id
router.get('/bookings/:id', validate({ params: s.idParams }), c.getBooking);
router.post('/bookings/:id/cancel', authorize('customer'), validate({ params: s.idParams }), c.cancel);
router.post('/bookings/:id/review', authorize('customer'), validate({ params: s.idParams, body: s.reviewBody }), c.createReview);
router.get('/bookings/:id/messages', validate({ params: s.idParams }), c.listMessages);
router.post('/bookings/:id/messages', validate({ params: s.idParams, body: s.messageBody }), c.sendMessage);
router.get('/barbers/:id/reviews', validate({ params: s.idParams }), c.listBarberReviews);
router.get('/reports', authorize('customer'), c.listMyReports);
router.post('/reports', authorize('customer'), validate({ body: s.createReport }), c.createReport);

module.exports = router;

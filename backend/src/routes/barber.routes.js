'use strict';
const router = require('express').Router();
const c = require('../controllers/barber.controller');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

router.use(authorize('barber'));

router.get('/queue', c.getQueue);
router.post('/walk-in', validate({ body: s.walkInBody }), c.addWalkIn);
router.patch('/bookings/:id/status', validate({ params: s.idParams, body: s.statusBody }), c.setStatus);

router.get('/location', c.getLocation);
router.put('/location', validate({ body: s.locationBody }), c.setLocation);
router.delete('/location', c.clearLocation);
router.patch('/break', validate({ body: s.breakBody }), c.setBreak);
router.patch('/avatar', validate({ body: s.avatarBody }), c.setAvatar);

router.get('/schedule', validate({ query: s.scheduleQuery }), c.getSchedule);
router.put('/schedule', validate({ body: s.scheduleBody }), c.setSchedule);

router.get('/earnings', validate({ query: s.earningsQuery }), c.getEarnings);
router.get('/transactions', validate({ query: s.transactionsQuery }), c.getTransactions);

router.get('/skills', c.listSkills);
router.put('/skills/:haircutId', validate({ params: s.skillParams, body: s.skillBody }), c.putSkill);
router.delete('/skills/:haircutId', validate({ params: s.skillParams }), c.deleteSkill);

module.exports = router;

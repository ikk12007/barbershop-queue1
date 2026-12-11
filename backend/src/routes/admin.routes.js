'use strict';
const router = require('express').Router();
const c = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { authorize } = require('../middleware/auth');
const s = require('../validators/schemas');

router.use(authorize('admin'));

router.get('/barbers', c.listBarbers);
router.post('/barbers', validate({ body: s.createBarber }), c.createBarber);
router.put('/barbers/:id/shop', validate({ params: s.idParams, body: s.updateBarberShop }), c.updateBarberShop);

router.post('/haircuts', validate({ body: s.createHaircut }), c.createHaircut);
router.put('/haircuts/:id', validate({ params: s.idParams, body: s.updateHaircut }), c.updateHaircut);
router.delete('/haircuts/:id', validate({ params: s.idParams }), c.deleteHaircut);

router.get('/analytics', c.getAnalytics);
router.put('/settings', validate({ body: s.shopSettingsBody }), c.updateSettings);
router.get('/reports', c.listReports);
router.patch('/reports/:id', validate({ params: s.idParams, body: s.updateReport }), c.updateReport);

module.exports = router;

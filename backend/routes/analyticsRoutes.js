const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { optionalAuth } = require('../middleware/authMiddleware');

// Public: every figure here is an aggregate over listings that are already
// public. optionalAuth is what lets the controller add the admin-only user
// growth series when an admin is the one asking, without shutting the market
// charts out for visitors.
router.get('/', optionalAuth, analyticsController.getAnalytics);

module.exports = router;

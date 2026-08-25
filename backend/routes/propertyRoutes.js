const express = require('express');
const router = express.Router();
const propertyController = require('../controllers/propertyController');
const { authMiddleware, optionalAuth } = require('../middleware/authMiddleware');
const { bulkUploadLimiter } = require('../middleware/rateLimit');

router.get('/', propertyController.getAllProperties);
// Literal paths must precede '/:id', or the param route captures them.
router.get('/cities', propertyController.getCities);
router.get('/localities', propertyController.getLocalities);
router.get('/map', propertyController.getMapPins);
router.get('/template/csv', propertyController.getCsvTemplate);
router.get('/mine', authMiddleware, propertyController.getMyListings);
router.get('/wishlist', authMiddleware, propertyController.getWishlist);
router.post('/wishlist/toggle', authMiddleware, propertyController.toggleWishlist);
router.post('/wishlist/merge', authMiddleware, propertyController.mergeWishlist);
router.post('/bulk-upload', authMiddleware, bulkUploadLimiter, propertyController.bulkUploadProperties);
// optionalAuth, not authMiddleware: the route stays public, but a signed-in
// seller or Admin can also see their own not-yet-approved listing.
router.get('/:id', optionalAuth, propertyController.getPropertyById);
// Allow any authenticated user (Owner, Seller, Buyer, Agent, Admin) to list property.
router.post('/', authMiddleware, propertyController.createProperty);
// Owner-only edits. Ownership is enforced in the SQL (WHERE seller_id = $n), so
// no role check is needed here — a non-owner matches no row and gets a 404.
router.patch('/:id', authMiddleware, propertyController.updateProperty);
router.patch('/:id/status', authMiddleware, propertyController.setOwnListingStatus);
router.delete('/:id', authMiddleware, propertyController.deleteProperty);

module.exports = router;


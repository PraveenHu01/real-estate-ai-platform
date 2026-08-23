const express = require('express');
const router = express.Router();
const propertyController = require('../controllers/propertyController');
const { authMiddleware, optionalAuth } = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

router.get('/', propertyController.getAllProperties);
// Literal paths must precede '/:id', or the param route captures them.
router.get('/cities', propertyController.getCities);
router.get('/localities', propertyController.getLocalities);
router.get('/mine', authMiddleware, roleMiddleware(['Seller']), propertyController.getMyListings);
router.get('/wishlist', authMiddleware, propertyController.getWishlist);
router.post('/wishlist/toggle', authMiddleware, propertyController.toggleWishlist);
router.post('/wishlist/merge', authMiddleware, propertyController.mergeWishlist);
// optionalAuth, not authMiddleware: the route stays public, but a signed-in
// seller or Admin can also see their own not-yet-approved listing.
router.get('/:id', optionalAuth, propertyController.getPropertyById);
// Listing requires a Seller account. Without this any authenticated Buyer could
// publish, and the UI's seller-only button was the only thing stopping them.
router.post('/', authMiddleware, roleMiddleware(['Seller']), propertyController.createProperty);

module.exports = router;

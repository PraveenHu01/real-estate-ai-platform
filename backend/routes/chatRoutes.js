const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const { authMiddleware } = require('../middleware/authMiddleware');

// Everything is behind authMiddleware: a message is private to its two
// participants, and each handler additionally checks that the caller is one of
// them before returning anything.

// Before '/' so 'conversations' is not read as a query-less message fetch.
router.get('/conversations', authMiddleware, chatController.getConversations);
router.get('/', authMiddleware, chatController.getMessages);
router.post('/send', authMiddleware, chatController.sendMessage);

module.exports = router;

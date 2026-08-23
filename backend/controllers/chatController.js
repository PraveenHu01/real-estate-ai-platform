const chat = require('../db/chat');
const props = require('../db/properties');

// Chat over REST.
//
// The Socket.IO server was removed for the Vercel migration — serverless
// functions cannot hold long-lived connections. The client polls
// GET /api/chat?propertyId=...&since=<ms> on an interval.
//
// Storage is Postgres (db/chat.js). It used to be an in-memory array seeded
// with two invented messages, upgraded to MongoDB if MONGO_URI happened to be
// set — so messages vanished between requests and an empty inbox looked busy.
//
// Every route here is behind authMiddleware, and every read is scoped to a
// conversation the caller participates in. The previous version keyed messages
// on propertyId alone: any signed-in user could read a stranger's negotiation
// by passing that listing's id.

const fail = (res, error, what) => {
  if (error.status) return res.status(error.status).json({ message: error.message });
  console.error(`[chat] ${what}:`, error.message);
  return res.status(503).json({ message: 'Messages are temporarily unavailable. Please try again.' });
};

/**
 * Resolve which conversation the caller is asking about, without creating one.
 * Returns null when they have not started one for that listing yet.
 */
async function resolveConversation(req) {
  const { conversationId, propertyId } = req.query;

  if (conversationId) {
    const conv = await chat.findConversationForUser(String(conversationId), req.user.id);
    // 404 rather than 403: whether a conversation exists between two other
    // people is itself information the caller is not entitled to.
    if (!conv) throw Object.assign(new Error('Conversation not found'), { status: 404 });
    return conv;
  }

  if (propertyId) return chat.findConversationByProperty(String(propertyId), req.user.id);

  throw Object.assign(new Error('conversationId or propertyId is required'), { status: 400 });
}

/**
 * GET /api/chat?propertyId=...&since=<epoch ms>
 * GET /api/chat?conversationId=...&since=<epoch ms>
 *
 * `since` makes polling cheap: the client sends back the server clock from its
 * last poll and receives only what arrived after it.
 */
exports.getMessages = async (req, res) => {
  try {
    const conv = await resolveConversation(req);

    // Nothing yet is a normal state, not an error — a buyer opening a listing's
    // chat for the first time lands here.
    if (!conv) {
      return res.json({ messages: [], count: 0, conversationId: null, server_time: Date.now() });
    }

    const parsed = Number(req.query.since);
    const since = Number.isFinite(parsed) && parsed > 0 ? parsed : null;

    const messages = await chat.listMessages(conv.id, since);
    // Only on a full read: during incremental polling the client already has
    // the earlier ones on screen and has seen them.
    if (!since) await chat.markRead(conv.id, req.user.id);

    res.json({
      messages,
      count: messages.length,
      conversationId: conv.id,
      server_time: Date.now(),
    });
  } catch (error) {
    fail(res, error, 'read failed');
  }
};

/** GET /api/chat/conversations — the caller's inbox. */
exports.getConversations = async (req, res) => {
  try {
    res.json({ conversations: await chat.listConversations(req.user.id) });
  } catch (error) {
    fail(res, error, 'inbox read failed');
  }
};

/**
 * POST /api/chat/send { propertyId | conversationId, message }
 *
 * The counterparty is derived here, never taken from the body: for a buyer it
 * is the listing's seller, and for a reply it is the other participant of a
 * conversation the caller is already in. A client-supplied sellerId (the old
 * behaviour, defaulting to a hardcoded id) let anyone address anyone.
 */
exports.sendMessage = async (req, res) => {
  try {
    const { propertyId, conversationId, message } = req.body || {};

    if (!message || !String(message).trim()) {
      return res.status(400).json({ message: 'message is required' });
    }

    let targetPropertyId;
    let receiverId;

    if (conversationId) {
      const conv = await chat.findConversationForUser(String(conversationId), req.user.id);
      if (!conv) return res.status(404).json({ message: 'Conversation not found' });
      targetPropertyId = conv.property_id;
      receiverId = conv.user1_id === req.user.id ? conv.user2_id : conv.user1_id;
    } else if (propertyId) {
      const property = await props.findPropertyById(String(propertyId));
      if (!property) return res.status(404).json({ message: 'Property not found' });

      // Said plainly. The curated catalogue rows belong to no account, so there
      // is nobody on the other end — better to say so than to file the message
      // against a placeholder id nobody reads.
      if (!property.sellerId) {
        return res.status(409).json({
          message: 'This listing has no seller account attached, so it cannot be messaged yet.',
        });
      }
      if (property.sellerId === req.user.id) {
        return res.status(400).json({ message: 'This is your own listing.' });
      }

      targetPropertyId = property.id;
      receiverId = property.sellerId;
    } else {
      return res.status(400).json({ message: 'propertyId or conversationId is required' });
    }

    const saved = await chat.sendMessage({
      propertyId: targetPropertyId,
      // Identity comes from the verified JWT. An earlier version accepted a
      // client-supplied senderName, which let a caller post under any name.
      senderId: req.user.id,
      receiverId,
      content: message,
    });

    res.status(201).json({ message: 'Message sent', chat: saved });
  } catch (error) {
    fail(res, error, 'send failed');
  }
};

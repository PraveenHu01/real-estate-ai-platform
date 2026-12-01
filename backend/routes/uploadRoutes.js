const express = require('express');
const { handleUpload } = require('@vercel/blob/client');

const { authMiddleware } = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const { uploadLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// Photo and document upload for listings.
//
// The file never passes through this server. The browser asks here for a
// short-lived, single-pathname token, then PUTs the bytes straight to Vercel
// Blob. That is not an optimisation — it is the only thing that works: the JSON
// body limit is 100kb and a serverless filesystem is read-only and ephemeral,
// so the old base64-in-the-request-body approach failed with 413 on the first
// real photo.
//
// The handler lives in this file rather than a controller because it is one
// route whose entire body is the SDK's own callback shape.

// Images plus the document types a seller actually has: a deed or an approval
// letter arrives as a PDF, sometimes as a phone photo.
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'application/pdf',
];

// One cap for both kinds. A phone photo is 2–6 MB and a scanned deed similar,
// so a single limit is enough and the client resizes nothing.
const MAX_BYTES = 8 * 1024 * 1024;

// Uploads are filed under this prefix so the bucket stays legible and a stray
// pathname cannot scatter files across the root.
const PREFIX = 'listings/';

/**
 * ponytail: this relies on the browser reaching the API same-origin, which is
 * how the app is deployed (`/api` rewrite in production, Vite proxy in dev) —
 * the SDK's token fetch is a plain fetch, so cookies ride along only in that
 * case. If the frontend is ever pointed at the backend on another host via
 * VITE_API_BASE_URL, this route stops authenticating and needs a token minted
 * through the axios client instead (generateClientTokenFromReadWriteToken).
 */
router.post('/', authMiddleware, roleMiddleware(['Buyer', 'Seller', 'Agent', 'Admin']), uploadLimiter, async (req, res) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    // Said plainly rather than as a generic 500: this is a missing deploy
    // variable, and the message is what tells whoever set it up.
    console.error('[upload] BLOB_READ_WRITE_TOKEN is not set — photo upload is disabled.');
    return res.status(503).json({
      message: 'Photo upload is not configured on the server. Please contact support.',
    });
  }

  try {
    const result = await handleUpload({
      body: req.body,
      request: req,

      onBeforeGenerateToken: async (pathname) => {
        // The browser chooses the pathname, so it is checked here. Traversal is
        // meaningless to blob storage, but a token is scoped to exactly one
        // pathname, so keeping it under the prefix keeps one seller's upload
        // from being addressed as another's.
        if (typeof pathname !== 'string' || !pathname.startsWith(PREFIX) || pathname.includes('..')) {
          throw new Error('Invalid upload path');
        }

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          // Two sellers uploading "IMG_0001.jpg" must not overwrite each other.
          addRandomSuffix: true,
          // Recorded on the upload so a file can be traced back to an account.
          tokenPayload: JSON.stringify({ userId: req.user.id }),
        };
      },

      // Vercel calls this back after the bytes land. It cannot reach localhost,
      // so it is a production-only log — the URL the form needs is returned to
      // the browser by the upload() call itself, not from here.
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const { userId } = JSON.parse(tokenPayload || '{}');
        console.log(`[upload] ${blob.pathname} (${blob.contentType}) by user ${userId || 'unknown'}`);
      },
    });

    res.json(result);
  } catch (error) {
    // A rejected pathname or content type is the caller's fault, not an outage.
    console.error('[upload]', error.message);
    res.status(400).json({ message: error.message || 'Upload could not be authorized' });
  }
});

module.exports = router;

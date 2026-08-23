const { z } = require('zod');

const props = require('../db/properties');
const { cityProfile, investmentForecast } = require('../utils/cityProfiles');
const { listCities, listLocalities } = require('../services/propertyQuery');

// Postgres is the only store. The previous three-tier read (Postgres → Mongo →
// in-memory seed) meant a failing database silently served stale demo rows, and
// the in-memory tier could not survive a serverless container recycle, so a
// listing accepted by one request vanished on the next.

/** A database failure is reported, not papered over with substitute data. */
function unavailable(res, error, what) {
  console.error(`[properties] ${what}:`, error);
  const status = error?.status || 503;
  res.status(status).json({
    message: status === 503
      ? 'Listings are temporarily unavailable. Please try again in a moment.'
      : error.message,
  });
}

// --------------------------------------------------------------- validation

const httpsUrl = z.string().trim().max(700).refine(
  (u) => /^https:\/\/[^\s]+$/i.test(u),
  'Must be an https URL',
);

/**
 * The listing form's contract.
 *
 * Unknown keys are stripped (zod's default for objects), which is the point:
 * the browser posts `status`, `ai_rating`, `seller.userId` and other fields it
 * must not control, and they are dropped here rather than trusted. Anything
 * security-relevant is set from the session further down.
 */
const listingSchema = z.object({
  title: z.string().trim().min(5, 'Title needs at least 5 characters').max(150),
  description: z.string().trim().max(4000).default(''),
  city: z.string().trim().min(2).max(60),
  location: z.string().trim().min(2).max(120),
  address: z.string().trim().max(300).default(''),
  lat: z.coerce.number().min(-90).max(90).nullish(),
  lng: z.coerce.number().min(-180).max(180).nullish(),
  price_lakhs: z.coerce.number().positive('Price must be greater than zero').max(100000),
  area_sqft: z.coerce.number().positive('Area must be greater than zero').max(1000000),
  bedrooms: z.coerce.number().int().min(0).max(50).default(1),
  bathrooms: z.coerce.number().int().min(0).max(50).default(1),
  age_years: z.coerce.number().min(0).max(200).default(0),
  parking: z.coerce.number().int().min(0).max(50).default(1),
  floor: z.coerce.number().int().min(0).max(300).default(1),
  total_floors: z.coerce.number().int().min(0).max(300).default(1),
  furnished: z.enum(['Unfurnished', 'Semi-Furnished', 'Fully-Furnished']).default('Semi-Furnished'),
  // Photos are Blob URLs. Capped in count because they are rendered in a
  // gallery, and by length because the row carries them inline.
  images: z.array(httpsUrl).max(12, 'Up to 12 photos').default([]),
  amenities: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  documents: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    url: httpsUrl,
  })).max(10).default([]),
  // Walking distances in metres, as the property card and the AI tools read them.
  nearby_facilities: z.record(z.string().max(40), z.coerce.number().min(0).max(100000))
    .default({}),
  seller: z.object({
    name: z.string().trim().max(120).default(''),
    phone: z.string().trim().max(30).default(''),
    email: z.string().trim().max(200).default(''),
  }).default({ name: '', phone: '', email: '' }),
});

/** First zod issue, phrased for a form field. */
function firstIssue(error) {
  const issue = error.issues?.[0];
  if (!issue) return 'Invalid listing details';
  const field = issue.path?.join('.');
  return field ? `${field}: ${issue.message}` : issue.message;
}

// -------------------------------------------------------------------- reads

exports.getAllProperties = async (req, res) => {
  try {
    const {
      city, minPrice, maxPrice, bedrooms, furnished, search, limit, offset,
    } = req.query;

    // `status` is deliberately not read from the query. It used to be, so
    // ?status=Pending on this public route listed unreviewed submissions.
    const page = await props.findProperties({
      city, minPrice, maxPrice, bedrooms, furnished, search, limit, offset,
    });

    res.json({
      count: page.properties.length,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      properties: page.properties,
    });
  } catch (error) {
    unavailable(res, error, 'list failed');
  }
};

exports.getPropertyById = async (req, res) => {
  try {
    const property = await props.findPropertyById(req.params.id);
    if (!property) return res.status(404).json({ message: 'Property not found' });

    // An unapproved listing is visible to the seller who submitted it and to an
    // Admin, so a seller can check their own submission while it waits for
    // review — but not to the public, which is what a guessable id would allow.
    if (property.status !== 'Approved') {
      const viewer = req.user;
      const permitted = viewer && (viewer.role === 'Admin' || viewer.id === property.sellerId);
      if (!permitted) return res.status(404).json({ message: 'Property not found' });
    }

    res.json(property);
  } catch (error) {
    unavailable(res, error, 'detail failed');
  }
};

exports.getCities = async (req, res) => {
  try {
    const { cities } = await listCities();
    res.json({ count: cities.length, cities });
  } catch (error) {
    unavailable(res, error, 'cities failed');
  }
};

exports.getLocalities = async (req, res) => {
  try {
    res.json(await listLocalities(req.query.city));
  } catch (error) {
    unavailable(res, error, 'localities failed');
  }
};

/** A seller's own listings, every status, so pending work is visible to them. */
exports.getMyListings = async (req, res) => {
  try {
    const page = await props.findProperties({
      status: 'all',
      sellerId: req.user.id,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.json({ count: page.properties.length, total: page.total, properties: page.properties });
  } catch (error) {
    unavailable(res, error, 'my listings failed');
  }
};

// ------------------------------------------------------------------- create

exports.createProperty = async (req, res) => {
  try {
    const parsed = listingSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: firstIssue(parsed.error) });
    }
    const listing = parsed.data;

    // The projection uses the same per-city growth model as the rest of the
    // platform instead of the old `city === 'Bengaluru' ? 0.095 : 0.075` guess
    // and its hardcoded crime score, so the number on the listing agrees with
    // the number the valuation tools give for the same property.
    const forecast = investmentForecast({
      current_price_lakhs: listing.price_lakhs,
      city: listing.city,
      age_years: listing.age_years,
    });

    const saved = await props.insertProperty({
      ...listing,
      predicted_price_5y: forecast.predicted_price_5y,
      roi_5y_pct: forecast.expected_roi_5y_pct,
      ai_rating: forecast.ai_rating,
      crime_score: cityProfile(listing.city).crime,
      // Not negotiable by the client: every submission waits for review.
      status: 'Pending',
      isFeatured: false,
    }, req.user.id);

    res.status(201).json({
      message: 'Listing submitted. It goes live once our team has reviewed it.',
      property: saved,
    });
  } catch (error) {
    console.error('[createProperty]', error);
    res.status(error.status || 500).json({
      message: error.status ? error.message : 'Could not save the listing. Please try again.',
    });
  }
};

// ----------------------------------------------------------------- wishlist

exports.toggleWishlist = async (req, res) => {
  try {
    const { propertyId } = req.body || {};
    if (!propertyId || typeof propertyId !== 'string') {
      return res.status(400).json({ message: 'propertyId is required' });
    }

    const { saved } = await props.toggleWishlist(req.user.id, propertyId);
    res.json({ saved, message: saved ? 'Saved to wishlist' : 'Removed from wishlist' });
  } catch (error) {
    unavailable(res, error, 'wishlist toggle failed');
  }
};

exports.getWishlist = async (req, res) => {
  try {
    const wishlist = await props.listWishlistProperties(req.user.id);
    // ids as well as rows: the frontend keeps a set of saved ids to fill in the
    // heart icons, and a saved listing may since have been removed.
    res.json({ wishlist, ids: wishlist.map((p) => p.id) });
  } catch (error) {
    unavailable(res, error, 'wishlist read failed');
  }
};

/**
 * Fold ids saved before signing in into the account's wishlist.
 * Additive — it never removes a listing already saved on another device.
 */
exports.mergeWishlist = async (req, res) => {
  try {
    const { propertyIds } = req.body || {};
    if (!Array.isArray(propertyIds)) {
      return res.status(400).json({ message: 'propertyIds must be an array' });
    }
    // Bounded so a corrupted localStorage value cannot post an unbounded list.
    const ids = await props.mergeWishlist(req.user.id, propertyIds.slice(0, 200));
    res.json({ ids });
  } catch (error) {
    unavailable(res, error, 'wishlist merge failed');
  }
};

// --------------------------------------------------------------- self-check
// node controllers/propertyController.js  — validation only, no DB needed.
if (require.main === module) {
  const assert = require('assert');

  const valid = {
    title: 'Spacious 2BHK in MP Nagar',
    city: 'Bhopal',
    location: 'MP Nagar',
    price_lakhs: '58.5',
    area_sqft: '1150',
  };

  const ok = listingSchema.safeParse(valid);
  assert.ok(ok.success, `minimal listing accepted: ${ok.success ? '' : firstIssue(ok.error)}`);
  assert.strictEqual(ok.data.price_lakhs, 58.5, 'numeric strings coerced');
  assert.strictEqual(ok.data.bedrooms, 1, 'bedrooms defaulted');
  assert.strictEqual(ok.data.furnished, 'Semi-Furnished', 'furnished defaulted');
  assert.deepStrictEqual(ok.data.images, [], 'images defaulted');

  // The fields a client must not control are dropped, not trusted.
  const hostile = listingSchema.parse({
    ...valid,
    status: 'Approved',
    isFeatured: true,
    ai_rating: 9.9,
    roi_5y_pct: 500,
    seller_id: 'someone-else',
    seller: { name: 'A', phone: 'B', email: 'C', userId: 'someone-else' },
  });
  assert.strictEqual(hostile.status, undefined, 'client cannot self-approve');
  assert.strictEqual(hostile.isFeatured, undefined, 'client cannot self-feature');
  assert.strictEqual(hostile.ai_rating, undefined, 'client cannot set its own AI rating');
  assert.strictEqual(hostile.seller_id, undefined, 'client cannot set seller_id');
  assert.strictEqual(hostile.seller.userId, undefined, 'client cannot smuggle a seller id');

  // Required fields and ranges are enforced.
  for (const bad of [
    { ...valid, title: 'no' },
    { ...valid, price_lakhs: '0' },
    { ...valid, price_lakhs: '-5' },
    { ...valid, area_sqft: 'abc' },
    { ...valid, city: '' },
    { ...valid, furnished: 'Luxury' },
    { ...valid, bedrooms: '2.5' },
    { ...valid, lat: '95' },
  ]) {
    assert.strictEqual(listingSchema.safeParse(bad).success, false,
      `rejects ${JSON.stringify(Object.entries(bad).find(([k, v]) => valid[k] !== v))}`);
  }

  // Photos must be https: a data: URL would embed megabytes in the row, and
  // http:// would be blocked as mixed content on the deployed site.
  assert.strictEqual(listingSchema.safeParse({ ...valid, images: ['data:image/png;base64,AAAA'] }).success,
    false, 'rejects base64 data URLs');
  assert.strictEqual(listingSchema.safeParse({ ...valid, images: ['http://x.com/a.jpg'] }).success,
    false, 'rejects plain http images');
  assert.ok(listingSchema.safeParse({ ...valid, images: ['https://x.blob.vercel-storage.com/a.jpg'] }).success,
    'accepts https blob URLs');
  assert.strictEqual(listingSchema.safeParse({ ...valid, images: Array(13).fill('https://x.com/a.jpg') }).success,
    false, 'caps the photo count');

  // A message a form can render, not a zod dump.
  const err = listingSchema.safeParse({ ...valid, price_lakhs: '-1' }).error;
  assert.ok(/^price_lakhs: /.test(firstIssue(err)), `names the field: ${firstIssue(err)}`);

  console.log('propertyController.js: all checks passed');
}

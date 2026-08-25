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

/**
 * Pins for the map view: the same filters as the list, but the whole matching
 * set rather than one page. See props.findMapPins for why this is a separate
 * query and not /properties with a larger limit.
 *
 * `status` is not read from the query here either — this route is public, so it
 * must not become a way to plot unapproved submissions on a map.
 */
exports.getMapPins = async (req, res) => {
  try {
    const { city, minPrice, maxPrice, bedrooms, furnished, search } = req.query;

    const { pins, capped } = await props.findMapPins({
      city, minPrice, maxPrice, bedrooms, furnished, search,
    });

    // `capped` travels to the client so the map can say it is showing a subset
    // instead of silently drawing part of the result and looking complete.
    res.json({ count: pins.length, capped, limit: props.MAX_MAP_PINS, pins });
  } catch (error) {
    unavailable(res, error, 'map pins failed');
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

// ------------------------------------------------------------ update / delete

// The edit form's contract. Every field optional — a PATCH may carry one field —
// but each still bounded by the same rules listingSchema applies on create, so a
// listing cannot be edited into a state it could not have been created in.
// `.partial()` reuses those rules rather than restating them; unknown keys
// (status, isFeatured, seller_id) are stripped exactly as on create.
const listingUpdateSchema = listingSchema.partial();

exports.updateProperty = async (req, res) => {
  try {
    const parsed = listingUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: firstIssue(parsed.error) });
    }
    const patch = parsed.data;

    // Recompute the projection whenever an input to it changes, so the ROI on
    // the card never describes the previous price.
    const recompute = patch.price_lakhs !== undefined
      || patch.city !== undefined
      || patch.age_years !== undefined;

    let ai_metrics;
    if (recompute) {
      const current = await props.findPropertyById(req.params.id);
      if (!current) return res.status(404).json({ message: 'Listing not found' });

      const city = patch.city ?? current.city;
      const forecast = investmentForecast({
        current_price_lakhs: patch.price_lakhs ?? current.price_lakhs,
        city,
        age_years: patch.age_years ?? current.age_years,
      });
      ai_metrics = {
        predicted_price_5y: forecast.predicted_price_5y,
        roi_5y_pct: forecast.expected_roi_5y_pct,
        ai_rating: forecast.ai_rating,
        crime_score: cityProfile(city).crime,
      };
    }

    const updated = await props.updateProperty(
      req.params.id,
      req.user.id,
      patch,
      {
        images: patch.images,
        amenities: patch.amenities,
        documents: patch.documents,
        nearby_facilities: patch.nearby_facilities,
        seller: patch.seller,
        ai_metrics,
      },
    );

    // null means no row matched id AND seller_id. Reported as not-found rather
    // than forbidden so this does not reveal that someone else's listing exists.
    if (!updated) return res.status(404).json({ message: 'Listing not found' });

    res.json({
      message: 'Listing updated. It returns to review before the changes go live.',
      property: updated,
    });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    unavailable(res, error, 'listing update failed');
  }
};

exports.deleteProperty = async (req, res) => {
  try {
    const removed = await props.deleteProperty(req.params.id, req.user.id);
    if (!removed) return res.status(404).json({ message: 'Listing not found' });
    res.json({ message: 'Listing deleted.' });
  } catch (error) {
    unavailable(res, error, 'listing delete failed');
  }
};

/** Owner marks their own listing Sold or Rented. Approval states stay with Admin. */
exports.setOwnListingStatus = async (req, res) => {
  try {
    const updated = await props.setOwnStatus(req.params.id, req.user.id, req.body?.status);
    if (!updated) return res.status(404).json({ message: 'Listing not found' });
    res.json({ message: `Listing marked ${updated.status}.`, property: updated });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    unavailable(res, error, 'listing status change failed');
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

// ----------------------------------------------------------- bulk data upload

// CSV exports name the same field a dozen ways. Map the aliases onto the
// canonical keys, then let listingSchema do the actual validation — reusing it
// is what keeps this path honest: zod strips unknown keys, so `status`,
// `ai_rating` and `id` cannot arrive from a CSV row even if someone puts them
// there. Rows are NOT given invented defaults for the fields that identify a
// property (city, location, price): a row missing those is reported, not turned
// into a plausible-looking listing nobody entered.
function normalizeBulkRow(item) {
  const pick = (...keys) => {
    for (const k of keys) {
      const v = item[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return undefined;
  };

  return {
    title: pick('title', 'Title'),
    description: pick('description', 'Description'),
    city: pick('city', 'City'),
    location: pick('location', 'Location', 'locality', 'Locality'),
    address: pick('address', 'Address'),
    price_lakhs: pick('price_lakhs', 'price', 'Price'),
    area_sqft: pick('area_sqft', 'area', 'Area'),
    bedrooms: pick('bedrooms', 'Bedrooms', 'bhk', 'BHK'),
    bathrooms: pick('bathrooms', 'Bathrooms', 'baths'),
    age_years: pick('age_years', 'age', 'Age'),
    parking: pick('parking', 'Parking'),
    floor: pick('floor', 'Floor'),
    total_floors: pick('total_floors', 'Total_Floors'),
    furnished: pick('furnished', 'Furnished'),
    images: Array.isArray(item.images)
      ? item.images
      : (pick('image_url', 'Image_URL') ? [pick('image_url', 'Image_URL')] : undefined),
    amenities: Array.isArray(item.amenities) ? item.amenities : undefined,
    seller: {
      name: pick('seller_name', 'owner_name', 'Seller_Name') || '',
      phone: pick('seller_phone', 'contact_phone', 'Seller_Phone') || '',
      email: pick('seller_email', 'Seller_Email') || '',
    },
  };
}

// Matches what express.json({ limit: '100kb' }) in app.js can actually accept.
// The old cap of 500 could not be reached — a 500-row body 413s before it gets
// here — so it silently dropped rows 101..500 of anything that did arrive.
const BULK_MAX_ROWS = 100;

exports.bulkUploadProperties = async (req, res) => {
  try {
    const rawList = Array.isArray(req.body) ? req.body : (req.body?.properties || []);
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ message: 'Please provide an array of property records to import.' });
    }

    const batch = rawList.slice(0, BULK_MAX_ROWS);
    const truncated = rawList.length - batch.length;
    const results = [];
    const errors = [];

    // Set from the session, never from the payload. `status: item.status ||
    // defaultStatus` used to let any signed-in user put status: 'Approved' in a
    // CSV row and publish straight past admin review — the moderation queue that
    // createProperty enforces with a hardcoded 'Pending' was bypassed entirely
    // by the bulk path.
    const isPrivileged = req.user.role === 'Admin' || req.user.role === 'Agent';
    const status = isPrivileged ? 'Approved' : 'Pending';

    for (let i = 0; i < batch.length; i++) {
      try {
        const parsed = listingSchema.safeParse(normalizeBulkRow(batch[i]));
        if (!parsed.success) {
          errors.push({ row: i + 1, error: firstIssue(parsed.error) });
          continue;
        }
        const listing = parsed.data;

        const forecast = investmentForecast({
          current_price_lakhs: listing.price_lakhs,
          city: listing.city,
          age_years: listing.age_years,
        });

        const saved = await props.insertProperty({
          ...listing,
          description: listing.description
            || `${listing.bedrooms} BHK property in ${listing.location}, ${listing.city}. `
             + `${listing.area_sqft} sq.ft, ${listing.furnished}.`,
          address: listing.address || `${listing.location}, ${listing.city}`,
          predicted_price_5y: forecast.predicted_price_5y,
          roi_5y_pct: forecast.expected_roi_5y_pct,
          ai_rating: forecast.ai_rating,
          crime_score: cityProfile(listing.city).crime,
          status,
          isFeatured: false,
        }, req.user.id);

        results.push(saved);
      } catch (rowErr) {
        errors.push({ row: i + 1, error: rowErr.message });
      }
    }

    res.status(201).json({
      success: true,
      message: `Imported ${results.length} of ${batch.length} rows.`
        + (truncated > 0 ? ` ${truncated} further rows were not processed — send at most ${BULK_MAX_ROWS} per request.` : ''),
      importedCount: results.length,
      failedCount: errors.length,
      // Reported rather than dropped in silence, so the caller can resend them.
      skippedCount: truncated,
      errors: errors.slice(0, 20),
    });
  } catch (error) {
    console.error('[bulkUploadProperties]', error);
    res.status(500).json({ message: 'Failed to process bulk upload batch.' });
  }
};

exports.getCsvTemplate = (req, res) => {
  const csvHeaders = 'title,city,location,price_lakhs,area_sqft,bedrooms,bathrooms,age_years,furnished,seller_name,seller_phone\n' +
    'Luxury 3 BHK Apartment in Arera Colony,Bhopal,Arera Colony,85.5,1650,3,3,2,Fully-Furnished,Rajesh Sharma,+919876543210\n' +
    'Modern 2 BHK Flat in Vijay Nagar,Indore,Vijay Nagar,62.0,1200,2,2,0,Semi-Furnished,Sunita Verma,+919876543211\n' +
    'Spacious 4 BHK Villa in Whitefield,Bengaluru,Whitefield,240.0,3200,4,4,1,Semi-Furnished,Amit Patel,+919876543212';

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="properties_bulk_template.csv"');
  res.status(200).send(csvHeaders);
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

  // --- bulk import ---------------------------------------------------------
  // The alias mapping must reach the same schema, or the bulk path becomes a
  // second, unvalidated way into the properties table.
  const csvRow = {
    Title: 'Luxury 3 BHK Apartment in Arera Colony',
    City: 'Bhopal',
    Locality: 'Arera Colony',
    Price: '85.5',
    Area: '1650',
    BHK: '3',
    Seller_Name: 'Rajesh Sharma',
  };
  const bulk = listingSchema.safeParse(normalizeBulkRow(csvRow));
  assert.ok(bulk.success, `CSV aliases map onto the schema: ${bulk.success ? '' : firstIssue(bulk.error)}`);
  assert.strictEqual(bulk.data.price_lakhs, 85.5, 'Price alias coerced');
  assert.strictEqual(bulk.data.location, 'Arera Colony', 'Locality alias mapped');
  assert.strictEqual(bulk.data.bedrooms, 3, 'BHK alias mapped');
  assert.strictEqual(bulk.data.seller.name, 'Rajesh Sharma', 'Seller_Name alias mapped');

  // The whole point of routing bulk rows through listingSchema: a CSV that
  // carries its own status cannot publish itself past admin review.
  assert.strictEqual(
    listingSchema.parse(normalizeBulkRow({ ...csvRow, status: 'Approved' })).status,
    undefined,
    'a bulk row cannot self-approve',
  );

  // A row missing what identifies a property is an error, not a listing
  // invented from defaults (this used to become "Property in Prime Location"
  // in Bhopal at 50 lakhs).
  for (const missing of ['City', 'Locality', 'Price', 'Area']) {
    const row = { ...csvRow };
    delete row[missing];
    assert.strictEqual(listingSchema.safeParse(normalizeBulkRow(row)).success, false,
      `a row with no ${missing} is rejected, not defaulted`);
  }

  console.log('propertyController.js: all checks passed');
}

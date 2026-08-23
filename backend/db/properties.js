const crypto = require('crypto');
const { query, queryOne } = require('./postgres');

// Every property read and write. All SQL lives here and every statement is
// parameterized — no string interpolation of caller input.
//
// Two invariants this module enforces on behalf of its callers:
//
//  1. A listing is only public when status = 'Approved'. Callers must opt out
//     explicitly with status: 'all' (the admin queue); every other value,
//     including undefined, narrows to Approved.
//  2. seller_id is whatever the caller passes as `sellerId`. It is never read
//     from nested request data, so a client cannot attribute a listing to
//     another account.

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 60;

// ponytail: the AI tool layer filters and sorts in JS, so it loads the
// approved catalogue in one shot with this ceiling. Fine to a few hundred
// listings; past that, push those filters down into SQL (the columns and
// indexes are already there) instead of raising the cap.
const AI_CATALOGUE_CAP = 500;

const asArray = (v) => {
  const parsed = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(parsed) ? parsed : [];
};

const asObject = (v) => {
  const parsed = typeof v === 'string' ? JSON.parse(v) : v;
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
};

// NUMERIC comes back from pg as a string, BIGINT too. Number() at the edge so
// callers never do arithmetic on "58.50".
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function toProperty(row) {
  if (!row) return null;

  const ai = asObject(row.ai_metrics);

  return {
    id: row.id,
    _id: row.id,
    title: row.title,
    description: row.description,
    city: row.city,
    location: row.location,
    address: row.address,
    lat: num(row.lat),
    lng: num(row.lng),
    price_lakhs: num(row.price_lakhs),
    area_sqft: num(row.area_sqft),
    bedrooms: num(row.bedrooms, 1),
    bathrooms: num(row.bathrooms, 1),
    age_years: num(row.age_years),
    parking: num(row.parking, 1),
    floor: num(row.floor, 1),
    total_floors: num(row.total_floors, 1),
    furnished: row.furnished,
    status: row.status,
    isFeatured: !!row.is_featured,
    images: asArray(row.images),
    amenities: asArray(row.amenities),
    documents: asArray(row.documents),
    nearby_facilities: asObject(row.nearby_facilities),
    // AI figures are nullable on purpose: a listing whose projection has not
    // been computed must read as "unknown" to the UI, not as a made-up score.
    predicted_price_5y: ai.predicted_price_5y ?? null,
    roi_5y_pct: ai.roi_5y_pct ?? null,
    ai_rating: ai.ai_rating ?? null,
    crime_score: ai.crime_score ?? null,
    sellerId: row.seller_id || null,
    seller: {
      name: row.seller_name || '',
      phone: row.seller_phone || '',
      email: row.seller_email || '',
    },
    assignedAgentId: row.assigned_agent_id || null,
    createdAt: num(row.created_at, null),
    updatedAt: num(row.updated_at, null),
  };
}

/**
 * Translate filters into a WHERE clause plus its parameter list.
 * Shared by findProperties and countProperties so a filtered page and its
 * total can never disagree about what they are counting.
 */
function buildWhere(filters = {}) {
  const conditions = [];
  const params = [];

  // 'all' is the explicit opt-out used by the admin queue. Everything else,
  // undefined included, narrows to Approved.
  if (filters.status !== 'all') {
    params.push(filters.status || 'Approved');
    conditions.push(`status = $${params.length}`);
  }

  if (filters.city && filters.city !== 'All') {
    params.push(filters.city);
    conditions.push(`LOWER(city) = LOWER($${params.length})`);
  }

  if (filters.sellerId) {
    params.push(filters.sellerId);
    conditions.push(`seller_id = $${params.length}`);
  }

  const bedrooms = Number.parseInt(filters.bedrooms, 10);
  if (Number.isFinite(bedrooms)) {
    params.push(bedrooms);
    conditions.push(`bedrooms = $${params.length}`);
  }

  if (filters.furnished && filters.furnished !== 'All') {
    params.push(filters.furnished);
    conditions.push(`furnished = $${params.length}`);
  }

  const minPrice = Number.parseFloat(filters.minPrice);
  if (Number.isFinite(minPrice)) {
    params.push(minPrice);
    conditions.push(`price_lakhs >= $${params.length}`);
  }

  const maxPrice = Number.parseFloat(filters.maxPrice);
  if (Number.isFinite(maxPrice)) {
    params.push(maxPrice);
    conditions.push(`price_lakhs <= $${params.length}`);
  }

  const search = typeof filters.search === 'string' ? filters.search.trim() : '';
  if (search) {
    // Escape the LIKE metacharacters so a literal % or _ in a search box does
    // not silently widen the match to everything.
    const escaped = search.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`);
    params.push(`%${escaped}%`);
    const p = `$${params.length}`;
    conditions.push(`(LOWER(title) LIKE ${p} OR LOWER(location) LIKE ${p} OR LOWER(city) LIKE ${p})`);
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

/** Clamp paging input so a caller cannot ask for the whole table. */
function paging({ limit, offset } = {}) {
  const parsedLimit = Number.parseInt(limit, 10);
  const parsedOffset = Number.parseInt(offset, 10);
  return {
    limit: Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE),
    offset: Math.max(Number.isFinite(parsedOffset) ? parsedOffset : 0, 0),
  };
}

/**
 * One page of listings plus the total matching the same filters.
 * @returns {Promise<{properties: object[], total: number, limit: number, offset: number}>}
 */
async function findProperties(filters = {}) {
  const { clause, params } = buildWhere(filters);
  const { limit, offset } = paging(filters);

  const sql = `
    SELECT * FROM properties
    ${clause}
    ORDER BY created_at DESC
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}
  `;

  const [page, total] = await Promise.all([
    query(sql, [...params, limit, offset]),
    countProperties(filters),
  ]);

  return { properties: page.rows.map(toProperty), total, limit, offset };
}

async function findPropertyById(id) {
  return toProperty(await queryOne('SELECT * FROM properties WHERE id = $1', [id]));
}

/**
 * Count matching the given filters. With no arguments this counts approved
 * listings only — the seed script relies on that to decide whether to run.
 */
async function countProperties(filters = {}) {
  const { clause, params } = buildWhere(filters);
  const row = await queryOne(`SELECT COUNT(*)::int AS n FROM properties ${clause}`, params);
  return row ? row.n : 0;
}

/**
 * Insert or update a listing.
 *
 * `sellerId` must come from the authenticated session. It is a separate
 * argument rather than a field on `p` so that spreading a request body into
 * this function cannot set it.
 */
async function insertProperty(p, sellerId = null) {
  const now = Date.now();
  const id = p.id || `prop-${now}-${crypto.randomBytes(3).toString('hex')}`;

  const sql = `
    INSERT INTO properties (
      id, seller_id, title, description, city, location, address,
      lat, lng, price_lakhs, area_sqft, bedrooms, bathrooms,
      age_years, parking, floor, total_floors, furnished, status,
      is_featured, images, amenities, nearby_facilities, ai_metrics,
      seller_name, seller_phone, seller_email, documents,
      created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13,
      $14, $15, $16, $17, $18, $19,
      $20, $21, $22, $23, $24,
      $25, $26, $27, $28,
      $29, $30
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      description = EXCLUDED.description,
      price_lakhs = EXCLUDED.price_lakhs,
      status = EXCLUDED.status,
      images = EXCLUDED.images,
      documents = EXCLUDED.documents,
      ai_metrics = EXCLUDED.ai_metrics,
      updated_at = EXCLUDED.updated_at
    RETURNING *;
  `;

  const params = [
    id,
    sellerId,
    p.title,
    p.description || '',
    p.city,
    p.location,
    p.address || '',
    num(p.lat, null),
    num(p.lng, null),
    num(p.price_lakhs),
    num(p.area_sqft),
    num(p.bedrooms, 1),
    num(p.bathrooms, 1),
    num(p.age_years),
    num(p.parking, 1),
    num(p.floor, 1),
    num(p.total_floors, 1),
    p.furnished || 'Semi-Furnished',
    // Falls back to the column default rather than to 'Approved': an
    // unreviewed listing must not go live.
    p.status || 'Pending',
    !!p.isFeatured,
    JSON.stringify(p.images || []),
    JSON.stringify(p.amenities || []),
    JSON.stringify(p.nearby_facilities || {}),
    JSON.stringify({
      predicted_price_5y: p.predicted_price_5y ?? null,
      roi_5y_pct: p.roi_5y_pct ?? null,
      ai_rating: p.ai_rating ?? null,
      crime_score: p.crime_score ?? null,
    }),
    p.seller?.name || '',
    p.seller?.phone || '',
    p.seller?.email || '',
    JSON.stringify(p.documents || []),
    num(p.createdAt, now),
    now,
  ];

  const res = await query(sql, params);
  return toProperty(res.rows[0]);
}

async function updatePropertyStatus(id, status) {
  const res = await query(
    'UPDATE properties SET status = $1, updated_at = $2 WHERE id = $3 RETURNING *',
    [status, Date.now(), id]
  );
  return toProperty(res.rows[0]);
}

async function updatePropertyAgent(id, agentId) {
  const res = await query(
    'UPDATE properties SET assigned_agent_id = $1, updated_at = $2 WHERE id = $3 RETURNING *',
    [agentId || null, Date.now(), id]
  );
  return toProperty(res.rows[0]);
}

/**
 * The approved catalogue for the AI tool layer, which filters and sorts in JS.
 * Bounded by AI_CATALOGUE_CAP — see the note on that constant.
 */
async function loadApproved() {
  const res = await query(
    `SELECT * FROM properties WHERE status = 'Approved' ORDER BY created_at DESC LIMIT $1`,
    [AI_CATALOGUE_CAP]
  );
  return res.rows.map(toProperty);
}

/** Listing counts per city, busiest first. */
async function cityCounts() {
  const res = await query(`
    SELECT city, COUNT(*)::int AS listings
    FROM properties
    WHERE status = 'Approved'
    GROUP BY city
    ORDER BY listings DESC, city ASC
  `);
  return res.rows.map((r) => ({ city: r.city, listings: r.listings }));
}

/** Listing counts per locality, optionally within one city. */
async function localityCounts(city) {
  const scoped = city && city !== 'All';
  const res = await query(
    `SELECT location, COUNT(*)::int AS listings
     FROM properties
     WHERE status = 'Approved' AND location <> ''
     ${scoped ? 'AND LOWER(city) = LOWER($1)' : ''}
     GROUP BY location
     ORDER BY listings DESC, location ASC`,
    scoped ? [city] : []
  );
  return res.rows.map((r) => ({ name: r.location, count: r.listings }));
}

// ------------------------------------------------------------------ wishlist

/**
 * Add if absent, remove if present.
 *
 * DELETE-then-INSERT rather than a read followed by a branch: two concurrent
 * taps on the save button cannot both see "absent" and double-insert, because
 * the UNIQUE (user_id, property_id) constraint plus DO NOTHING makes the
 * insert idempotent.
 */
async function toggleWishlist(userId, propertyId) {
  const removed = await query(
    'DELETE FROM wishlists WHERE user_id = $1 AND property_id = $2',
    [userId, propertyId]
  );
  if (removed.rowCount > 0) return { saved: false };

  try {
    await query(
      `INSERT INTO wishlists (id, user_id, property_id, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, property_id) DO NOTHING`,
      [crypto.randomUUID(), userId, propertyId, Date.now()]
    );
  } catch (err) {
    // 23503 = foreign key violation: the property id does not exist.
    if (err.code === '23503') {
      const e = new Error('Unknown property');
      e.status = 400;
      throw e;
    }
    throw err;
  }
  return { saved: true };
}

async function listWishlistIds(userId) {
  const res = await query('SELECT property_id FROM wishlists WHERE user_id = $1', [userId]);
  return res.rows.map((r) => r.property_id);
}

/** The saved listings themselves, newest save first. */
async function listWishlistProperties(userId) {
  const res = await query(
    `SELECT p.* FROM wishlists w
     JOIN properties p ON p.id = w.property_id
     WHERE w.user_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  );
  return res.rows.map(toProperty);
}

/**
 * Fold a set of ids into a user's wishlist without removing anything.
 * Used once at login to carry over a list saved before signing in. Unknown
 * ids are dropped rather than failing the whole merge — a stale id in
 * localStorage must not block the rest.
 */
async function mergeWishlist(userId, propertyIds = []) {
  const ids = [...new Set(propertyIds.filter((id) => typeof id === 'string' && id))];
  if (ids.length === 0) return listWishlistIds(userId);

  await query(
    `INSERT INTO wishlists (id, user_id, property_id, created_at)
     SELECT gen_random_uuid()::text, $1, p.id, $2
     FROM properties p WHERE p.id = ANY($3::text[])
     ON CONFLICT (user_id, property_id) DO NOTHING`,
    [userId, Date.now(), ids]
  );

  return listWishlistIds(userId);
}

// --------------------------------------------------------------------- admin

async function getAdminMetrics() {
  const [properties, users, revenue] = await Promise.all([
    queryOne(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'Approved')::int AS approved,
        COUNT(*) FILTER (WHERE status = 'Pending')::int  AS pending,
        COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected
      FROM properties
    `),
    queryOne(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE role = 'Seller')::int AS sellers,
        COUNT(*) FILTER (WHERE role = 'Buyer')::int  AS buyers
      FROM users
    `),
    // Real settled payments. No payment gateway is wired up yet, so this is
    // legitimately 0 — which is the honest number to show.
    queryOne(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM payment_records WHERE status = 'Success'
    `),
  ]);

  return {
    totalProperties: properties?.total ?? 0,
    approvedProperties: properties?.approved ?? 0,
    pendingProperties: properties?.pending ?? 0,
    rejectedProperties: properties?.rejected ?? 0,
    totalUsers: users?.total ?? 0,
    activeSellers: users?.sellers ?? 0,
    totalBuyers: users?.buyers ?? 0,
    // Rupees in the table, lakhs on the dashboard.
    platformRevenueLakhs: Math.round((num(revenue?.total) / 100000) * 100) / 100,
  };
}

module.exports = {
  toProperty,
  buildWhere,
  paging,
  findProperties,
  findPropertyById,
  countProperties,
  insertProperty,
  updatePropertyStatus,
  updatePropertyAgent,
  loadApproved,
  cityCounts,
  localityCounts,
  toggleWishlist,
  listWishlistIds,
  listWishlistProperties,
  mergeWishlist,
  getAdminMetrics,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
};

// --------------------------------------------------------------- self-check
// node db/properties.js   — pure-function checks, no database needed.
if (require.main === module) {
  const assert = require('assert');

  // A public read is pinned to Approved even when no status is asked for.
  assert.ok(buildWhere({}).clause.includes('status = $1'), 'default status condition');
  assert.strictEqual(buildWhere({}).params[0], 'Approved', 'defaults to Approved');

  // Only the explicit opt-out drops the status filter.
  assert.strictEqual(buildWhere({ status: 'all' }).clause, '', 'status:all has no conditions');
  assert.strictEqual(buildWhere({ status: 'Pending' }).params[0], 'Pending', 'explicit status honoured');

  // Placeholders must stay in step with the params array, or Postgres binds
  // the wrong value to the wrong column.
  const w = buildWhere({ city: 'Bhopal', bedrooms: '2', maxPrice: '90', search: 'nagar' });
  assert.deepStrictEqual(w.params, ['Approved', 'Bhopal', 2, 90, '%nagar%'], 'params in order');
  for (let i = 1; i <= w.params.length; i += 1) {
    assert.ok(w.clause.includes(`$${i}`), `clause references $${i}`);
  }
  assert.ok(!w.clause.includes(`$${w.params.length + 1}`), 'no placeholder past the params');

  // The search term is bound, never interpolated.
  const inj = buildWhere({ search: "'; DROP TABLE properties; --" });
  assert.ok(!inj.clause.includes('DROP'), 'search term is not interpolated into SQL');
  assert.ok(inj.params[1].includes('drop table properties'), 'search term is a bound parameter');

  // LIKE metacharacters are escaped so they match literally.
  assert.strictEqual(buildWhere({ search: '50%' }).params[1], '%50\\%%', 'escapes % in a search term');
  assert.strictEqual(buildWhere({ search: 'a_b' }).params[1], '%a\\_b%', 'escapes _ in a search term');

  // Garbage numerics are dropped rather than becoming NaN in the SQL.
  assert.deepStrictEqual(buildWhere({ bedrooms: 'All', maxPrice: 'abc' }).params, ['Approved'], 'ignores unparseable numbers');

  // Paging is clamped at both ends.
  assert.strictEqual(paging({}).limit, DEFAULT_PAGE_SIZE, 'default page size');
  assert.strictEqual(paging({ limit: 5000 }).limit, MAX_PAGE_SIZE, 'limit clamped to max');
  assert.strictEqual(paging({ limit: 0 }).limit, 1, 'limit floored at 1');
  assert.strictEqual(paging({ offset: -20 }).offset, 0, 'negative offset floored');
  assert.strictEqual(paging({ limit: '12', offset: '24' }).limit, 12, 'numeric strings parsed');

  // A row maps to the shape the UI reads, with NUMERIC strings turned into
  // numbers and missing AI figures left null rather than invented.
  const mapped = toProperty({
    id: 'prop-1', title: 'T', city: 'Bhopal', location: 'MP Nagar',
    price_lakhs: '58.50', area_sqft: '1150', bedrooms: '2', status: 'Approved',
    images: '["a.jpg"]', amenities: null, documents: null, nearby_facilities: '{"school_dist_m":600}',
    ai_metrics: '{}', seller_name: 'A', seller_phone: '+91', seller_email: 'a@b.c',
    created_at: '1700000000000', updated_at: '1700000000000',
  });
  assert.strictEqual(mapped.price_lakhs, 58.5, 'NUMERIC parsed to a number');
  assert.strictEqual(mapped.bedrooms, 2, 'bedrooms parsed to a number');
  assert.strictEqual(mapped.createdAt, 1700000000000, 'BIGINT parsed to a number');
  assert.deepStrictEqual(mapped.images, ['a.jpg'], 'JSONB string parsed');
  assert.deepStrictEqual(mapped.amenities, [], 'null JSONB array becomes []');
  assert.deepStrictEqual(mapped.documents, [], 'null documents becomes []');
  assert.strictEqual(mapped.nearby_facilities.school_dist_m, 600, 'JSONB object parsed');
  assert.strictEqual(mapped.ai_rating, null, 'absent AI rating stays null, not a default score');
  assert.strictEqual(mapped.roi_5y_pct, null, 'absent ROI stays null');
  assert.deepStrictEqual(mapped.seller, { name: 'A', phone: '+91', email: 'a@b.c' }, 'seller contact mapped');
  assert.strictEqual(toProperty(null), null, 'null row maps to null');

  console.log('db/properties.js: all checks passed');
}

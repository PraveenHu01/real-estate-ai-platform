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

// The map draws every match at once, so it cannot use MAX_PAGE_SIZE — but it
// also must not be an unbounded SELECT. This ceiling sits well above the
// current catalogue; findMapPins reports when it clips so the UI can say so
// rather than quietly drawing a subset.
const MAX_MAP_PINS = 2000;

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
 * Narrow a WHERE clause to rows that can actually be plotted.
 *
 * Split out from findMapPins so the composition is checkable without a
 * database. buildWhere returns '' when it has no conditions, and AND-ing onto
 * an empty string would emit `WHERE AND ...` — invalid SQL — so both branches
 * are built explicitly and both are asserted in the self-check below.
 */
function withMappableCoords(clause) {
  const geo = 'lat IS NOT NULL AND lng IS NOT NULL AND lat <> 0 AND lng <> 0';
  return clause ? `${clause} AND ${geo}` : `WHERE ${geo}`;
}

/**
 * Every listing matching `filters` that can actually be drawn on a map.
 *
 * Deliberately not findProperties with a large limit. The map needs the whole
 * result set at once, which MAX_PAGE_SIZE forbids, and it needs almost none of
 * each row: description, images, amenities and documents would turn a
 * 600-listing response into megabytes of payload the map never reads. Only the
 * columns a pin and its popup render are selected, and only the first photo —
 * `images->>0` rather than the whole JSONB array.
 *
 * buildWhere is shared with findProperties so the two views can never disagree
 * about what the filters mean, and so the status = 'Approved' invariant applies
 * here too: an unapproved listing must not surface as a pin.
 *
 * Rows without usable coordinates are excluded in SQL. toProperty() coerces a
 * NULL lat/lng to 0, so a listing that was never geocoded would otherwise be
 * drawn at (0, 0) — in the Atlantic off West Africa — as a pin a buyer can
 * click and open.
 *
 * @returns {Promise<{pins: object[], capped: boolean}>}
 */
async function findMapPins(filters = {}) {
  const { clause, params } = buildWhere(filters);

  const { rows } = await query(
    `SELECT id, title, city, location, lat, lng, price_lakhs, area_sqft,
            bedrooms, bathrooms, furnished, images->>0 AS thumb
       FROM properties
       ${withMappableCoords(clause)}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1}`,
    [...params, MAX_MAP_PINS + 1],
  );

  // Asking for one row beyond the cap detects a clipped set without a second
  // COUNT query.
  const capped = rows.length > MAX_MAP_PINS;
  const pins = (capped ? rows.slice(0, MAX_MAP_PINS) : rows).map((row) => ({
    id: row.id,
    title: row.title,
    city: row.city,
    location: row.location,
    lat: num(row.lat),
    lng: num(row.lng),
    price_lakhs: num(row.price_lakhs),
    area_sqft: num(row.area_sqft),
    bedrooms: num(row.bedrooms, 1),
    bathrooms: num(row.bathrooms, 1),
    furnished: row.furnished,
    thumb: row.thumb || '',
  }));

  return { pins, capped };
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

// Columns an owner may change. Everything security-relevant is absent by
// design: status, is_featured, seller_id, assigned_agent_id and the ai_metrics
// block are set by the server or by an Admin, never by the listing's owner.
const OWNER_EDITABLE = {
  title: 'title',
  description: 'description',
  city: 'city',
  location: 'location',
  address: 'address',
  lat: 'lat',
  lng: 'lng',
  price_lakhs: 'price_lakhs',
  area_sqft: 'area_sqft',
  bedrooms: 'bedrooms',
  bathrooms: 'bathrooms',
  age_years: 'age_years',
  parking: 'parking',
  floor: 'floor',
  total_floors: 'total_floors',
  furnished: 'furnished',
};

/**
 * Build the SET list for an owner edit. Pure, like buildWhere, so the
 * placeholder/param alignment can be asserted without a database — a mismatch
 * here binds the wrong value to the wrong column.
 *
 * Returns the two trailing params (id, sellerId) already appended, so the caller
 * cannot forget the ownership predicate.
 */
function buildOwnerUpdate(id, sellerId, fields = {}, extras = {}) {
  const sets = [];
  const params = [];

  for (const [key, column] of Object.entries(OWNER_EDITABLE)) {
    if (fields[key] === undefined) continue;
    params.push(fields[key]);
    sets.push(`${column} = $${params.length}`);
  }

  // The owner's own contact details, which live in flat columns but arrive
  // nested under `seller` from the listing schema.
  for (const [key, column] of Object.entries({ name: 'seller_name', phone: 'seller_phone', email: 'seller_email' })) {
    if (extras.seller?.[key] === undefined) continue;
    params.push(extras.seller[key]);
    sets.push(`${column} = $${params.length}`);
  }

  for (const key of ['images', 'amenities', 'documents', 'nearby_facilities']) {
    if (extras[key] === undefined) continue;
    params.push(JSON.stringify(extras[key]));
    sets.push(`${key} = $${params.length}::jsonb`);
  }

  // The projection is one JSONB blob, not four columns — writing the four keys
  // as if they were columns silently dropped them, leaving the ROI on the card
  // describing the previous price after an edit. Replaced whole because the
  // caller recomputes all four together from the same inputs.
  if (extras.ai_metrics !== undefined) {
    params.push(JSON.stringify({
      predicted_price_5y: extras.ai_metrics.predicted_price_5y ?? null,
      roi_5y_pct: extras.ai_metrics.roi_5y_pct ?? null,
      ai_rating: extras.ai_metrics.ai_rating ?? null,
      crime_score: extras.ai_metrics.crime_score ?? null,
    }));
    sets.push(`ai_metrics = $${params.length}::jsonb`);
  }

  if (sets.length === 0) {
    const e = new Error('No editable fields supplied');
    e.status = 400;
    throw e;
  }

  // An edit invalidates the review that approved the previous version: without
  // this, an owner could get a modest listing approved and then rewrite its
  // price and description.
  params.push('Pending');
  sets.push(`status = $${params.length}`);

  params.push(Date.now());
  sets.push(`updated_at = $${params.length}`);

  params.push(id, sellerId);
  const sql = `UPDATE properties SET ${sets.join(', ')}
     WHERE id = $${params.length - 1} AND seller_id = $${params.length}
     RETURNING *`;

  return { sql, params };
}

/**
 * Update one listing the caller owns.
 *
 * Scoped by seller_id in the WHERE clause rather than checked beforehand: a
 * separate ownership SELECT would leave a window between check and write, and
 * would also need its own not-found branch. A non-owner simply matches no row
 * and gets null, which the controller reports as 404 — so this does not confirm
 * that someone else's listing id exists.
 */
async function updateProperty(id, sellerId, fields = {}, extras = {}) {
  const { sql, params } = buildOwnerUpdate(id, sellerId, fields, extras);
  const res = await query(sql, params);
  return toProperty(res.rows[0]);
}

/** Delete one listing the caller owns. Same seller_id scoping as updateProperty. */
async function deleteProperty(id, sellerId) {
  const res = await query(
    'DELETE FROM properties WHERE id = $1 AND seller_id = $2 RETURNING id',
    [id, sellerId]
  );
  return res.rows.length > 0;
}

/**
 * Owner-driven status change, limited to the two terminal states a seller
 * legitimately owns: the property sold, or it rented. Approval states stay with
 * the Admin — otherwise this would be the self-approval hole again.
 */
const OWNER_SETTABLE_STATUS = ['Sold', 'Rented'];

async function setOwnStatus(id, sellerId, status) {
  if (!OWNER_SETTABLE_STATUS.includes(status)) {
    const e = new Error(`status must be one of: ${OWNER_SETTABLE_STATUS.join(', ')}`);
    e.status = 400;
    throw e;
  }
  const res = await query(
    'UPDATE properties SET status = $1, updated_at = $2 WHERE id = $3 AND seller_id = $4 RETURNING *',
    [status, Date.now(), id, sellerId]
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
  findMapPins,
  withMappableCoords,
  insertProperty,
  updatePropertyStatus,
  updatePropertyAgent,
  updateProperty,
  buildOwnerUpdate,
  deleteProperty,
  setOwnStatus,
  OWNER_EDITABLE,
  OWNER_SETTABLE_STATUS,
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
  MAX_MAP_PINS,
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

  // The map's WHERE composes onto buildWhere's output without ever emitting
  // `WHERE AND`, in both the has-conditions and no-conditions cases.
  const mapWhere = withMappableCoords(buildWhere({}).clause);
  assert.ok(mapWhere.startsWith('WHERE status = $1'), 'map where keeps the status condition');
  assert.ok(mapWhere.includes('AND lat IS NOT NULL'), 'map where adds the coordinate guard');
  assert.ok(!mapWhere.includes('WHERE AND'), 'no dangling AND after WHERE');
  assert.strictEqual(
    withMappableCoords(''),
    'WHERE lat IS NOT NULL AND lng IS NOT NULL AND lat <> 0 AND lng <> 0',
    'an empty clause still produces a valid WHERE',
  );
  // (0, 0) is excluded, not just NULL: toProperty coerces a missing coordinate
  // to 0, which would otherwise plot in the Atlantic as a clickable pin.
  assert.ok(mapWhere.includes('lat <> 0') && mapWhere.includes('lng <> 0'), 'null island excluded');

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

  // --- owner edits ---------------------------------------------------------
  // Every owner update must be scoped to the owner. If this predicate is ever
  // dropped, any signed-in user can rewrite any listing, so it is asserted
  // rather than left to review.
  const upd = buildOwnerUpdate('prop-1', 'seller-9', { title: 'New title', price_lakhs: 72 });
  assert.ok(/WHERE id = \$\d+ AND seller_id = \$\d+/.test(upd.sql), 'update is scoped by seller_id');
  assert.strictEqual(upd.params[upd.params.length - 2], 'prop-1', 'id is the second-to-last param');
  assert.strictEqual(upd.params[upd.params.length - 1], 'seller-9', 'sellerId is the last param');

  // Placeholders must stay in step with the params array.
  for (let i = 1; i <= upd.params.length; i += 1) {
    assert.ok(upd.sql.includes(`$${i}`), `update clause references $${i}`);
  }
  assert.ok(!upd.sql.includes(`$${upd.params.length + 1}`), 'no placeholder past the params');

  // An edit always returns the listing to review.
  assert.ok(upd.sql.includes('status = $'), 'update resets status');
  assert.ok(upd.params.includes('Pending'), 'status is reset to Pending, not left Approved');

  // Fields an owner must not control are ignored even when supplied.
  const hostile = buildOwnerUpdate('prop-1', 'seller-9', {
    title: 'ok', status: 'Approved', is_featured: true, seller_id: 'someone-else',
    assigned_agent_id: 'agent-1', ai_rating: 9.9,
  });
  const hostileSetClause = hostile.sql.split('WHERE')[0];
  assert.ok(!hostileSetClause.includes('is_featured'), 'owner cannot self-feature');
  assert.ok(!hostileSetClause.includes('seller_id ='), 'owner cannot reassign ownership');
  assert.ok(!hostileSetClause.includes('assigned_agent_id'), 'owner cannot assign an agent');
  assert.ok(!hostileSetClause.includes('ai_rating'), 'owner cannot set its own AI rating');
  assert.strictEqual(hostile.params.filter((p) => p === 'Approved').length, 0,
    'a supplied status:Approved never reaches the params');

  // JSONB columns are cast, and their values bound as JSON text.
  const withJson = buildOwnerUpdate('prop-1', 'seller-9', {}, { images: ['https://x/a.jpg'] });
  assert.ok(withJson.sql.includes('images = $1::jsonb'), 'images cast to jsonb');
  assert.strictEqual(withJson.params[0], '["https://x/a.jpg"]', 'images bound as JSON text');

  // The projection is one JSONB blob. Passing its four keys as if they were
  // columns dropped them silently, so a price edit left the old ROI on the card.
  const withAi = buildOwnerUpdate('prop-1', 'seller-9', { price_lakhs: 90 }, {
    ai_metrics: { predicted_price_5y: 130, roi_5y_pct: 44.4, ai_rating: 8.1, crime_score: 2 },
  });
  assert.ok(withAi.sql.includes('ai_metrics = $'), 'recomputed projection is written');
  assert.ok(withAi.sql.includes('::jsonb'), 'projection written as jsonb');
  assert.deepStrictEqual(
    JSON.parse(withAi.params.find((p) => typeof p === 'string' && p.includes('roi_5y_pct'))),
    { predicted_price_5y: 130, roi_5y_pct: 44.4, ai_rating: 8.1, crime_score: 2 },
    'all four projection keys reach the row',
  );
  // A price change with no recompute must not silently keep a stale projection
  // column around — there is no such column, which is the point of this check.
  assert.ok(!buildOwnerUpdate('p', 's', { price_lakhs: 90 }).sql.includes('roi_5y_pct'),
    'roi is never written as a bare column');

  // Owner contact details are flat columns fed from the nested seller object.
  const withSeller = buildOwnerUpdate('prop-1', 'seller-9', {}, { seller: { phone: '+919876543210' } });
  assert.ok(withSeller.sql.includes('seller_phone = $1'), 'seller.phone maps to seller_phone');
  assert.strictEqual(withSeller.params[0], '+919876543210', 'phone bound');
  assert.ok(!withSeller.sql.split('WHERE')[0].includes('seller_id'), 'the nested seller cannot touch seller_id');

  // An empty patch is a client error, not an UPDATE with an empty SET list
  // (which is a syntax error Postgres would reject at run time).
  assert.throws(() => buildOwnerUpdate('prop-1', 'seller-9', {}, {}), /No editable fields/,
    'empty patch rejected before it reaches Postgres');

  console.log('db/properties.js: all checks passed');
}

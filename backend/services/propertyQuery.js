const { loadApproved, cityCounts, localityCounts } = require('../db/properties');

// Data-access layer behind the AI's tool calls.
//
// Every function here is reachable by the LLM, so each one is read-only,
// returns a bounded number of rows, and strips fields the model has no use
// for (images, documents, seller contact details). The model never sees a
// raw query — it passes structured filters and gets back projected rows.

const MAX_ROWS = 12;

/**
 * Fields the model actually reasons over. Keeps tool results small.
 *
 * `withMedia` adds the display fields the property cards need. It stays off
 * for LLM tool calls — image URLs are pure token cost the model cannot use —
 * and on for HTTP callers that render the rows.
 */
function project(p, { withMedia = false } = {}) {
  const base = {
    id: p.id || String(p._id),
    title: p.title,
    city: p.city,
    location: p.location,
    price_lakhs: p.price_lakhs,
    area_sqft: p.area_sqft,
    // area_sqft can be 0 on a sparsely filled listing; dividing by it yields
    // Infinity, which JSON.stringify turns into null with no explanation.
    price_per_sqft: p.area_sqft ? Math.round((p.price_lakhs * 100000) / p.area_sqft) : null,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    age_years: p.age_years,
    furnished: p.furnished,
    roi_5y_pct: p.roi_5y_pct,
    ai_rating: p.ai_rating,
    crime_score: p.crime_score,
    school_dist_m: p.nearby_facilities?.school_dist_m,
    hospital_dist_m: p.nearby_facilities?.hospital_dist_m,
    metro_dist_m: p.nearby_facilities?.metro_dist_m,
  };

  if (!withMedia) return base;

  const address = p.address || `${p.location}, ${p.city}`;
  const gmap = p.google_maps_url || (p.lat && p.lng 
    ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` 
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`);

  return {
    ...base,
    _id: p._id,
    address,
    lat: p.lat,
    lng: p.lng,
    google_maps_url: gmap,
    // image_type and ai_image_caption used to be sent from here. The caption was
    // a template string reading "AI Visual Inspection: Verified <n>BHK ... in
    // <locality>" — no image was inspected and nothing was verified — and
    // image_type defaulted to 'real' for every row regardless. Nothing renders
    // either field any more.
    images: p.images,
    description: p.description,
    isFeatured: p.isFeatured,
    predicted_price_5y: p.predicted_price_5y,
    nearby_facilities: p.nearby_facilities,
    // Both are inputs to the trained valuation model, so the recommendation
    // route needs them present to value a listing on its real attributes
    // rather than on the defaults. They stay out of `base` because LLM tool
    // calls never reason over them.
    parking: p.parking,
    floor: p.floor,
  };
}

/**
 * Read the approved catalogue.
 *
 * This used to read MongoDB and fall back to the in-memory seed set, while the
 * write path wrote to Postgres. A newly created listing was therefore invisible
 * to every AI tool, to the city filter and to the locality suggestions — the
 * single cause of "my listing disappeared". There is one store now.
 *
 * A database failure propagates rather than falling back to seed rows: the
 * caller turns it into an error the user can see. Answering with seed data
 * would describe listings that do not exist.
 */
async function loadAll() {
  return loadApproved();
}

/**
 * Structured property search. Every filter is optional; omitted filters do
 * not constrain the result. Results are ranked by the requested sort and
 * capped at MAX_ROWS.
 */
async function searchProperties(filters = {}) {
  const {
    city,
    location,
    min_price_lakhs,
    max_price_lakhs,
    bedrooms,
    min_area_sqft,
    furnished,
    max_school_dist_m,
    max_hospital_dist_m,
    max_metro_dist_m,
    max_crime_score,
    sort_by = 'ai_rating',
    limit = MAX_ROWS,
    with_media = false,
  } = filters;

  const all = await loadAll();

  const matched = all.filter((p) => {
    if (city && city !== 'All' && p.city.toLowerCase() !== String(city).toLowerCase()) return false;
    if (location && !p.location.toLowerCase().includes(String(location).toLowerCase())) return false;
    if (min_price_lakhs != null && p.price_lakhs < min_price_lakhs) return false;
    if (max_price_lakhs != null && p.price_lakhs > max_price_lakhs) return false;
    if (bedrooms != null && p.bedrooms !== Number(bedrooms)) return false;
    if (min_area_sqft != null && p.area_sqft < min_area_sqft) return false;
    if (furnished && p.furnished !== furnished) return false;

    const f = p.nearby_facilities || {};
    if (max_school_dist_m != null && (f.school_dist_m ?? Infinity) > max_school_dist_m) return false;
    if (max_hospital_dist_m != null && (f.hospital_dist_m ?? Infinity) > max_hospital_dist_m) return false;
    if (max_metro_dist_m != null && (f.metro_dist_m ?? Infinity) > max_metro_dist_m) return false;
    if (max_crime_score != null && (p.crime_score ?? 0) > max_crime_score) return false;

    return true;
  });

  const sorters = {
    ai_rating: (a, b) => (b.ai_rating ?? 0) - (a.ai_rating ?? 0),
    roi_5y_pct: (a, b) => (b.roi_5y_pct ?? 0) - (a.roi_5y_pct ?? 0),
    price_low_to_high: (a, b) => a.price_lakhs - b.price_lakhs,
    price_high_to_low: (a, b) => b.price_lakhs - a.price_lakhs,
    area_sqft: (a, b) => b.area_sqft - a.area_sqft,
    newest: (a, b) => (a.age_years ?? 0) - (b.age_years ?? 0),
  };
  matched.sort(sorters[sort_by] || sorters.ai_rating);

  const capped = Math.min(Number(limit) || MAX_ROWS, MAX_ROWS);
  return {
    total_matches: matched.length,
    returned: Math.min(matched.length, capped),
    properties: matched.slice(0, capped).map((p) => project(p, { withMedia: with_media })),
  };
}

/** Full detail for one listing the model already found via search. */
async function getPropertyDetails(propertyId) {
  const all = await loadAll();
  const found = all.find((p) => p.id === propertyId || String(p._id) === propertyId);
  if (!found) return { found: false, message: `No property with id ${propertyId}` };

  return {
    found: true,
    property: {
      // floor and parking now come from the withMedia projection.
      ...project(found, { withMedia: true }),
      address: found.address,
      amenities: found.amenities,
      total_floors: found.total_floors,
    },
  };
}

/**
 * City-level aggregates so the model can answer comparison questions
 * ("which city has the best ROI?") without pulling every row.
 */
async function getMarketStats(city) {
  const all = await loadAll();
  const scope = city && city !== 'All'
    ? all.filter((p) => p.city.toLowerCase() === String(city).toLowerCase())
    : all;

  if (scope.length === 0) return { city: city || 'All', listings: 0 };

  // Only average over listings that actually carry the figure. AI metrics are
  // nullable — a listing whose projection has not been computed would drag the
  // average toward zero if counted as 0, reporting a market as worse than it is.
  const avg = (fn) => {
    const vals = scope.map(fn).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (vals.length === 0) return null;
    return vals.reduce((sum, v) => sum + v, 0) / vals.length;
  };
  const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

  return {
    city: city || 'All India',
    listings: scope.length,
    avg_price_lakhs: round1(avg((p) => p.price_lakhs)),
    min_price_lakhs: Math.min(...scope.map((p) => p.price_lakhs)),
    max_price_lakhs: Math.max(...scope.map((p) => p.price_lakhs)),
    avg_price_per_sqft: Math.round(avg((p) => (p.area_sqft ? (p.price_lakhs * 100000) / p.area_sqft : null)) || 0),
    avg_roi_5y_pct: round1(avg((p) => p.roi_5y_pct)),
    avg_crime_score: round1(avg((p) => p.crime_score)),
    localities: [...new Set(scope.map((p) => p.location))],
  };
}

/**
 * Every market the platform can offer, not just the ones with live listings.
 *
 * The catalogue only carries a handful of cities, but CITY_PROFILES prices
 * twenty across India. Returning only the former left the recommendation city
 * picker showing five options on a nationwide platform. Cities with no
 * listings come back with `listings: 0` and `modelled: true` so callers can
 * label them honestly rather than implying inventory that does not exist.
 *
 * Catalogue cities sort first by listing count, then the modelled-only
 * markets alphabetically.
 */
async function listCities() {
  const { listProfileCities } = require('../utils/cityProfiles');

  // Counted in SQL rather than over loadAll(): that read is capped at
  // AI_CATALOGUE_CAP, so counting its rows would quietly understate every city
  // once the catalogue outgrows the cap.
  const withListings = (await cityCounts()).map(({ city, listings }) => ({
    city, listings, modelled: false,
  }));

  const live = new Set(withListings.map((c) => c.city));
  const modelledOnly = listProfileCities()
    .filter((name) => !live.has(name))
    .map((name) => ({ city: name, listings: 0, modelled: true }));

  return { cities: [...withListings, ...modelledOnly] };
}

async function listLocalities(city) {
  const { cityLocalities } = require('../utils/cityProfiles');

  const result = (await localityCounts(city)).map(({ name, count }) => ({
    name, count, isLive: true,
  }));

  // Localities we can price but have no listing in yet, so the suggestion box
  // is useful in a market the platform has not sold into.
  if (city && city !== 'All') {
    const known = new Set(result.map((r) => r.name.toLowerCase()));
    for (const name of cityLocalities(city)) {
      if (!known.has(name.toLowerCase())) result.push({ name, count: 0, isLive: false });
    }
  }

  // Live localities first by count, then alphabetically.
  result.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return { city: city || 'All', count: result.length, localities: result };
}

module.exports = { searchProperties, getPropertyDetails, getMarketStats, listCities, listLocalities, MAX_ROWS };


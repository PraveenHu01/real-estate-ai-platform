const { query } = require('../db/postgres');

// Platform analytics, computed from the database.
//
// Every number here used to be a literal in this file: 120 listings in
// Bengaluru, 3,100 searches for Indiranagar, five years of price history. None
// of it came from anywhere. A visitor reading the dashboard was reading fiction
// presented as "real-time market trends".
//
// What can honestly be computed is computed. What cannot is absent rather than
// invented:
//   - Search counts. Nothing logs searches, so there is no "most searched"
//     list. Listing counts by locality are returned instead, under a name that
//     says that is what they are.
//   - Price history. Listings carry one price and a posted date, so the trend
//     is the average asking price of listings posted each year — not a resale
//     index. The response labels it, and a platform with under two years of
//     listings simply returns fewer points.

/** Timestamps are BIGINT ms epoch, so every date_trunc needs the /1000 first. */
const TS = (col) => `to_timestamp(${col} / 1000.0)`;

/** 2 BHK, 3 BHK, ... — grouped so the tail does not become fifty slices. */
const BEDROOM_LABEL = `
  CASE
    WHEN bedrooms IS NULL OR bedrooms < 1 THEN 'Studio / Plot'
    WHEN bedrooms >= 5 THEN '5+ BHK'
    ELSE bedrooms || ' BHK'
  END`;

exports.getAnalytics = async (req, res) => {
  try {
    // One round trip each, all read-only, so they run together.
    const [byCity, trendRows, categories, localities, registrations] = await Promise.all([
      query(`
        SELECT city,
               COUNT(*)::int AS count,
               ROUND(AVG(price_lakhs)::numeric, 1)::float8 AS "avgPrice"
          FROM properties
         WHERE status = 'Approved' AND city <> ''
         GROUP BY city
         ORDER BY count DESC
         LIMIT 12
      `),
      query(`
        SELECT EXTRACT(YEAR FROM ${TS('created_at')})::int AS year,
               city,
               ROUND(AVG(price_lakhs)::numeric, 1)::float8 AS avg_price
          FROM properties
         WHERE status = 'Approved' AND city <> ''
         GROUP BY year, city
         ORDER BY year ASC
      `),
      query(`
        SELECT ${BEDROOM_LABEL} AS name, COUNT(*)::int AS count
          FROM properties
         WHERE status = 'Approved'
         GROUP BY name
         ORDER BY count DESC
      `),
      query(`
        SELECT location, city, COUNT(*)::int AS count
          FROM properties
         WHERE status = 'Approved' AND location <> ''
         GROUP BY location, city
         ORDER BY count DESC
         LIMIT 8
      `),
      // Who signed up when. Aggregate only — no names, no emails — but still
      // internal, so it is admin-only and omitted for everyone else.
      req.user?.role === 'Admin'
        ? query(`
            SELECT to_char(${TS('created_at')}, 'YYYY-MM') AS month,
                   COUNT(*) FILTER (WHERE role = 'Buyer')::int  AS buyers,
                   COUNT(*) FILTER (WHERE role = 'Seller')::int AS sellers
              FROM users
             WHERE ${TS('created_at')} >= now() - interval '12 months'
             GROUP BY month
             ORDER BY month ASC
          `)
        : Promise.resolve(null),
    ]);

    // The trend is one row per (year, city); recharts wants one row per year
    // with a key per city. Only cities that actually have listings appear, and
    // `trendCities` tells the client which lines to draw — it used to hardcode
    // three city names, which drew empty lines for cities with no listings.
    const trendCities = byCity.slice(0, 5).map((r) => r.city);
    const byYear = new Map();
    for (const row of trendRows) {
      if (!trendCities.includes(row.city)) continue;
      if (!byYear.has(row.year)) byYear.set(row.year, { year: String(row.year) });
      byYear.get(row.year)[row.city] = row.avg_price;
    }

    const totalCategorised = categories.reduce((sum, c) => sum + c.count, 0);

    res.json({
      propertiesByCity: byCity,

      priceTrendsYearly: [...byYear.values()],
      trendCities,
      // Said plainly so the chart can caption itself honestly.
      priceTrendBasis: 'Average asking price of listings posted each year',

      propertyCategories: categories.map((c) => ({
        name: c.name,
        count: c.count,
        // Kept for the pie chart, which reads `value`.
        value: totalCategorised ? Math.round((c.count / totalCategorised) * 100) : 0,
      })),

      // Not search volume — nothing tracks that. These are listing counts.
      topLocalities: localities.map((l) => ({
        location: l.city ? `${l.location}, ${l.city}` : l.location,
        count: l.count,
      })),

      // Present only for admins; the page hides the chart when it is absent.
      ...(registrations ? { userRegistrationsMonthly: registrations } : {}),

      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[analytics] query failed:', error.message);
    // No fabricated numbers on the way out either. The page says it could not
    // load rather than showing a chart of nothing labelled as the market.
    res.status(503).json({ message: 'Analytics are temporarily unavailable. Please try again.' });
  }
};

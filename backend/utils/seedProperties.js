// Seed the curated + generated catalogue into Postgres.
//   node utils/seedProperties.js     (or: npm run seed:properties)
//
// Idempotent: rows carry fixed ids, so insertProperty upserts on re-run.
require('dotenv').config();

const { connect, close } = require('../db');
const { insertProperty, countProperties } = require('../db/properties');
const { initialProperties } = require('./seedData');

/**
 * Catalogue rows as the database wants them.
 *
 * Two deliberate differences from the raw seed objects:
 *
 *  - `status: 'Approved'`. insertProperty now defaults to 'Pending' so a real
 *    seller submission cannot go live unreviewed. These rows are curated by us,
 *    not submitted, so they are approved explicitly rather than by accident.
 *  - `documents: []`. The seed lists filenames ("Ownership_Deed.pdf") with no
 *    file behind them, and the listing page renders documents as downloads. An
 *    entry that links nowhere is an invented document, so it is dropped.
 *
 * `seller.userId` in the seed data is ignored: insertProperty takes the seller
 * id as its own argument and these rows belong to no real account.
 */
function forDatabase(prop) {
  return { ...prop, status: 'Approved', documents: [] };
}

async function seedProperties() {
  try {
    await connect();

    // Counts Approved rows only (the default), which is what this guard wants:
    // pending seller submissions must not make the catalogue look seeded.
    const existing = await countProperties();
    console.log(`[seed:properties] Approved listings already in Postgres: ${existing}`);

    if (existing >= initialProperties.length) {
      console.log(`[seed:properties] Already populated (${existing} listings). Skipping.`);
      return;
    }

    console.log(`[seed:properties] Upserting ${initialProperties.length} listings...`);
    let inserted = 0;
    let failed = 0;
    for (const prop of initialProperties) {
      // One bad row must not abandon the remaining thousands half-seeded.
      try {
        await insertProperty(forDatabase(prop));
        inserted += 1;
      } catch (err) {
        failed += 1;
        console.error(`[seed:properties] ${prop.id} failed: ${err.message}`);
      }
    }

    console.log(`[seed:properties] Done: ${inserted} stored, ${failed} failed.`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('[seed:properties] Error:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  seedProperties()
    .then(() => close())
    .then(() => process.exit(process.exitCode || 0));
}

module.exports = { seedProperties };

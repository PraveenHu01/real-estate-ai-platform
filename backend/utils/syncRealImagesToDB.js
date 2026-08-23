// Fast chunked sync of real property images into Postgres.
// Run: node utils/syncRealImagesToDB.js
require('dotenv').config();

const { connect, close } = require('../db');
const pg = require('../db/postgres');
const { initialProperties } = require('./seedData');

async function syncRealImages() {
  try {
    await connect();
    console.log(`[sync:images] Updating ${initialProperties.length} properties with real photo collections...`);

    const chunkSize = 25;
    let updated = 0;

    for (let i = 0; i < initialProperties.length; i += chunkSize) {
      const chunk = initialProperties.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(async (prop) => {
          if (!prop.images || prop.images.length === 0) return;
          const res = await pg.query(
            `UPDATE properties 
             SET images = $1::jsonb, updated_at = $2 
             WHERE id = $3`,
            [JSON.stringify(prop.images), Date.now(), prop.id]
          );
          if (res.rowCount > 0) updated += 1;
        })
      );
      process.stdout.write(`\rProgress: ${Math.min(i + chunkSize, initialProperties.length)}/${initialProperties.length}`);
    }

    console.log(`\n[sync:images] Done! Successfully updated ${updated} properties with unique real photos.`);
  } catch (err) {
    console.error('\n[sync:images] Failed:', err.message);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  syncRealImages()
    .then(() => close())
    .then(() => process.exit(process.exitCode || 0));
}

module.exports = { syncRealImages };

// Seed the three demo accounts with real Argon2id-hashed passwords.
// Run once after the database is migrated: node utils/seedUsers.js
require('dotenv').config();

const { connect, migrate, close } = require('../db');
const { createUser, setEmailVerified, countUsers } = require('../db/users');
const { hashPassword } = require('./password');

const DEMO_USERS = [
  { name: 'Platform Administrator', email: 'admin@realestateai.com', password: 'AdminDemo2026!', role: 'Admin' },
  { name: 'Rahul Verma', email: 'buyer@realestateai.com', password: 'BuyerDemo2026!', role: 'Buyer' },
  { name: 'Rajesh Sharma', email: 'seller@realestateai.com', password: 'SellerDemo2026!', role: 'Seller' },
];

async function seedUsers() {
  try {
    await connect();
    // Tables may not exist yet on a freshly provisioned database.
    await migrate();

    const existing = await countUsers();
    if (existing > 0) {
      console.log(`[seed] Database already has ${existing} users. Skipping seed.`);
      return;
    }

    console.log('[seed] Hashing passwords and creating demo users...');
    for (const u of DEMO_USERS) {
      const passwordHash = await hashPassword(u.password);
      const user = await createUser({
        name: u.name,
        email: u.email,
        passwordHash,
        role: u.role,
        phone: '+91 98765 00000',
      });
      // Seeded demo accounts must be immediately usable from the Login quick-fill buttons.
      await setEmailVerified(user.id);
      console.log(`[seed] Created & verified: ${user.email} (${user.role}) — password: ${u.password}`);
    }

    console.log('[seed] Done. Update the quick-fill buttons to use the new passwords.');
  } catch (err) {
    console.error('[seed] Failed:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  seedUsers()
    .then(() => close())
    .then(() => process.exit(0));
}

module.exports = { seedUsers, DEMO_USERS };

const { query, queryOne } = require('./postgres');

const DEFAULT_AGENCY = {
  id: 'default',
  agencyName: 'Apex Realty Advisory',
  tagline: 'AI-Powered Premier Property & Investment Consulting',
  logoUrl: '',
  primaryColor: '#2563eb',
  phone: '+91 98765 43210',
  whatsapp: '919876543210',
  email: 'contact@apexrealty.com',
  address: 'Floor 4, Cyber City Skyline, Sector 29, Gurugram, India',
  licenseNumber: 'RERA-HR-2024-8849',
  customDomain: '',
  features: {
    whatsapp_inquiry: true,
    brochure_download: true,
    ai_valuation: true,
    agent_routing: true,
    site_visit_booking: true,
  },
  updatedAt: Date.now(),
};

// In-memory cache fallback in case DB is warming up or during development
let memoryAgencySettings = { ...DEFAULT_AGENCY };

function toAgencySettings(row) {
  if (!row) return memoryAgencySettings;
  let features = DEFAULT_AGENCY.features;
  try {
    features = typeof row.features === 'string' ? JSON.parse(row.features) : (row.features || DEFAULT_AGENCY.features);
  } catch {
    features = DEFAULT_AGENCY.features;
  }

  return {
    id: row.id || 'default',
    agencyName: row.agency_name || DEFAULT_AGENCY.agencyName,
    tagline: row.tagline || DEFAULT_AGENCY.tagline,
    logoUrl: row.logo_url || DEFAULT_AGENCY.logoUrl,
    primaryColor: row.primary_color || DEFAULT_AGENCY.primaryColor,
    phone: row.phone || DEFAULT_AGENCY.phone,
    whatsapp: row.whatsapp || DEFAULT_AGENCY.whatsapp,
    email: row.email || DEFAULT_AGENCY.email,
    address: row.address || DEFAULT_AGENCY.address,
    licenseNumber: row.license_number || DEFAULT_AGENCY.licenseNumber,
    customDomain: row.custom_domain || '',
    features,
    updatedAt: Number(row.updated_at) || Date.now(),
  };
}

async function getAgencySettings() {
  try {
    const row = await queryOne('SELECT * FROM agency_settings WHERE id = $1', ['default']);
    if (!row) {
      // Auto-insert default
      await query(
        `INSERT INTO agency_settings (
          id, agency_name, tagline, logo_url, primary_color, phone, whatsapp, email, address, license_number, custom_domain, features, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (id) DO NOTHING`,
        [
          'default',
          DEFAULT_AGENCY.agencyName,
          DEFAULT_AGENCY.tagline,
          DEFAULT_AGENCY.logoUrl,
          DEFAULT_AGENCY.primaryColor,
          DEFAULT_AGENCY.phone,
          DEFAULT_AGENCY.whatsapp,
          DEFAULT_AGENCY.email,
          DEFAULT_AGENCY.address,
          DEFAULT_AGENCY.licenseNumber,
          DEFAULT_AGENCY.customDomain,
          JSON.stringify(DEFAULT_AGENCY.features),
          Date.now(),
        ]
      );
      return DEFAULT_AGENCY;
    }
    const settings = toAgencySettings(row);
    memoryAgencySettings = settings;
    return settings;
  } catch (err) {
    console.warn('[agency] Using cached settings due to DB error:', err.message);
    return memoryAgencySettings;
  }
}

async function updateAgencySettings(updates = {}) {
  const current = await getAgencySettings();
  const merged = {
    ...current,
    ...updates,
    features: {
      ...current.features,
      ...(updates.features || {}),
    },
    updatedAt: Date.now(),
  };

  memoryAgencySettings = merged;

  try {
    await query(
      `INSERT INTO agency_settings (
        id, agency_name, tagline, logo_url, primary_color, phone, whatsapp, email, address, license_number, custom_domain, features, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (id) DO UPDATE SET
        agency_name = EXCLUDED.agency_name,
        tagline = EXCLUDED.tagline,
        logo_url = EXCLUDED.logo_url,
        primary_color = EXCLUDED.primary_color,
        phone = EXCLUDED.phone,
        whatsapp = EXCLUDED.whatsapp,
        email = EXCLUDED.email,
        address = EXCLUDED.address,
        license_number = EXCLUDED.license_number,
        custom_domain = EXCLUDED.custom_domain,
        features = EXCLUDED.features,
        updated_at = EXCLUDED.updated_at`,
      [
        'default',
        merged.agencyName,
        merged.tagline,
        merged.logoUrl,
        merged.primaryColor,
        merged.phone,
        merged.whatsapp,
        merged.email,
        merged.address,
        merged.licenseNumber,
        merged.customDomain,
        JSON.stringify(merged.features),
        merged.updatedAt,
      ]
    );
  } catch (err) {
    console.error('[agency] DB update failed, held in memory:', err.message);
  }

  return merged;
}

module.exports = {
  DEFAULT_AGENCY,
  getAgencySettings,
  updateAgencySettings,
};

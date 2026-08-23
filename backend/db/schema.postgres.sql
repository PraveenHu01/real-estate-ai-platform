-- Auth schema, Postgres flavour (Neon / Supabase / Vercel Postgres).
--
-- Differences from the SQLite original in schema.sql:
--   * Millisecond epoch timestamps are BIGINT, not INTEGER. Date.now() exceeds
--     the 2^31 signed INTEGER ceiling, so INTEGER would overflow on insert.
--   * Flags are real BOOLEANs rather than 0/1 INTEGERs.
--   * Index creation is IF NOT EXISTS so re-running this file is a no-op.
--
-- Apply once per environment with:  npm run db:migrate

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email_hash TEXT NOT NULL UNIQUE,
  email_enc TEXT NOT NULL,
  phone_enc TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Guest','Buyer','Seller','Agent','Admin')) DEFAULT 'Buyer',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_enc TEXT,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until BIGINT,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email_hash ON users(email_hash);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at BIGINT NOT NULL,
  revoked_at BIGINT,
  user_agent TEXT,
  ip TEXT,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at ON refresh_tokens(expires_at);

CREATE TABLE IF NOT EXISTS auth_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  success BOOLEAN NOT NULL,
  detail TEXT,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_events_user_id ON auth_events(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_events_created_at ON auth_events(created_at);
CREATE INDEX IF NOT EXISTS idx_auth_events_event_type ON auth_events(event_type);

CREATE TABLE IF NOT EXISTS verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password','mfa_login')),
  expires_at BIGINT NOT NULL,
  used_at BIGINT,
  created_at BIGINT NOT NULL
);

-- 'mfa_login' was added after the table first shipped. It must be a distinct
-- purpose: the half-authenticated ticket issued between password and TOTP was
-- previously stored as 'reset_password', so it could be replayed against the
-- password-reset endpoint to change a password without the second factor.
-- DROP-then-ADD rather than ADD IF NOT EXISTS, which constraints do not support.
ALTER TABLE verification_tokens DROP CONSTRAINT IF EXISTS verification_tokens_purpose_check;
ALTER TABLE verification_tokens ADD CONSTRAINT verification_tokens_purpose_check
  CHECK (purpose IN ('verify_email','reset_password','mfa_login'));

CREATE INDEX IF NOT EXISTS idx_verification_tokens_token_hash ON verification_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id ON verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_expires_at ON verification_tokens(expires_at);

-- ---------------------------------------------------------------------------
-- 1. Products (Property Listings)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  city TEXT NOT NULL,
  location TEXT NOT NULL,
  address TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  price_lakhs NUMERIC(10, 2) NOT NULL,
  area_sqft NUMERIC(10, 2),
  bedrooms INTEGER DEFAULT 1,
  bathrooms INTEGER DEFAULT 1,
  age_years INTEGER DEFAULT 0,
  parking INTEGER DEFAULT 1,
  floor INTEGER DEFAULT 1,
  total_floors INTEGER DEFAULT 1,
  furnished TEXT CHECK (furnished IN ('Unfurnished', 'Semi-Furnished', 'Fully-Furnished')) DEFAULT 'Semi-Furnished',
  -- New listings default to Pending: an Admin approves before it becomes public.
  status TEXT CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Sold', 'Rented')) DEFAULT 'Pending',
  is_featured BOOLEAN DEFAULT FALSE,
  images JSONB DEFAULT '[]'::jsonb,
  amenities JSONB DEFAULT '[]'::jsonb,
  nearby_facilities JSONB DEFAULT '{}'::jsonb,
  ai_metrics JSONB DEFAULT '{}'::jsonb,
  -- Contact details as entered on the listing form. Kept separate from the
  -- seller's account record: a seller may list on behalf of an owner, and the
  -- account email is encrypted for auth use, not for public display.
  seller_name TEXT,
  seller_phone TEXT,
  seller_email TEXT,
  documents JSONB DEFAULT '[]'::jsonb,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_seller_id ON properties(seller_id);
CREATE INDEX IF NOT EXISTS idx_properties_price_lakhs ON properties(price_lakhs);
-- Every listing query ends in ORDER BY created_at DESC; without this the
-- planner sorts the whole table on each page of results.
CREATE INDEX IF NOT EXISTS idx_properties_created_at ON properties(created_at DESC);
-- The common browse query is status + city together.
CREATE INDEX IF NOT EXISTS idx_properties_status_city ON properties(status, city);

-- Columns added after the table first shipped. ALTER ... IF NOT EXISTS keeps
-- this file idempotent for environments created before they existed.
ALTER TABLE properties ADD COLUMN IF NOT EXISTS seller_name TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS seller_phone TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS seller_email TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '[]'::jsonb;
ALTER TABLE properties ALTER COLUMN status SET DEFAULT 'Pending';

-- Case-insensitive city/locality filters and the LIKE search cannot use a plain
-- b-tree on city. Trigram indexes cover both. pg_trgm ships with Neon,
-- Supabase and Vercel Postgres; if the extension is unavailable the CREATE
-- EXTENSION fails and the two GIN indexes below are skipped — queries still
-- work, just with a sequential scan.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_properties_title_trgm ON properties USING GIN (LOWER(title) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_properties_location_trgm ON properties USING GIN (LOWER(location) gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 2. Wishlists (saved properties, one row per user+property)
-- ---------------------------------------------------------------------------
-- Previously localStorage-only, so a saved list did not survive a device
-- change or a cache clear. The UNIQUE pair makes toggling idempotent: a
-- double-tapped save cannot create duplicates.
CREATE TABLE IF NOT EXISTS wishlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  UNIQUE (user_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_wishlists_user_id ON wishlists(user_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_property_id ON wishlists(property_id);

-- ---------------------------------------------------------------------------
-- 3. Orders (Bookings, Token Advances, Property Purchases)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  order_type TEXT NOT NULL CHECK (order_type IN ('Property_Purchase', 'Site_Visit', 'Token_Booking', 'Service_Fee', 'Subscription')) DEFAULT 'Token_Booking',
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Confirmed', 'Processing', 'Completed', 'Cancelled', 'Refunded')) DEFAULT 'Pending',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  currency TEXT DEFAULT 'INR',
  scheduled_date BIGINT,
  notes TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_property_id ON orders(property_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

-- ---------------------------------------------------------------------------
-- 4. Payment Records (Transactions & Receipts)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_records (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_ref TEXT UNIQUE NOT NULL,
  gateway TEXT NOT NULL CHECK (gateway IN ('Stripe', 'Razorpay', 'PayPal', 'UPI', 'Bank_Transfer', 'Manual')) DEFAULT 'Razorpay',
  amount NUMERIC(12, 2) NOT NULL,
  currency TEXT DEFAULT 'INR',
  status TEXT NOT NULL CHECK (status IN ('Initiated', 'Success', 'Failed', 'Pending', 'Refunded')) DEFAULT 'Pending',
  gateway_response JSONB DEFAULT '{}'::jsonb,
  paid_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payment_records(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_transaction_ref ON payment_records(transaction_ref);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payment_records(status);

-- ---------------------------------------------------------------------------
-- 5. Messages & Conversations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user1_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user2_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  last_message_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_conversations_user1 ON conversations(user1_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user2 ON conversations(user2_id);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  is_ai BOOLEAN DEFAULT FALSE,
  is_read BOOLEAN DEFAULT FALSE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);

-- ---------------------------------------------------------------------------
-- 7. Agency Settings (White-Label & Small Business Customization)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agency_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  agency_name TEXT NOT NULL DEFAULT 'Apex Realty Advisory',
  tagline TEXT DEFAULT 'AI-Powered Premier Property & Investment Consulting',
  logo_url TEXT DEFAULT '',
  primary_color TEXT DEFAULT '#2563eb',
  phone TEXT DEFAULT '+91 98765 43210',
  whatsapp TEXT DEFAULT '919876543210',
  email TEXT DEFAULT 'contact@apexrealty.com',
  address TEXT DEFAULT 'Floor 4, Cyber City Skyline, Sector 29, Gurugram, India',
  license_number TEXT DEFAULT 'RERA-HR-2024-8849',
  custom_domain TEXT DEFAULT '',
  features JSONB DEFAULT '{"whatsapp_inquiry": true, "brochure_download": true, "ai_valuation": true, "agent_routing": true, "site_visit_booking": true}'::jsonb,
  updated_at BIGINT NOT NULL
);

-- ---------------------------------------------------------------------------
-- 8. Leads CRM & Buyer Inquiries
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  property_title TEXT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  inquiry_type TEXT CHECK (inquiry_type IN ('Site_Visit', 'Price_Quote', 'WhatsApp_Click', 'General_Inquiry', 'Brochure_Request')) DEFAULT 'Site_Visit',
  preferred_date TEXT,
  message TEXT,
  budget_range TEXT,
  status TEXT CHECK (status IN ('New', 'Contacted', 'Visit_Scheduled', 'Negotiating', 'Closed', 'Lost')) DEFAULT 'New',
  assigned_agent_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leads_property_id ON leads(property_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_agent ON leads(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at DESC);

-- Columns added for multi-agent brokerage support
ALTER TABLE properties ADD COLUMN IF NOT EXISTS assigned_agent_id TEXT REFERENCES users(id) ON DELETE SET NULL;


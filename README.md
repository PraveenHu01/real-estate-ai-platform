# InvestAI — AI-Powered Real Estate Investment & Advisory Platform

A full-stack, production-hardened real estate investment platform built with **React 18, Node.js/Express, PostgreSQL, Python/FastAPI (Scikit-Learn), Groq/Gemini LLM tool-calling, Leaflet Maps, and Vercel Blob**.

Users can search and map-filter listings, run ML property valuations and 5-year ROI forecasts, compare properties side-by-side, save wishlists synced to PostgreSQL, message sellers, submit properties with direct-to-cloud photo uploads, and manage leads & white-label agency branding from the Admin CRM.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18 (Vite, `React.lazy` route splitting), Tailwind CSS (OLED Dark + Light theme), Recharts, Leaflet + OpenStreetMap |
| **Backend API** | Node.js 24, Express.js, Zod validation, Helmet, express-rate-limit, Nodemailer |
| **Database** | PostgreSQL (`pg` pooled client) — single source of truth for users, sessions, listings, wishlists, chats, leads, and agency settings |
| **Authentication & Security** | Argon2id (`@node-rs/argon2`), HaveIBeenPwned k-anonymity check, HttpOnly JWT cookies with refresh rotation & reuse detection, TOTP 2FA (`qrcode`), AES-256-GCM PII encryption + HMAC-SHA256 email index, `auth_events` audit log |
| **AI & ML** | Groq (`llama-3.3-70b-versatile`) with live catalogue tool-calling + Gemini fallback; Python FastAPI + Scikit-Learn (`train.py` / `app.py`) + portable log-linear Ridge valuation (`valuationModel.json`) shared identically by Node and Python |
| **Storage & Hosting** | Vercel Blob (direct browser uploads via short-lived tokens), Vercel Serverless (`api/index.js`), Docker Compose, Render blueprint, Electron desktop shell (`desktop/`) |

---

## Project Structure

```text
Real Estate AI Platform/
├── api/
│   └── index.js                 # Vercel serverless entrypoint exporting backend/app.js
├── backend/
│   ├── app.js                   # Express wiring (CORS, Helmet, rate limits, routes, health)
│   ├── server.js                # Long-running Node server entrypoint (local / Docker / Render)
│   ├── controllers/             # auth, property, ai, chat, admin, analytics
│   ├── db/                      # Postgres pool, schema.postgres.sql, users, properties, chat, leads, agency
│   ├── middleware/              # authMiddleware (HttpOnly JWT), roleMiddleware (RBAC), rateLimit
│   ├── routes/                  # auth, properties, ai, admin, chat, analytics, upload, agency, leads
│   ├── services/                # groqService (tool-calling), propertyQuery, emailService
│   ├── utils/                   # crypto, password, tokens, totp, audit, sanitize, cityProfiles, valuationModel.js(on), seeders
│   └── verify-auth.js           # Auth & crypto foundation verification suite
├── frontend/
│   ├── src/
│   │   ├── components/          # Navbar, Footer, PropertyCard, PropertyMapSearch, CrimeHeatMap,
│   │   │                        # FacilityDistanceMap, EMICalculator, BrochureGenerator,
│   │   │                        # BulkPropertyUploader, LeadCaptureModal, AIChatbotWidget, ChatModal
│   │   ├── context/             # AuthContext, WishlistContext, ThemeContext, AgencyContext
│   │   ├── hooks/               # useChatThread (REST polling)
│   │   ├── pages/               # Home, Properties, Details, PricePredictor, InvestmentAnalysis,
│   │   │                        # AIRecommendations, Compare, Wishlist, Chat, MyListings,
│   │   │                        # AddProperty, AdminDashboard, Analytics, Login/Register/MFA/Reset
│   │   └── services/api.js      # Axios client with cookie auth & silent refresh interceptor
│   ├── check-theme.html         # Dev-only WCAG 4.5:1 contrast verification harness
│   └── check-ai-chat.html       # Dev-only AI chatbot state-machine verification harness
├── ml-service/
│   ├── app.py                   # FastAPI microservice (/predict-price, /investment-analysis, /recommend-properties, /crime-data)
│   ├── train.py                 # Trains Random Forest + exports shared backend/utils/valuationModel.json
│   ├── predict.py               # PropertyAIEngine (SHA-256 verified model.pkl + valuationModel.json + city profiles)
│   └── ingest_zips.py           # Optional ingestion for city CSV datasets
├── desktop/                     # Electron wrapper (boots local services in dev or loads deployed app)
├── check-env.js                 # Environment & Vercel secret hygiene audit script
├── docker-compose.yml           # Full-stack local containers (Postgres + ML + Backend + Nginx Frontend)
└── vercel.json                  # Unified Vercel SPA + /api serverless routing & security headers
```

---

## Running Locally

### Prerequisites
* **Node.js 24.x**
* **PostgreSQL** (local Postgres or a hosted Neon / Supabase / Vercel Postgres `DATABASE_URL`)
* *(Optional)* **Python 3.11+** for the FastAPI ML microservice

### 1. Install Dependencies
```bash
npm install
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment & Migrate Database
Create `backend/.env` from `backend/.env.example` and set at least `DATABASE_URL`:
```bash
cd backend
npm run db:migrate       # Applies db/schema.postgres.sql (idempotent)
npm run seed:users       # Seeds verified demo Buyer / Seller / Admin accounts
npm run seed:properties  # Seeds the Indian real estate property catalogue
```
> Auth secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `EMAIL_HMAC_KEY`) are auto-generated in `backend/.env` in development. In production, generate them once with `npm run keys` and configure them in your host's environment variables.

### 3. Start Services
```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev:backend

# Terminal 2 — React Frontend (http://localhost:3000, proxies /api -> :5000)
npm run dev
```

*(Optional)* **Terminal 3 — Python ML Service (`http://localhost:8000`):**
```bash
cd ml-service
pip install -r requirements.txt
python train.py
uvicorn app:app --reload --port 8000
```
If `ML_SERVICE_URL` is unset or the ML service is offline, the Node backend uses `backend/utils/valuationModel.json` and `backend/utils/cityProfiles.js` so valuations and recommendations remain consistent.

*(Optional)* **Full Docker Stack:**
```bash
docker compose up --build
```

---

## Verification & Checks

```bash
npm test                     # Runs backend auth, crypto, TOTP, SQL scoping, and Zod validation checks
npm run build                # Builds the production Vite bundle
node check-env.js            # Audits required runtime & build-time environment variables
cd frontend && node check-icons.cjs   # Verifies all lucide-react icon imports exist
```

---

## Demo Credentials (after `npm run seed:users`)

| Role | Email | Password |
|---|---|---|
| **Buyer** | `buyer@realestateai.com` | `BuyerDemo2026!` |
| **Seller** | `seller@realestateai.com` | `SellerDemo2026!` |
| **Admin** | `admin@realestateai.com` | `AdminDemo2026!` |

> Click the **Buyer / Seller / Admin** quick-fill buttons on `/login`. *(Admin accounts are prompted to enroll TOTP 2FA on first sign-in.)*

---

## Key API Endpoints (`/api`)

| Area | Endpoints |
|---|---|
| **Health** | `GET /api/health` |
| **Auth & MFA** | `POST /auth/register`, `POST /auth/login`, `POST /auth/mfa/verify`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `POST /auth/mfa/setup`, `POST /auth/mfa/enable`, `GET /auth/audit` |
| **Properties & Wishlist** | `GET /properties`, `GET /properties/cities`, `GET /properties/localities`, `GET /properties/map`, `GET /properties/:id`, `GET /properties/mine`, `POST /properties`, `PATCH /properties/:id`, `PATCH /properties/:id/status`, `DELETE /properties/:id`, `POST /properties/bulk-upload`, `GET /properties/template/csv`, `GET /properties/wishlist`, `POST /properties/wishlist/toggle`, `POST /properties/wishlist/merge` |
| **AI & ML** | `POST /ai/predict-price`, `POST /ai/investment-analysis`, `POST /ai/recommend`, `POST /ai/chat` |
| **Chat (REST Polling)** | `GET /chat/conversations`, `GET /chat`, `POST /chat/send` |
| **Admin, Leads & Agency** | `GET /admin/dashboard`, `PATCH /admin/property/:id/status`, `PATCH /admin/property/:id/agent`, `GET /admin/agents`, `GET /admin/users`, `POST /admin/retrain-model`, `GET /analytics`, `POST /leads`, `GET /leads`, `PATCH /leads/:id/status`, `GET /agency/branding`, `PUT /agency/branding`, `POST /upload` |

# FindMate AI — Intelligent Lost & Found Platform

FindMate AI is a full-stack, AI-powered Lost & Found platform that connects people who lost items with people who found them using multimodal Google Gemini analysis, hybrid deterministic + AI matching, hidden-detail ownership verification, human-in-the-loop recovery coordination, and an auditable FindMate Recovery Agent.

## Architecture & Tech Stack
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, React Router, Axios, Lucide React, Recharts, Leaflet/OpenStreetMap
- **Backend:** Node.js, Express.js, Zod, JWT + RBAC (`user` / `admin`), Express Rate Limiting, Multer, Sharp
- **Database & Storage:** Supabase (PostgreSQL with Row-Level Security + Private Storage Buckets with Signed URLs)
- **AI:** Google Gemini API (`responseSchema` structured JSON output, with clearly labeled local/demo fallback)
- **Queue:** BullMQ + Redis (with in-process async queue fallback)

## Implementation Progress
- [x] **Phase 1:** Project structure, environment setup, SQL database migrations, Express JWT + RBAC authentication, and React + Tailwind SaaS shell (Landing, Login/Reset, Register, Profile, Protected Dashboard starter)
- [x] **Phase 2:** Lost/Found reporting, Leaflet pin selection, EXIF-stripped image upload, and item detail pages
- [x] **Phase 3:** Gemini multimodal analysis and structured attribute extraction
- [x] **Phase 4:** Hybrid matching engine, match records, and match UI
- [x] **Phase 5:** FindMate Recovery Agent, activity logs, and real-time notifications
- [x] **Phase 6:** Ownership verification and dispute escalation
- [x] **Phase 7:** Recovery workflow, handover OTP/QR, masked chat, and closure
- [x] **Phase 8:** Admin dashboard, analytics, security hardening, and polish
- [x] **Phase 9:** Seed data (25–30 reports + College Library Black Wallet demo) and end-to-end verification

---

## Setup Instructions

### 1. Prerequisites
- Node.js 20+ (verified on v24.16.0)
- A Supabase project ([supabase.com](https://supabase.com))
- Optional: Google Gemini API key ([aistudio.google.com](https://aistudio.google.com)) — runs with a clearly labeled local fallback if omitted
- Optional: Redis instance (`REDIS_URL`) — uses in-process scheduler fallback if omitted

### 2. Database Setup (Supabase SQL Editor)
Run the migration scripts in order inside your Supabase Dashboard **SQL Editor**:
1. `supabase/migrations/001_enums_and_core_tables.sql`
2. `supabase/migrations/002_ai_matching_verification_tables.sql`
3. `supabase/migrations/003_recovery_notifications_audit_tables.sql`
4. `supabase/migrations/004_indexes_and_triggers.sql`
5. `supabase/migrations/005_rls_policies.sql`
6. `supabase/migrations/006_storage_buckets_and_policies.sql`

### 3. Environment Configuration
Copy the `.env.example` files and fill in your credentials:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
See `server/.env.example` and `client/.env.example` for every variable description.

### 4. Install Dependencies & Run
```bash
npm install
npm --prefix server install
npm --prefix client install

# Run backend & frontend concurrently in development
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1/health`

### 5. Seed Demo Data (28 Sample Reports + Library Wallet Scenario)
```bash
npm --prefix server run seed
```
See [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) for the hackathon walkthrough and demo login credentials.

### 6. Run Tests
```bash
npm --prefix server test
npm --prefix client run build
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full project structure, API route plan, Gemini JSON schemas, and FindMate Recovery Agent workflow diagram.

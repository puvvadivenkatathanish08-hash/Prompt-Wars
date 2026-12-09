# FindMate AI — Hackathon Demo Walkthrough Script

## 1. Setup & Seed
1. Configure `server/.env` with your Supabase project credentials (and optional `GEMINI_API_KEY`).
2. Run SQL migrations `001`–`006` from `supabase/migrations/` in Supabase SQL Editor.
3. Seed the 28 realistic demo reports and College Library Black Wallet scenario:
   ```bash
   npm --prefix server run seed
   ```
4. Start both servers:
   ```bash
   npm run dev
   ```

## 2. Live 3-Minute Hackathon Demo Flow

1. **Landing & Privacy Architecture (`/`)**
   - Toggle Dark/Light mode, highlight the 5-signal transparent match scoring formula and human-in-the-loop ownership rule.
2. **Browse Demo Dataset (`/browse`)**
   - Switch between Grid and Leaflet OpenStreetMap views.
   - Point out the **"Demo image"** badges and verify that private ownership details (e.g., `"small scratch on the left side"`) are **never** exposed in public browse cards.
3. **Sign In as Student Owner (`demo.owner@findmate.ai` / `DemoUser123!`)**
   - Open **User Dashboard (`/dashboard`)** to show KPI cards, Recharts analytics, recent notifications, and live AI Agent Activity.
4. **Inspect the College Library Black Wallet Match (`/matches`)**
   - Show the **5-signal breakdown** (`Image Similarity`, `Description Semantics`, `Attribute Overlap`, `Location Proximity`, `Time Proximity`), AI explanation, and the investigative disclaimer (*"AI matching is an investigative aid, not proof of ownership."*).
5. **Ownership Verification (`/verification/:matchId`)**
   - Generate 3–5 challenge questions from hidden details (expected answers stay hidden on the server).
   - Answer with the hidden details (`"small scratch on the left side"`, `"College Library ID #409"`, `"blue cafe stamp card"`).
   - Show **Verification Passed** — note that contact info is **still masked** until finder approval!
6. **Finder Approval & Safe Handover (`/recovery/:matchId`)**
   - Sign in as Finder (`demo.finder@findmate.ai` / `DemoUser123!`).
   - Open **Recovery Tracking**, send a masked chat message, then click **Approve Handover & Generate Pickup Code** (e.g., `College Library Info Desk`).
   - Show the 6-digit one-time pickup OTP & QR token and confirm handover from both Owner and Finder to reach **Successfully Recovered** → **Closed**.
7. **Admin Console (`/admin` & `/admin/moderation`)**
   - Sign in as Admin (`demo.admin@findmate.ai` / `DemoAdmin123!`) to inspect platform analytics, disputed/locked claims, report moderation, and immutable `audit_logs` + `agent_logs`.

# FindMate AI — System Architecture, Database Schema, API Plan & Agent Design

## 1. Complete Project Structure

```text
findmate-ai/
├── package.json                                  # Root orchestration scripts (dev, test, build)
├── .gitignore
├── README.md                                     # Setup instructions, env guide, phase status
├── docs/
│   ├── ARCHITECTURE.md                           # System architecture, API plan, Gemini schemas, workflow
│   └── DEMO_SCRIPT.md                            # Hackathon walkthrough (Phase 9)
├── supabase/
│   ├── migrations/
│   │   ├── 001_enums_and_core_tables.sql         # Enums, users, lost_items, found_items, item_images
│   │   ├── 002_ai_matching_verification_tables.sql # matches, verification_questions, verification_answers
│   │   ├── 003_recovery_notifications_audit_tables.sql # recovery_cases, recovery_messages, notifications, agent_logs, admin_actions, audit_logs
│   │   ├── 004_indexes_and_triggers.sql          # Performance indexes, updated_at triggers, auth.users sync
│   │   ├── 005_rls_policies.sql                  # Row-Level Security & column privacy grants
│   │   └── 006_storage_buckets_and_policies.sql  # Supabase Storage buckets & signed-access policies
│   └── seed/
│       └── seed_demo_data.sql                    # 25–30 sample items + college library black wallet scenario (Phase 9)
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── index.js                              # HTTP server + SSE/WebSocket + worker bootstrap
│   │   ├── app.js                                # Express app factory
│   │   ├── config/
│   │   │   ├── env.js                            # Zod-validated environment configuration
│   │   │   ├── supabase.js                       # Supabase Admin & Anon clients + health probe
│   │   │   └── gemini.js                         # Google Gemini client + fallback flag
│   │   ├── middleware/
│   │   │   ├── auth.js                           # JWT + Supabase Auth verification + DB role hydration
│   │   │   ├── rbac.js                           # requireRole(['admin']), owner-or-admin checks
│   │   │   ├── validate.js                       # Zod body/query/params validation middleware
│   │   │   ├── rateLimiter.js                    # Tiered rate limits (auth, reports, claims, ai)
│   │   │   ├── upload.js                         # Multer image validation (MIME, ext, <=5MB, <=5 files)
│   │   │   └── errorHandler.js                   # Standardized JSON errors
│   │   ├── validators/
│   │   │   ├── auth.validators.js
│   │   │   ├── item.validators.js                # Phase 2
│   │   │   ├── match.validators.js               # Phase 4
│   │   │   ├── verification.validators.js        # Phase 6
│   │   │   ├── recovery.validators.js            # Phase 7
│   │   │   └── admin.validators.js               # Phase 8
│   │   ├── routes/
│   │   │   ├── index.js
│   │   │   ├── health.routes.js
│   │   │   ├── auth.routes.js
│   │   │   ├── lostItems.routes.js               # Phase 2
│   │   │   ├── foundItems.routes.js              # Phase 2
│   │   │   ├── items.routes.js                   # Phase 2
│   │   │   ├── matches.routes.js                 # Phase 4
│   │   │   ├── notifications.routes.js           # Phase 5
│   │   │   ├── agent.routes.js                   # Phase 5
│   │   │   ├── verification.routes.js            # Phase 6
│   │   │   ├── recovery.routes.js                # Phase 7
│   │   │   ├── dashboard.routes.js               # Phase 8
│   │   │   └── admin.routes.js                   # Phase 8
│   │   ├── controllers/
│   │   │   └── auth.controller.js                # + domain controllers per phase
│   │   ├── services/
│   │   │   ├── auth.service.js
│   │   │   ├── audit.service.js
│   │   │   ├── image.service.js                  # Phase 2: EXIF strip, thumbnail, signed URLs
│   │   │   ├── gemini.service.js                 # Phase 3: Strict JSON Gemini calls + local fallback
│   │   │   ├── matching.service.js               # Phase 4: Hybrid scoring & hard filters
│   │   │   ├── queue.service.js                  # Phase 5: BullMQ+Redis / in-process fallback
│   │   │   ├── agent.service.js                  # Phase 5: FindMate Recovery Agent state machine
│   │   │   ├── notification.service.js           # Phase 5: Deduplicated alerts + SSE stream
│   │   │   ├── verification.service.js           # Phase 6: Questions, evaluation, 2-attempt lock
│   │   │   └── recovery.service.js               # Phase 7: Handover, OTP/QR, masked chat
│   │   └── utils/
│   │       ├── jwt.js
│   │       ├── crypto.js                         # AES-256-GCM encryption + contact masking
│   │       ├── geo.js                            # Haversine distance calculations
│   │       └── logger.js
│   └── tests/
│       └── auth.test.js                          # + per-phase integration & unit tests
└── client/
    ├── package.json
    ├── .env.example
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── tsconfig.node.json
    ├── tailwind.config.ts
    ├── postcss.config.js
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── types/
        ├── context/
        │   ├── ThemeContext.tsx
        │   └── AuthContext.tsx
        ├── services/
        │   ├── api.ts
        │   └── auth.api.ts
        ├── components/
        │   ├── layout/
        │   ├── common/
        │   ├── map/                              # Phase 2
        │   ├── items/                            # Phase 2
        │   ├── matches/                          # Phase 4
        │   ├── agent/                            # Phase 5
        │   ├── verification/                     # Phase 6
        │   └── recovery/                         # Phase 7
        └── pages/                                # All 15 required pages across Phases 1–8
```

---

## 2. High-Level System Architecture

```text
+-----------------------------------------------------------------------------+
|                    Frontend: React + Vite + TypeScript                      |
|  Tailwind CSS | React Router | Axios | Leaflet/OSM | Recharts | Lucide      |
|  AuthContext (JWT) | ThemeContext (Dark/Light) | SSE Real-Time Listener     |
+-------------------------------------+---------------------------------------+
                                      | HTTPS / REST JSON + SSE (/api/v1/*)
                                      v
+-----------------------------------------------------------------------------+
|                  Backend: Node.js + Express.js REST API                     |
|  Helmet | CORS | Tiered Rate Limiting | Zod Validation | Multer (<=5MB)     |
|  JWT + RBAC Middleware (user/admin) | AES-256-GCM Private Detail Encryption |
+--------+----------------------------+------------------------+--------------+
         |                            |                        |
         v                            v                        v
+-------------------+   +---------------------------+   +---------------------+
| Supabase Platform |   | FindMate Recovery Agent   |   | Google Gemini API   |
| - Auth            |   | - BullMQ + Redis OR       |   | - Multimodal Vision |
| - PostgreSQL + RLS|   |   In-Process Async Queue  |   | - JSON Schema Out   |
| - Private Storage |   | - Deduplicated Matching   |   | - Embeddings/Match  |
|   + Signed URLs   |   | - Agent Activity Timeline |   | - Q&A Verification  |
+-------------------+   +---------------------------+   | - Local Fallback    |
                                                        +---------------------+
```

### Security & Privacy Boundaries
1. **Separation of Public vs. Private Ownership Data**:
   - `public_description` and sanitized `ai_public_summary` are safe for matching previews and browse cards.
   - `private_ownership_details`, `private_ownership_encrypted`, and `private_ai_analysis` are **column-revoked** from direct `anon`/`authenticated` Supabase table selects and never serialized into public API responses or public AI explanations.
   - All item images undergo EXIF GPS stripping (`sharp`) before storage, thumbnail generation, and delivery via time-limited signed URLs.
2. **Human-in-the-Loop Ownership Rule**:
   - AI matching scores are strictly labeled *"AI matching is an investigative aid, not proof of ownership."*
   - Contact information (`email`, `phone`) stays masked across in-app chat and recovery tracking until: (a) ownership verification passes, (b) the finder explicitly approves handover (or admin resolves dispute), and (c) handover is authorized.

---

## 3. Database Schema Overview (12 Core Tables + Masked Chat Table)

| Table | Purpose | Key Constraints & Privacy |
| :--- | :--- | :--- |
| `users` | Profile, `role` (`user`/`admin`), contact preference, active status | FK -> `auth.users(id)`, `email` unique |
| `lost_items` | Lost item reports, approximate coords, uncertainty radius, public vs. private details | `workflow_status` enum, `moderation_status` enum, column-revoked private fields |
| `found_items` | Found item reports, possession status, approximate coords, public vs. private details | `workflow_status` enum, `possession_status` enum, column-revoked private fields |
| `item_images` | Storage paths, thumbnail paths, MIME/size metadata, EXIF-stripped flag, demo badge | Polymorphic ref (`item_type` + `item_id`), max 5 enforced |
| `matches` | Candidate lost↔found pairs, 0–100 hybrid score, 5 sub-scores, AI explanation, status | `UNIQUE(lost_item_id, found_item_id)` prevents duplicates |
| `verification_questions` | 3–5 challenge questions derived from hidden details + encrypted/server-only expected answer | Never exposed to claimant before submission |
| `verification_answers` | Claimant responses, Gemini semantic score, reasoning, timing & fraud flags, attempt # | Max 2 attempts per match-claimant before automatic lock & admin escalation |
| `notifications` | User & admin alerts (matches, verification, recovery, disputes), read status | `UNIQUE(user_id, event_key)` prevents duplicate alerts |
| `recovery_cases` | Recovery lifecycle, pickup OTP hash / QR token, finder & owner confirmations | `UNIQUE(match_id)` |
| `recovery_messages` | Masked in-app chat messages between owner & finder for an active recovery case | Contact details masked until finder approval |
| `agent_logs` | Auditable FindMate Recovery Agent timeline entries (`analysis`, `matching`, `verification`, etc.) | Immutable append-only event log |
| `admin_actions` | Moderation approvals/rejections, dispute resolutions, match overrides | `admin_id` FK -> `users(id)` |
| `audit_logs` | Security & sensitive action audit trail (auth events, admin actions, role changes, exports) | Append-only |

---

## 4. Complete API Route Plan (`/api/v1`)

### Health & System (Phase 1)
- `GET /api/v1/health` — Public system health (API, Supabase config/connection, AI mode, queue mode).

### Authentication & Profile (Phase 1)
- `POST /api/v1/auth/register` — Register new user (`role` fixed to `'user'`), sync `public.users`, issue JWT. *(Rate limited)*
- `POST /api/v1/auth/login` — Authenticate with email/password, verify active account, return JWT + profile. *(Rate limited)*
- `POST /api/v1/auth/logout` — Revoke/audit session sign-out.
- `POST /api/v1/auth/forgot-password` — Initiate password reset (Supabase email or labeled demo token). *(Rate limited)*
- `POST /api/v1/auth/reset-password` — Complete password reset with token + new password. *(Rate limited)*
- `GET /api/v1/auth/me` — Fetch authenticated user profile. *(JWT)*
- `PATCH /api/v1/auth/profile` — Update full name, phone, avatar, preferred contact. *(JWT)*
- `POST /api/v1/auth/change-password` — Change password with current password check. *(JWT)*
- `GET /api/v1/auth/admin-check` — Verify admin RBAC guard. *(JWT + `admin`)*

### Lost & Found Item Reporting & Browse (Phase 2)
- `POST /api/v1/lost-items` — Create lost report (multipart up to 5 images <=5MB, Leaflet pin, private ownership details). *(JWT + Rate limited)*
- `GET /api/v1/lost-items/mine` — List current user's lost reports (including private fields to owner). *(JWT)*
- `GET /api/v1/lost-items/:id` — Get lost item detail (owner/admin gets private details; authorized match sees safe details). *(JWT)*
- `PATCH /api/v1/lost-items/:id` — Update own lost item. *(JWT + Owner/Admin)*
- `DELETE /api/v1/lost-items/:id` — Close/remove own lost item. *(JWT + Owner/Admin)*
- `POST /api/v1/found-items` — Create found report (multipart images, possession status, Leaflet pin). *(JWT + Rate limited)*
- `GET /api/v1/found-items/mine` — List current user's found reports. *(JWT)*
- `GET /api/v1/found-items/:id` — Get found item detail. *(JWT)*
- `PATCH /api/v1/found-items/:id` — Update own found item. *(JWT + Owner/Admin)*
- `GET /api/v1/items/browse` — Public/authenticated safe browse of non-sensitive item summaries (filters: type, category, radius, status, demo/real, search).
- `GET /api/v1/items/:type/:id/images/:imageId/url` — Issue short-lived signed image URL. *(JWT)*

### AI Analysis & Intelligent Matching (Phases 3–4)
- `POST /api/v1/ai/analyze/:type/:id` — Trigger/re-run Gemini structured image + text analysis. *(JWT + Owner/Admin + AI Rate limit)*
- `POST /api/v1/matches/run/:type/:id` — Trigger candidate retrieval & hybrid scoring. *(JWT + Owner/Admin + AI Rate limit)*
- `GET /api/v1/matches` — List matches relevant to the authenticated user's items (or all for admin). *(JWT)*
- `GET /api/v1/matches/:id` — Full match details, 5-signal score breakdown, explanation, disclaimer. *(JWT + Participant/Admin)*
- `POST /api/v1/matches/:id/dismiss` — Mark a low/false match dismissed by owner/finder. *(JWT + Participant)*

### FindMate Recovery Agent & Notifications (Phase 5)
- `GET /api/v1/agent/logs` — Fetch agent timeline logs (filterable by `item_type`, `item_id`, `match_id`). *(JWT + Participant/Admin)*
- `POST /api/v1/agent/trigger/:type/:id` — Manually queue/retry FindMate Recovery Agent workflow. *(JWT + Owner/Admin + AI Rate limit)*
- `GET /api/v1/notifications` — List paginated notifications + unread count. *(JWT)*
- `PATCH /api/v1/notifications/:id/read` — Mark notification as read. *(JWT)*
- `PATCH /api/v1/notifications/read-all` — Mark all notifications as read. *(JWT)*
- `GET /api/v1/notifications/stream` — Server-Sent Events (SSE) stream for live notifications & agent updates. *(JWT)*

### Ownership Verification (Phase 6)
- `POST /api/v1/verification/:matchId/generate` — Generate 3–5 challenge questions from hidden details. *(JWT + System/Participant)*
- `GET /api/v1/verification/:matchId/questions` — Retrieve claimant-safe questions (expected answers stripped). *(JWT + Lost Owner)*
- `POST /api/v1/verification/:matchId/submit` — Submit answers; Gemini evaluates semantic accuracy; enforces max 2 attempts & fraud telemetry. *(JWT + Lost Owner + Claim Rate limit)*
- `GET /api/v1/verification/:matchId/status` — View verification status, attempts remaining, evaluation reasoning. *(JWT + Participant/Admin)*

### Recovery & Handover Workflow (Phase 7)
- `GET /api/v1/recovery` — List active recovery cases for authenticated user. *(JWT)*
- `GET /api/v1/recovery/:matchId` — Get recovery timeline, pickup code/QR status, approval state. *(JWT + Participant/Admin)*
- `POST /api/v1/recovery/:matchId/finder-approve` — Finder confirms verification & proposes safe handover location/time; generates one-time pickup OTP/QR. *(JWT + Finder)*
- `POST /api/v1/recovery/:matchId/confirm-handover` — Owner/Finder confirms handover (validates pickup code); reveals contact only after approval; closes case when both confirm. *(JWT + Participant/Admin)*
- `GET /api/v1/recovery/:matchId/messages` — List masked in-app chat messages. *(JWT + Participant/Admin)*
- `POST /api/v1/recovery/:matchId/messages` — Send in-app message (auto-masks unapproved emails/phones/URLs). *(JWT + Participant)*

### User Dashboard & Admin Operations (Phase 8)
- `GET /api/v1/dashboard/summary` — User KPI counts, charts (by category, match status, recovery outcomes), recent matches & agent activity. *(JWT)*
- `GET /api/v1/admin/overview` — Platform analytics, recovery success rate, moderation queue counts. *(JWT + Admin)*
- `GET /api/v1/admin/users` — List & search users. *(JWT + Admin)*
- `PATCH /api/v1/admin/users/:id/status` — Activate/suspend user or manage role. *(JWT + Admin)*
- `GET /api/v1/admin/reports` — Moderation queue for lost/found reports. *(JWT + Admin)*
- `PATCH /api/v1/admin/reports/:type/:id/moderate` — Approve or reject suspicious reports. *(JWT + Admin)*
- `GET /api/v1/admin/disputes` — Disputed, locked, or uncertain claims queue. *(JWT + Admin)*
- `POST /api/v1/admin/disputes/:matchId/resolve` — Override/approve/reject disputed match or unlock verification. *(JWT + Admin)*
- `GET /api/v1/admin/logs` — System `audit_logs`, `admin_actions`, and global `agent_logs`. *(JWT + Admin)*

---

## 5. Gemini Structured JSON Schemas (Strict `responseSchema`)

All Gemini calls use `responseMimeType: "application/json"` with strict `responseSchema`, timeout + exponential retry handling, and a deterministic local fallback when `GEMINI_API_KEY` is absent.

### 5.1 Image & Item Analysis Schema
```json
{
  "type": "OBJECT",
  "required": [
    "object_type",
    "likely_category",
    "colors",
    "shape",
    "brand",
    "material",
    "visible_condition",
    "distinguishing_features",
    "extracted_keywords",
    "image_quality_score",
    "confidence",
    "public_summary",
    "private_analysis_notes"
  ],
  "properties": {
    "object_type": { "type": "STRING" },
    "likely_category": {
      "type": "STRING",
      "enum": ["wallet", "phone", "keys", "bag", "id_card", "earphones", "water_bottle", "book", "laptop", "umbrella", "watch", "glasses", "other"]
    },
    "colors": { "type": "ARRAY", "items": { "type": "STRING" } },
    "shape": { "type": "STRING" },
    "brand": { "type": "STRING", "nullable": true },
    "material": { "type": "STRING" },
    "visible_condition": { "type": "STRING" },
    "distinguishing_features": { "type": "ARRAY", "items": { "type": "STRING" } },
    "extracted_keywords": { "type": "ARRAY", "items": { "type": "STRING" } },
    "image_quality_score": { "type": "NUMBER" },
    "confidence": { "type": "NUMBER" },
    "public_summary": { "type": "STRING" },
    "private_analysis_notes": { "type": "STRING" }
  }
}
```

### 5.2 Match Comparison & Explanation Schema
```json
{
  "type": "OBJECT",
  "required": [
    "visual_similarity_estimate",
    "description_semantic_similarity",
    "attribute_similarity",
    "matching_characteristics",
    "differences_and_uncertainty",
    "explanation",
    "recommended_action"
  ],
  "properties": {
    "visual_similarity_estimate": { "type": "NUMBER" },
    "description_semantic_similarity": { "type": "NUMBER" },
    "attribute_similarity": { "type": "NUMBER" },
    "matching_characteristics": { "type": "ARRAY", "items": { "type": "STRING" } },
    "differences_and_uncertainty": { "type": "ARRAY", "items": { "type": "STRING" } },
    "explanation": { "type": "STRING" },
    "recommended_action": {
      "type": "STRING",
      "enum": ["create_match_and_verify", "flag_possible", "skip"]
    }
  }
}
```

### 5.3 Ownership Verification Questions Schema
```json
{
  "type": "OBJECT",
  "required": ["questions"],
  "properties": {
    "questions": {
      "type": "ARRAY",
      "minItems": 3,
      "maxItems": 5,
      "items": {
        "type": "OBJECT",
        "required": ["question_text", "target_attribute", "question_type", "expected_answer_summary", "difficulty"],
        "properties": {
          "question_text": { "type": "STRING" },
          "target_attribute": { "type": "STRING" },
          "question_type": { "type": "STRING", "enum": ["open_text", "detail_recall", "numeric_or_code"] },
          "expected_answer_summary": { "type": "STRING" },
          "difficulty": { "type": "STRING", "enum": ["medium", "hard"] }
        }
      }
    }
  }
}
```

### 5.4 Ownership Answer Evaluation Schema
```json
{
  "type": "OBJECT",
  "required": [
    "verification_result",
    "confidence_score",
    "per_question_scores",
    "reasoning",
    "flag_for_admin_review",
    "fraud_indicators",
    "recommended_next_action"
  ],
  "properties": {
    "verification_result": { "type": "STRING", "enum": ["passed", "failed", "uncertain"] },
    "confidence_score": { "type": "NUMBER" },
    "per_question_scores": {
      "type": "ARRAY",
      "items": {
        "type": "OBJECT",
        "required": ["question_id", "score_0_to_100", "matched_concept", "discrepancy"],
        "properties": {
          "question_id": { "type": "STRING" },
          "score_0_to_100": { "type": "NUMBER" },
          "matched_concept": { "type": "STRING" },
          "discrepancy": { "type": "STRING" }
        }
      }
    },
    "reasoning": { "type": "STRING" },
    "flag_for_admin_review": { "type": "BOOLEAN" },
    "fraud_indicators": { "type": "ARRAY", "items": { "type": "STRING" } },
    "recommended_next_action": { "type": "STRING" }
  }
}
```

---

## 6. FindMate Recovery Agent Workflow

```mermaid
flowchart TD
    A["New Lost or Found Report Submitted"] --> B["Queue Job (BullMQ/Redis or In-Process Fallback)"]
    B --> C["Analysis Agent: Gemini Vision + Text Extraction"]
    C --> D["Store Public Attributes + Encrypted Private Analysis"]
    D --> E["Candidate Retrieval: Opposite Type + Time/Category/Radius Hard Filters"]
    E --> F["Matching Agent: Hybrid 0-100 Score Calculation"]
    F -->|"Score < 50"| G["Log Low Match / Keep Searching"]
    F -->|"Score >= 50"| H["Upsert Deduplicated Match Record"]
    H --> I["Verification Agent: Generate 3-5 Hidden-Detail Questions"]
    I --> J["Notification Agent: Deduplicated Alert + Live SSE"]
    J --> K["Claimant Submits Verification Answers (Max 2 Attempts)"]
    K -->|"Failed >= 2 or Uncertain"| L["Lock Claim & Escalate to Admin Dispute Queue"]
    K -->|"Passed"| M["Finder Human Approval Required"]
    M -->|"Finder Approves"| N["Recovery Agent: Schedule Handover + Generate Pickup OTP/QR"]
    N --> O["Masked In-App Chat -> Both Confirm Handover"]
    O --> P["Status: Successfully Recovered -> Case Closed"]
```

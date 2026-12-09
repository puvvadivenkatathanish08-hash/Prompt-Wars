import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'findmate-data')
  : path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'findmate.db');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const JSON_COLUMNS = new Set([
  'ai_public_attributes',
  'private_ai_analysis',
  'matching_characteristics',
  'differences_and_uncertainty',
  'submitted_answers',
  'per_question_scores',
  'fraud_indicators',
  'metadata',
  'previous_state',
  'new_state',
  'user_metadata',
]);

const BOOLEAN_COLUMNS = new Set([
  'is_active',
  'consent_accepted',
  'privacy_pledge_accepted',
  'is_demo',
  'is_primary',
  'exif_stripped',
  'is_read',
  'is_locked',
  'flag_for_admin_review',
  'finder_approved',
  'contact_revealed',
  'owner_confirmed_handover',
  'finder_confirmed_handover',
  'contains_masked_contact',
]);

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS local_auth_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  user_metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  phone TEXT,
  preferred_contact TEXT NOT NULL DEFAULT 'in_app_chat',
  avatar_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lost_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  public_description TEXT NOT NULL,
  identifiable_characteristics TEXT,
  private_ownership_details TEXT NOT NULL,
  private_ownership_encrypted TEXT,
  lost_at TEXT NOT NULL,
  approximate_lat REAL NOT NULL,
  approximate_lng REAL NOT NULL,
  uncertainty_radius_m INTEGER NOT NULL DEFAULT 250,
  location_label TEXT NOT NULL,
  contact_preference TEXT NOT NULL DEFAULT 'in_app_chat',
  consent_accepted INTEGER NOT NULL DEFAULT 1,
  ai_public_summary TEXT,
  ai_public_attributes TEXT NOT NULL DEFAULT '{}',
  private_ai_analysis TEXT NOT NULL DEFAULT '{}',
  ai_analyzed_at TEXT,
  ai_provider TEXT,
  status TEXT NOT NULL DEFAULT 'report_submitted',
  moderation_status TEXT NOT NULL DEFAULT 'active',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS found_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  public_description TEXT NOT NULL,
  distinctive_characteristics TEXT,
  private_ownership_details TEXT,
  private_ownership_encrypted TEXT,
  found_at TEXT NOT NULL,
  approximate_lat REAL NOT NULL,
  approximate_lng REAL NOT NULL,
  location_label TEXT NOT NULL,
  possession_status TEXT NOT NULL DEFAULT 'with_finder',
  possession_notes TEXT,
  contact_preference TEXT NOT NULL DEFAULT 'in_app_chat',
  privacy_pledge_accepted INTEGER NOT NULL DEFAULT 1,
  ai_public_summary TEXT,
  ai_public_attributes TEXT NOT NULL DEFAULT '{}',
  private_ai_analysis TEXT NOT NULL DEFAULT '{}',
  ai_analyzed_at TEXT,
  ai_provider TEXT,
  status TEXT NOT NULL DEFAULT 'report_submitted',
  moderation_status TEXT NOT NULL DEFAULT 'active',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS item_images (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL,
  lost_item_id TEXT,
  found_item_id TEXT,
  uploaded_by TEXT NOT NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'item-images',
  storage_path TEXT NOT NULL,
  thumbnail_path TEXT,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0,
  exif_stripped INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  lost_item_id TEXT NOT NULL,
  found_item_id TEXT NOT NULL,
  confidence_score REAL NOT NULL,
  image_similarity REAL NOT NULL,
  description_similarity REAL NOT NULL,
  attribute_similarity REAL NOT NULL,
  location_score REAL NOT NULL,
  time_score REAL NOT NULL,
  distance_meters INTEGER,
  classification TEXT NOT NULL,
  matching_characteristics TEXT NOT NULL DEFAULT '[]',
  differences_and_uncertainty TEXT NOT NULL DEFAULT '[]',
  ai_explanation TEXT NOT NULL,
  investigative_disclaimer TEXT NOT NULL DEFAULT 'AI matching is an investigative aid, not proof of ownership.',
  status TEXT NOT NULL DEFAULT 'pending',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(lost_item_id, found_item_id)
);

CREATE TABLE IF NOT EXISTS verification_questions (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  question_order INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  target_attribute TEXT NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'open_text',
  difficulty TEXT NOT NULL DEFAULT 'medium',
  expected_answer_summary TEXT NOT NULL,
  expected_answer_encrypted TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(match_id, question_order)
);

CREATE TABLE IF NOT EXISTS verification_answers (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  claimant_id TEXT NOT NULL,
  attempt_number INTEGER NOT NULL,
  submitted_answers TEXT NOT NULL,
  evaluation_result TEXT NOT NULL,
  confidence_score REAL NOT NULL,
  per_question_scores TEXT NOT NULL DEFAULT '[]',
  ai_reasoning TEXT NOT NULL,
  flag_for_admin_review INTEGER NOT NULL DEFAULT 0,
  fraud_indicators TEXT NOT NULL DEFAULT '[]',
  response_duration_seconds INTEGER,
  is_locked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(match_id, claimant_id, attempt_number)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_item_type TEXT,
  related_item_id TEXT,
  related_match_id TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, event_key)
);

CREATE TABLE IF NOT EXISTS recovery_cases (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE,
  lost_item_id TEXT NOT NULL,
  found_item_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  finder_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'verification_pending',
  finder_approved INTEGER NOT NULL DEFAULT 0,
  finder_approved_at TEXT,
  contact_revealed INTEGER NOT NULL DEFAULT 0,
  handover_location TEXT,
  handover_scheduled_at TEXT,
  handover_notes TEXT,
  pickup_code_hash TEXT,
  pickup_qr_payload TEXT,
  owner_confirmed_handover INTEGER NOT NULL DEFAULT 0,
  owner_confirmed_at TEXT,
  finder_confirmed_handover INTEGER NOT NULL DEFAULT 0,
  finder_confirmed_at TEXT,
  admin_confirmed_by TEXT,
  recovered_at TEXT,
  closed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recovery_messages (
  id TEXT PRIMARY KEY,
  recovery_case_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  original_content TEXT NOT NULL,
  masked_content TEXT NOT NULL,
  contains_masked_contact INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_logs (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  item_type TEXT,
  lost_item_id TEXT,
  found_item_id TEXT,
  match_id TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_actions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function serializeValue(col, val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (BOOLEAN_COLUMNS.has(col)) return val ? 1 : 0;
  if (JSON_COLUMNS.has(col) && typeof val === 'object') return JSON.stringify(val);
  return val;
}

function deserializeRow(row) {
  if (!row) return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (BOOLEAN_COLUMNS.has(k)) {
      out[k] = Boolean(v);
    } else if (JSON_COLUMNS.has(k) && typeof v === 'string') {
      try {
        out[k] = JSON.parse(v);
      } catch {
        out[k] = v;
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function getLocalUploadsRoot() {
  return UPLOADS_DIR;
}

export function createLocalSqliteClients() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA_SQL);

  const tableColumnsCache = new Map();
  function getTableColumns(tableName) {
    if (!tableColumnsCache.has(tableName)) {
      const cols = db.prepare(`PRAGMA table_info("${tableName}")`).all().map((c) => c.name);
      tableColumnsCache.set(tableName, cols);
    }
    return tableColumnsCache.get(tableName);
  }

  function buildWhere(filters) {
    const clauses = [];
    const params = [];
    for (const f of filters) {
      if (f.type === 'eq') {
        if (f.val === null) {
          clauses.push(`"${f.col}" IS NULL`);
        } else {
          clauses.push(`"${f.col}" = ?`);
          params.push(serializeValue(f.col, f.val));
        }
      } else if (f.type === 'in') {
        if (!f.arr || f.arr.length === 0) {
          clauses.push('1 = 0');
        } else {
          const placeholders = f.arr.map(() => '?').join(', ');
          clauses.push(`"${f.col}" IN (${placeholders})`);
          f.arr.forEach((v) => params.push(serializeValue(f.col, v)));
        }
      }
    }
    return {
      sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
      params,
    };
  }

  function from(tableName) {
    const validCols = new Set(getTableColumns(tableName));
    const state = {
      op: null,
      selectCols: '*',
      selectOpts: {},
      payload: null,
      onConflict: null,
      filters: [],
      orders: [],
      limitN: null,
    };

    function execute() {
      const now = new Date().toISOString();

      if (state.op === 'insert' || state.op === 'upsert') {
        const items = Array.isArray(state.payload) ? state.payload : [state.payload];
        const insertedRows = [];

        for (const rawItem of items) {
          const record = {
            id: rawItem.id || crypto.randomUUID(),
            created_at: rawItem.created_at || now,
            updated_at: rawItem.updated_at || now,
            ...rawItem,
          };

          const cols = Object.keys(record).filter((c) => validCols.has(c));
          const placeholders = cols.map(() => '?').join(', ');
          const values = cols.map((c) => serializeValue(c, record[c]));

          if (state.op === 'upsert' && state.onConflict) {
            const conflictCols = state.onConflict.split(',').map((s) => s.trim());
            const updateCols = cols.filter((c) => c !== 'id' && c !== 'created_at' && !conflictCols.includes(c));
            const updateClause = updateCols.map((c) => `"${c}" = excluded."${c}"`).join(', ');
            const sql = `INSERT INTO "${tableName}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders}) ON CONFLICT (${conflictCols.map((c) => `"${c}"`).join(', ')}) DO UPDATE SET ${updateClause} RETURNING *`;
            const row = db.prepare(sql).get(...values);
            insertedRows.push(deserializeRow(row));
          } else {
            const sql = `INSERT INTO "${tableName}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders}) RETURNING *`;
            const row = db.prepare(sql).get(...values);
            insertedRows.push(deserializeRow(row));
          }
        }

        return {
          data: Array.isArray(state.payload) ? insertedRows : insertedRows[0],
          error: null,
        };
      }

      if (state.op === 'update') {
        const patchCols = Object.keys(state.payload).filter((c) => validCols.has(c));
        if (!patchCols.includes('updated_at') && validCols.has('updated_at')) {
          state.payload.updated_at = now;
          patchCols.push('updated_at');
        }
        const setSql = patchCols.map((c) => `"${c}" = ?`).join(', ');
        const setParams = patchCols.map((c) => serializeValue(c, state.payload[c]));
        const where = buildWhere(state.filters);
        const sql = `UPDATE "${tableName}" SET ${setSql} ${where.sql} RETURNING *`;
        const rows = db.prepare(sql).all(...setParams, ...where.params).map(deserializeRow);
        return { data: rows, error: null };
      }

      if (state.op === 'delete') {
        const where = buildWhere(state.filters);
        const sql = `DELETE FROM "${tableName}" ${where.sql}`;
        db.prepare(sql).run(...where.params);
        return { data: null, error: null };
      }

      // SELECT
      const where = buildWhere(state.filters);
      const orderSql =
        state.orders.length > 0
          ? `ORDER BY ${state.orders.map((o) => `"${o.col}" ${o.asc ? 'ASC' : 'DESC'}`).join(', ')}`
          : '';
      const limitSql = state.limitN !== null ? `LIMIT ${Number(state.limitN)}` : '';

      if (state.selectOpts?.head) {
        const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM "${tableName}" ${where.sql}`).get(...where.params);
        return { data: null, count: countRow?.cnt || 0, error: null };
      }

      const rawCols =
        state.selectCols && state.selectCols.trim() !== '*'
          ? state.selectCols
              .split(',')
              .map((c) => c.trim())
              .filter((c) => validCols.has(c))
              .map((c) => `"${c}"`)
              .join(', ') || '*'
          : '*';

      const sql = `SELECT ${rawCols} FROM "${tableName}" ${where.sql} ${orderSql} ${limitSql}`;
      const rows = db.prepare(sql).all(...where.params).map(deserializeRow);
      return { data: rows, error: null };
    }

    const builder = {
      select(cols = '*', opts = {}) {
        if (!state.op) state.op = 'select';
        state.selectCols = cols;
        state.selectOpts = opts;
        return builder;
      },
      insert(payload) {
        state.op = 'insert';
        state.payload = payload;
        return builder;
      },
      upsert(payload, opts = {}) {
        state.op = 'upsert';
        state.payload = payload;
        state.onConflict = opts.onConflict || null;
        return builder;
      },
      update(payload) {
        state.op = 'update';
        state.payload = payload;
        return builder;
      },
      delete() {
        state.op = 'delete';
        return builder;
      },
      eq(col, val) {
        state.filters.push({ type: 'eq', col, val });
        return builder;
      },
      in(col, arr) {
        state.filters.push({ type: 'in', col, arr });
        return builder;
      },
      order(col, opts = {}) {
        state.orders.push({ col, asc: opts.ascending !== false });
        return builder;
      },
      limit(n) {
        state.limitN = n;
        return builder;
      },
      async maybeSingle() {
        try {
          const res = execute();
          const row = Array.isArray(res.data) ? res.data[0] || null : res.data || null;
          return { data: row, error: null };
        } catch (err) {
          return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
        }
      },
      async single() {
        try {
          const res = execute();
          const row = Array.isArray(res.data) ? res.data[0] || null : res.data || null;
          if (!row) return { data: null, error: { message: 'Row not found' } };
          return { data: row, error: null };
        } catch (err) {
          return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
        }
      },
      then(resolve, reject) {
        try {
          resolve(execute());
        } catch (err) {
          if (reject) reject(err);
          else resolve({ data: null, error: { message: err instanceof Error ? err.message : String(err) } });
        }
      },
    };

    return builder;
  }

  const storage = {
    from(bucket) {
      return {
        async upload(storagePath, buffer) {
          const fullPath = path.join(UPLOADS_DIR, bucket, storagePath);
          fs.mkdirSync(path.dirname(fullPath), { recursive: true });
          fs.writeFileSync(fullPath, buffer);
          return { data: { path: storagePath }, error: null };
        },
        async download(storagePath) {
          const fullPath = path.join(UPLOADS_DIR, bucket, storagePath);
          if (!fs.existsSync(fullPath)) {
            return { data: null, error: { message: 'File not found' } };
          }
          const buf = fs.readFileSync(fullPath);
          return {
            data: {
              async arrayBuffer() {
                return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
              },
            },
            error: null,
          };
        },
        async createSignedUrl(storagePath) {
          const sig = crypto
            .createHmac('sha256', env.effectiveJwtSecret)
            .update(`${bucket}/${storagePath}`)
            .digest('hex')
            .slice(0, 24);
          return {
            data: {
              signedUrl: `/api/v1/items/local-asset?bucket=${encodeURIComponent(
                bucket
              )}&path=${encodeURIComponent(storagePath)}&sig=${sig}`,
            },
            error: null,
          };
        },
      };
    },
  };

  const supabaseAdmin = {
    from,
    storage,
    auth: {
      admin: {
        async createUser({ email, password, user_metadata }) {
          const normalized = String(email).trim().toLowerCase();
          const existing = db
            .prepare('SELECT id FROM local_auth_users WHERE email = ?')
            .get(normalized);
          if (existing) {
            return { data: { user: null }, error: { message: 'User already registered' } };
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          db.prepare(
            'INSERT INTO local_auth_users (id, email, password_hash, user_metadata, created_at) VALUES (?, ?, ?, ?, ?)'
          ).run(id, normalized, hashPassword(password), JSON.stringify(user_metadata || {}), now);
          return {
            data: { user: { id, email: normalized, user_metadata: user_metadata || {} } },
            error: null,
          };
        },
        async deleteUser(id) {
          db.prepare('DELETE FROM local_auth_users WHERE id = ?').run(id);
          return { data: {}, error: null };
        },
        async updateUserById(id, attrs) {
          const existing = db.prepare('SELECT * FROM local_auth_users WHERE id = ?').get(id);
          if (!existing) return { data: null, error: { message: 'User not found' } };
          if (attrs.password) {
            db.prepare('UPDATE local_auth_users SET password_hash = ? WHERE id = ?').run(
              hashPassword(attrs.password),
              id
            );
          }
          return { data: { user: { id, email: existing.email } }, error: null };
        },
      },
      async getUser() {
        return { data: { user: null }, error: { message: 'Use Express JWT in local SQLite mode' } };
      },
    },
  };

  const supabaseAnon = {
    auth: {
      async signInWithPassword({ email, password }) {
        const normalized = String(email).trim().toLowerCase();
        const row = db
          .prepare('SELECT * FROM local_auth_users WHERE email = ?')
          .get(normalized);
        if (!row || !verifyPassword(password, row.password_hash)) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        return {
          data: {
            user: {
              id: row.id,
              email: row.email,
              user_metadata: JSON.parse(row.user_metadata || '{}'),
            },
            session: { access_token: null },
          },
          error: null,
        };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
    },
  };

  return {
    supabaseAdmin,
    supabaseAnon,
    isConfigured: true,
    mode: 'local_sqlite_fallback',
    dbPath: DB_PATH,
  };
}

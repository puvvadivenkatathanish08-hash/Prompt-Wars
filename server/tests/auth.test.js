import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuthService } from '../src/services/auth.service.js';
import { loadEnv } from '../src/config/env.js';

function createInMemorySupabasePair() {
  const authUsers = new Map();
  const profileRows = new Map();
  let seq = 1;

  function makeUuid() {
    const hex = String(seq++).padStart(12, '0');
    return `00000000-0000-4000-8000-${hex}`;
  }

  const supabaseAdmin = {
    auth: {
      admin: {
        async createUser({ email, password, user_metadata }) {
          for (const u of authUsers.values()) {
            if (u.email === email) {
              return { data: { user: null }, error: { message: 'User already registered' } };
            }
          }
          const id = makeUuid();
          const user = { id, email, password, user_metadata: user_metadata || {} };
          authUsers.set(id, user);
          return { data: { user }, error: null };
        },
        async deleteUser(id) {
          authUsers.delete(id);
          return { data: {}, error: null };
        },
        async updateUserById(id, attrs) {
          const existing = authUsers.get(id);
          if (!existing) return { data: null, error: { message: 'User not found' } };
          if (attrs.password) existing.password = attrs.password;
          return { data: { user: existing }, error: null };
        },
      },
      async getUser() {
        return { data: { user: null }, error: { message: 'Not used in JWT mode' } };
      },
    },
    from(table) {
      if (table === 'audit_logs') {
        return {
          async insert() {
            return { data: null, error: null };
          },
        };
      }

      if (table !== 'users') {
        throw new Error(`Unexpected table in test mock: ${table}`);
      }

      const state = { filters: {}, updatePayload: null, upsertPayload: null };

      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          state.filters[col] = val;
          return builder;
        },
        upsert(payload) {
          state.upsertPayload = payload;
          const now = new Date().toISOString();
          const row = {
            created_at: profileRows.get(payload.id)?.created_at || now,
            updated_at: now,
            phone: null,
            avatar_url: null,
            ...profileRows.get(payload.id),
            ...payload,
          };
          profileRows.set(row.id, row);
          return {
            select() {
              return {
                async single() {
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        update(payload) {
          state.updatePayload = payload;
          return builder;
        },
        async maybeSingle() {
          for (const row of profileRows.values()) {
            if (Object.entries(state.filters).every(([k, v]) => row[k] === v)) {
              return { data: row, error: null };
            }
          }
          return { data: null, error: null };
        },
        async single() {
          for (const row of profileRows.values()) {
            if (Object.entries(state.filters).every(([k, v]) => row[k] === v)) {
              const updated = {
                ...row,
                ...(state.updatePayload || {}),
                updated_at: new Date().toISOString(),
              };
              profileRows.set(row.id, updated);
              return { data: updated, error: null };
            }
          }
          return { data: null, error: { message: 'Row not found' } };
        },
      };

      return builder;
    },
  };

  const supabaseAnon = {
    auth: {
      async signInWithPassword({ email, password }) {
        for (const u of authUsers.values()) {
          if (u.email === email && u.password === password) {
            return {
              data: { user: u, session: { access_token: `sb-token-${u.id}` } },
              error: null,
            };
          }
        }
        return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
    },
  };

  return { supabaseAdmin, supabaseAnon, authUsers, profileRows };
}

test('GET /api/v1/health reports server status and capabilities', async () => {
  const app = createApp({
    healthProbe: async () => ({
      configured: false,
      connected: false,
      status: 'not_configured',
    }),
  });

  const res = await request(app).get('/api/v1/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.service, 'FindMate AI API');
  assert.ok(Number.isInteger(res.body.data.phase) && res.body.data.phase >= 1);
  assert.equal(res.body.data.capabilities.database.status, 'not_configured');
});

test('Unconfigured Supabase returns 503 instead of faking auth', async () => {
  const testEnv = loadEnv({ SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' });
  const authService = createAuthService({
    supabaseAdmin: null,
    supabaseAnon: null,
    env: testEnv,
  });
  const app = createApp({ authService });

  const res = await request(app).post('/api/v1/auth/login').send({
    email: 'user@example.com',
    password: 'Password123',
  });

  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, 'SUPABASE_NOT_CONFIGURED');
});

test('Registration enforces validation, assigns user role only, and issues JWT', async () => {
  const { supabaseAdmin, supabaseAnon } = createInMemorySupabasePair();
  const testEnv = loadEnv({ NODE_ENV: 'test', ALLOW_DEMO_PASSWORD_RESET: 'true' });
  const authService = createAuthService({ supabaseAdmin, supabaseAnon, env: testEnv });
  const app = createApp({ authService });

  // Weak password rejected
  const badRes = await request(app).post('/api/v1/auth/register').send({
    fullName: 'Alex Student',
    email: 'alex@campus.edu',
    password: 'weak',
  });
  assert.equal(badRes.status, 400);
  assert.equal(badRes.body.error.code, 'VALIDATION_ERROR');

  // Even if client attempts to inject role: 'admin', server forces 'user'
  const regRes = await request(app).post('/api/v1/auth/register').send({
    fullName: 'Alex Student',
    email: 'alex@campus.edu',
    password: 'Password123',
    role: 'admin',
    preferredContact: 'in_app_chat',
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.data.user.role, 'user');
  assert.ok(regRes.body.data.token);

  // Duplicate email blocked
  const dupRes = await request(app).post('/api/v1/auth/register').send({
    fullName: 'Alex Clone',
    email: 'alex@campus.edu',
    password: 'Password123',
  });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.error.code, 'EMAIL_EXISTS');
});

test('JWT protection, profile update, RBAC admin guard, and password reset work end-to-end', async () => {
  const { supabaseAdmin, supabaseAnon, profileRows } = createInMemorySupabasePair();
  const testEnv = loadEnv({ NODE_ENV: 'test', ALLOW_DEMO_PASSWORD_RESET: 'true' });
  const authService = createAuthService({ supabaseAdmin, supabaseAnon, env: testEnv });
  const app = createApp({ authService });

  // Unauthenticated request fails
  const unauthRes = await request(app).get('/api/v1/auth/me');
  assert.equal(unauthRes.status, 401);

  // Register standard user
  const regRes = await request(app).post('/api/v1/auth/register').send({
    fullName: 'Maya Finder',
    email: 'maya@campus.edu',
    password: 'Password123',
  });
  const userToken = regRes.body.data.token;
  const userId = regRes.body.data.user.id;

  // Profile fetch succeeds
  const meRes = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.email, 'maya@campus.edu');

  // Profile update succeeds
  const patchRes = await request(app)
    .patch('/api/v1/auth/profile')
    .set('Authorization', `Bearer ${userToken}`)
    .send({ fullName: 'Maya K. Finder', phone: '+1 555 234 5678', preferredContact: 'email' });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.user.fullName, 'Maya K. Finder');
  assert.equal(patchRes.body.data.user.preferredContact, 'email');

  // RBAC: regular user cannot access admin route
  const deniedAdminRes = await request(app)
    .get('/api/v1/auth/admin-check')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(deniedAdminRes.status, 403);
  assert.equal(deniedAdminRes.body.error.code, 'FORBIDDEN');

  // Promote user to admin directly in DB & re-test RBAC
  profileRows.get(userId).role = 'admin';
  const allowedAdminRes = await request(app)
    .get('/api/v1/auth/admin-check')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(allowedAdminRes.status, 200);
  assert.equal(allowedAdminRes.body.data.role, 'admin');

  // Forgot & Reset password flow
  const forgotRes = await request(app)
    .post('/api/v1/auth/forgot-password')
    .send({ email: 'maya@campus.edu' });
  assert.equal(forgotRes.status, 200);
  assert.equal(forgotRes.body.data.demoMode, true);
  assert.ok(forgotRes.body.data.demoResetToken);

  const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
    token: forgotRes.body.data.demoResetToken,
    newPassword: 'NewPassword456',
  });
  assert.equal(resetRes.status, 200);

  // Old password rejected, new password accepted
  const badLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'maya@campus.edu',
    password: 'Password123',
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'maya@campus.edu',
    password: 'NewPassword456',
  });
  assert.equal(goodLogin.status, 200);
  assert.ok(goodLogin.body.data.token);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuditService } from '../src/services/audit.service.js';
import { createNotificationService } from '../src/services/notification.service.js';
import { createAdminService } from '../src/services/admin.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createAdminTestHarness() {
  const userId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';
  const adminId = '99999999-9999-4999-8999-999999999999';
  const lostId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const foundId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const matchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  const usersList = [
    { id: userId, email: 'user@campus.edu', full_name: 'Regular User', fullName: 'Regular User', role: 'user', is_active: true, isActive: true, created_at: new Date().toISOString() },
    { id: finderId, email: 'finder@campus.edu', full_name: 'Finder User', fullName: 'Finder User', role: 'user', is_active: true, isActive: true, created_at: new Date().toISOString() },
    { id: adminId, email: 'admin@campus.edu', full_name: 'Admin User', fullName: 'Admin User', role: 'admin', is_active: true, isActive: true, created_at: new Date().toISOString() },
  ];
  const usersMap = new Map(usersList.map((u) => [u.id, u]));

  const tables = {
    users: usersList,
    lost_items: [{ id: lostId, user_id: userId, title: 'Black Wallet', category: 'wallet', status: 'verification_pending', moderation_status: 'active', is_demo: false, created_at: new Date().toISOString() }],
    found_items: [{ id: foundId, user_id: finderId, title: 'Found Wallet', category: 'wallet', status: 'verification_pending', moderation_status: 'active', is_demo: false, created_at: new Date().toISOString() }],
    matches: [{ id: matchId, lost_item_id: lostId, found_item_id: foundId, confidence_score: 85, status: 'disputed', classification: 'high', created_at: new Date().toISOString() }],
    verification_answers: [{ id: 'va1', match_id: matchId, attempt_number: 2, evaluation_result: 'locked', confidence_score: 40, ai_reasoning: 'Locked after 2 attempts', fraud_indicators: ['Repeated failure'], flag_for_admin_review: true, is_locked: true, created_at: new Date().toISOString() }],
    recovery_cases: [],
    notifications: [],
    admin_actions: [],
    audit_logs: [],
    agent_logs: [],
  };

  const supabaseAdmin = {
    from(tableName) {
      const state = { op: null, payload: null, onConflict: null, eqFilters: [], inFilters: [] };
      const applyFilters = (rows) =>
        rows.filter(
          (row) =>
            state.eqFilters.every(([k, v]) => row[k] === v) &&
            state.inFilters.every(([k, arr]) => arr.includes(row[k]))
        );

      const builder = {
        select() {
          if (!state.op) state.op = 'select';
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
        eq(col, val) {
          state.eqFilters.push([col, val]);
          return builder;
        },
        in(col, arr) {
          state.inFilters.push([col, arr]);
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        async maybeSingle() {
          const rows = applyFilters(tables[tableName] || []);
          return { data: rows[0] || null, error: null };
        },
        async single() {
          const now = new Date().toISOString();
          if (state.op === 'insert') {
            const row = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...state.payload };
            tables[tableName].push(row);
            return { data: row, error: null };
          }
          if (state.op === 'update') {
            const rows = applyFilters(tables[tableName]);
            if (!rows.length) return { data: null, error: { message: 'Not found' } };
            Object.assign(rows[0], state.payload, { updated_at: now });
            return { data: rows[0], error: null };
          }
          const rows = applyFilters(tables[tableName]);
          return { data: rows[0] || null, error: null };
        },
        then(resolve) {
          if (state.op === 'insert') {
            const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...state.payload };
            tables[tableName].push(row);
            return resolve({ data: row, error: null });
          }
          if (state.op === 'upsert') {
            const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...state.payload };
            tables[tableName].push(row);
            return resolve({ data: row, error: null });
          }
          if (state.op === 'update') {
            const rows = applyFilters(tables[tableName] || []);
            rows.forEach((r) => Object.assign(r, state.payload, { updated_at: new Date().toISOString() }));
            return resolve({ data: rows, error: null });
          }
          return resolve({ data: applyFilters(tables[tableName] || []), error: null });
        },
      };

      return builder;
    },
  };

  const authService = {
    async getUserProfileById(id) {
      return usersMap.get(id) || null;
    },
  };

  const auditService = createAuditService(supabaseAdmin);
  const notificationService = createNotificationService({ supabaseAdmin });
  const adminService = createAdminService({
    supabaseAdmin,
    auditService,
    notificationService,
  });

  const app = createApp({
    authService,
    auditService,
    notificationService,
    adminService,
  });

  return {
    app,
    tables,
    userId,
    adminId,
    lostId,
    matchId,
    userToken: signAppToken(usersMap.get(userId)),
    adminToken: signAppToken(usersMap.get(adminId)),
  };
}

test('Admin endpoints enforce RBAC, prevent self-suspension, and audit dispute/moderation actions', async () => {
  const { app, tables, userId, adminId, lostId, matchId, userToken, adminToken } =
    createAdminTestHarness();

  // Regular user denied on admin overview
  const deniedRes = await request(app)
    .get('/api/v1/admin/overview')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(deniedRes.status, 403);

  // User dashboard summary works
  const dashRes = await request(app)
    .get('/api/v1/dashboard/summary')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.kpis.totalLost, 1);

  // Admin overview works
  const ovRes = await request(app)
    .get('/api/v1/admin/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(ovRes.status, 200);
  assert.equal(ovRes.body.data.kpis.disputedMatches, 1);

  // Admin cannot suspend themselves
  const selfSuspend = await request(app)
    .patch(`/api/v1/admin/users/${adminId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ isActive: false, reason: 'Testing guard' });
  assert.equal(selfSuspend.status, 400);
  assert.equal(selfSuspend.body.error.code, 'SELF_SUSPEND_FORBIDDEN');

  // Admin moderates a report
  const modRes = await request(app)
    .patch(`/api/v1/admin/reports/lost/${lostId}/moderate`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ moderationStatus: 'flagged', reason: 'Suspicious duplicate entry' });
  assert.equal(modRes.status, 200);
  assert.equal(modRes.body.data.report.moderation_status, 'flagged');

  // Admin resolves disputed match -> approves claim & creates recovery case
  const resolveRes = await request(app)
    .post(`/api/v1/admin/disputes/${matchId}/resolve`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ decision: 'approve_claim', reason: 'Claimant provided receipt in support ticket' });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.body.data.newStatus, 'verified');
  assert.equal(tables.recovery_cases.length, 1);

  // Admin suspends regular user
  const suspendRes = await request(app)
    .patch(`/api/v1/admin/users/${userId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ isActive: false, reason: 'Policy violation' });
  assert.equal(suspendRes.status, 200);
  assert.equal(suspendRes.body.data.user.is_active, false);

  // Audit & admin_actions logs recorded
  const logsRes = await request(app)
    .get('/api/v1/admin/logs')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(logsRes.status, 200);
  assert.equal(logsRes.body.data.adminActions.length, 3);
  assert.equal(logsRes.body.data.auditLogs.length, 3);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createNotificationService } from '../src/services/notification.service.js';
import { createAgentService } from '../src/services/agent.service.js';
import { createVerificationService } from '../src/services/verification.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createVerificationHarness() {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';
  const adminId = '99999999-9999-4999-8999-999999999999';
  const lostId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const foundId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const matchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  const usersList = [
    { id: ownerId, email: 'owner@campus.edu', fullName: 'Lost Owner', role: 'user', is_active: true, isActive: true },
    { id: finderId, email: 'finder@campus.edu', fullName: 'Item Finder', role: 'user', is_active: true, isActive: true },
    { id: adminId, email: 'admin@campus.edu', fullName: 'Platform Admin', role: 'admin', is_active: true, isActive: true },
  ];
  const usersMap = new Map(usersList.map((u) => [u.id, u]));

  const tables = {
    users: usersList,
    lost_items: [
      {
        id: lostId,
        user_id: ownerId,
        title: 'Black Leather Wallet',
        category: 'wallet',
        public_description: 'Black bifold leather wallet lost near library.',
        private_ownership_details: 'Small scratch on left edge, Student ID 4490 inside, Blue cafe stamp card',
        location_label: 'College Library',
        status: 'potential_match_found',
      },
    ],
    found_items: [
      {
        id: foundId,
        user_id: finderId,
        title: 'Black Wallet Found',
        category: 'wallet',
        public_description: 'Black wallet found outside college library.',
        private_ownership_details: 'Left edge scratch, Student ID 4490',
        location_label: 'Outside Library',
        status: 'potential_match_found',
      },
    ],
    matches: [
      {
        id: matchId,
        lost_item_id: lostId,
        found_item_id: foundId,
        confidence_score: 88,
        status: 'pending',
      },
    ],
    verification_questions: [],
    verification_answers: [],
    recovery_cases: [],
    notifications: [],
    agent_logs: [],
  };

  const supabaseAdmin = {
    from(tableName) {
      const state = {
        op: null,
        payload: null,
        onConflict: null,
        eqFilters: [],
        orderCol: null,
        orderAsc: true,
      };
      const applyFilters = (rows) =>
        rows.filter((row) => state.eqFilters.every(([k, v]) => row[k] === v));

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
        order(col, opts = {}) {
          state.orderCol = col;
          state.orderAsc = opts.ascending !== false;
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
          if (state.op === 'upsert') {
            const now = new Date().toISOString();
            if (tableName === 'recovery_cases' && state.onConflict === 'match_id') {
              const existing = tables.recovery_cases.find((r) => r.match_id === state.payload.match_id);
              if (existing) {
                Object.assign(existing, state.payload, { updated_at: now });
                return resolve({ data: existing, error: null });
              }
            }
            const row = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...state.payload };
            tables[tableName].push(row);
            return resolve({ data: row, error: null });
          }
          if (state.op === 'update') {
            const rows = applyFilters(tables[tableName] || []);
            rows.forEach((r) => Object.assign(r, state.payload, { updated_at: new Date().toISOString() }));
            return resolve({ data: rows, error: null });
          }
          let rows = applyFilters(tables[tableName] || []);
          if (state.orderCol) {
            rows = [...rows].sort((a, b) =>
              state.orderAsc
                ? Number(a[state.orderCol]) - Number(b[state.orderCol])
                : Number(b[state.orderCol]) - Number(a[state.orderCol])
            );
          }
          return resolve({ data: rows, error: null });
        },
      };

      return builder;
    },
  };

  const authService = {
    async getUserProfileById(userId) {
      return usersMap.get(userId) || null;
    },
  };

  const notificationService = createNotificationService({ supabaseAdmin });
  const agentService = createAgentService({ supabaseAdmin, notificationService });
  const verificationService = createVerificationService({
    supabaseAdmin,
    geminiClient: null,
    notificationService,
    agentService,
  });

  const app = createApp({
    authService,
    notificationService,
    agentService,
    verificationService,
  });

  return {
    app,
    tables,
    matchId,
    ownerToken: signAppToken(usersMap.get(ownerId)),
    finderToken: signAppToken(usersMap.get(finderId)),
    adminId,
  };
}

test('Verification generates hidden-detail questions without exposing expected answers and passes true owner', async () => {
  const { app, tables, matchId, ownerToken } = createVerificationHarness();

  const genRes = await request(app)
    .post(`/api/v1/verification/${matchId}/generate`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(genRes.status, 200);
  assert.ok(genRes.body.data.questions.length >= 3);

  // Expected answers must NEVER be leaked to claimant
  const qJson = JSON.stringify(genRes.body.data.questions);
  assert.ok(!qJson.includes('expected_answer_summary'));
  assert.ok(!qJson.includes('4490'));

  const questions = genRes.body.data.questions;
  const answersPayload = [
    { questionId: questions[0].id, answer: 'There is a small scratch on the left edge of the wallet' },
    { questionId: questions[1].id, answer: 'My Student ID 4490 was inside the card slot' },
    { questionId: questions[2].id, answer: 'A blue cafe stamp card was tucked behind the ID' },
  ];

  const submitRes = await request(app)
    .post(`/api/v1/verification/${matchId}/submit`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ answers: answersPayload, responseDurationSeconds: 25 });

  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.attempt.evaluation_result, 'passed');
  assert.equal(submitRes.body.data.matchStatus, 'verified');

  // Recovery case created, but finder approval & contact remain locked (human-in-the-loop rule)
  assert.equal(tables.recovery_cases.length, 1);
  assert.equal(tables.recovery_cases[0].finder_approved, false);
  assert.equal(tables.recovery_cases[0].contact_revealed, false);
});

test('Failed verification locks after 2 attempts, flags rapid fraud signal, and escalates to admin', async () => {
  const { app, tables, matchId, ownerToken, adminId } = createVerificationHarness();

  const genRes = await request(app)
    .post(`/api/v1/verification/${matchId}/generate`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const questions = genRes.body.data.questions;

  const wrongAnswers = questions.map((q) => ({
    questionId: q.id,
    answer: 'Completely wrong guess xyz',
  }));

  // Attempt 1 (too fast -> fraud signal logged)
  const att1 = await request(app)
    .post(`/api/v1/verification/${matchId}/submit`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ answers: wrongAnswers, responseDurationSeconds: 3 });

  assert.equal(att1.status, 200);
  assert.equal(att1.body.data.attemptsRemaining, 1);
  assert.equal(att1.body.data.isLocked, false);
  assert.ok(att1.body.data.attempt.fraud_indicators.some((f) => f.includes('Suspiciously fast')));

  // Attempt 2 -> Locks claim and escalates to admin
  const att2 = await request(app)
    .post(`/api/v1/verification/${matchId}/submit`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ answers: wrongAnswers, responseDurationSeconds: 20 });

  assert.equal(att2.status, 200);
  assert.equal(att2.body.data.isLocked, true);
  assert.equal(att2.body.data.attempt.evaluation_result, 'locked');
  assert.equal(att2.body.data.matchStatus, 'disputed');
  assert.ok(tables.notifications.some((n) => n.user_id === adminId && n.type === 'admin_dispute'));

  // Attempt 3 -> Blocked with HTTP 423
  const att3 = await request(app)
    .post(`/api/v1/verification/${matchId}/submit`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ answers: wrongAnswers, responseDurationSeconds: 20 });

  assert.equal(att3.status, 423);
  assert.equal(att3.body.error.code, 'CLAIM_LOCKED');
});

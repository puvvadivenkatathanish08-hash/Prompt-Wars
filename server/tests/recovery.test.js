import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createNotificationService } from '../src/services/notification.service.js';
import { createAgentService } from '../src/services/agent.service.js';
import { createRecoveryService } from '../src/services/recovery.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createRecoveryHarness() {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';
  const lostId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const foundId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const matchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const caseId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  const usersList = [
    {
      id: ownerId,
      email: 'owner@campus.edu',
      full_name: 'Lost Owner',
      fullName: 'Lost Owner',
      role: 'user',
      phone: '+1 555 100 2000',
      preferred_contact: 'in_app_chat',
      isActive: true,
    },
    {
      id: finderId,
      email: 'finder@campus.edu',
      full_name: 'Item Finder',
      fullName: 'Item Finder',
      role: 'user',
      phone: '+1 555 300 4000',
      preferred_contact: 'in_app_chat',
      isActive: true,
    },
  ];
  const usersMap = new Map(usersList.map((u) => [u.id, u]));

  const tables = {
    users: usersList,
    lost_items: [{ id: lostId, user_id: ownerId, title: 'Black Wallet', location_label: 'Library', status: 'verification_passed' }],
    found_items: [{ id: foundId, user_id: finderId, title: 'Found Black Wallet', location_label: 'Library Desk', status: 'verification_passed' }],
    matches: [{ id: matchId, lost_item_id: lostId, found_item_id: foundId, status: 'verified' }],
    recovery_cases: [
      {
        id: caseId,
        match_id: matchId,
        lost_item_id: lostId,
        found_item_id: foundId,
        owner_id: ownerId,
        finder_id: finderId,
        status: 'verification_passed',
        finder_approved: false,
        contact_revealed: false,
        owner_confirmed_handover: false,
        finder_confirmed_handover: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    recovery_messages: [],
    notifications: [],
    agent_logs: [],
  };

  const supabaseAdmin = {
    from(tableName) {
      const state = { op: null, payload: null, eqFilters: [] };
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
        update(payload) {
          state.op = 'update';
          state.payload = payload;
          return builder;
        },
        eq(col, val) {
          state.eqFilters.push([col, val]);
          return builder;
        },
        order() {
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
    async getUserProfileById(userId) {
      return usersMap.get(userId) || null;
    },
  };

  const notificationService = createNotificationService({ supabaseAdmin });
  const agentService = createAgentService({ supabaseAdmin, notificationService });
  const recoveryService = createRecoveryService({
    supabaseAdmin,
    notificationService,
    agentService,
  });

  const app = createApp({
    authService,
    notificationService,
    agentService,
    recoveryService,
  });

  return {
    app,
    tables,
    matchId,
    ownerToken: signAppToken(usersMap.get(ownerId)),
    finderToken: signAppToken(usersMap.get(finderId)),
  };
}

test('Recovery workflow masks contact/chat until finder approval, validates OTP, and closes on dual confirmation', async () => {
  const { app, matchId, ownerToken, finderToken } = createRecoveryHarness();

  // 1. Before finder approval, contacts are hidden and chat masks emails/phones
  const preRes = await request(app)
    .get(`/api/v1/recovery/${matchId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(preRes.status, 200);
  assert.equal(preRes.body.data.recoveryCase.finder.email, null);
  assert.equal(preRes.body.data.recoveryCase.finder.phone, null);

  const maskedMsgRes = await request(app)
    .post(`/api/v1/recovery/${matchId}/messages`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ content: 'Reach me at owner@campus.edu or +1 555 100 2000' });
  assert.equal(maskedMsgRes.status, 201);
  assert.equal(maskedMsgRes.body.data.message.containsMaskedContact, true);
  assert.ok(!maskedMsgRes.body.data.message.content.includes('owner@campus.edu'));

  // 2. Owner cannot self-approve handover
  const ownerApproveRes = await request(app)
    .post(`/api/v1/recovery/${matchId}/finder-approve`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      handoverLocation: 'Library Desk',
      handoverScheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
  assert.equal(ownerApproveRes.status, 403);

  // 3. Finder approves handover -> generates 6-digit OTP & reveals contact details
  const finderApproveRes = await request(app)
    .post(`/api/v1/recovery/${matchId}/finder-approve`)
    .set('Authorization', `Bearer ${finderToken}`)
    .send({
      handoverLocation: 'College Library Info Desk',
      handoverScheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      handoverNotes: 'Meet at front desk',
    });
  assert.equal(finderApproveRes.status, 200);
  assert.equal(finderApproveRes.body.data.recoveryCase.status, 'handover_scheduled');
  assert.equal(finderApproveRes.body.data.recoveryCase.contactRevealed, true);

  // Owner fetches pickupCode
  const ownerCaseRes = await request(app)
    .get(`/api/v1/recovery/${matchId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const pickupCode = ownerCaseRes.body.data.recoveryCase.pickupCode;
  assert.match(pickupCode, /^\d{6}$/);
  assert.equal(ownerCaseRes.body.data.recoveryCase.finder.email, 'finder@campus.edu');

  // 4. Invalid OTP rejected
  const badOtpRes = await request(app)
    .post(`/api/v1/recovery/${matchId}/confirm-handover`)
    .set('Authorization', `Bearer ${finderToken}`)
    .send({ pickupCode: '000000' });
  assert.equal(badOtpRes.status, 400);
  assert.equal(badOtpRes.body.error.code, 'INVALID_PICKUP_CODE');

  // 5. Both parties confirm handover with valid OTP -> Successfully Recovered
  const ownerConfirm = await request(app)
    .post(`/api/v1/recovery/${matchId}/confirm-handover`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ pickupCode });
  assert.equal(ownerConfirm.status, 200);
  assert.equal(ownerConfirm.body.data.recoveryCase.status, 'handover_scheduled');

  const finderConfirm = await request(app)
    .post(`/api/v1/recovery/${matchId}/confirm-handover`)
    .set('Authorization', `Bearer ${finderToken}`)
    .send({ pickupCode });
  assert.equal(finderConfirm.status, 200);
  assert.equal(finderConfirm.body.data.recoveryCase.status, 'successfully_recovered');

  // 6. Close recovery case
  const closeRes = await request(app)
    .post(`/api/v1/recovery/${matchId}/close`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.body.data.recoveryCase.status, 'closed');
});

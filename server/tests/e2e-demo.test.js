import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAuditService } from '../src/services/audit.service.js';
import { createImageService } from '../src/services/image.service.js';
import { createGeminiService } from '../src/services/gemini.service.js';
import { createMatchingService } from '../src/services/matching.service.js';
import { createQueueService } from '../src/services/queue.service.js';
import { createNotificationService } from '../src/services/notification.service.js';
import { createAgentService } from '../src/services/agent.service.js';
import { createVerificationService } from '../src/services/verification.service.js';
import { createRecoveryService } from '../src/services/recovery.service.js';
import { createAdminService } from '../src/services/admin.service.js';
import { createItemsService } from '../src/services/items.service.js';
import { DEMO_REPORTS } from '../src/scripts/seedDemo.js';
import { signAppToken } from '../src/utils/jwt.js';

function createFullPlatformHarness() {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';

  const usersList = [
    { id: ownerId, email: 'student.owner@campus.edu', full_name: 'Student Owner', fullName: 'Student Owner', role: 'user', phone: '+1 555 210 1000', preferred_contact: 'in_app_chat', is_active: true, isActive: true },
    { id: finderId, email: 'student.finder@campus.edu', full_name: 'Student Finder', fullName: 'Student Finder', role: 'user', phone: '+1 555 210 2000', preferred_contact: 'in_app_chat', is_active: true, isActive: true },
  ];
  const usersMap = new Map(usersList.map((u) => [u.id, u]));

  const tables = {
    users: usersList,
    lost_items: [],
    found_items: [],
    item_images: [],
    matches: [],
    verification_questions: [],
    verification_answers: [],
    recovery_cases: [],
    recovery_messages: [],
    notifications: [],
    agent_logs: [],
    admin_actions: [],
    audit_logs: [],
  };

  const storedFiles = new Map();

  const supabaseAdmin = {
    storage: {
      from(bucket) {
        return {
          async upload(path, buffer) {
            storedFiles.set(`${bucket}/${path}`, buffer);
            return { data: { path }, error: null };
          },
          async download(path) {
            const buf = storedFiles.get(`${bucket}/${path}`);
            if (!buf) return { data: null, error: { message: 'Not found' } };
            return {
              data: {
                async arrayBuffer() {
                  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
                },
              },
              error: null,
            };
          },
          async createSignedUrl(path) {
            return { data: { signedUrl: `https://signed.example/${bucket}/${path}` }, error: null };
          },
        };
      },
    },
    from(tableName) {
      const state = {
        op: null,
        payload: null,
        onConflict: null,
        eqFilters: [],
        inFilters: [],
        orderCol: null,
        orderAsc: true,
        limitN: null,
      };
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
        order(col, opts = {}) {
          state.orderCol = col;
          state.orderAsc = opts.ascending !== false;
          return builder;
        },
        limit(n) {
          state.limitN = n;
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
          if (state.op === 'upsert') {
            if (tableName === 'matches' && state.onConflict === 'lost_item_id,found_item_id') {
              const existing = tables.matches.find(
                (m) =>
                  m.lost_item_id === state.payload.lost_item_id &&
                  m.found_item_id === state.payload.found_item_id
              );
              if (existing) {
                Object.assign(existing, state.payload, { updated_at: now });
                return { data: existing, error: null };
              }
            }
            if (tableName === 'recovery_cases' && state.onConflict === 'match_id') {
              const existing = tables.recovery_cases.find((r) => r.match_id === state.payload.match_id);
              if (existing) {
                Object.assign(existing, state.payload, { updated_at: now });
                return { data: existing, error: null };
              }
            }
            const row = { id: crypto.randomUUID(), status: 'pending', created_at: now, updated_at: now, ...state.payload };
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
            const existing =
              tableName === 'recovery_cases' && state.onConflict === 'match_id'
                ? tables.recovery_cases.find((r) => r.match_id === state.payload.match_id)
                : null;
            if (existing) {
              Object.assign(existing, state.payload, { updated_at: now });
              return resolve({ data: existing, error: null });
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
                ? String(a[state.orderCol]).localeCompare(String(b[state.orderCol]))
                : String(b[state.orderCol]).localeCompare(String(a[state.orderCol]))
            );
          }
          if (state.limitN !== null) rows = rows.slice(0, state.limitN);
          return resolve({ data: rows, error: null });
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
  const imageService = createImageService({ supabaseAdmin });
  const geminiService = createGeminiService({ supabaseAdmin, geminiClient: null });
  const matchingService = createMatchingService({ supabaseAdmin, imageService, geminiClient: null });
  const queueService = createQueueService();
  const notificationService = createNotificationService({ supabaseAdmin });
  const agentService = createAgentService({
    supabaseAdmin,
    geminiService,
    matchingService,
    notificationService,
    queueService,
  });
  const verificationService = createVerificationService({
    supabaseAdmin,
    geminiClient: null,
    notificationService,
    agentService,
  });
  const recoveryService = createRecoveryService({
    supabaseAdmin,
    notificationService,
    agentService,
  });
  const adminService = createAdminService({ supabaseAdmin, auditService, notificationService });
  const itemsService = createItemsService({
    supabaseAdmin,
    imageService,
    auditService,
    geminiService,
    agentService,
  });

  const app = createApp({
    authService,
    auditService,
    imageService,
    geminiService,
    matchingService,
    queueService,
    notificationService,
    agentService,
    verificationService,
    recoveryService,
    adminService,
    itemsService,
  });

  return {
    app,
    tables,
    ownerToken: signAppToken(usersMap.get(ownerId)),
    finderToken: signAppToken(usersMap.get(finderId)),
  };
}

test('Seed dataset contains >= 25 sample reports across required categories and demo SVG endpoint works', async () => {
  assert.ok(DEMO_REPORTS.length >= 25, `Expected >= 25 demo reports, got ${DEMO_REPORTS.length}`);
  const categories = new Set(DEMO_REPORTS.map((r) => r.category));
  for (const reqCat of ['wallet', 'phone', 'keys', 'bag', 'id_card', 'earphones', 'water_bottle', 'book', 'laptop', 'umbrella']) {
    assert.ok(categories.has(reqCat), `Missing category ${reqCat} in demo dataset`);
  }

  const { app } = createFullPlatformHarness();
  const svgRes = await request(app).get('/api/v1/items/demo-asset/black-wallet-lost');
  assert.equal(svgRes.status, 200);
  assert.ok(svgRes.headers['content-type'].includes('image/svg+xml'));
});

test('End-to-End Hackathon Scenario: College Library Black Wallet full recovery lifecycle', async () => {
  const { app, tables, ownerToken, finderToken } = createFullPlatformHarness();

  const walletPhoto = await sharp({
    create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 20, b: 22 } },
  })
    .jpeg()
    .toBuffer();

  // 1. Student reports losing a black wallet near the college library with a small scratch on the left side
  const lostRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Leather Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Black leather bifold wallet lost near the college library entrance.')
    .field('privateOwnershipDetails', 'Small scratch on the left side, College Library ID #409, Blue cafe stamp card')
    .field('lostAt', new Date(Date.now() - 4 * 3600 * 1000).toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '250')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', walletPhoto, { filename: 'lost-wallet.jpg', contentType: 'image/jpeg' });
  assert.equal(lostRes.status, 201);

  // 2. Another student reports finding a black wallet near the college library
  const foundRes = await request(app)
    .post('/api/v1/found-items')
    .set('Authorization', `Bearer ${finderToken}`)
    .field('title', 'Black Wallet Found')
    .field('category', 'wallet')
    .field('publicDescription', 'Found a black leather bifold wallet on a bench near the college library.')
    .field('privateOwnershipDetails', 'Small scratch on the left side, College Library ID #409')
    .field('foundAt', new Date(Date.now() - 2 * 3600 * 1000).toISOString())
    .field('approximateLat', '37.4276')
    .field('approximateLng', '-122.1698')
    .field('locationLabel', 'College Library Bench')
    .field('possessionStatus', 'with_finder')
    .field('privacyPledgeAccepted', 'true')
    .attach('images', walletPhoto, { filename: 'found-wallet.jpg', contentType: 'image/jpeg' });
  assert.equal(foundRes.status, 201);

  // 3 & 4. Wait briefly for background Recovery Agent or trigger explicitly to confirm match
  const foundId = foundRes.body.data.item.id;
  const agentRes = await request(app)
    .post(`/api/v1/agent/trigger/found/${foundId}`)
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(agentRes.status, 200);
  assert.equal(agentRes.body.data.matchesFound, 1);

  const matchesRes = await request(app)
    .get('/api/v1/matches')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(matchesRes.status, 200);
  const match = matchesRes.body.data.matches[0];
  assert.ok(match.confidenceScore >= 75);

  // 5. Generate ownership-verification questions
  const qRes = await request(app)
    .post(`/api/v1/verification/${match.id}/generate`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(qRes.status, 200);
  const questions = qRes.body.data.questions;
  assert.ok(questions.length >= 3);

  // 6. Owner answers correctly -> passes verification
  const submitRes = await request(app)
    .post(`/api/v1/verification/${match.id}/submit`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({
      answers: [
        { questionId: questions[0].id, answer: 'There is a small scratch on the left side of the wallet' },
        { questionId: questions[1].id, answer: 'My College Library ID #409 is inside' },
        { questionId: questions[2].id, answer: 'A blue cafe stamp card is tucked in the pocket' },
      ],
      responseDurationSeconds: 28,
    });
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.attempt.evaluation_result, 'passed');

  // 7. Finder approves handover
  const approveRes = await request(app)
    .post(`/api/v1/recovery/${match.id}/finder-approve`)
    .set('Authorization', `Bearer ${finderToken}`)
    .send({
      handoverLocation: 'College Library Info Desk',
      handoverScheduledAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
  assert.equal(approveRes.status, 200);

  const ownerCase = await request(app)
    .get(`/api/v1/recovery/${match.id}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const pickupCode = ownerCase.body.data.recoveryCase.pickupCode;
  assert.match(pickupCode, /^\d{6}$/);

  // 8. Both confirm handover -> Successfully Recovered -> Closed
  await request(app)
    .post(`/api/v1/recovery/${match.id}/confirm-handover`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ pickupCode });
  const finalConfirm = await request(app)
    .post(`/api/v1/recovery/${match.id}/confirm-handover`)
    .set('Authorization', `Bearer ${finderToken}`)
    .send({ pickupCode });
  assert.equal(finalConfirm.status, 200);
  assert.equal(finalConfirm.body.data.recoveryCase.status, 'successfully_recovered');

  const closeRes = await request(app)
    .post(`/api/v1/recovery/${match.id}/close`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.body.data.recoveryCase.status, 'closed');

  // Auditable agent logs captured the full lifecycle
  assert.ok(tables.agent_logs.length >= 5);
});

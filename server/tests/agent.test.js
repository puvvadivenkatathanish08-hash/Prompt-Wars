import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createQueueService } from '../src/services/queue.service.js';
import { createNotificationService } from '../src/services/notification.service.js';
import { createAgentService } from '../src/services/agent.service.js';
import { createImageService } from '../src/services/image.service.js';
import { createGeminiService } from '../src/services/gemini.service.js';
import { createMatchingService } from '../src/services/matching.service.js';
import { createItemsService } from '../src/services/items.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createAgentTestHarness() {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';

  const users = new Map([
    [ownerId, { id: ownerId, email: 'owner@campus.edu', fullName: 'Lost Owner', role: 'user', isActive: true }],
    [finderId, { id: finderId, email: 'finder@campus.edu', fullName: 'Item Finder', role: 'user', isActive: true }],
  ]);

  const tables = {
    lost_items: [],
    found_items: [],
    item_images: [],
    matches: [],
    notifications: [],
    agent_logs: [],
    audit_logs: [],
  };

  const supabaseAdmin = {
    storage: {
      from() {
        return {
          async upload(path) {
            return { data: { path }, error: null };
          },
          async download() {
            return { data: null, error: { message: 'None' } };
          },
          async createSignedUrl(path) {
            return { data: { signedUrl: `https://signed.example/${path}` }, error: null };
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
    async getUserProfileById(userId) {
      return users.get(userId) || null;
    },
  };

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
  const itemsService = createItemsService({
    supabaseAdmin,
    imageService,
    geminiService,
    agentService,
  });

  const app = createApp({
    authService,
    imageService,
    geminiService,
    matchingService,
    queueService,
    notificationService,
    agentService,
    itemsService,
  });

  return {
    app,
    tables,
    ownerToken: signAppToken(users.get(ownerId)),
    finderToken: signAppToken(users.get(finderId)),
  };
}

test('Queue service retries transient job failures up to maxRetries', async () => {
  const queue = createQueueService();
  let attempts = 0;

  queue.registerHandler('test.retry', async (data) => {
    attempts += 1;
    if (attempts === 1) throw new Error('Transient error');
    return { ok: true, value: data.value };
  });

  const result = await queue.enqueue('test.retry', { value: 42 }, { maxRetries: 2 });
  assert.equal(attempts, 2);
  assert.equal(result.ok, true);
  assert.equal(result.value, 42);
});

test('FindMate Recovery Agent creates deduplicated notifications, logs timeline, and supports mark-read', async () => {
  const { app, tables, ownerToken, finderToken } = createAgentTestHarness();

  const lostRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Leather Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Lost my black leather wallet near the main college library.')
    .field('privateOwnershipDetails', 'Small scratch on left side and Metro card inside')
    .field('lostAt', new Date(Date.now() - 2 * 3600 * 1000).toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '300')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true');
  assert.equal(lostRes.status, 201);

  const foundRes = await request(app)
    .post('/api/v1/found-items')
    .set('Authorization', `Bearer ${finderToken}`)
    .field('title', 'Black Leather Wallet Found')
    .field('category', 'wallet')
    .field('publicDescription', 'Found a black leather wallet on a bench near the college library.')
    .field('foundAt', new Date(Date.now() - 3600 * 1000).toISOString())
    .field('approximateLat', '37.4276')
    .field('approximateLng', '-122.1698')
    .field('locationLabel', 'College Library Entrance')
    .field('possessionStatus', 'with_finder')
    .field('privacyPledgeAccepted', 'true');
  assert.equal(foundRes.status, 201);
  const foundId = foundRes.body.data.item.id;

  // Trigger Recovery Agent explicitly and verify idempotent behavior
  const trig1 = await request(app)
    .post(`/api/v1/agent/trigger/found/${foundId}`)
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(trig1.status, 200);
  assert.equal(trig1.body.data.matchesFound, 1);

  const notifCountAfterFirst = tables.notifications.length;
  assert.equal(notifCountAfterFirst, 2); // 1 for owner + 1 for finder

  // Re-triggering must NOT create duplicate notifications
  const trig2 = await request(app)
    .post(`/api/v1/agent/trigger/found/${foundId}`)
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(trig2.status, 200);
  assert.equal(trig2.body.data.notificationsSent, 0);
  assert.equal(tables.notifications.length, 2);

  // Owner fetches notifications & marks one read
  const ownerNotifs = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(ownerNotifs.status, 200);
  assert.equal(ownerNotifs.body.data.unreadCount, 1);

  const notifId = ownerNotifs.body.data.notifications[0].id;
  const markRes = await request(app)
    .patch(`/api/v1/notifications/${notifId}/read`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(markRes.status, 200);
  assert.equal(markRes.body.data.notification.is_read, true);

  // Finder marks all read
  const markAllRes = await request(app)
    .patch('/api/v1/notifications/read-all')
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(markAllRes.status, 200);

  // Agent logs endpoint returns scoped timeline entries
  const logsRes = await request(app)
    .get('/api/v1/agent/logs')
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(logsRes.status, 200);
  assert.ok(logsRes.body.data.logs.length >= 3);
});

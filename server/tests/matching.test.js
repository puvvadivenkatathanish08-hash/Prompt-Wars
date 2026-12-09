import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  areCategoriesCompatible,
  classifyMatchScore,
  computeWeightedScore,
  createMatchingService,
} from '../src/services/matching.service.js';
import { createImageService } from '../src/services/image.service.js';
import { createGeminiService } from '../src/services/gemini.service.js';
import { createItemsService } from '../src/services/items.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createMatchingHarness() {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const finderId = '22222222-2222-4222-8222-222222222222';
  const outsiderId = '33333333-3333-4333-8333-333333333333';

  const users = new Map([
    [ownerId, { id: ownerId, email: 'owner@campus.edu', fullName: 'Lost Owner', role: 'user', isActive: true }],
    [finderId, { id: finderId, email: 'finder@campus.edu', fullName: 'Item Finder', role: 'user', isActive: true }],
    [outsiderId, { id: outsiderId, email: 'outsider@campus.edu', fullName: 'Outsider', role: 'user', isActive: true }],
  ]);

  const tables = {
    lost_items: [],
    found_items: [],
    item_images: [],
    matches: [],
    agent_logs: [],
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
            const row = {
              id: crypto.randomUUID(),
              status: 'pending',
              created_at: now,
              updated_at: now,
              ...state.payload,
            };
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
                ? Number(a[state.orderCol]) - Number(b[state.orderCol])
                : Number(b[state.orderCol]) - Number(a[state.orderCol])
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
  const itemsService = createItemsService({ supabaseAdmin, imageService, geminiService });
  const matchingService = createMatchingService({ supabaseAdmin, imageService, geminiClient: null });
  const app = createApp({ authService, imageService, geminiService, itemsService, matchingService });

  return {
    app,
    tables,
    matchingService,
    ownerToken: signAppToken(users.get(ownerId)),
    finderToken: signAppToken(users.get(finderId)),
    outsiderToken: signAppToken(users.get(outsiderId)),
  };
}

test('Weighted score formula and classification tiers follow specification', () => {
  const score = computeWeightedScore({
    imageSimilarity: 80,
    descriptionSimilarity: 90,
    attributeSimilarity: 85,
    locationScore: 100,
    timeScore: 95,
  });
  // 0.35*80 + 0.25*90 + 0.15*85 + 0.15*100 + 0.10*95 = 28 + 22.5 + 12.75 + 15 + 9.5 = 87.75
  assert.equal(score, 87.75);
  assert.equal(classifyMatchScore(92), 'very_high');
  assert.equal(classifyMatchScore(87.75), 'high');
  assert.equal(classifyMatchScore(60), 'possible');
  assert.equal(classifyMatchScore(42), 'low');
  assert.equal(areCategoriesCompatible('umbrella', 'laptop'), false);
  assert.equal(areCategoriesCompatible('wallet', 'wallet'), true);
});

test('Hard filters reject found-before-lost and distant candidates', async () => {
  const { matchingService } = createMatchingHarness();

  const lostItem = {
    id: 'l1',
    category: 'wallet',
    lost_at: '2026-12-09T10:00:00Z',
    approximate_lat: 37.4275,
    approximate_lng: -122.1697,
    uncertainty_radius_m: 300,
  };

  const foundTooEarly = {
    id: 'f1',
    category: 'wallet',
    found_at: '2026-12-09T09:00:00Z',
    approximate_lat: 37.4275,
    approximate_lng: -122.1697,
  };
  const earlyRes = await matchingService.evaluatePair(lostItem, foundTooEarly, 15000);
  assert.equal(earlyRes.passedHardFilters, false);
  assert.equal(earlyRes.reason, 'found_before_lost');

  const foundTooFar = {
    id: 'f2',
    category: 'wallet',
    found_at: '2026-12-09T11:00:00Z',
    approximate_lat: 38.0,
    approximate_lng: -122.0,
  };
  const farRes = await matchingService.evaluatePair(lostItem, foundTooFar, 15000);
  assert.equal(farRes.passedHardFilters, false);
  assert.equal(farRes.reason, 'outside_max_radius');
});

test('Hybrid matching creates deduplicated matches, enforces RBAC, and supports dismissal', async () => {
  const { app, tables, ownerToken, finderToken, outsiderToken } = createMatchingHarness();

  const walletImg = await sharp({
    create: { width: 320, height: 240, channels: 3, background: { r: 18, g: 18, b: 20 } },
  })
    .jpeg()
    .toBuffer();

  const lostRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Leather Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Lost my black leather bifold wallet near the college library.')
    .field('privateOwnershipDetails', 'Small scratch on left side and student card inside')
    .field('lostAt', new Date(Date.now() - 2 * 3600 * 1000).toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '300')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', walletImg, { filename: 'lost-wallet.jpg', contentType: 'image/jpeg' });

  assert.equal(lostRes.status, 201);
  const lostId = lostRes.body.data.item.id;

  const foundRes = await request(app)
    .post('/api/v1/found-items')
    .set('Authorization', `Bearer ${finderToken}`)
    .field('title', 'Black Leather Wallet Found')
    .field('category', 'wallet')
    .field('publicDescription', 'Found a black leather bifold wallet on a bench near the college library.')
    .field('foundAt', new Date(Date.now() - 3600 * 1000).toISOString())
    .field('approximateLat', '37.4276')
    .field('approximateLng', '-122.1698')
    .field('locationLabel', 'College Library Entrance')
    .field('possessionStatus', 'with_finder')
    .field('privacyPledgeAccepted', 'true')
    .attach('images', walletImg, { filename: 'found-wallet.jpg', contentType: 'image/jpeg' });

  assert.equal(foundRes.status, 201);

  // Run matching
  const run1 = await request(app)
    .post(`/api/v1/matches/run/lost/${lostId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(run1.status, 200);
  assert.equal(run1.body.data.matchesCount, 1);
  const matchId = run1.body.data.matches[0].id;
  assert.ok(run1.body.data.matches[0].confidence_score >= 75);
  assert.equal(
    run1.body.data.matches[0].investigative_disclaimer,
    'AI matching is an investigative aid, not proof of ownership.'
  );

  // Re-running matching does not duplicate match record
  const run2 = await request(app)
    .post(`/api/v1/matches/run/lost/${lostId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(run2.status, 200);
  assert.equal(tables.matches.length, 1);

  // Outsider cannot view match details
  const outsiderRes = await request(app)
    .get(`/api/v1/matches/${matchId}`)
    .set('Authorization', `Bearer ${outsiderToken}`);
  assert.equal(outsiderRes.status, 403);

  // Finder can list and view match
  const finderList = await request(app)
    .get('/api/v1/matches')
    .set('Authorization', `Bearer ${finderToken}`);
  assert.equal(finderList.status, 200);
  assert.equal(finderList.body.data.matches.length, 1);

  // Owner can dismiss match
  const dismissRes = await request(app)
    .post(`/api/v1/matches/${matchId}/dismiss`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(dismissRes.status, 200);
  assert.equal(dismissRes.body.data.match.status, 'rejected');
});

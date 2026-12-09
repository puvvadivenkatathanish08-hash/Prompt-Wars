import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  analyzeImageLocally,
  createGeminiService,
  sanitizePublicAnalysis,
} from '../src/services/gemini.service.js';
import { createImageService } from '../src/services/image.service.js';
import { createItemsService } from '../src/services/items.service.js';
import { signAppToken } from '../src/utils/jwt.js';

function createAiTestHarness(geminiClientOverride = null) {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const strangerId = '22222222-2222-4222-8222-222222222222';

  const users = new Map([
    [
      ownerId,
      {
        id: ownerId,
        email: 'owner@campus.edu',
        fullName: 'Alex Owner',
        role: 'user',
        phone: null,
        preferredContact: 'in_app_chat',
        avatarUrl: null,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      strangerId,
      {
        id: strangerId,
        email: 'stranger@campus.edu',
        fullName: 'Sam Stranger',
        role: 'user',
        phone: null,
        preferredContact: 'in_app_chat',
        avatarUrl: null,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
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
      const state = { op: null, payload: null, eqFilters: [], limitN: null };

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
            const row = {
              id: crypto.randomUUID(),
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
          let rows = applyFilters(tables[tableName] || []);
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
  const geminiService = createGeminiService({
    supabaseAdmin,
    geminiClient: geminiClientOverride,
  });
  const itemsService = createItemsService({ supabaseAdmin, imageService, geminiService });
  const app = createApp({ authService, imageService, geminiService, itemsService });

  return {
    app,
    tables,
    ownerToken: signAppToken(users.get(ownerId)),
    strangerToken: signAppToken(users.get(strangerId)),
  };
}

test('Local image analyzer detects dominant dark color and computes quality score', async () => {
  const blackWalletImg = await sharp({
    create: { width: 640, height: 480, channels: 3, background: { r: 18, g: 18, b: 22 } },
  })
    .jpeg()
    .toBuffer();

  const meta = await analyzeImageLocally(blackWalletImg);
  assert.equal(meta.colorName, 'black');
  assert.ok(meta.qualityScore >= 35 && meta.qualityScore <= 98);
});

test('Sanitizer strips private secrets and contact info from AI public output', () => {
  const sanitized = sanitizePublicAnalysis(
    {
      object_type: 'Leather Wallet',
      likely_category: 'wallet',
      colors: ['black'],
      shape: 'rectangular',
      brand: 'Fossil',
      material: 'leather',
      visible_condition: 'lightly worn',
      distinguishing_features: ['Metro card 8844123 inside', 'matte finish'],
      extracted_keywords: ['wallet', '8844123', 'alex@campus.edu'],
      image_quality_score: 82,
      confidence: 0.9,
      public_summary: 'Black wallet with Metro card 8844123 and email alex@campus.edu lost near library.',
      private_analysis_notes: 'Keep private',
    },
    'Metro card 8844123 inside'
  );

  assert.ok(!sanitized.public_summary.includes('8844123'));
  assert.ok(!sanitized.public_summary.includes('alex@campus.edu'));
  assert.ok(!sanitized.distinguishing_features.some((f) => f.includes('8844123')));
  assert.ok(!sanitized.extracted_keywords.includes('alex@campus.edu'));
});

test('Gemini structured JSON client retries malformed output and persists live attributes', async () => {
  let callCount = 0;
  const mockGeminiClient = {
    models: {
      async generateContent() {
        callCount += 1;
        if (callCount === 1) {
          return { text: '{broken-json' };
        }
        return {
          text: JSON.stringify({
            object_type: 'Bifold Leather Wallet',
            likely_category: 'wallet',
            colors: ['black'],
            shape: 'rectangular',
            brand: 'Coach',
            material: 'leather',
            visible_condition: 'good with minor wear',
            distinguishing_features: ['black matte leather', 'bifold stitch trim'],
            extracted_keywords: ['wallet', 'black', 'leather', 'bifold'],
            image_quality_score: 88,
            confidence: 0.93,
            public_summary: 'Black bifold leather wallet reported near the college library.',
            private_analysis_notes: 'Owner noted small scratch on left side and Metro card #8821.',
          }),
        };
      },
    },
  };

  const { app, ownerToken, strangerToken, tables } = createAiTestHarness(mockGeminiClient);

  const img = await sharp({
    create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 20, b: 20 } },
  })
    .jpeg()
    .toBuffer();

  const createRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Black leather wallet lost near the college library study hall.')
    .field('privateOwnershipDetails', 'Small scratch on left side and Metro card #8821')
    .field('lostAt', new Date().toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '250')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', img, { filename: 'wallet.jpg', contentType: 'image/jpeg' });

  assert.equal(createRes.status, 201);
  assert.equal(callCount, 2, 'Expected retry after malformed JSON on attempt 1');
  assert.equal(createRes.body.data.item.aiProvider, 'gemini_live');
  assert.equal(createRes.body.data.item.status, 'searching_for_matches');
  assert.equal(createRes.body.data.item.aiPublicAttributes.brand, 'Coach');
  assert.equal(tables.agent_logs.length, 1);

  // Stranger cannot trigger AI re-analysis
  const itemId = createRes.body.data.item.id;
  const strangerRes = await request(app)
    .post(`/api/v1/ai/analyze/lost/${itemId}`)
    .set('Authorization', `Bearer ${strangerToken}`);
  assert.equal(strangerRes.status, 403);

  // Owner can re-run AI analysis
  const rerunRes = await request(app)
    .post(`/api/v1/ai/analyze/lost/${itemId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(rerunRes.status, 200);
  assert.equal(rerunRes.body.data.aiProvider, 'gemini_live');
  assert.equal(tables.agent_logs.length, 2);
});

test('Missing Gemini API key triggers clearly labeled local fallback without exposing private details', async () => {
  const { app, ownerToken } = createAiTestHarness(null);

  const img = await sharp({
    create: { width: 500, height: 500, channels: 3, background: { r: 15, g: 15, b: 18 } },
  })
    .png()
    .toBuffer();

  const createRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Leather Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Black leather wallet dropped near the main college library.')
    .field('privateOwnershipDetails', 'Student ID #99412 and left-edge scratch')
    .field('lostAt', new Date().toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '250')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', img, { filename: 'wallet.png', contentType: 'image/png' });

  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.item.aiProvider, 'local_fallback');
  assert.equal(createRes.body.data.item.aiPublicAttributes.is_fallback, true);
  assert.ok(createRes.body.data.item.aiPublicAttributes.colors.includes('black'));
  assert.ok(!createRes.body.data.item.aiPublicSummary.includes('99412'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createImageService } from '../src/services/image.service.js';
import { createItemsService } from '../src/services/items.service.js';
import { encryptSecret, decryptSecret } from '../src/utils/crypto.js';
import { signAppToken } from '../src/utils/jwt.js';

function createItemsTestHarness() {
  const users = new Map([
    [
      '11111111-1111-4111-8111-111111111111',
      {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'owner@campus.edu',
        fullName: 'Alex Owner',
        role: 'user',
        phone: '+1 555 111 2222',
        preferredContact: 'in_app_chat',
        avatarUrl: null,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    [
      '22222222-2222-4222-8222-222222222222',
      {
        id: '22222222-2222-4222-8222-222222222222',
        email: 'other@campus.edu',
        fullName: 'Sam Stranger',
        role: 'user',
        phone: '+1 555 333 4444',
        preferredContact: 'email',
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
          async createSignedUrl(path) {
            return {
              data: { signedUrl: `https://signed.example/${bucket}/${path}` },
              error: null,
            };
          },
        };
      },
    },
    from(tableName) {
      const state = {
        op: null,
        payload: null,
        eqFilters: [],
        inFilters: [],
        orderCol: null,
        orderAsc: true,
        limitN: null,
      };

      const applyFilters = (rows) =>
        rows.filter((row) => {
          for (const [k, v] of state.eqFilters) {
            if (row[k] !== v) return false;
          }
          for (const [k, arr] of state.inFilters) {
            if (!arr.includes(row[k])) return false;
          }
          return true;
        });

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
        delete() {
          state.op = 'delete';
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
            const row = {
              id: crypto.randomUUID(),
              created_at: now,
              updated_at: now,
              ai_public_summary: null,
              ai_public_attributes: {},
              private_ai_analysis: {},
              ...state.payload,
            };
            tables[tableName].push(row);
            return { data: row, error: null };
          }
          if (state.op === 'update') {
            const rows = applyFilters(tables[tableName]);
            if (rows.length === 0) return { data: null, error: { message: 'Not found' } };
            Object.assign(rows[0], state.payload, { updated_at: now });
            return { data: rows[0], error: null };
          }
          const rows = applyFilters(tables[tableName]);
          return { data: rows[0] || null, error: null };
        },
        then(resolve) {
          if (state.op === 'delete') {
            tables[tableName] = tables[tableName].filter((r) => !applyFilters([r]).length);
            return resolve({ data: null, error: null });
          }
          if (state.op === 'insert') {
            const row = {
              id: crypto.randomUUID(),
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...state.payload,
            };
            tables[tableName].push(row);
            return resolve({ data: row, error: null });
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
  const itemsService = createItemsService({ supabaseAdmin, imageService });
  const app = createApp({ authService, imageService, itemsService });

  const ownerToken = signAppToken(users.get('11111111-1111-4111-8111-111111111111'));
  const strangerToken = signAppToken(users.get('22222222-2222-4222-8222-222222222222'));

  return { app, ownerToken, strangerToken, imageService, tables, storedFiles };
}

test('AES-256-GCM encryption roundtrips private ownership details', () => {
  const secret = 'Small scratch on left edge, library ID #409 inside';
  const encrypted = encryptSecret(secret);
  assert.ok(encrypted && encrypted !== secret);
  assert.equal(decryptSecret(encrypted), secret);
});

test('Image service strips EXIF metadata and creates <=420px WebP thumbnail', async () => {
  const { imageService } = createItemsTestHarness();
  const sampleWithExif = await sharp({
    create: { width: 900, height: 600, channels: 3, background: { r: 20, g: 35, b: 80 } },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Make: 'SecretCamera', Model: 'GPS-Model-99' } } })
    .toBuffer();

  const beforeMeta = await sharp(sampleWithExif).metadata();
  assert.ok(beforeMeta.exif, 'Expected input image to have EXIF metadata');

  const processed = await imageService.sanitizeAndResizeImage(sampleWithExif);
  const afterMeta = await sharp(processed.cleanedBuffer).metadata();
  const thumbMeta = await sharp(processed.thumbnailBuffer).metadata();

  assert.equal(afterMeta.exif, undefined, 'EXIF metadata must be stripped');
  assert.equal(thumbMeta.format, 'webp');
  assert.ok(thumbMeta.width <= 420 && thumbMeta.height <= 420);
});

test('Lost & Found reporting validates uploads, isolates private secrets, and enforces ownership RBAC', async () => {
  const { app, ownerToken, strangerToken, storedFiles } = createItemsTestHarness();

  const validImg = await sharp({
    create: { width: 320, height: 240, channels: 3, background: { r: 15, g: 15, b: 15 } },
  })
    .jpeg()
    .toBuffer();

  // Reject disallowed file type
  const badFileRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Black leather wallet lost near campus library entrance.')
    .field('privateOwnershipDetails', 'Scratch on left corner and student ID inside')
    .field('lostAt', new Date().toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '250')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', Buffer.from('not an image'), {
      filename: 'script.txt',
      contentType: 'text/plain',
    });

  assert.equal(badFileRes.status, 400);
  assert.equal(badFileRes.body.error.code, 'INVALID_FILE_TYPE');

  // Create valid Lost Item with photo
  const createLostRes = await request(app)
    .post('/api/v1/lost-items')
    .set('Authorization', `Bearer ${ownerToken}`)
    .field('title', 'Black Leather Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Black leather bifold wallet dropped near the college library.')
    .field('privateOwnershipDetails', 'Small scratch on left side and Metro card #8821')
    .field('lostAt', new Date(Date.now() - 3600 * 1000).toISOString())
    .field('approximateLat', '37.4275')
    .field('approximateLng', '-122.1697')
    .field('uncertaintyRadiusM', '300')
    .field('locationLabel', 'College Library')
    .field('consentAccepted', 'true')
    .attach('images', validImg, { filename: 'wallet.jpg', contentType: 'image/jpeg' });

  assert.equal(createLostRes.status, 201);
  const lostId = createLostRes.body.data.item.id;
  assert.equal(createLostRes.body.data.item.images.length, 1);
  assert.equal(createLostRes.body.data.item.images[0].exifStripped, true);
  assert.equal(storedFiles.size, 2); // original + thumbnail

  // Stranger cannot access authorized full lost item endpoint
  const strangerPrivateRes = await request(app)
    .get(`/api/v1/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${strangerToken}`);
  assert.equal(strangerPrivateRes.status, 403);

  // Stranger cannot edit owner's item
  const strangerPatchRes = await request(app)
    .patch(`/api/v1/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${strangerToken}`)
    .send({ title: 'Hijacked' });
  assert.equal(strangerPatchRes.status, 403);

  // Public browse & public summary MUST NOT expose privateOwnershipDetails
  const browseRes = await request(app).get('/api/v1/items/browse?q=wallet');
  assert.equal(browseRes.status, 200);
  assert.equal(browseRes.body.data.items.length, 1);
  assert.equal(browseRes.body.data.items[0].privateOwnershipDetails, undefined);
  assert.ok(!JSON.stringify(browseRes.body.data.items[0]).includes('Metro card #8821'));

  const publicDetailRes = await request(app).get(`/api/v1/items/public/lost/${lostId}`);
  assert.equal(publicDetailRes.status, 200);
  assert.ok(!JSON.stringify(publicDetailRes.body.data.item).includes('Metro card #8821'));

  // Owner creates a Found Item too and closes their Lost Item
  const createFoundRes = await request(app)
    .post('/api/v1/found-items')
    .set('Authorization', `Bearer ${strangerToken}`)
    .field('title', 'Found Black Wallet')
    .field('category', 'wallet')
    .field('publicDescription', 'Found a black bifold wallet on a bench outside the library.')
    .field('foundAt', new Date().toISOString())
    .field('approximateLat', '37.4276')
    .field('approximateLng', '-122.1698')
    .field('locationLabel', 'Outside College Library')
    .field('possessionStatus', 'with_finder')
    .field('privacyPledgeAccepted', 'true');

  assert.equal(createFoundRes.status, 201);
  assert.equal(createFoundRes.body.data.item.possessionStatus, 'with_finder');

  const closeRes = await request(app)
    .delete(`/api/v1/lost-items/${lostId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.body.data.status, 'closed');
});

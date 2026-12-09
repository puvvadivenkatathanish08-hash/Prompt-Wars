import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { getLocalUploadsRoot } from '../config/localSqliteAdapter.js';
import { renderDemoItemSvg } from '../utils/demoIllustrations.js';

function extractRequestMeta(req) {
  return {
    ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export function createItemsController(itemsService) {
  return {
    async createLost(req, res, next) {
      try {
        const item = await itemsService.createLostItem(
          req.user,
          req.body,
          req.files || [],
          extractRequestMeta(req)
        );
        res.status(201).json({ success: true, data: { item } });
      } catch (err) {
        next(err);
      }
    },

    async listMyLost(req, res, next) {
      try {
        const items = await itemsService.listMyItems(req.user.id, 'lost');
        res.json({ success: true, data: { items } });
      } catch (err) {
        next(err);
      }
    },

    async getLostById(req, res, next) {
      try {
        const result = await itemsService.getAuthorizedItemDetail(req.user, 'lost', req.params.id);
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async updateLost(req, res, next) {
      try {
        const item = await itemsService.updateItem(
          req.user,
          'lost',
          req.params.id,
          req.body,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: { item } });
      } catch (err) {
        next(err);
      }
    },

    async closeLost(req, res, next) {
      try {
        const result = await itemsService.closeItem(
          req.user,
          'lost',
          req.params.id,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async createFound(req, res, next) {
      try {
        const item = await itemsService.createFoundItem(
          req.user,
          req.body,
          req.files || [],
          extractRequestMeta(req)
        );
        res.status(201).json({ success: true, data: { item } });
      } catch (err) {
        next(err);
      }
    },

    async listMyFound(req, res, next) {
      try {
        const items = await itemsService.listMyItems(req.user.id, 'found');
        res.json({ success: true, data: { items } });
      } catch (err) {
        next(err);
      }
    },

    async getFoundById(req, res, next) {
      try {
        const result = await itemsService.getAuthorizedItemDetail(req.user, 'found', req.params.id);
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async updateFound(req, res, next) {
      try {
        const item = await itemsService.updateItem(
          req.user,
          'found',
          req.params.id,
          req.body,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: { item } });
      } catch (err) {
        next(err);
      }
    },

    async closeFound(req, res, next) {
      try {
        const result = await itemsService.closeItem(
          req.user,
          'found',
          req.params.id,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async browse(req, res, next) {
      try {
        const result = await itemsService.getPublicBrowseItems(req.query);
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async publicDetail(req, res, next) {
      try {
        const result = await itemsService.getPublicSafeItemSummary(req.params.type, req.params.id);
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async signedImageUrl(req, res, next) {
      try {
        const variant = req.query.variant === 'original' ? 'original' : 'thumbnail';
        const result = await itemsService.getSignedImageUrl(
          req.user,
          req.params.type,
          req.params.id,
          req.params.imageId,
          variant
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    demoAsset(req, res) {
      const slug = String(req.params.slug || 'item')
        .replace(/[^a-zA-Z0-9_-]/g, ' ')
        .slice(0, 40);
      const svg = renderDemoItemSvg(slug);
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(svg);
    },

    localAsset(req, res) {
      const bucket = String(req.query.bucket || '');
      const relPath = String(req.query.path || '');
      const sig = String(req.query.sig || '');

      if (!['item-images', 'item-thumbnails'].includes(bucket) || !relPath || !sig) {
        return res.status(400).json({ success: false, error: { message: 'Invalid asset query' } });
      }

      const expectedSig = crypto
        .createHmac('sha256', env.effectiveJwtSecret)
        .update(`${bucket}/${relPath}`)
        .digest('hex')
        .slice(0, 24);

      if (sig !== expectedSig) {
        return res.status(403).json({ success: false, error: { message: 'Invalid asset signature' } });
      }

      const root = path.resolve(getLocalUploadsRoot(), bucket);
      const target = path.resolve(root, relPath);
      if (!target.startsWith(root) || !fs.existsSync(target)) {
        return res.status(404).json({ success: false, error: { message: 'Asset not found' } });
      }

      return res.sendFile(target);
    },
  };
}

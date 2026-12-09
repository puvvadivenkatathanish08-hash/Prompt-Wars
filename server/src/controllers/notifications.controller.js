import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid notification UUID');

export function createNotificationsController(notificationService) {
  return {
    async list(req, res, next) {
      try {
        const unreadOnly = req.query.unreadOnly === 'true';
        const limit = req.query.limit ? Math.min(100, Math.max(1, Number(req.query.limit))) : 40;
        const result = await notificationService.listNotifications(req.user.id, {
          unreadOnly,
          limit,
        });
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async markRead(req, res, next) {
      try {
        const id = uuidSchema.parse(req.params.id);
        const notification = await notificationService.markAsRead(req.user.id, id);
        res.json({ success: true, data: { notification } });
      } catch (err) {
        next(err);
      }
    },

    async markAllRead(req, res, next) {
      try {
        const result = await notificationService.markAllAsRead(req.user.id);
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    stream(req, res) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.user.id })}\n\n`);

      const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
      }, 25000);

      const unsubscribe = notificationService.subscribeSse(req.user.id, res);

      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
        res.end();
      });
    },
  };
}

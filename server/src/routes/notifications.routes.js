import { Router } from 'express';

export function createNotificationsRouter({ notificationsController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.get('/', notificationsController.list);
  router.get('/stream', notificationsController.stream);
  router.patch('/read-all', notificationsController.markAllRead);
  router.patch('/:id/read', notificationsController.markRead);

  return router;
}

import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { itemTypeIdParamSchema } from '../validators/item.validators.js';

export function createAgentRouter({ agentController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.get('/logs', agentController.listLogs);
  router.post(
    '/trigger/:type/:id',
    aiLimiter,
    validate(itemTypeIdParamSchema, 'params'),
    agentController.triggerWorkflow
  );

  return router;
}

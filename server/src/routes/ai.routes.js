import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { itemTypeIdParamSchema } from '../validators/item.validators.js';

export function createAiRouter({ aiController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.post(
    '/analyze/:type/:id',
    aiLimiter,
    validate(itemTypeIdParamSchema, 'params'),
    aiController.analyzeItem
  );

  return router;
}

import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { itemTypeIdParamSchema } from '../validators/item.validators.js';
import {
  listMatchesQuerySchema,
  matchIdParamSchema,
  runMatchQuerySchema,
} from '../validators/match.validators.js';

export function createMatchesRouter({ matchesController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.post(
    '/run/:type/:id',
    aiLimiter,
    validate(itemTypeIdParamSchema, 'params'),
    validate(runMatchQuerySchema, 'query'),
    matchesController.runMatching
  );

  router.get('/', validate(listMatchesQuerySchema, 'query'), matchesController.listMatches);
  router.get('/:id', validate(matchIdParamSchema, 'params'), matchesController.getMatchById);
  router.post(
    '/:id/dismiss',
    validate(matchIdParamSchema, 'params'),
    matchesController.dismissMatch
  );

  return router;
}

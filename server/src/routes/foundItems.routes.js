import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { reportLimiter } from '../middleware/rateLimiter.js';
import { uploadItemImages } from '../middleware/upload.js';
import {
  createFoundItemSchema,
  idParamSchema,
  updateFoundItemSchema,
} from '../validators/item.validators.js';

export function createFoundItemsRouter({ itemsController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.post(
    '/',
    reportLimiter,
    uploadItemImages,
    validate(createFoundItemSchema),
    itemsController.createFound
  );
  router.get('/mine', itemsController.listMyFound);
  router.get('/:id', validate(idParamSchema, 'params'), itemsController.getFoundById);
  router.patch(
    '/:id',
    validate(idParamSchema, 'params'),
    validate(updateFoundItemSchema),
    itemsController.updateFound
  );
  router.delete('/:id', validate(idParamSchema, 'params'), itemsController.closeFound);

  return router;
}

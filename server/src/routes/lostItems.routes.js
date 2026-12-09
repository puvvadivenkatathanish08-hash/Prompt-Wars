import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { reportLimiter } from '../middleware/rateLimiter.js';
import { uploadItemImages } from '../middleware/upload.js';
import {
  createLostItemSchema,
  idParamSchema,
  updateLostItemSchema,
} from '../validators/item.validators.js';

export function createLostItemsRouter({ itemsController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.post(
    '/',
    reportLimiter,
    uploadItemImages,
    validate(createLostItemSchema),
    itemsController.createLost
  );
  router.get('/mine', itemsController.listMyLost);
  router.get('/:id', validate(idParamSchema, 'params'), itemsController.getLostById);
  router.patch(
    '/:id',
    validate(idParamSchema, 'params'),
    validate(updateLostItemSchema),
    itemsController.updateLost
  );
  router.delete('/:id', validate(idParamSchema, 'params'), itemsController.closeLost);

  return router;
}

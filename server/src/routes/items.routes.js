import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import {
  browseItemsQuerySchema,
  itemImageParamSchema,
  itemTypeIdParamSchema,
} from '../validators/item.validators.js';

export function createItemsRouter({ itemsController, optionalAuth }) {
  const router = Router();

  router.get('/demo-asset/:slug', itemsController.demoAsset);
  router.get('/local-asset', itemsController.localAsset);

  router.get(
    '/browse',
    optionalAuth,
    validate(browseItemsQuerySchema, 'query'),
    itemsController.browse
  );
  router.get(
    '/public/:type/:id',
    optionalAuth,
    validate(itemTypeIdParamSchema, 'params'),
    itemsController.publicDetail
  );
  router.get(
    '/:type/:id/images/:imageId/url',
    optionalAuth,
    validate(itemImageParamSchema, 'params'),
    itemsController.signedImageUrl
  );

  return router;
}

import { Router } from 'express';
import { requireAdmin } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { itemTypeIdParamSchema } from '../validators/item.validators.js';
import { recoveryMatchParamSchema } from '../validators/recovery.validators.js';
import {
  moderateReportSchema,
  resolveDisputeSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '../validators/admin.validators.js';

export function createAdminRouter({ adminController, authenticate }) {
  const router = Router();

  router.use(authenticate, requireAdmin);

  router.get('/overview', adminController.overview);
  router.get('/users', adminController.listUsers);
  router.patch(
    '/users/:id/status',
    validate(userIdParamSchema, 'params'),
    validate(updateUserStatusSchema),
    adminController.updateUserStatus
  );
  router.get('/reports', adminController.listReports);
  router.patch(
    '/reports/:type/:id/moderate',
    validate(itemTypeIdParamSchema, 'params'),
    validate(moderateReportSchema),
    adminController.moderateReport
  );
  router.get('/disputes', adminController.listDisputes);
  router.post(
    '/disputes/:matchId/resolve',
    validate(recoveryMatchParamSchema, 'params'),
    validate(resolveDisputeSchema),
    adminController.resolveDispute
  );
  router.get('/logs', adminController.systemLogs);

  return router;
}

export function createDashboardRouter({ adminController, authenticate }) {
  const router = Router();

  router.use(authenticate);
  router.get('/summary', adminController.dashboardSummary);

  return router;
}

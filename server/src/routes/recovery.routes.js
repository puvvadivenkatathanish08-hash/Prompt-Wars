import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import {
  confirmHandoverSchema,
  finderApproveSchema,
  recoveryMatchParamSchema,
  sendRecoveryMessageSchema,
} from '../validators/recovery.validators.js';

export function createRecoveryRouter({ recoveryController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.get('/', recoveryController.list);
  router.get(
    '/:matchId',
    validate(recoveryMatchParamSchema, 'params'),
    recoveryController.getByMatchId
  );
  router.post(
    '/:matchId/finder-approve',
    validate(recoveryMatchParamSchema, 'params'),
    validate(finderApproveSchema),
    recoveryController.finderApprove
  );
  router.post(
    '/:matchId/confirm-handover',
    validate(recoveryMatchParamSchema, 'params'),
    validate(confirmHandoverSchema),
    recoveryController.confirmHandover
  );
  router.post(
    '/:matchId/close',
    validate(recoveryMatchParamSchema, 'params'),
    recoveryController.closeCase
  );
  router.get(
    '/:matchId/messages',
    validate(recoveryMatchParamSchema, 'params'),
    recoveryController.listMessages
  );
  router.post(
    '/:matchId/messages',
    validate(recoveryMatchParamSchema, 'params'),
    validate(sendRecoveryMessageSchema),
    recoveryController.sendMessage
  );

  return router;
}

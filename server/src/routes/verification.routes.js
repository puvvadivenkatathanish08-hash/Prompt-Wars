import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { claimLimiter } from '../middleware/rateLimiter.js';
import {
  submitVerificationSchema,
  verificationMatchParamSchema,
} from '../validators/verification.validators.js';

export function createVerificationRouter({ verificationController, authenticate }) {
  const router = Router();

  router.use(authenticate);

  router.post(
    '/:matchId/generate',
    validate(verificationMatchParamSchema, 'params'),
    verificationController.generate
  );
  router.get(
    '/:matchId/questions',
    validate(verificationMatchParamSchema, 'params'),
    verificationController.getQuestions
  );
  router.post(
    '/:matchId/submit',
    claimLimiter,
    validate(verificationMatchParamSchema, 'params'),
    validate(submitVerificationSchema),
    verificationController.submit
  );
  router.get(
    '/:matchId/status',
    validate(verificationMatchParamSchema, 'params'),
    verificationController.status
  );

  return router;
}

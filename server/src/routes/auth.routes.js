import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { requireAdmin } from '../middleware/rbac.js';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/auth.validators.js';

export function createAuthRouter({ authController, authenticate, optionalAuth }) {
  const router = Router();

  router.post('/register', authLimiter, validate(registerSchema), authController.register);
  router.post('/login', authLimiter, validate(loginSchema), authController.login);
  router.post('/logout', optionalAuth, authController.logout);
  router.post(
    '/forgot-password',
    authLimiter,
    validate(forgotPasswordSchema),
    authController.forgotPassword
  );
  router.post(
    '/reset-password',
    authLimiter,
    validate(resetPasswordSchema),
    authController.resetPassword
  );

  router.get('/me', authenticate, authController.me);
  router.patch('/profile', authenticate, validate(updateProfileSchema), authController.updateProfile);
  router.post(
    '/change-password',
    authenticate,
    validate(changePasswordSchema),
    authController.changePassword
  );
  router.get('/admin-check', authenticate, requireAdmin, authController.adminCheck);

  return router;
}

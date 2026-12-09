import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createLostItemsRouter } from './lostItems.routes.js';
import { createFoundItemsRouter } from './foundItems.routes.js';
import { createItemsRouter } from './items.routes.js';
import { createAiRouter } from './ai.routes.js';
import { createMatchesRouter } from './matches.routes.js';
import { createAgentRouter } from './agent.routes.js';
import { createNotificationsRouter } from './notifications.routes.js';
import { createVerificationRouter } from './verification.routes.js';
import { createRecoveryRouter } from './recovery.routes.js';
import { createAdminRouter, createDashboardRouter } from './admin.routes.js';

export function createApiRouter({
  authController,
  itemsController,
  aiController,
  matchesController,
  agentController,
  notificationsController,
  verificationController,
  recoveryController,
  adminController,
  authenticate,
  optionalAuth,
  healthProbe,
}) {
  const router = Router();

  router.use('/health', createHealthRouter({ healthProbe }));
  router.use('/auth', createAuthRouter({ authController, authenticate, optionalAuth }));
  router.use('/lost-items', createLostItemsRouter({ itemsController, authenticate }));
  router.use('/found-items', createFoundItemsRouter({ itemsController, authenticate }));
  router.use('/items', createItemsRouter({ itemsController, optionalAuth }));
  router.use('/ai', createAiRouter({ aiController, authenticate }));
  router.use('/matches', createMatchesRouter({ matchesController, authenticate }));
  router.use('/agent', createAgentRouter({ agentController, authenticate }));
  router.use('/notifications', createNotificationsRouter({ notificationsController, authenticate }));
  router.use('/verification', createVerificationRouter({ verificationController, authenticate }));
  router.use('/recovery', createRecoveryRouter({ recoveryController, authenticate }));
  router.use('/dashboard', createDashboardRouter({ adminController, authenticate }));
  router.use('/admin', createAdminRouter({ adminController, authenticate }));

  return router;
}

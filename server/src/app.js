import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuditService } from './services/audit.service.js';
import { createAuthService } from './services/auth.service.js';
import { createImageService } from './services/image.service.js';
import { createGeminiService } from './services/gemini.service.js';
import { createMatchingService } from './services/matching.service.js';
import { createQueueService } from './services/queue.service.js';
import { createNotificationService } from './services/notification.service.js';
import { createAgentService } from './services/agent.service.js';
import { createVerificationService } from './services/verification.service.js';
import { createRecoveryService } from './services/recovery.service.js';
import { createAdminService } from './services/admin.service.js';
import { createItemsService } from './services/items.service.js';
import { createAuthController } from './controllers/auth.controller.js';
import { createItemsController } from './controllers/items.controller.js';
import { createAiController } from './controllers/ai.controller.js';
import { createMatchesController } from './controllers/matches.controller.js';
import { createAgentController } from './controllers/agent.controller.js';
import { createNotificationsController } from './controllers/notifications.controller.js';
import { createVerificationController } from './controllers/verification.controller.js';
import { createRecoveryController } from './controllers/recovery.controller.js';
import { createAdminController } from './controllers/admin.controller.js';
import { createApiRouter } from './routes/index.js';

export function createApp(overrides = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.CLIENT_URL.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.use('/api/v1', apiLimiter);

  const auditService = overrides.auditService ?? createAuditService();
  const authService = overrides.authService ?? createAuthService({ auditService });
  const imageService = overrides.imageService ?? createImageService();
  const geminiService = overrides.geminiService ?? createGeminiService();
  const matchingService =
    overrides.matchingService ?? createMatchingService({ imageService });
  const queueService = overrides.queueService ?? createQueueService();
  const notificationService =
    overrides.notificationService ?? createNotificationService();
  const agentService =
    overrides.agentService ??
    createAgentService({
      geminiService,
      matchingService,
      notificationService,
      queueService,
    });
  const verificationService =
    overrides.verificationService ??
    createVerificationService({ notificationService, agentService });
  const recoveryService =
    overrides.recoveryService ??
    createRecoveryService({ notificationService, agentService });
  const adminService =
    overrides.adminService ??
    createAdminService({ auditService, notificationService });
  const itemsService =
    overrides.itemsService ??
    createItemsService({ imageService, auditService, geminiService, agentService });

  const authController = createAuthController(authService);
  const itemsController = createItemsController(itemsService);
  const aiController = createAiController(geminiService);
  const matchesController = createMatchesController(matchingService);
  const agentController = createAgentController(agentService);
  const notificationsController = createNotificationsController(notificationService);
  const verificationController = createVerificationController(verificationService);
  const recoveryController = createRecoveryController(recoveryService);
  const adminController = createAdminController(adminService);
  const { authenticate, optionalAuth } = createAuthMiddleware(authService);

  app.use(
    '/api/v1',
    createApiRouter({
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
      healthProbe: overrides.healthProbe,
    })
  );

  app.get('/', (_req, res) => {
    res.json({
      service: 'FindMate AI Backend',
      status: 'running',
      health: '/api/v1/health',
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

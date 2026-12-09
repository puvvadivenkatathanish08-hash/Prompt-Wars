import { AppError } from '../utils/logger.js';
import { verifyAppToken, verifySupabaseJwt } from '../utils/jwt.js';

export function createAuthMiddleware(authService) {
  async function resolveUserFromToken(token) {
    let userId = null;
    let authMethod = 'app_jwt';

    try {
      const payload = verifyAppToken(token);
      if (payload.purpose && payload.purpose !== 'access') {
        throw new AppError('Invalid token purpose', 401, 'INVALID_TOKEN');
      }
      userId = payload.sub;
    } catch {
      authMethod = 'supabase_jwt';
      try {
        const sbPayload = verifySupabaseJwt(token);
        if (sbPayload?.sub) {
          userId = sbPayload.sub;
        }
      } catch {
        // Fallback to Supabase Auth user introspection if configured
      }

      if (!userId && typeof authService.resolveSupabaseUserId === 'function') {
        userId = await authService.resolveSupabaseUserId(token);
      }
    }

    if (!userId) {
      throw new AppError('Invalid or expired authentication token', 401, 'UNAUTHORIZED');
    }

    const user = await authService.getUserProfileById(userId);
    if (!user) {
      throw new AppError('User account not found', 401, 'UNAUTHORIZED');
    }

    if (!user.isActive) {
      throw new AppError('Account is suspended or inactive', 403, 'ACCOUNT_INACTIVE');
    }

    return { user, authMethod };
  }

  async function authenticate(req, _res, next) {
    try {
      const header = req.headers.authorization;
      let token =
        header && header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';

      // Support EventSource SSE query token solely for the stream endpoint
      if (!token && req.path === '/stream' && typeof req.query.token === 'string') {
        token = req.query.token.trim();
      }

      if (!token) {
        throw new AppError('Authentication token required', 401, 'UNAUTHORIZED');
      }

      const { user, authMethod } = await resolveUserFromToken(token);
      req.user = user;
      req.authMethod = authMethod;
      next();
    } catch (err) {
      next(err);
    }
  }

  async function optionalAuth(req, _res, next) {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        req.user = null;
        return next();
      }
      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        req.user = null;
        return next();
      }
      const { user, authMethod } = await resolveUserFromToken(token);
      req.user = user;
      req.authMethod = authMethod;
      return next();
    } catch {
      req.user = null;
      return next();
    }
  }

  return { authenticate, optionalAuth };
}

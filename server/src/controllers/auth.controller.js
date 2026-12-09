function extractRequestMeta(req) {
  return {
    ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export function createAuthController(authService) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register(req.body, extractRequestMeta(req));
        res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login(req.body, extractRequestMeta(req));
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async logout(req, res, next) {
      try {
        const result = await authService.logout(req.user, extractRequestMeta(req));
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async me(req, res) {
      res.json({
        success: true,
        data: {
          user: req.user,
          authMethod: req.authMethod,
        },
      });
    },

    async updateProfile(req, res, next) {
      try {
        const user = await authService.updateProfile(
          req.user.id,
          req.body,
          extractRequestMeta(req)
        );
        res.json({
          success: true,
          data: { user },
        });
      } catch (err) {
        next(err);
      }
    },

    async changePassword(req, res, next) {
      try {
        const result = await authService.changePassword(
          req.user,
          req.body,
          extractRequestMeta(req)
        );
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async forgotPassword(req, res, next) {
      try {
        const result = await authService.forgotPassword(req.body, extractRequestMeta(req));
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const result = await authService.resetPassword(req.body, extractRequestMeta(req));
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async adminCheck(req, res) {
      res.json({
        success: true,
        data: {
          authorized: true,
          role: req.user.role,
          userId: req.user.id,
        },
      });
    },
  };
}

function extractRequestMeta(req) {
  return {
    ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
    userAgent: req.headers['user-agent'] || null,
  };
}

export function createAdminController(adminService) {
  return {
    async dashboardSummary(req, res, next) {
      try {
        const summary = await adminService.getUserDashboardSummary(req.user);
        res.json({ success: true, data: summary });
      } catch (err) {
        next(err);
      }
    },

    async overview(_req, res, next) {
      try {
        const overview = await adminService.getPlatformOverview();
        res.json({ success: true, data: overview });
      } catch (err) {
        next(err);
      }
    },

    async listUsers(req, res, next) {
      try {
        const users = await adminService.listUsers(String(req.query.q || ''));
        res.json({ success: true, data: { users } });
      } catch (err) {
        next(err);
      }
    },

    async updateUserStatus(req, res, next) {
      try {
        const user = await adminService.updateUserStatus(
          req.user,
          req.params.id,
          req.body,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: { user } });
      } catch (err) {
        next(err);
      }
    },

    async listReports(req, res, next) {
      try {
        const reports = await adminService.listReportsForModeration(
          String(req.query.moderationStatus || 'all')
        );
        res.json({ success: true, data: { reports } });
      } catch (err) {
        next(err);
      }
    },

    async moderateReport(req, res, next) {
      try {
        const report = await adminService.moderateReport(
          req.user,
          req.params.type,
          req.params.id,
          req.body,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: { report } });
      } catch (err) {
        next(err);
      }
    },

    async listDisputes(_req, res, next) {
      try {
        const disputes = await adminService.listDisputes();
        res.json({ success: true, data: { disputes } });
      } catch (err) {
        next(err);
      }
    },

    async resolveDispute(req, res, next) {
      try {
        const resolution = await adminService.resolveDispute(
          req.user,
          req.params.matchId,
          req.body,
          extractRequestMeta(req)
        );
        res.json({ success: true, data: resolution });
      } catch (err) {
        next(err);
      }
    },

    async systemLogs(_req, res, next) {
      try {
        const logs = await adminService.getSystemLogs();
        res.json({ success: true, data: logs });
      } catch (err) {
        next(err);
      }
    },
  };
}

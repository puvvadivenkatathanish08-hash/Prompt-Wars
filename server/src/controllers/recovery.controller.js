export function createRecoveryController(recoveryService) {
  return {
    async list(req, res, next) {
      try {
        const cases = await recoveryService.listRecoveryCases(req.user);
        res.json({ success: true, data: { cases } });
      } catch (err) {
        next(err);
      }
    },

    async getByMatchId(req, res, next) {
      try {
        const recoveryCase = await recoveryService.getRecoveryCaseDetail(
          req.user,
          req.params.matchId
        );
        res.json({ success: true, data: { recoveryCase } });
      } catch (err) {
        next(err);
      }
    },

    async finderApprove(req, res, next) {
      try {
        const recoveryCase = await recoveryService.finderApproveHandover(
          req.user,
          req.params.matchId,
          req.body
        );
        res.json({ success: true, data: { recoveryCase } });
      } catch (err) {
        next(err);
      }
    },

    async confirmHandover(req, res, next) {
      try {
        const recoveryCase = await recoveryService.confirmHandover(
          req.user,
          req.params.matchId,
          req.body
        );
        res.json({ success: true, data: { recoveryCase } });
      } catch (err) {
        next(err);
      }
    },

    async closeCase(req, res, next) {
      try {
        const recoveryCase = await recoveryService.closeRecoveryCase(
          req.user,
          req.params.matchId
        );
        res.json({ success: true, data: { recoveryCase } });
      } catch (err) {
        next(err);
      }
    },

    async listMessages(req, res, next) {
      try {
        const messages = await recoveryService.listMessages(req.user, req.params.matchId);
        res.json({ success: true, data: { messages } });
      } catch (err) {
        next(err);
      }
    },

    async sendMessage(req, res, next) {
      try {
        const message = await recoveryService.sendMessage(
          req.user,
          req.params.matchId,
          req.body
        );
        res.status(201).json({ success: true, data: { message } });
      } catch (err) {
        next(err);
      }
    },
  };
}

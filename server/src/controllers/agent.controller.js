export function createAgentController(agentService) {
  return {
    async listLogs(req, res, next) {
      try {
        const { itemType, itemId, matchId, limit } = req.query;
        const logs = await agentService.listAgentLogs(req.user, {
          itemType,
          itemId,
          matchId,
          limit: limit ? Number(limit) : 50,
        });
        res.json({
          success: true,
          data: { logs },
        });
      } catch (err) {
        next(err);
      }
    },

    async triggerWorkflow(req, res, next) {
      try {
        const { type, id } = req.params;
        const result = await agentService.triggerForUser(req.user, type, id);
        res.json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

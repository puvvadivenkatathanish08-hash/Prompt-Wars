export function createMatchesController(matchingService) {
  return {
    async runMatching(req, res, next) {
      try {
        const { type, id } = req.params;
        const { maxRadiusKm, minScore } = req.query;
        const result = await matchingService.runMatchingForItem({
          itemType: type,
          itemId: id,
          actorUser: req.user,
          maxRadiusKm,
          minScore,
        });

        res.json({
          success: true,
          data: {
            evaluatedCount: result.evaluatedCount,
            matchesCount: result.matches.length,
            matches: result.matches,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async listMatches(req, res, next) {
      try {
        const matches = await matchingService.listMatchesForUser(req.user, req.query);
        res.json({
          success: true,
          data: { matches },
        });
      } catch (err) {
        next(err);
      }
    },

    async getMatchById(req, res, next) {
      try {
        const match = await matchingService.getMatchById(req.user, req.params.id);
        res.json({
          success: true,
          data: { match },
        });
      } catch (err) {
        next(err);
      }
    },

    async dismissMatch(req, res, next) {
      try {
        const match = await matchingService.dismissMatch(req.user, req.params.id);
        res.json({
          success: true,
          data: { match },
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

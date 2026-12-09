export function createAiController(geminiService) {
  return {
    async analyzeItem(req, res, next) {
      try {
        const { type, id } = req.params;
        const result = await geminiService.analyzeAndPersistItem({
          itemType: type,
          itemId: id,
          actorUser: req.user,
        });

        res.json({
          success: true,
          data: {
            itemId: id,
            itemType: type,
            status: result.updatedRow.status,
            aiPublicSummary: result.publicSummary,
            aiPublicAttributes: result.publicAttributes,
            privateAiAnalysis: result.privateRecord,
            aiAnalyzedAt: result.updatedRow.ai_analyzed_at,
            aiProvider: result.providerMode,
            isFallback: result.isFallback,
            fallbackReason: result.fallbackReason,
            agentLog: result.agentLog,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

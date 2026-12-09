export function createVerificationController(verificationService) {
  return {
    async generate(req, res, next) {
      try {
        const result = await verificationService.generateQuestions(
          req.user,
          req.params.matchId
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async getQuestions(req, res, next) {
      try {
        const questions = await verificationService.getQuestionsForClaimant(
          req.user,
          req.params.matchId
        );
        res.json({ success: true, data: { questions } });
      } catch (err) {
        next(err);
      }
    },

    async submit(req, res, next) {
      try {
        const result = await verificationService.submitAnswers(
          req.user,
          req.params.matchId,
          req.body
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async status(req, res, next) {
      try {
        const result = await verificationService.getVerificationStatus(
          req.user,
          req.params.matchId
        );
        res.json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

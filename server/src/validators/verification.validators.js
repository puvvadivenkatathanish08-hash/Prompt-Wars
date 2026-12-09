import { z } from 'zod';

export const verificationMatchParamSchema = z.object({
  matchId: z.string().uuid('Invalid match UUID'),
});

export const submitVerificationSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid('Invalid question UUID'),
        answer: z.string().trim().min(1, 'Please answer every verification question').max(1000),
      })
    )
    .min(1, 'At least one answer is required'),
  responseDurationSeconds: z.coerce.number().int().min(0).max(86400).optional().default(30),
});

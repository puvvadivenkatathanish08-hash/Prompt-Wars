import { z } from 'zod';

export const matchIdParamSchema = z.object({
  id: z.string().uuid('Invalid match UUID'),
});

export const runMatchQuerySchema = z.object({
  maxRadiusKm: z.coerce.number().min(0.5).max(200).optional(),
  minScore: z.coerce.number().min(0).max(100).default(50),
});

export const listMatchesQuerySchema = z.object({
  classification: z.enum(['all', 'very_high', 'high', 'possible', 'low']).default('all'),
  status: z
    .enum(['all', 'pending', 'verification_sent', 'verified', 'rejected', 'disputed', 'overridden', 'closed'])
    .default('all'),
});

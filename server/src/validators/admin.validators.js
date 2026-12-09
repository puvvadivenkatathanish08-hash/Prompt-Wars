import { z } from 'zod';

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user UUID'),
});

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean().optional(),
    role: z.enum(['user', 'admin']).optional(),
    reason: z.string().trim().min(3, 'Reason is required for audit log').max(500),
  })
  .refine((d) => d.isActive !== undefined || d.role !== undefined, {
    message: 'Specify isActive or role to update',
  });

export const moderateReportSchema = z.object({
  moderationStatus: z.enum(['active', 'flagged', 'rejected', 'archived']),
  reason: z.string().trim().min(3, 'Moderation reason is required').max(500),
});

export const resolveDisputeSchema = z.object({
  decision: z.enum(['approve_claim', 'reject_match', 'unlock_verification']),
  reason: z.string().trim().min(3, 'Resolution reason is required').max(500),
});

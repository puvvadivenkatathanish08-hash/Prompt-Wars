import { z } from 'zod';

export const recoveryMatchParamSchema = z.object({
  matchId: z.string().uuid('Invalid match UUID'),
});

export const finderApproveSchema = z.object({
  handoverLocation: z
    .string()
    .trim()
    .min(3, 'Please specify a safe public handover location')
    .max(200),
  handoverScheduledAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Valid handover date/time is required'),
  handoverNotes: z.string().trim().max(500).optional().default(''),
});

export const confirmHandoverSchema = z.object({
  pickupCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Pickup code must be a 6-digit number')
    .optional(),
});

export const sendRecoveryMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(1000, 'Message must be 1000 characters or fewer'),
});

import { z } from 'zod';

export const ITEM_CATEGORIES = [
  'wallet',
  'phone',
  'keys',
  'bag',
  'id_card',
  'earphones',
  'water_bottle',
  'book',
  'laptop',
  'umbrella',
  'watch',
  'glasses',
  'other',
];

export const WORKFLOW_STATUSES = [
  'report_submitted',
  'searching_for_matches',
  'potential_match_found',
  'verification_pending',
  'verification_passed',
  'handover_scheduled',
  'successfully_recovered',
  'closed',
];

const booleanFromForm = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const isoDateTimeString = z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
  message: 'Must be a valid ISO date/time',
});

export const createLostItemSchema = z.object({
  title: z.string().trim().min(2, 'Item name must be at least 2 characters').max(150),
  category: z.enum(ITEM_CATEGORIES),
  publicDescription: z
    .string()
    .trim()
    .min(10, 'Please provide a public description of at least 10 characters')
    .max(2000),
  identifiableCharacteristics: z.string().trim().max(1000).optional().default(''),
  privateOwnershipDetails: z
    .string()
    .trim()
    .min(5, 'Private ownership details must be at least 5 characters for verification')
    .max(2000),
  lostAt: isoDateTimeString,
  approximateLat: z.coerce.number().min(-90).max(90),
  approximateLng: z.coerce.number().min(-180).max(180),
  uncertaintyRadiusM: z.coerce.number().int().min(50).max(50000).default(250),
  locationLabel: z.string().trim().min(2, 'Location area label is required').max(160),
  contactPreference: z.enum(['in_app_chat', 'email', 'phone']).default('in_app_chat'),
  consentAccepted: booleanFromForm.refine((val) => val === true, {
    message: 'You must accept the image and privacy consent notice',
  }),
});

export const updateLostItemSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    category: z.enum(ITEM_CATEGORIES).optional(),
    publicDescription: z.string().trim().min(10).max(2000).optional(),
    identifiableCharacteristics: z.string().trim().max(1000).optional(),
    privateOwnershipDetails: z.string().trim().min(5).max(2000).optional(),
    lostAt: isoDateTimeString.optional(),
    approximateLat: z.coerce.number().min(-90).max(90).optional(),
    approximateLng: z.coerce.number().min(-180).max(180).optional(),
    uncertaintyRadiusM: z.coerce.number().int().min(50).max(50000).optional(),
    locationLabel: z.string().trim().min(2).max(160).optional(),
    contactPreference: z.enum(['in_app_chat', 'email', 'phone']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const createFoundItemSchema = z.object({
  title: z.string().trim().min(2, 'Item name must be at least 2 characters').max(150),
  category: z.enum(ITEM_CATEGORIES),
  publicDescription: z
    .string()
    .trim()
    .min(10, 'Please describe the found item (at least 10 characters)')
    .max(2000),
  distinctiveCharacteristics: z.string().trim().max(1000).optional().default(''),
  privateOwnershipDetails: z.string().trim().max(2000).optional().default(''),
  foundAt: isoDateTimeString,
  approximateLat: z.coerce.number().min(-90).max(90),
  approximateLng: z.coerce.number().min(-180).max(180),
  locationLabel: z.string().trim().min(2, 'Found location label is required').max(160),
  possessionStatus: z.enum(['with_finder', 'submitted_to_desk', 'other']).default('with_finder'),
  possessionNotes: z.string().trim().max(500).optional().default(''),
  contactPreference: z.enum(['in_app_chat', 'email', 'phone']).default('in_app_chat'),
  privacyPledgeAccepted: booleanFromForm.refine((val) => val === true, {
    message: 'You must agree not to publicly expose sensitive contents or personal info',
  }),
});

export const updateFoundItemSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    category: z.enum(ITEM_CATEGORIES).optional(),
    publicDescription: z.string().trim().min(10).max(2000).optional(),
    distinctiveCharacteristics: z.string().trim().max(1000).optional(),
    privateOwnershipDetails: z.string().trim().max(2000).optional(),
    foundAt: isoDateTimeString.optional(),
    approximateLat: z.coerce.number().min(-90).max(90).optional(),
    approximateLng: z.coerce.number().min(-180).max(180).optional(),
    locationLabel: z.string().trim().min(2).max(160).optional(),
    possessionStatus: z.enum(['with_finder', 'submitted_to_desk', 'other']).optional(),
    possessionNotes: z.string().trim().max(500).optional(),
    contactPreference: z.enum(['in_app_chat', 'email', 'phone']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const browseItemsQuerySchema = z.object({
  type: z.enum(['all', 'lost', 'found']).default('all'),
  category: z.enum(['all', ...ITEM_CATEGORIES]).default('all'),
  status: z.enum(['all', ...WORKFLOW_STATUSES]).default('all'),
  dataset: z.enum(['all', 'real', 'demo']).default('all'),
  q: z.string().trim().max(120).optional().default(''),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.1).max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid item UUID'),
});

export const itemTypeIdParamSchema = z.object({
  type: z.enum(['lost', 'found']),
  id: z.string().uuid('Invalid item UUID'),
});

export const itemImageParamSchema = z.object({
  type: z.enum(['lost', 'found']),
  id: z.string().uuid('Invalid item UUID'),
  imageId: z.string().uuid('Invalid image UUID'),
});


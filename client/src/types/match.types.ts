import type { ItemCategory, ItemType, WorkflowStatus } from './item.types';

export type MatchClassification = 'very_high' | 'high' | 'possible' | 'low';
export type MatchStatus =
  | 'pending'
  | 'verification_sent'
  | 'verified'
  | 'rejected'
  | 'disputed'
  | 'overridden'
  | 'closed';

export interface MatchItemSummary {
  id: string;
  userId: string;
  itemType: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  aiPublicSummary: string | null;
  locationLabel: string;
  eventAt: string;
  status: WorkflowStatus;
  isDemo: boolean;
  primaryThumbnailUrl: string | null;
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  confidenceScore: number;
  imageSimilarity: number;
  descriptionSimilarity: number;
  attributeSimilarity: number;
  locationScore: number;
  timeScore: number;
  distanceMeters: number | null;
  classification: MatchClassification;
  matchingCharacteristics: string[];
  differencesAndUncertainty: string[];
  aiExplanation: string;
  investigativeDisclaimer: string;
  status: MatchStatus;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  lostItem: MatchItemSummary | null;
  foundItem: MatchItemSummary | null;
}

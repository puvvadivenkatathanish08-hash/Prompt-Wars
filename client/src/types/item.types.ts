import type { ContactPreference } from './auth.types';

export type ItemType = 'lost' | 'found';

export type ItemCategory =
  | 'wallet'
  | 'phone'
  | 'keys'
  | 'bag'
  | 'id_card'
  | 'earphones'
  | 'water_bottle'
  | 'book'
  | 'laptop'
  | 'umbrella'
  | 'watch'
  | 'glasses'
  | 'other';

export type WorkflowStatus =
  | 'report_submitted'
  | 'searching_for_matches'
  | 'potential_match_found'
  | 'verification_pending'
  | 'verification_passed'
  | 'handover_scheduled'
  | 'successfully_recovered'
  | 'closed';

export type PossessionStatus = 'with_finder' | 'submitted_to_desk' | 'other';

export interface ItemImageDto {
  id: string;
  originalFilename?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  displayOrder: number;
  isPrimary: boolean;
  exifStripped: boolean;
  isDemo: boolean;
  thumbnailUrl: string | null;
  url?: string | null;
}

export interface AiPublicAttributes {
  object_type?: string;
  likely_category?: ItemCategory;
  colors?: string[];
  shape?: string;
  brand?: string | null;
  material?: string;
  visible_condition?: string;
  distinguishing_features?: string[];
  extracted_keywords?: string[];
  image_quality_score?: number;
  confidence?: number;
  provider_mode?: 'gemini_live' | 'local_fallback';
  is_fallback?: boolean;
}

export interface PrivateAiAnalysis {
  private_analysis_notes?: string;
  provider_mode?: 'gemini_live' | 'local_fallback';
  is_fallback?: boolean;
  fallback_reason?: string | null;
  analyzed_image_count?: number;
}

export interface PublicItemSummary {
  id: string;
  itemType: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  aiPublicSummary: string | null;
  aiPublicAttributes: AiPublicAttributes;
  identifiableCharacteristics: string | null;
  approximateLat: number;
  approximateLng: number;
  uncertaintyRadiusM: number;
  locationLabel: string;
  eventAt: string;
  possessionStatus: PossessionStatus | null;
  status: WorkflowStatus;
  moderationStatus: string;
  isDemo: boolean;
  primaryThumbnailUrl: string | null;
  images?: ItemImageDto[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthorizedItem extends PublicItemSummary {
  userId: string;
  contactPreference: ContactPreference;
  possessionNotes: string | null;
  aiAnalyzedAt: string | null;
  aiProvider: string | null;
  images: ItemImageDto[];
  privateOwnershipDetails?: string | null;
  privateAiAnalysis?: PrivateAiAnalysis;
}

export interface BrowseItemsResponse {
  items: PublicItemSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

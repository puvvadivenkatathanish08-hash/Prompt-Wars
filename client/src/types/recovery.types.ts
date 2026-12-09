import type { ContactPreference } from './auth.types';
import type { WorkflowStatus } from './item.types';

export interface RecoveryParty {
  id: string;
  fullName: string;
  preferredContact: ContactPreference;
  email: string | null;
  phone: string | null;
}

export interface RecoveryCase {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  status: WorkflowStatus;
  finderApproved: boolean;
  finderApprovedAt: string | null;
  contactRevealed: boolean;
  handoverLocation: string | null;
  handoverScheduledAt: string | null;
  handoverNotes: string | null;
  ownerConfirmedHandover: boolean;
  finderConfirmedHandover: boolean;
  recoveredAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  pickupCode: string | null;
  qrToken: string | null;
  viewerRole: 'owner' | 'finder' | 'admin';
  lostItem: { id: string; title: string; location_label: string; status: WorkflowStatus } | null;
  foundItem: { id: string; title: string; location_label: string; status: WorkflowStatus } | null;
  owner: RecoveryParty | null;
  finder: RecoveryParty | null;
}

export interface RecoveryChatMessage {
  id: string;
  senderId: string;
  isSelf: boolean;
  content: string;
  containsMaskedContact: boolean;
  createdAt: string;
}

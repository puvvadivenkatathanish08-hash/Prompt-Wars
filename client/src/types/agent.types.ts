import type { ItemType } from './item.types';

export type AgentStage =
  | 'analysis'
  | 'matching'
  | 'verification'
  | 'notification'
  | 'recovery'
  | 'error';

export interface AgentLogEntry {
  id: string;
  stage: AgentStage;
  agent_name: string;
  item_type: ItemType | null;
  lost_item_id: string | null;
  found_item_id: string | null;
  match_id: string | null;
  message: string;
  status: 'started' | 'success' | 'warning' | 'error' | 'retrying';
  metadata: Record<string, unknown>;
  created_at: string;
}

export type NotificationType =
  | 'match_detected'
  | 'verification_requested'
  | 'verification_result'
  | 'recovery_update'
  | 'admin_dispute'
  | 'system';

export interface NotificationRecord {
  id: string;
  user_id: string;
  event_key: string;
  type: NotificationType;
  title: string;
  message: string;
  related_item_type: ItemType | null;
  related_item_id: string | null;
  related_match_id: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

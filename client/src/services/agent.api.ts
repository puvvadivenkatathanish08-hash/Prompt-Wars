import { api, TOKEN_STORAGE_KEY } from './api';
import type { AgentLogEntry, NotificationRecord } from '../types/agent.types';
import type { ItemType } from '../types/item.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function fetchAgentLogs(params?: {
  itemType?: ItemType;
  itemId?: string;
  matchId?: string;
  limit?: number;
}): Promise<AgentLogEntry[]> {
  const res = await api.get<ApiSuccess<{ logs: AgentLogEntry[] }>>('/agent/logs', { params });
  return res.data.data.logs;
}

export async function triggerRecoveryAgent(itemType: ItemType, itemId: string) {
  const res = await api.post<
    ApiSuccess<{
      itemType: ItemType;
      itemId: string;
      evaluatedCount: number;
      matchesFound: number;
      notificationsSent: number;
    }>
  >(`/agent/trigger/${itemType}/${itemId}`, {}, { timeout: 30000 });
  return res.data.data;
}

export async function fetchNotifications(params?: {
  unreadOnly?: boolean;
  limit?: number;
}): Promise<{ notifications: NotificationRecord[]; unreadCount: number }> {
  const res = await api.get<
    ApiSuccess<{ notifications: NotificationRecord[]; unreadCount: number }>
  >('/notifications', { params });
  return res.data.data;
}

export async function markNotificationRead(id: string): Promise<NotificationRecord> {
  const res = await api.patch<ApiSuccess<{ notification: NotificationRecord }>>(
    `/notifications/${id}/read`
  );
  return res.data.data.notification;
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.patch('/notifications/read-all');
}

export function subscribeNotificationStream({
  onNotification,
  onAgentUpdate,
  onStatusChange,
}: {
  onNotification?: (notif: NotificationRecord) => void;
  onAgentUpdate?: (payload: unknown) => void;
  onStatusChange?: (connected: boolean) => void;
}): () => void {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token || typeof EventSource === 'undefined') {
    onStatusChange?.(false);
    return () => {};
  }

  const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';
  const url = `${base}/notifications/stream?token=${encodeURIComponent(token)}`;
  const source = new EventSource(url);

  source.addEventListener('connected', () => {
    onStatusChange?.(true);
  });

  source.addEventListener('notification', (evt) => {
    try {
      const parsed = JSON.parse((evt as MessageEvent).data) as NotificationRecord;
      onNotification?.(parsed);
    } catch {
      // Ignore malformed SSE payload
    }
  });

  source.addEventListener('agent_update', (evt) => {
    try {
      const parsed = JSON.parse((evt as MessageEvent).data);
      onAgentUpdate?.(parsed);
    } catch {
      // Ignore
    }
  });

  source.onerror = () => {
    onStatusChange?.(false);
  };

  return () => {
    source.close();
  };
}

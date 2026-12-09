import { api } from './api';
import type {
  AuthorizedItem,
  BrowseItemsResponse,
  ItemCategory,
  ItemType,
  PublicItemSummary,
  WorkflowStatus,
} from '../types/item.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function createLostItem(formData: FormData): Promise<AuthorizedItem> {
  const res = await api.post<ApiSuccess<{ item: AuthorizedItem }>>('/lost-items', formData, {
    headers: { 'Content-Type': undefined },
    timeout: 30000,
  });
  return res.data.data.item;
}

export async function createFoundItem(formData: FormData): Promise<AuthorizedItem> {
  const res = await api.post<ApiSuccess<{ item: AuthorizedItem }>>('/found-items', formData, {
    headers: { 'Content-Type': undefined },
    timeout: 30000,
  });
  return res.data.data.item;
}

export async function listMyLostItems(): Promise<AuthorizedItem[]> {
  const res = await api.get<ApiSuccess<{ items: AuthorizedItem[] }>>('/lost-items/mine');
  return res.data.data.items;
}

export async function listMyFoundItems(): Promise<AuthorizedItem[]> {
  const res = await api.get<ApiSuccess<{ items: AuthorizedItem[] }>>('/found-items/mine');
  return res.data.data.items;
}

export async function getAuthorizedItemDetail(
  itemType: ItemType,
  id: string
): Promise<{ item: AuthorizedItem; accessLevel: string }> {
  const endpoint = itemType === 'lost' ? `/lost-items/${id}` : `/found-items/${id}`;
  const res = await api.get<ApiSuccess<{ item: AuthorizedItem; accessLevel: string }>>(endpoint);
  return res.data.data;
}

export async function getPublicItemSummary(
  itemType: ItemType,
  id: string
): Promise<{ item: PublicItemSummary; accessLevel: string }> {
  const res = await api.get<ApiSuccess<{ item: PublicItemSummary; accessLevel: string }>>(
    `/items/public/${itemType}/${id}`
  );
  return res.data.data;
}

export async function browseItems(params: {
  type?: 'all' | ItemType;
  category?: 'all' | ItemCategory;
  status?: 'all' | WorkflowStatus;
  dataset?: 'all' | 'real' | 'demo';
  q?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  page?: number;
  limit?: number;
}): Promise<BrowseItemsResponse> {
  const res = await api.get<ApiSuccess<BrowseItemsResponse>>('/items/browse', { params });
  return res.data.data;
}

export async function updateItemReport(
  itemType: ItemType,
  id: string,
  payload: Record<string, unknown>
): Promise<AuthorizedItem> {
  const endpoint = itemType === 'lost' ? `/lost-items/${id}` : `/found-items/${id}`;
  const res = await api.patch<ApiSuccess<{ item: AuthorizedItem }>>(endpoint, payload);
  return res.data.data.item;
}

export async function closeItemReport(itemType: ItemType, id: string): Promise<void> {
  const endpoint = itemType === 'lost' ? `/lost-items/${id}` : `/found-items/${id}`;
  await api.delete(endpoint);
}

export async function triggerAiAnalysis(itemType: ItemType, id: string) {
  const res = await api.post<
    ApiSuccess<{
      itemId: string;
      itemType: ItemType;
      status: WorkflowStatus;
      aiPublicSummary: string;
      aiPublicAttributes: Record<string, unknown>;
      privateAiAnalysis: Record<string, unknown>;
      aiAnalyzedAt: string;
      aiProvider: 'gemini_live' | 'local_fallback';
      isFallback: boolean;
      fallbackReason: string | null;
    }>
  >(`/ai/analyze/${itemType}/${id}`, {}, { timeout: 30000 });
  return res.data.data;
}

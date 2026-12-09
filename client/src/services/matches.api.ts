import { api } from './api';
import type { ItemType } from '../types/item.types';
import type { MatchClassification, MatchRecord, MatchStatus } from '../types/match.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function runMatchingForItem(itemType: ItemType, id: string) {
  const res = await api.post<
    ApiSuccess<{
      evaluatedCount: number;
      matchesCount: number;
      matches: unknown[];
    }>
  >(`/matches/run/${itemType}/${id}`, {}, { timeout: 30000 });
  return res.data.data;
}

export async function listMatches(params?: {
  classification?: 'all' | MatchClassification;
  status?: 'all' | MatchStatus;
}): Promise<MatchRecord[]> {
  const res = await api.get<ApiSuccess<{ matches: MatchRecord[] }>>('/matches', { params });
  return res.data.data.matches;
}

export async function getMatchById(id: string): Promise<MatchRecord> {
  const res = await api.get<ApiSuccess<{ match: MatchRecord }>>(`/matches/${id}`);
  return res.data.data.match;
}

export async function dismissMatch(id: string): Promise<void> {
  await api.post(`/matches/${id}/dismiss`);
}

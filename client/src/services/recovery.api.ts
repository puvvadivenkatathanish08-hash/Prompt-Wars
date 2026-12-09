import { api } from './api';
import type { RecoveryCase, RecoveryChatMessage } from '../types/recovery.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function listRecoveryCases(): Promise<RecoveryCase[]> {
  const res = await api.get<ApiSuccess<{ cases: RecoveryCase[] }>>('/recovery');
  return res.data.data.cases;
}

export async function getRecoveryCase(matchId: string): Promise<RecoveryCase> {
  const res = await api.get<ApiSuccess<{ recoveryCase: RecoveryCase }>>(`/recovery/${matchId}`);
  return res.data.data.recoveryCase;
}

export async function finderApproveHandover(
  matchId: string,
  payload: {
    handoverLocation: string;
    handoverScheduledAt: string;
    handoverNotes?: string;
  }
): Promise<RecoveryCase> {
  const res = await api.post<ApiSuccess<{ recoveryCase: RecoveryCase }>>(
    `/recovery/${matchId}/finder-approve`,
    payload
  );
  return res.data.data.recoveryCase;
}

export async function confirmHandover(
  matchId: string,
  pickupCode?: string
): Promise<RecoveryCase> {
  const res = await api.post<ApiSuccess<{ recoveryCase: RecoveryCase }>>(
    `/recovery/${matchId}/confirm-handover`,
    pickupCode ? { pickupCode } : {}
  );
  return res.data.data.recoveryCase;
}

export async function closeRecoveryCase(matchId: string): Promise<RecoveryCase> {
  const res = await api.post<ApiSuccess<{ recoveryCase: RecoveryCase }>>(
    `/recovery/${matchId}/close`
  );
  return res.data.data.recoveryCase;
}

export async function listRecoveryMessages(matchId: string): Promise<RecoveryChatMessage[]> {
  const res = await api.get<ApiSuccess<{ messages: RecoveryChatMessage[] }>>(
    `/recovery/${matchId}/messages`
  );
  return res.data.data.messages;
}

export async function sendRecoveryMessage(
  matchId: string,
  content: string
): Promise<RecoveryChatMessage> {
  const res = await api.post<ApiSuccess<{ message: RecoveryChatMessage }>>(
    `/recovery/${matchId}/messages`,
    { content }
  );
  return res.data.data.message;
}

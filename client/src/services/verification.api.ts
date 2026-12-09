import { api } from './api';
import type {
  VerificationQuestion,
  VerificationStatusResponse,
} from '../types/verification.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function generateVerificationQuestions(matchId: string): Promise<{
  matchId: string;
  questions: VerificationQuestion[];
  alreadyGenerated: boolean;
}> {
  const res = await api.post<
    ApiSuccess<{
      matchId: string;
      questions: VerificationQuestion[];
      alreadyGenerated: boolean;
    }>
  >(`/verification/${matchId}/generate`, {}, { timeout: 30000 });
  return res.data.data;
}

export async function getVerificationStatus(
  matchId: string
): Promise<VerificationStatusResponse> {
  const res = await api.get<ApiSuccess<VerificationStatusResponse>>(
    `/verification/${matchId}/status`
  );
  return res.data.data;
}

export async function submitVerificationAnswers(
  matchId: string,
  payload: {
    answers: Array<{ questionId: string; answer: string }>;
    responseDurationSeconds: number;
  }
) {
  const res = await api.post<
    ApiSuccess<{
      attempt: unknown;
      attemptsRemaining: number;
      isLocked: boolean;
      matchStatus: string;
      ownershipDisclaimer: string;
    }>
  >(`/verification/${matchId}/submit`, payload, { timeout: 30000 });
  return res.data.data;
}

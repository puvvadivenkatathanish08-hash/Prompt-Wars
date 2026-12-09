import { api } from './api';
import type {
  AuthResponse,
  ContactPreference,
  HealthStatus,
  UserProfile,
} from '../types/auth.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await api.get<ApiSuccess<HealthStatus>>('/health');
  return res.data.data;
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  preferredContact: ContactPreference;
}): Promise<AuthResponse> {
  const res = await api.post<ApiSuccess<AuthResponse>>('/auth/register', payload);
  return res.data.data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await api.post<ApiSuccess<AuthResponse>>('/auth/login', payload);
  return res.data.data;
}

export async function logoutUser(): Promise<void> {
  await api.post('/auth/logout').catch(() => {});
}

export async function fetchCurrentUser(): Promise<{ user: UserProfile; authMethod: string }> {
  const res = await api.get<ApiSuccess<{ user: UserProfile; authMethod: string }>>('/auth/me');
  return res.data.data;
}

export async function updateUserProfile(payload: {
  fullName?: string;
  phone?: string | null;
  preferredContact?: ContactPreference;
  avatarUrl?: string | null;
}): Promise<UserProfile> {
  const res = await api.patch<ApiSuccess<{ user: UserProfile }>>('/auth/profile', payload);
  return res.data.data.user;
}

export async function changeUserPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await api.post('/auth/change-password', payload);
}

export async function requestPasswordReset(email: string): Promise<{
  sent: boolean;
  demoMode: boolean;
  demoResetToken?: string;
  message: string;
}> {
  const res = await api.post<
    ApiSuccess<{
      sent: boolean;
      demoMode: boolean;
      demoResetToken?: string;
      message: string;
    }>
  >('/auth/forgot-password', { email });
  return res.data.data;
}

export async function confirmPasswordReset(payload: {
  token: string;
  newPassword: string;
}): Promise<void> {
  await api.post('/auth/reset-password', payload);
}

export async function verifyAdminAccess(): Promise<{
  authorized: boolean;
  role: string;
  userId: string;
}> {
  const res = await api.get<
    ApiSuccess<{ authorized: boolean; role: string; userId: string }>
  >('/auth/admin-check');
  return res.data.data;
}

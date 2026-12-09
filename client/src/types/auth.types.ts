export type UserRole = 'user' | 'admin';
export type ContactPreference = 'in_app_chat' | 'email' | 'phone';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string | null;
  preferredContact: ContactPreference;
  avatarUrl: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  supabaseAccessToken?: string | null;
  user: UserProfile;
}

export interface HealthStatus {
  service: string;
  version: string;
  phase: number;
  environment: string;
  timestamp: string;
  capabilities: {
    database: {
      configured: boolean;
      connected: boolean;
      status: string;
      message?: string;
    };
    ai: {
      mode: 'gemini_live' | 'local_fallback';
      model: string;
      configured: boolean;
    };
    queue: {
      mode: 'bullmq_redis' | 'in_process_fallback';
      configured: boolean;
    };
    demoPasswordReset: boolean;
  };
}

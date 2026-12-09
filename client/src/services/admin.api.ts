import { api } from './api';
import type { NotificationRecord } from '../types/agent.types';

interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ChartDatum {
  name: string;
  value: number;
}

export interface DashboardSummary {
  kpis: {
    totalLost: number;
    totalFound: number;
    potentialMatches: number;
    verifiedMatches: number;
    recoveredItems: number;
    recoveryRate: number;
  };
  charts: {
    byCategory: ChartDatum[];
    byMatchStatus: ChartDatum[];
    recoveryOutcomes: ChartDatum[];
  };
  recentMatches: Array<{
    id: string;
    confidence_score: number;
    classification: string;
    status: string;
    created_at: string;
  }>;
  recentNotifications: NotificationRecord[];
}

export interface AdminOverview {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    totalLost: number;
    totalFound: number;
    totalMatches: number;
    disputedMatches: number;
    flaggedReports: number;
    recoveredCases: number;
    recoverySuccessRate: number;
  };
  charts: {
    byCategory: ChartDatum[];
    byMatchStatus: ChartDatum[];
    recoveryOutcomes: ChartDatum[];
  };
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const res = await api.get<ApiSuccess<DashboardSummary>>('/dashboard/summary');
  return res.data.data;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const res = await api.get<ApiSuccess<AdminOverview>>('/admin/overview');
  return res.data.data;
}

export async function listAdminUsers(q = '') {
  const res = await api.get<
    ApiSuccess<{
      users: Array<{
        id: string;
        email: string;
        full_name: string;
        role: 'user' | 'admin';
        preferred_contact: string;
        is_active: boolean;
        last_login_at: string | null;
        created_at: string;
      }>;
    }>
  >('/admin/users', { params: q ? { q } : undefined });
  return res.data.data.users;
}

export async function updateAdminUserStatus(
  id: string,
  payload: { isActive?: boolean; role?: 'user' | 'admin'; reason: string }
) {
  const res = await api.patch<ApiSuccess<{ user: unknown }>>(`/admin/users/${id}/status`, payload);
  return res.data.data.user;
}

export async function listAdminReports(moderationStatus = 'all') {
  const res = await api.get<
    ApiSuccess<{
      reports: Array<{
        id: string;
        itemType: 'lost' | 'found';
        title: string;
        category: string;
        location_label: string;
        status: string;
        moderation_status: 'active' | 'flagged' | 'rejected' | 'archived';
        is_demo: boolean;
        created_at: string;
      }>;
    }>
  >('/admin/reports', { params: { moderationStatus } });
  return res.data.data.reports;
}

export async function moderateAdminReport(
  itemType: 'lost' | 'found',
  id: string,
  payload: { moderationStatus: 'active' | 'flagged' | 'rejected' | 'archived'; reason: string }
) {
  const res = await api.patch<ApiSuccess<{ report: unknown }>>(
    `/admin/reports/${itemType}/${id}/moderate`,
    payload
  );
  return res.data.data.report;
}

export async function listAdminDisputes() {
  const res = await api.get<
    ApiSuccess<{
      disputes: Array<{
        id: string;
        lost_item_id: string;
        found_item_id: string;
        confidence_score: number;
        status: string;
        attempts: Array<{
          id: string;
          attempt_number: number;
          evaluation_result: string;
          confidence_score: number;
          ai_reasoning: string;
          fraud_indicators: string[];
          is_locked: boolean;
        }>;
      }>;
    }>
  >('/admin/disputes');
  return res.data.data.disputes;
}

export async function resolveAdminDispute(
  matchId: string,
  payload: {
    decision: 'approve_claim' | 'reject_match' | 'unlock_verification';
    reason: string;
  }
) {
  const res = await api.post<ApiSuccess<{ matchId: string; decision: string; newStatus: string }>>(
    `/admin/disputes/${matchId}/resolve`,
    payload
  );
  return res.data.data;
}

export async function fetchAdminSystemLogs() {
  const res = await api.get<
    ApiSuccess<{
      auditLogs: Array<{
        id: string;
        actor_role: string | null;
        action: string;
        resource_type: string;
        created_at: string;
      }>;
      adminActions: Array<{
        id: string;
        action_type: string;
        target_table: string;
        reason: string;
        created_at: string;
      }>;
      agentLogs: Array<{
        id: string;
        agent_name: string;
        stage: string;
        message: string;
        created_at: string;
      }>;
    }>
  >('/admin/logs');
  return res.data.data;
}

-- Migration 003: Recovery, Notifications, Agent Logs, Admin Actions & Audit Logs
-- FindMate AI - Intelligent Lost & Found Platform

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'match_detected',
    'verification_requested',
    'verification_result',
    'recovery_update',
    'admin_dispute',
    'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.agent_stage AS ENUM (
    'analysis',
    'matching',
    'verification',
    'notification',
    'recovery',
    'error'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 9. Notifications Table (Unique constraint prevents duplicate alerts per event)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_item_type public.item_type,
  related_item_id UUID,
  related_match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_notifications_user_event UNIQUE (user_id, event_key)
);

-- 10. Recovery Cases Table
CREATE TABLE IF NOT EXISTS public.recovery_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL UNIQUE REFERENCES public.matches(id) ON DELETE CASCADE,
  lost_item_id UUID NOT NULL REFERENCES public.lost_items(id) ON DELETE CASCADE,
  found_item_id UUID NOT NULL REFERENCES public.found_items(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  finder_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status public.workflow_status NOT NULL DEFAULT 'verification_pending',
  finder_approved BOOLEAN NOT NULL DEFAULT FALSE,
  finder_approved_at TIMESTAMPTZ,
  contact_revealed BOOLEAN NOT NULL DEFAULT FALSE,
  handover_location TEXT,
  handover_scheduled_at TIMESTAMPTZ,
  handover_notes TEXT,
  pickup_code_hash TEXT,
  pickup_qr_payload TEXT,
  owner_confirmed_handover BOOLEAN NOT NULL DEFAULT FALSE,
  owner_confirmed_at TIMESTAMPTZ,
  finder_confirmed_handover BOOLEAN NOT NULL DEFAULT FALSE,
  finder_confirmed_at TIMESTAMPTZ,
  admin_confirmed_by UUID REFERENCES public.users(id),
  recovered_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Supporting Table: Masked In-App Recovery Chat Messages
CREATE TABLE IF NOT EXISTS public.recovery_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  original_content TEXT NOT NULL,
  masked_content TEXT NOT NULL,
  contains_masked_contact BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Agent Logs Table (FindMate Recovery Agent auditable timeline)
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage public.agent_stage NOT NULL,
  agent_name TEXT NOT NULL,
  item_type public.item_type,
  lost_item_id UUID REFERENCES public.lost_items(id) ON DELETE CASCADE,
  found_item_id UUID REFERENCES public.found_items(id) ON DELETE CASCADE,
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('started', 'success', 'warning', 'error', 'retrying')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Admin Actions Table
CREATE TABLE IF NOT EXISTS public.admin_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID NOT NULL,
  reason TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Audit Logs Table (Immutable security & system trail)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role public.user_role,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

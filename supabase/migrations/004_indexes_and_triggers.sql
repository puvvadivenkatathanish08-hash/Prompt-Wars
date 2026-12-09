-- Migration 004: Indexes, Updated-At Triggers, and Auth User Sync
-- FindMate AI - Intelligent Lost & Found Platform

-- 1. Automatic updated_at Trigger Function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users', 'lost_items', 'found_items', 'item_images', 'matches',
    'verification_questions', 'verification_answers', 'notifications',
    'recovery_cases', 'recovery_messages', 'agent_logs', 'admin_actions', 'audit_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 2. Sync Supabase auth.users -> public.users automatically on signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, role, preferred_contact)
  VALUES (
    NEW.id,
    LOWER(NEW.email),
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    'user',
    'in_app_chat'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. Performance Indexes (category, status, location, timestamps, match score)
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);

CREATE INDEX IF NOT EXISTS idx_lost_items_user_id ON public.lost_items(user_id);
CREATE INDEX IF NOT EXISTS idx_lost_items_category ON public.lost_items(category);
CREATE INDEX IF NOT EXISTS idx_lost_items_status ON public.lost_items(status);
CREATE INDEX IF NOT EXISTS idx_lost_items_moderation ON public.lost_items(moderation_status);
CREATE INDEX IF NOT EXISTS idx_lost_items_lost_at ON public.lost_items(lost_at DESC);
CREATE INDEX IF NOT EXISTS idx_lost_items_created_at ON public.lost_items(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lost_items_coords ON public.lost_items(approximate_lat, approximate_lng);

CREATE INDEX IF NOT EXISTS idx_found_items_user_id ON public.found_items(user_id);
CREATE INDEX IF NOT EXISTS idx_found_items_category ON public.found_items(category);
CREATE INDEX IF NOT EXISTS idx_found_items_status ON public.found_items(status);
CREATE INDEX IF NOT EXISTS idx_found_items_moderation ON public.found_items(moderation_status);
CREATE INDEX IF NOT EXISTS idx_found_items_found_at ON public.found_items(found_at DESC);
CREATE INDEX IF NOT EXISTS idx_found_items_created_at ON public.found_items(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_found_items_coords ON public.found_items(approximate_lat, approximate_lng);

CREATE INDEX IF NOT EXISTS idx_item_images_lost ON public.item_images(lost_item_id) WHERE lost_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_item_images_found ON public.item_images(found_item_id) WHERE found_item_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matches_lost_item ON public.matches(lost_item_id);
CREATE INDEX IF NOT EXISTS idx_matches_found_item ON public.matches(found_item_id);
CREATE INDEX IF NOT EXISTS idx_matches_score ON public.matches(confidence_score DESC);
CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status);
CREATE INDEX IF NOT EXISTS idx_matches_created_at ON public.matches(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_verification_questions_match ON public.verification_questions(match_id);
CREATE INDEX IF NOT EXISTS idx_verification_answers_match ON public.verification_answers(match_id, claimant_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recovery_cases_owner ON public.recovery_cases(owner_id);
CREATE INDEX IF NOT EXISTS idx_recovery_cases_finder ON public.recovery_cases(finder_id);
CREATE INDEX IF NOT EXISTS idx_recovery_cases_status ON public.recovery_cases(status);
CREATE INDEX IF NOT EXISTS idx_recovery_messages_case ON public.recovery_messages(recovery_case_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_agent_logs_lost_item ON public.agent_logs(lost_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_found_item ON public.agent_logs(found_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_match ON public.agent_logs(match_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_created_at ON public.agent_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_actions_created_at ON public.admin_actions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

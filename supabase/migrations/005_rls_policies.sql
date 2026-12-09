-- Migration 005: Row-Level Security (RLS) & Column Privacy Policies
-- FindMate AI - Intelligent Lost & Found Platform

-- Helper function to check admin role safely
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$;

-- Helper function to check if user is a verified & approved match participant for an item
CREATE OR REPLACE FUNCTION public.can_access_matched_lost_item(target_lost_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.found_items fi ON fi.id = m.found_item_id
    WHERE m.lost_item_id = target_lost_id
      AND fi.user_id = auth.uid()
      AND m.status IN ('verified', 'closed')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_matched_found_item(target_found_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.lost_items li ON li.id = m.lost_item_id
    WHERE m.found_item_id = target_found_id
      AND li.user_id = auth.uid()
      AND m.status IN ('verification_sent', 'verified', 'closed')
  );
$$;

-- Enable RLS across all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Column-level restriction: never allow direct client reads of private secrets
REVOKE SELECT (private_ownership_details, private_ownership_encrypted, private_ai_analysis)
  ON public.lost_items FROM anon, authenticated;
REVOKE SELECT (private_ownership_details, private_ownership_encrypted, private_ai_analysis)
  ON public.found_items FROM anon, authenticated;
REVOKE SELECT (expected_answer_summary, expected_answer_encrypted)
  ON public.verification_questions FROM anon, authenticated;
REVOKE SELECT (pickup_code_hash)
  ON public.recovery_cases FROM anon, authenticated;

-- 1. USERS policies
DROP POLICY IF EXISTS users_select_self_or_admin ON public.users;
CREATE POLICY users_select_self_or_admin ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS users_update_self ON public.users;
CREATE POLICY users_update_self ON public.users
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- 2. LOST ITEMS policies (owner, verified match participant, or admin)
DROP POLICY IF EXISTS lost_items_select_policy ON public.lost_items;
CREATE POLICY lost_items_select_policy ON public.lost_items
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.can_access_matched_lost_item(id)
  );

DROP POLICY IF EXISTS lost_items_insert_policy ON public.lost_items;
CREATE POLICY lost_items_insert_policy ON public.lost_items
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS lost_items_update_policy ON public.lost_items;
CREATE POLICY lost_items_update_policy ON public.lost_items
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS lost_items_delete_policy ON public.lost_items;
CREATE POLICY lost_items_delete_policy ON public.lost_items
  FOR DELETE USING (user_id = auth.uid() OR public.is_admin());

-- 3. FOUND ITEMS policies
DROP POLICY IF EXISTS found_items_select_policy ON public.found_items;
CREATE POLICY found_items_select_policy ON public.found_items
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.can_access_matched_found_item(id)
  );

DROP POLICY IF EXISTS found_items_insert_policy ON public.found_items;
CREATE POLICY found_items_insert_policy ON public.found_items
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS found_items_update_policy ON public.found_items;
CREATE POLICY found_items_update_policy ON public.found_items
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS found_items_delete_policy ON public.found_items;
CREATE POLICY found_items_delete_policy ON public.found_items
  FOR DELETE USING (user_id = auth.uid() OR public.is_admin());

-- 4. ITEM IMAGES policies
DROP POLICY IF EXISTS item_images_select_policy ON public.item_images;
CREATE POLICY item_images_select_policy ON public.item_images
  FOR SELECT USING (
    uploaded_by = auth.uid()
    OR public.is_admin()
    OR (lost_item_id IS NOT NULL AND public.can_access_matched_lost_item(lost_item_id))
    OR (found_item_id IS NOT NULL AND public.can_access_matched_found_item(found_item_id))
  );

DROP POLICY IF EXISTS item_images_insert_policy ON public.item_images;
CREATE POLICY item_images_insert_policy ON public.item_images
  FOR INSERT WITH CHECK (uploaded_by = auth.uid());

-- 5. MATCHES policies
DROP POLICY IF EXISTS matches_select_policy ON public.matches;
CREATE POLICY matches_select_policy ON public.matches
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.lost_items li WHERE li.id = lost_item_id AND li.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.found_items fi WHERE fi.id = found_item_id AND fi.user_id = auth.uid())
  );

-- 6. VERIFICATION QUESTIONS & ANSWERS policies
DROP POLICY IF EXISTS vq_select_policy ON public.verification_questions;
CREATE POLICY vq_select_policy ON public.verification_questions
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.lost_items li ON li.id = m.lost_item_id
      WHERE m.id = match_id AND li.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS va_select_policy ON public.verification_answers;
CREATE POLICY va_select_policy ON public.verification_answers
  FOR SELECT USING (
    claimant_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.found_items fi ON fi.id = m.found_item_id
      WHERE m.id = match_id AND fi.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS va_insert_policy ON public.verification_answers;
CREATE POLICY va_insert_policy ON public.verification_answers
  FOR INSERT WITH CHECK (claimant_id = auth.uid());

-- 7. NOTIFICATIONS policies
DROP POLICY IF EXISTS notifications_select_policy ON public.notifications;
CREATE POLICY notifications_select_policy ON public.notifications
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS notifications_update_policy ON public.notifications;
CREATE POLICY notifications_update_policy ON public.notifications
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 8. RECOVERY CASES & MESSAGES policies
DROP POLICY IF EXISTS recovery_cases_select_policy ON public.recovery_cases;
CREATE POLICY recovery_cases_select_policy ON public.recovery_cases
  FOR SELECT USING (owner_id = auth.uid() OR finder_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS recovery_messages_select_policy ON public.recovery_messages;
CREATE POLICY recovery_messages_select_policy ON public.recovery_messages
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = recovery_case_id AND (rc.owner_id = auth.uid() OR rc.finder_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS recovery_messages_insert_policy ON public.recovery_messages;
CREATE POLICY recovery_messages_insert_policy ON public.recovery_messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = recovery_case_id AND (rc.owner_id = auth.uid() OR rc.finder_id = auth.uid())
    )
  );

-- 9. AGENT LOGS policies
DROP POLICY IF EXISTS agent_logs_select_policy ON public.agent_logs;
CREATE POLICY agent_logs_select_policy ON public.agent_logs
  FOR SELECT USING (
    public.is_admin()
    OR (lost_item_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.lost_items li WHERE li.id = lost_item_id AND li.user_id = auth.uid()))
    OR (found_item_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.found_items fi WHERE fi.id = found_item_id AND fi.user_id = auth.uid()))
  );

-- 10. ADMIN ACTIONS & AUDIT LOGS policies (admin only)
DROP POLICY IF EXISTS admin_actions_admin_only ON public.admin_actions;
CREATE POLICY admin_actions_admin_only ON public.admin_actions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS audit_logs_admin_only ON public.audit_logs;
CREATE POLICY audit_logs_admin_only ON public.audit_logs
  FOR SELECT USING (public.is_admin());

-- Migration 002: Matching Engine & Ownership Verification Tables
-- FindMate AI - Intelligent Lost & Found Platform

DO $$ BEGIN
  CREATE TYPE public.match_classification AS ENUM ('very_high', 'high', 'possible', 'low');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.match_status AS ENUM (
    'pending',
    'verification_sent',
    'verified',
    'rejected',
    'disputed',
    'overridden',
    'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_question_type AS ENUM ('open_text', 'detail_recall', 'numeric_or_code');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_result AS ENUM ('passed', 'failed', 'uncertain', 'locked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. Matches Table (Unique constraint prevents duplicate lost/found pairs)
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lost_item_id UUID NOT NULL REFERENCES public.lost_items(id) ON DELETE CASCADE,
  found_item_id UUID NOT NULL REFERENCES public.found_items(id) ON DELETE CASCADE,
  confidence_score NUMERIC(5,2) NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  image_similarity NUMERIC(5,2) NOT NULL CHECK (image_similarity BETWEEN 0 AND 100),
  description_similarity NUMERIC(5,2) NOT NULL CHECK (description_similarity BETWEEN 0 AND 100),
  attribute_similarity NUMERIC(5,2) NOT NULL CHECK (attribute_similarity BETWEEN 0 AND 100),
  location_score NUMERIC(5,2) NOT NULL CHECK (location_score BETWEEN 0 AND 100),
  time_score NUMERIC(5,2) NOT NULL CHECK (time_score BETWEEN 0 AND 100),
  distance_meters INTEGER,
  classification public.match_classification NOT NULL,
  matching_characteristics JSONB NOT NULL DEFAULT '[]'::jsonb,
  differences_and_uncertainty JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_explanation TEXT NOT NULL,
  investigative_disclaimer TEXT NOT NULL DEFAULT 'AI matching is an investigative aid, not proof of ownership.',
  status public.match_status NOT NULL DEFAULT 'pending',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_matches_lost_found UNIQUE (lost_item_id, found_item_id)
);

-- 7. Verification Questions Table (expected answers hidden from claimant via column grants)
CREATE TABLE IF NOT EXISTS public.verification_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL CHECK (question_order BETWEEN 1 AND 5),
  question_text TEXT NOT NULL,
  target_attribute TEXT NOT NULL,
  question_type public.verification_question_type NOT NULL DEFAULT 'open_text',
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('medium', 'hard')),
  -- Server-only private expectation (revoked from anon/authenticated)
  expected_answer_summary TEXT NOT NULL,
  expected_answer_encrypted TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_verification_question_order UNIQUE (match_id, question_order)
);

-- 8. Verification Answers Table (Max 2 attempts enforced, tracks fraud signals)
CREATE TABLE IF NOT EXISTS public.verification_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number BETWEEN 1 AND 2),
  submitted_answers JSONB NOT NULL,
  evaluation_result public.verification_result NOT NULL,
  confidence_score NUMERIC(5,2) NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  per_question_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_reasoning TEXT NOT NULL,
  flag_for_admin_review BOOLEAN NOT NULL DEFAULT FALSE,
  fraud_indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
  response_duration_seconds INTEGER CHECK (response_duration_seconds >= 0),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_verification_attempt UNIQUE (match_id, claimant_id, attempt_number)
);

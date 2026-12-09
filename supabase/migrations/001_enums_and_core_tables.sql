-- Migration 001: Enums and Core Item / User Tables
-- FindMate AI - Intelligent Lost & Found Platform

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Domain Enums
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.contact_preference AS ENUM ('in_app_chat', 'email', 'phone');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.item_category AS ENUM (
    'wallet', 'phone', 'keys', 'bag', 'id_card', 'earphones',
    'water_bottle', 'book', 'laptop', 'umbrella', 'watch', 'glasses', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.workflow_status AS ENUM (
    'report_submitted',
    'searching_for_matches',
    'potential_match_found',
    'verification_pending',
    'verification_passed',
    'handover_scheduled',
    'successfully_recovered',
    'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.moderation_status AS ENUM ('active', 'flagged', 'rejected', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.possession_status AS ENUM ('with_finder', 'submitted_to_desk', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.item_type AS ENUM ('lost', 'found');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Users Table (synced with auth.users, authoritative role & profile data)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  role public.user_role NOT NULL DEFAULT 'user',
  phone TEXT,
  preferred_contact public.contact_preference NOT NULL DEFAULT 'in_app_chat',
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Lost Items Table
CREATE TABLE IF NOT EXISTS public.lost_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 150),
  category public.item_category NOT NULL DEFAULT 'other',
  public_description TEXT NOT NULL CHECK (char_length(trim(public_description)) >= 10),
  identifiable_characteristics TEXT,
  -- Sensitive private details: restricted via column privileges + app-level encryption
  private_ownership_details TEXT NOT NULL CHECK (char_length(trim(private_ownership_details)) >= 5),
  private_ownership_encrypted TEXT,
  lost_at TIMESTAMPTZ NOT NULL,
  approximate_lat DOUBLE PRECISION NOT NULL CHECK (approximate_lat BETWEEN -90 AND 90),
  approximate_lng DOUBLE PRECISION NOT NULL CHECK (approximate_lng BETWEEN -180 AND 180),
  uncertainty_radius_m INTEGER NOT NULL DEFAULT 250 CHECK (uncertainty_radius_m BETWEEN 50 AND 50000),
  location_label TEXT NOT NULL,
  contact_preference public.contact_preference NOT NULL DEFAULT 'in_app_chat',
  consent_accepted BOOLEAN NOT NULL DEFAULT FALSE CHECK (consent_accepted = TRUE),
  ai_public_summary TEXT,
  ai_public_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  private_ai_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_analyzed_at TIMESTAMPTZ,
  ai_provider TEXT,
  status public.workflow_status NOT NULL DEFAULT 'report_submitted',
  moderation_status public.moderation_status NOT NULL DEFAULT 'active',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Found Items Table
CREATE TABLE IF NOT EXISTS public.found_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 150),
  category public.item_category NOT NULL DEFAULT 'other',
  public_description TEXT NOT NULL CHECK (char_length(trim(public_description)) >= 10),
  distinctive_characteristics TEXT,
  -- Sensitive private details noticed by finder (withheld from public display)
  private_ownership_details TEXT,
  private_ownership_encrypted TEXT,
  found_at TIMESTAMPTZ NOT NULL,
  approximate_lat DOUBLE PRECISION NOT NULL CHECK (approximate_lat BETWEEN -90 AND 90),
  approximate_lng DOUBLE PRECISION NOT NULL CHECK (approximate_lng BETWEEN -180 AND 180),
  location_label TEXT NOT NULL,
  possession_status public.possession_status NOT NULL DEFAULT 'with_finder',
  possession_notes TEXT,
  contact_preference public.contact_preference NOT NULL DEFAULT 'in_app_chat',
  privacy_pledge_accepted BOOLEAN NOT NULL DEFAULT FALSE CHECK (privacy_pledge_accepted = TRUE),
  ai_public_summary TEXT,
  ai_public_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  private_ai_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_analyzed_at TIMESTAMPTZ,
  ai_provider TEXT,
  status public.workflow_status NOT NULL DEFAULT 'report_submitted',
  moderation_status public.moderation_status NOT NULL DEFAULT 'active',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Item Images Table (up to 5 images per report, EXIF stripped, thumbnails stored)
CREATE TABLE IF NOT EXISTS public.item_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type public.item_type NOT NULL,
  lost_item_id UUID REFERENCES public.lost_items(id) ON DELETE CASCADE,
  found_item_id UUID REFERENCES public.found_items(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  storage_bucket TEXT NOT NULL DEFAULT 'item-images',
  storage_path TEXT NOT NULL,
  thumbnail_path TEXT,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order BETWEEN 0 AND 4),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  exif_stripped BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_item_image_parent CHECK (
    (item_type = 'lost' AND lost_item_id IS NOT NULL AND found_item_id IS NULL) OR
    (item_type = 'found' AND found_item_id IS NOT NULL AND lost_item_id IS NULL)
  )
);

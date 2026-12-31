-- CampusRecover Initial Schema, Constraints, Indexes, Triggers & RLS
-- Designed for PostgreSQL 15+ and Supabase Auth (uses core gen_random_uuid())

-- ---------------------------------------------------------------------------
-- 1. Helper auth context wrapper (compatible with Supabase & standalone tests)
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS auth;

-- Ensure auth.uid() exists when running outside hosted Supabase (e.g., local PGlite tests)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname = 'uid'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE
      AS $inner$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $inner$;
    $fn$;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 2. Enumerations / Domain Constraints
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('student', 'staff');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'report_kind') THEN
    CREATE TYPE public.report_kind AS ENUM ('lost', 'found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'item_status') THEN
    CREATE TYPE public.item_status AS ENUM (
      'open',
      'matched',
      'claim_pending',
      'approved_for_handover',
      'returned',
      'archived'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'claim_status') THEN
    CREATE TYPE public.claim_status AS ENUM (
      'submitted',
      'under_review',
      'approved',
      'rejected',
      'handed_over',
      'closed'
    );
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 3. Profiles (least-privilege user identity; no raw student IDs exposed publicly)
-- ---------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 100),
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 60),
  campus_email text NOT NULL UNIQUE CHECK (position('@' in campus_email) > 1),
  department text NOT NULL CHECK (char_length(trim(department)) BETWEEN 2 AND 80),
  role public.user_role NOT NULL DEFAULT 'student',
  avatar_initials text NOT NULL DEFAULT 'CR' CHECK (char_length(avatar_initials) BETWEEN 1 AND 4),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'staff'
  );
$$;

-- Prevent self-promotion or ownership tampering on profiles
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id <> OLD.id THEN
    RAISE EXCEPTION 'Profile ID cannot be altered.';
  END IF;
  IF NEW.role <> OLD.role AND current_setting('campusrecover.allow_role_grant', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Role escalation is prohibited: staff roles can only be assigned by a database administrator.';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- 4. Item Reports & Isolated Private Verification Secrets
-- ---------------------------------------------------------------------------
CREATE TABLE public.item_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.report_kind NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 4 AND 90),
  category text NOT NULL CHECK (
    category IN (
      'Electronics',
      'ID & Cards',
      'Books & Notes',
      'Keys & Access',
      'Bags & Wallets',
      'Accessories & Eyewear',
      'Bottles & Gear',
      'Other'
    )
  ),
  color text NOT NULL CHECK (
    color IN ('Black', 'Navy', 'Silver', 'White', 'Emerald', 'Red', 'Brown', 'Gold', 'Blue', 'Multicolor')
  ),
  brand text NOT NULL CHECK (char_length(trim(brand)) BETWEEN 2 AND 50),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 12 AND 800),
  campus_zone text NOT NULL CHECK (
    campus_zone IN (
      'Central Library',
      'Main Academic Block',
      'Lecture Hall Complex (LHC)',
      'Annapurna Canteen',
      'Himgiri Hostel',
      'Kaveri Girls Hostel',
      'Kailash Mess',
      'Sports Complex & Cricket Ground',
      'Visvesvaraya Lab Block',
      'Tagore Auditorium',
      'Main Gate & Bus Bay',
      'Campus Security Desk'
    )
  ),
  area_hint text NOT NULL CHECK (char_length(trim(area_hint)) BETWEEN 3 AND 80),
  event_date date NOT NULL CHECK (event_date <= (CURRENT_DATE + 1)),
  status public.item_status NOT NULL DEFAULT 'open',
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reporter_display_name text NOT NULL CHECK (char_length(trim(reporter_display_name)) BETWEEN 2 AND 60),
  image_path text,
  is_hidden_by_moderation boolean NOT NULL DEFAULT false,
  moderation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Separate table for private verification prompts so public queries cannot leak them
CREATE TABLE public.item_verification_secrets (
  item_id uuid PRIMARY KEY REFERENCES public.item_reports(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verification_prompt text NOT NULL CHECK (char_length(trim(verification_prompt)) BETWEEN 3 AND 240),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_items_browse ON public.item_reports (kind, status, campus_zone, category, event_date DESC)
  WHERE NOT is_hidden_by_moderation;
CREATE INDEX idx_items_reporter ON public.item_reports (reporter_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.guard_item_report_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_internal_transition text := current_setting('campusrecover.internal_rpc', true);
BEGIN
  IF NEW.reporter_id <> OLD.reporter_id THEN
    RAISE EXCEPTION 'Item ownership cannot be transferred.';
  END IF;
  IF NEW.kind <> OLD.kind THEN
    RAISE EXCEPTION 'Item report kind (lost/found) cannot be changed after creation.';
  END IF;

  -- Non-staff users cannot directly change status beyond archiving open/matched items or moderate items
  IF v_internal_transition IS DISTINCT FROM 'true' AND NOT public.is_staff() THEN
    IF NEW.is_hidden_by_moderation <> OLD.is_hidden_by_moderation
       OR NEW.moderation_reason IS DISTINCT FROM OLD.moderation_reason THEN
      RAISE EXCEPTION 'Only authorized staff can moderate item visibility.';
    END IF;
    IF NEW.status <> OLD.status THEN
      IF NOT (OLD.status IN ('open', 'matched') AND NEW.status = 'archived') THEN
        RAISE EXCEPTION 'Invalid direct status change from % to %.', OLD.status, NEW.status;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_item_report_update
  BEFORE UPDATE ON public.item_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_item_report_update();

-- ---------------------------------------------------------------------------
-- 5. Claims (strict uniqueness against duplicate active/successful claims)
-- ---------------------------------------------------------------------------
CREATE TABLE public.claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.item_reports(id) ON DELETE RESTRICT,
  matched_report_id uuid REFERENCES public.item_reports(id) ON DELETE SET NULL,
  claimant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  claimant_display_name text NOT NULL CHECK (char_length(trim(claimant_display_name)) BETWEEN 2 AND 60),
  status public.claim_status NOT NULL DEFAULT 'submitted',
  ownership_statement text NOT NULL CHECK (char_length(trim(ownership_statement)) BETWEEN 15 AND 1000),
  identifying_details text NOT NULL CHECK (char_length(trim(identifying_details)) BETWEEN 4 AND 300),
  evidence_image_path text,
  handover_code text,
  staff_reviewer_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  staff_notes text,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  handed_over_at timestamptz,
  closed_at timestamptz
);

-- Prevent a claimant from opening duplicate active claims on the same item
CREATE UNIQUE INDEX uq_claim_active_per_claimant_item
  ON public.claims (item_id, claimant_id)
  WHERE status IN ('submitted', 'under_review', 'approved');

-- Database-level guarantee: at most ONE successful/approved/handed-over/closed claim per item
CREATE UNIQUE INDEX uq_claim_single_winner_per_item
  ON public.claims (item_id)
  WHERE status IN ('approved', 'handed_over', 'closed');

CREATE INDEX idx_claims_claimant ON public.claims (claimant_id, created_at DESC);
CREATE INDEX idx_claims_status ON public.claims (status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 6. Saved Items, Notifications, Audit Logs, Rate Limits
-- ---------------------------------------------------------------------------
CREATE TABLE public.saved_items (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.item_reports(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 2 AND 500),
  kind text NOT NULL CHECK (kind IN ('match', 'claim_update', 'handover', 'moderation', 'system')),
  related_item_id uuid REFERENCES public.item_reports(id) ON DELETE SET NULL,
  related_claim_id uuid REFERENCES public.claims(id) ON DELETE SET NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user ON public.notifications (user_id, is_read, created_at DESC);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  actor_name text NOT NULL,
  actor_role public.user_role NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('item', 'claim', 'user', 'system')),
  entity_id text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created ON public.audit_logs (created_at DESC);

CREATE TABLE public.write_rate_limits (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_name text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, action_name)
);

-- ---------------------------------------------------------------------------
-- 7. Row Level Security (RLS) & Least-Privilege Grants
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_verification_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.write_rate_limits ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY profiles_select_own_or_staff ON public.profiles
  FOR SELECT
  USING (id = auth.uid() OR public.is_staff());

CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT
  WITH CHECK (id = auth.uid() AND role = 'student');

CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = 'student');

-- Item reports policies
CREATE POLICY items_select_visible ON public.item_reports
  FOR SELECT
  USING (
    NOT is_hidden_by_moderation
    OR reporter_id = auth.uid()
    OR public.is_staff()
  );

CREATE POLICY items_insert_own ON public.item_reports
  FOR INSERT
  WITH CHECK (
    reporter_id = auth.uid()
    AND status = 'open'
    AND NOT is_hidden_by_moderation
  );

CREATE POLICY items_update_owner_or_staff ON public.item_reports
  FOR UPDATE
  USING (reporter_id = auth.uid() OR public.is_staff())
  WITH CHECK (reporter_id = auth.uid() OR public.is_staff());

-- Verification secrets: strictly reporter or staff ONLY
CREATE POLICY secrets_select_owner_or_staff ON public.item_verification_secrets
  FOR SELECT
  USING (reporter_id = auth.uid() OR public.is_staff());

CREATE POLICY secrets_insert_owner ON public.item_verification_secrets
  FOR INSERT
  WITH CHECK (reporter_id = auth.uid());

CREATE POLICY secrets_update_owner_or_staff ON public.item_verification_secrets
  FOR UPDATE
  USING (reporter_id = auth.uid() OR public.is_staff())
  WITH CHECK (reporter_id = auth.uid() OR public.is_staff());

-- Claims: claimant, item reporter (read limited/or staff), and staff ONLY.
-- Crucially: other students CANNOT read claims or evidence!
CREATE POLICY claims_select_claimant_or_staff ON public.claims
  FOR SELECT
  USING (claimant_id = auth.uid() OR public.is_staff());

-- Direct INSERT/UPDATE on claims blocked from clients; must go through transactional RPCs
-- (No permissive INSERT/UPDATE policy on claims -> denied by RLS!)

-- Saved items policies
CREATE POLICY saved_items_owner_all ON public.saved_items
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Notifications policies
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Audit logs: staff read-only
CREATE POLICY audit_logs_staff_select ON public.audit_logs
  FOR SELECT
  USING (public.is_staff());

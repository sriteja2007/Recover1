-- CampusRecover Transactional RPCs, Rate Limiting, State Transitions & Storage Policies

-- ---------------------------------------------------------------------------
-- 1. Database-level Rate Limiting
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_rate_limit(
  p_user_id uuid,
  p_action text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.write_rate_limits%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.write_rate_limits
  WHERE user_id = p_user_id AND action_name = p_action
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.write_rate_limits (user_id, action_name, window_start, request_count)
    VALUES (p_user_id, p_action, now(), 1);
    RETURN;
  END IF;

  IF v_row.window_start + make_interval(secs => p_window_seconds) < now() THEN
    UPDATE public.write_rate_limits
    SET window_start = now(), request_count = 1
    WHERE user_id = p_user_id AND action_name = p_action;
    RETURN;
  END IF;

  IF v_row.request_count >= p_max_requests THEN
    RAISE EXCEPTION 'Rate limit exceeded for %. Please wait before retrying.', p_action;
  END IF;

  UPDATE public.write_rate_limits
  SET request_count = request_count + 1
  WHERE user_id = p_user_id AND action_name = p_action;
END;
$$;

-- Rate limit trigger on direct item_reports insert
CREATE OR REPLACE FUNCTION public.trg_rate_limit_item_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enforce_rate_limit(NEW.reporter_id, 'create_item_report', 10, 3600);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_item_insert_rate_limit
  BEFORE INSERT ON public.item_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_rate_limit_item_insert();

-- ---------------------------------------------------------------------------
-- 2. Transactional Claim Submission RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_claim(
  p_item_id uuid,
  p_matched_report_id uuid,
  p_ownership_statement text,
  p_identifying_details text,
  p_evidence_image_path text DEFAULT NULL
)
RETURNS public.claims
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_item public.item_reports%ROWTYPE;
  v_claim public.claims%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a claim.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  PERFORM public.enforce_rate_limit(v_uid, 'submit_claim', 6, 3600);

  SELECT * INTO v_item FROM public.item_reports WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target item report does not exist.';
  END IF;

  IF v_item.is_hidden_by_moderation THEN
    RAISE EXCEPTION 'This item is currently hidden by campus moderation and cannot be claimed.';
  END IF;

  IF v_item.reporter_id = v_uid THEN
    RAISE EXCEPTION 'You cannot submit an ownership claim on your own report.';
  END IF;

  IF v_item.status NOT IN ('open', 'matched', 'claim_pending') THEN
    RAISE EXCEPTION 'This item is no longer accepting claims (current status: %).', v_item.status;
  END IF;

  INSERT INTO public.claims (
    item_id,
    matched_report_id,
    claimant_id,
    claimant_display_name,
    status,
    ownership_statement,
    identifying_details,
    evidence_image_path
  )
  VALUES (
    p_item_id,
    p_matched_report_id,
    v_uid,
    v_profile.display_name,
    'submitted',
    trim(p_ownership_statement),
    trim(p_identifying_details),
    p_evidence_image_path
  )
  RETURNING * INTO v_claim;

  PERFORM set_config('campusrecover.internal_rpc', 'true', true);

  IF v_item.status IN ('open', 'matched') THEN
    UPDATE public.item_reports
    SET status = 'claim_pending'
    WHERE id = p_item_id;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, kind, related_item_id, related_claim_id)
  VALUES (
    v_item.reporter_id,
    'New ownership claim submitted',
    format('A student submitted a verification claim for "%s". Campus staff will review it shortly.', v_item.title),
    'claim_update',
    v_item.id,
    v_claim.id
  );

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata)
  VALUES (
    v_uid,
    v_profile.display_name,
    v_profile.role,
    'claim.submitted',
    'claim',
    v_claim.id::text,
    format('Submitted claim for "%s"', v_item.title),
    jsonb_build_object('item_id', v_item.id)
  );

  RETURN v_claim;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Staff Claim Review RPC (Enforces staff authorization & atomic resolution)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_claim(
  p_claim_id uuid,
  p_decision public.claim_status,
  p_staff_notes text DEFAULT NULL,
  p_rejection_reason text DEFAULT NULL
)
RETURNS public.claims
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_staff public.profiles%ROWTYPE;
  v_claim public.claims%ROWTYPE;
  v_item public.item_reports%ROWTYPE;
  v_code text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Unauthorized: only campus staff can review claims.';
  END IF;

  IF p_decision NOT IN ('under_review', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review decision: %.', p_decision;
  END IF;

  SELECT * INTO v_staff FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found.';
  END IF;

  SELECT * INTO v_item FROM public.item_reports WHERE id = v_claim.item_id FOR UPDATE;

  IF v_claim.status = 'submitted' AND p_decision NOT IN ('under_review', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid transition from submitted to %.', p_decision;
  ELSIF v_claim.status = 'under_review' AND p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid transition from under_review to %.', p_decision;
  ELSIF v_claim.status = 'approved' AND p_decision <> 'rejected' THEN
    RAISE EXCEPTION 'Approved claims can only be handed over or revoked (rejected).';
  ELSIF v_claim.status IN ('rejected', 'handed_over', 'closed') THEN
    RAISE EXCEPTION 'Claim is already finalized (%).', v_claim.status;
  END IF;

  PERFORM set_config('campusrecover.internal_rpc', 'true', true);

  IF p_decision = 'approved' THEN
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

    UPDATE public.claims
    SET
      status = 'approved',
      handover_code = v_code,
      staff_reviewer_id = v_uid,
      staff_notes = p_staff_notes,
      approved_at = now(),
      updated_at = now()
    WHERE id = p_claim_id
    RETURNING * INTO v_claim;

    -- Auto-reject competing pending claims on the same item
    UPDATE public.claims
    SET
      status = 'rejected',
      staff_reviewer_id = v_uid,
      rejection_reason = 'Another verified claim was approved for this item.',
      updated_at = now()
    WHERE item_id = v_claim.item_id
      AND id <> p_claim_id
      AND status IN ('submitted', 'under_review');

    UPDATE public.item_reports
    SET status = 'approved_for_handover'
    WHERE id = v_claim.item_id;

    INSERT INTO public.notifications (user_id, title, message, kind, related_item_id, related_claim_id)
    VALUES (
      v_claim.claimant_id,
      'Claim approved — ready for pickup',
      format('Your claim for "%s" was approved. Present handover code %s with your campus ID at the Security Desk.', v_item.title, v_code),
      'handover',
      v_item.id,
      v_claim.id
    );
  ELSIF p_decision = 'rejected' THEN
    IF p_rejection_reason IS NULL OR char_length(trim(p_rejection_reason)) < 8 THEN
      RAISE EXCEPTION 'A clear rejection reason (at least 8 characters) is required.';
    END IF;

    UPDATE public.claims
    SET
      status = 'rejected',
      staff_reviewer_id = v_uid,
      staff_notes = p_staff_notes,
      rejection_reason = trim(p_rejection_reason),
      updated_at = now()
    WHERE id = p_claim_id
    RETURNING * INTO v_claim;

    -- Re-open item if no other active claims exist
    IF NOT EXISTS (
      SELECT 1 FROM public.claims
      WHERE item_id = v_claim.item_id
        AND status IN ('submitted', 'under_review', 'approved')
    ) THEN
      UPDATE public.item_reports SET status = 'open' WHERE id = v_claim.item_id;
    END IF;

    INSERT INTO public.notifications (user_id, title, message, kind, related_item_id, related_claim_id)
    VALUES (
      v_claim.claimant_id,
      'Claim update: not approved',
      format('Your claim for "%s" was not approved: %s', v_item.title, trim(p_rejection_reason)),
      'claim_update',
      v_item.id,
      v_claim.id
    );
  ELSE
    UPDATE public.claims
    SET
      status = 'under_review',
      staff_reviewer_id = v_uid,
      staff_notes = p_staff_notes,
      updated_at = now()
    WHERE id = p_claim_id
    RETURNING * INTO v_claim;
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata)
  VALUES (
    v_uid,
    v_staff.display_name,
    'staff',
    format('claim.%s', p_decision),
    'claim',
    v_claim.id::text,
    format('Staff set claim for "%s" to %s', v_item.title, p_decision),
    jsonb_build_object('item_id', v_item.id, 'decision', p_decision)
  );

  RETURN v_claim;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Staff Handover Confirmation & Case Closure RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_handover(
  p_claim_id uuid,
  p_handover_code text
)
RETURNS public.claims
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_staff public.profiles%ROWTYPE;
  v_claim public.claims%ROWTYPE;
  v_item public.item_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Unauthorized: only campus staff can confirm item handover.';
  END IF;

  SELECT * INTO v_staff FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found.';
  END IF;

  IF v_claim.status <> 'approved' THEN
    RAISE EXCEPTION 'Handover requires an approved claim (current status: %).', v_claim.status;
  END IF;

  IF upper(trim(p_handover_code)) <> v_claim.handover_code THEN
    RAISE EXCEPTION 'Handover verification code does not match.';
  END IF;

  SELECT * INTO v_item FROM public.item_reports WHERE id = v_claim.item_id FOR UPDATE;

  PERFORM set_config('campusrecover.internal_rpc', 'true', true);

  UPDATE public.claims
  SET
    status = 'handed_over',
    handed_over_at = now(),
    updated_at = now()
  WHERE id = p_claim_id
  RETURNING * INTO v_claim;

  UPDATE public.item_reports
  SET status = 'returned'
  WHERE id = v_claim.item_id;

  INSERT INTO public.notifications (user_id, title, message, kind, related_item_id, related_claim_id)
  VALUES
    (
      v_claim.claimant_id,
      'Handover confirmed — item returned',
      format('"%s" has been marked as returned. Thank you for verifying pickup.', v_item.title),
      'handover',
      v_item.id,
      v_claim.id
    ),
    (
      v_item.reporter_id,
      'Case resolved — item returned to owner',
      format('The item "%s" has been verified and handed over to its owner.', v_item.title),
      'handover',
      v_item.id,
      v_claim.id
    );

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata)
  VALUES (
    v_uid,
    v_staff.display_name,
    'staff',
    'claim.handed_over',
    'claim',
    v_claim.id::text,
    format('Confirmed handover and marked "%s" returned', v_item.title),
    jsonb_build_object('item_id', v_item.id)
  );

  RETURN v_claim;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_claim_case(p_claim_id uuid)
RETURNS public.claims
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_staff public.profiles%ROWTYPE;
  v_claim public.claims%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Unauthorized: only campus staff can close claim cases.';
  END IF;

  SELECT * INTO v_staff FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found.';
  END IF;

  IF v_claim.status <> 'handed_over' THEN
    RAISE EXCEPTION 'Only handed-over claims can be closed (current status: %).', v_claim.status;
  END IF;

  UPDATE public.claims
  SET status = 'closed', closed_at = now(), updated_at = now()
  WHERE id = p_claim_id
  RETURNING * INTO v_claim;

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary)
  VALUES (
    v_uid,
    v_staff.display_name,
    'staff',
    'claim.closed',
    'claim',
    v_claim.id::text,
    format('Closed resolved claim case %s', v_claim.id)
  );

  RETURN v_claim;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Staff Moderation RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.moderate_item(
  p_item_id uuid,
  p_hide boolean,
  p_reason text DEFAULT NULL
)
RETURNS public.item_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_staff public.profiles%ROWTYPE;
  v_item public.item_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'Unauthorized: only campus staff can moderate reports.';
  END IF;

  SELECT * INTO v_staff FROM public.profiles WHERE id = v_uid;
  PERFORM set_config('campusrecover.internal_rpc', 'true', true);

  UPDATE public.item_reports
  SET
    is_hidden_by_moderation = p_hide,
    moderation_reason = CASE WHEN p_hide THEN coalesce(nullif(trim(p_reason), ''), 'Hidden by campus moderator') ELSE NULL END
  WHERE id = p_item_id
  RETURNING * INTO v_item;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item report not found.';
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary)
  VALUES (
    v_uid,
    v_staff.display_name,
    'staff',
    CASE WHEN p_hide THEN 'item.hidden' ELSE 'item.restored' END,
    'item',
    v_item.id::text,
    format('%s "%s"', CASE WHEN p_hide THEN 'Hidden report' ELSE 'Restored report' END, v_item.title)
  );

  RETURN v_item;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Private Storage Buckets & Policies (Supabase Storage)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('item-photos', 'item-photos', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
      ('claim-evidence', 'claim-evidence', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO UPDATE
    SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

    -- Item photos: authenticated users can upload under their own user folder; authenticated can read signed URLs
    DROP POLICY IF EXISTS "item_photos_authenticated_select" ON storage.objects;
    CREATE POLICY "item_photos_authenticated_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'item-photos');

    DROP POLICY IF EXISTS "item_photos_owner_insert" ON storage.objects;
    CREATE POLICY "item_photos_owner_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'item-photos'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );

    -- Claim evidence: STRICTLY private to claimant owner or authorized staff
    DROP POLICY IF EXISTS "claim_evidence_owner_or_staff_select" ON storage.objects;
    CREATE POLICY "claim_evidence_owner_or_staff_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'claim-evidence'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );

    DROP POLICY IF EXISTS "claim_evidence_owner_insert" ON storage.objects;
    CREATE POLICY "claim_evidence_owner_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'claim-evidence'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END
$$;

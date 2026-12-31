-- Local development seed for Supabase CLI (`supabase db reset`).
-- Uses deterministic UUIDs strictly for local testing; never imported into Connected production data automatically.

DO $$
DECLARE
  v_student_1 uuid := '11111111-1111-4111-8111-111111111101';
  v_student_2 uuid := '11111111-1111-4111-8111-111111111102';
  v_staff_1   uuid := '22222222-2222-4222-8222-222222222201';
  v_item_found_1 uuid := '33333333-3333-4333-8333-333333333301';
  v_item_lost_1  uuid := '33333333-3333-4333-8333-333333333302';
BEGIN
  PERFORM set_config('campusrecover.allow_role_grant', 'true', true);

  INSERT INTO public.profiles (id, full_name, display_name, campus_email, department, role, avatar_initials)
  VALUES
    (v_student_1, 'Aarav Kulkarni', 'Aarav K.', 'aarav.k@nalandatech.edu.in', 'Computer Science & Engineering', 'student', 'AK'),
    (v_student_2, 'Diya Nair', 'Diya N.', 'diya.n@nalandatech.edu.in', 'Electronics & Communication', 'student', 'DN'),
    (v_staff_1, 'Rajeshwari Menon', 'Staff Desk (R. Menon)', 'security.desk@nalandatech.edu.in', 'Campus Security & Student Affairs', 'staff', 'RM')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.item_reports (
    id, kind, title, category, color, brand, description, campus_zone, area_hint, event_date, status, reporter_id, reporter_display_name
  )
  VALUES
    (
      v_item_found_1,
      'found',
      'Sony WH-1000XM4 Headphones in Charcoal Case',
      'Electronics',
      'Black',
      'Sony',
      'Found matte black wireless headphones inside a hard zip pouch near the second-floor quiet reading carrels.',
      'Central Library',
      '2nd Floor Quiet Reading Wing',
      CURRENT_DATE - 1,
      'open',
      v_staff_1,
      'Campus Security Desk'
    ),
    (
      v_item_lost_1,
      'lost',
      'Black Sony Wireless Headphones (XM4) with USB-C Cable',
      'Electronics',
      'Black',
      'Sony',
      'Left my Sony WH-1000XM4 headphones in a dark grey zip case after evening exam prep near the library windows.',
      'Central Library',
      '2nd Floor Window Carrels',
      CURRENT_DATE - 1,
      'open',
      v_student_1,
      'Aarav K.'
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.item_verification_secrets (item_id, reporter_id, verification_prompt)
  VALUES
    (v_item_found_1, v_staff_1, 'Name the sticker on the inner pouch mesh or last 4 digits of the serial label.')
  ON CONFLICT (item_id) DO NOTHING;
END
$$;

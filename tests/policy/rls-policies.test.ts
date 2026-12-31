import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const STUDENT_A = '11111111-1111-4111-8111-111111111101';
const STUDENT_B = '11111111-1111-4111-8111-111111111102';
const STAFF_1 = '22222222-2222-4222-8222-222222222201';
const ITEM_FOUND_1 = '33333333-3333-4333-8333-333333333301';

let db: PGlite;

async function asUser<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec('BEGIN');
  try {
    if (userId) {
      await db.exec(`SET LOCAL ROLE authenticated;`);
      await db.exec(`SELECT set_config('request.jwt.claim.sub', '${userId}', true);`);
    } else {
      await db.exec(`SET LOCAL ROLE anon_test;`);
      await db.exec(`SELECT set_config('request.jwt.claim.sub', '', true);`);
    }
    const result = await fn();
    await db.exec('COMMIT');
    return result;
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}

describe('PostgreSQL RLS, privilege, constraint & storage policy tests', () => {
  beforeAll(async () => {
    db = new PGlite();

    // Bootstrap Supabase-like roles & storage schema in PGlite so migrations + RLS + storage policies execute in real Postgres
    await db.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon_test') THEN
          CREATE ROLE anon_test NOLOGIN;
        END IF;
      END
      $$;

      CREATE SCHEMA IF NOT EXISTS storage;
      CREATE TABLE storage.buckets (
        id text PRIMARY KEY,
        name text NOT NULL,
        public boolean NOT NULL DEFAULT false,
        file_size_limit integer,
        allowed_mime_types text[]
      );
      CREATE TABLE storage.objects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id text NOT NULL REFERENCES storage.buckets(id),
        name text NOT NULL
      );
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

      CREATE OR REPLACE FUNCTION storage.foldername(name text)
      RETURNS text[]
      LANGUAGE sql IMMUTABLE
      AS $$
        SELECT string_to_array(name, '/');
      $$;
    `);

    const m1 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0001_initial_schema.sql'),
      'utf8',
    );
    const m2 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0002_rpc_and_storage.sql'),
      'utf8',
    );

    await db.exec(m1);
    await db.exec(m2);

    // Grant table/schema access to `authenticated` as Supabase PostgREST does
    await db.exec(`
      GRANT USAGE ON SCHEMA public, auth, storage TO authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
      GRANT SELECT, INSERT ON storage.objects TO authenticated;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth, storage TO authenticated;
    `);

    // Seed 2 students, 1 staff, 1 found item with private verification prompt
    await db.exec(`
      SELECT set_config('campusrecover.allow_role_grant', 'true', false);
      INSERT INTO public.profiles (id, full_name, display_name, campus_email, department, role, avatar_initials)
      VALUES
        ('${STUDENT_A}', 'Aarav Kulkarni', 'Aarav K.', 'aarav@nalandatech.edu.in', 'CSE', 'student', 'AK'),
        ('${STUDENT_B}', 'Diya Nair', 'Diya N.', 'diya@nalandatech.edu.in', 'ECE', 'student', 'DN'),
        ('${STAFF_1}', 'Rajeshwari Menon', 'Staff Desk', 'staff@nalandatech.edu.in', 'Security', 'staff', 'RM');

      INSERT INTO public.item_reports (
        id, kind, title, category, color, brand, description, campus_zone, area_hint, event_date, status, reporter_id, reporter_display_name
      )
      VALUES (
        '${ITEM_FOUND_1}', 'found', 'Sony WH-1000XM4 Headphones', 'Electronics', 'Black', 'Sony',
        'Found wireless headphones inside charcoal case at library.', 'Central Library', '2nd Floor', CURRENT_DATE, 'open', '${STAFF_1}', 'Staff Desk'
      );

      INSERT INTO public.item_verification_secrets (item_id, reporter_id, verification_prompt)
      VALUES ('${ITEM_FOUND_1}', '${STAFF_1}', 'Secret IEEE sticker inside zip mesh');
      SELECT set_config('campusrecover.allow_role_grant', 'false', false);
    `);
  });

  it('blocks role self-promotion on profiles', async () => {
    await expect(
      asUser(STUDENT_A, () =>
        db.exec(`UPDATE public.profiles SET role = 'staff' WHERE id = '${STUDENT_A}';`),
      ),
    ).rejects.toThrow(/row-level security|Role escalation/i);
  });

  it('prevents cross-user profile, secret prompt, and audit log snooping', async () => {
    const secrets = await asUser(STUDENT_A, () =>
      db.query(`SELECT * FROM public.item_verification_secrets WHERE item_id = '${ITEM_FOUND_1}';`),
    );
    expect(secrets.rows).toHaveLength(0);

    const otherProfiles = await asUser(STUDENT_A, () =>
      db.query(`SELECT * FROM public.profiles WHERE id = '${STUDENT_B}';`),
    );
    expect(otherProfiles.rows).toHaveLength(0);

    const auditRows = await asUser(STUDENT_A, () =>
      db.query(`SELECT * FROM public.audit_logs;`),
    );
    expect(auditRows.rows).toHaveLength(0);
  });

  it('prevents students from editing or moderating another user item report', async () => {
    const res = await asUser(STUDENT_A, () =>
      db.query(
        `UPDATE public.item_reports SET title = 'Tampered Title' WHERE id = '${ITEM_FOUND_1}' RETURNING id;`,
      ),
    );
    expect(res.rows).toHaveLength(0);
  });

  it('prevents non-staff from calling staff RPCs and blocks duplicate active/winning claims', async () => {
    // Student A submits a claim via RPC
    const claimRes = await asUser(STUDENT_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.submit_claim('${ITEM_FOUND_1}', NULL, 'Left my Sony XM4 headphones in reading hall yesterday.', 'IEEE sticker inside mesh');`,
      ),
    );
    const claimIdA = claimRes.rows[0].id;

    // Student A cannot submit a second active claim on the same item
    await expect(
      asUser(STUDENT_A, () =>
        db.query(
          `SELECT id FROM public.submit_claim('${ITEM_FOUND_1}', NULL, 'Duplicate active claim attempt with long text.', 'Duplicate');`,
        ),
      ),
    ).rejects.toThrow(/unique|duplicate/i);

    // Student B cannot read Student A's claim via RLS
    const snoopedClaims = await asUser(STUDENT_B, () =>
      db.query(`SELECT * FROM public.claims WHERE id = '${claimIdA}';`),
    );
    expect(snoopedClaims.rows).toHaveLength(0);

    // Student B submits competing claim
    const claimResB = await asUser(STUDENT_B, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.submit_claim('${ITEM_FOUND_1}', NULL, 'Actually I think these headphones are mine from 2nd floor.', 'Blue scratch on cup');`,
      ),
    );
    const claimIdB = claimResB.rows[0].id;

    // Student A cannot approve their own claim
    await expect(
      asUser(STUDENT_A, () =>
        db.query(`SELECT * FROM public.review_claim('${claimIdA}', 'approved', NULL, NULL);`),
      ),
    ).rejects.toThrow(/Unauthorized/i);

    // Staff approves Student A's claim -> auto-rejects Student B's competing claim & issues handover code
    const approvedRes = await asUser(STAFF_1, () =>
      db.query<{ status: string; handover_code: string }>(
        `SELECT status, handover_code FROM public.review_claim('${claimIdA}', 'approved', 'Verified sticker', NULL);`,
      ),
    );
    expect(approvedRes.rows[0].status).toBe('approved');
    expect(approvedRes.rows[0].handover_code).toHaveLength(6);

    const competing = await asUser(STAFF_1, () =>
      db.query<{ status: string }>(`SELECT status FROM public.claims WHERE id = '${claimIdB}';`),
    );
    expect(competing.rows[0].status).toBe('rejected');

    // Invalid handover code rejected
    await expect(
      asUser(STAFF_1, () =>
        db.query(`SELECT * FROM public.confirm_handover('${claimIdA}', 'BAD000');`),
      ),
    ).rejects.toThrow(/does not match/i);

    // Valid handover code completes return
    const handoverRes = await asUser(STAFF_1, () =>
      db.query<{ status: string }>(
        `SELECT status FROM public.confirm_handover('${claimIdA}', '${approvedRes.rows[0].handover_code}');`,
      ),
    );
    expect(handoverRes.rows[0].status).toBe('handed_over');

    // Closing claim before handover would fail; closing after handover succeeds
    const closedRes = await asUser(STAFF_1, () =>
      db.query<{ status: string }>(`SELECT status FROM public.close_claim_case('${claimIdA}');`),
    );
    expect(closedRes.rows[0].status).toBe('closed');
  });

  it('enforces private claim-evidence storage policies between students and staff', async () => {
    // Student A can insert under their own folder
    await asUser(STUDENT_A, () =>
      db.exec(
        `INSERT INTO storage.objects (bucket_id, name) VALUES ('claim-evidence', '${STUDENT_A}/receipt.png');`,
      ),
    );

    // Student B CANNOT insert under Student A's folder
    await expect(
      asUser(STUDENT_B, () =>
        db.exec(
          `INSERT INTO storage.objects (bucket_id, name) VALUES ('claim-evidence', '${STUDENT_A}/forged.png');`,
        ),
      ),
    ).rejects.toThrow(/row-level security/i);

    // Student B CANNOT read Student A's claim evidence
    const bReadsA = await asUser(STUDENT_B, () =>
      db.query(
        `SELECT * FROM storage.objects WHERE bucket_id = 'claim-evidence' AND name = '${STUDENT_A}/receipt.png';`,
      ),
    );
    expect(bReadsA.rows).toHaveLength(0);

    // Staff CAN read Student A's claim evidence
    const staffReadsA = await asUser(STAFF_1, () =>
      db.query(
        `SELECT * FROM storage.objects WHERE bucket_id = 'claim-evidence' AND name = '${STUDENT_A}/receipt.png';`,
      ),
    );
    expect(staffReadsA.rows).toHaveLength(1);
  });
});

# CampusRecover — Smart Campus Lost & Found

**CampusRecover** is a privacy-first, full-stack Lost & Found platform designed for Indian college campuses (seeded with fictional *Nalanda Institute of Technology* records). It pairs an ivory-and-navy SaaS interface with a transparent 6-factor matching engine, human-verified Security Desk handovers, and PostgreSQL Row-Level Security (RLS).

## Key Features & Engineering Highlights

- **Dual Architecture (Zero-Config Demo + Live Connected Mode):**
  - **Demo Mode:** Runs immediately with zero API keys or accounts using browser-local persistence, fictional campus data, simulated Student/Staff role switching, and one-click data reset.
  - **Connected Mode:** Uses real Supabase Auth, PostgreSQL RLS, private Storage buckets with signed URLs, and transactional `SECURITY DEFINER` RPCs. Demo role switching is completely disabled in Connected Mode, and backend errors never silently fall back to demo data.
- **Transparent Matching Engine (No Paid AI Required):**
  - Ranks opposite-kind (`lost` ↔ `found`) reports out of 100 points across **Category (25)**, **Color (15)**, **Brand/Model (15)**, **Campus Proximity Graph (15)**, **Date Proximity (15)**, and **Tokenized Description Overlap (15)**.
  - Displays full score breakdowns and matched evidence while enforcing human staff approval before handover.
- **Security & Privacy Controls:**
  - Private verification prompts isolated in `public.item_verification_secrets` so public browse queries cannot leak them.
  - Partial unique indexes (`uq_claim_active_per_claimant_item`, `uq_claim_single_winner_per_item`) prevent duplicate active or winning claims at the database level.
  - Trigger guards block profile role self-escalation and item ownership tampering.
  - Private `claim-evidence` storage bucket restricts access strictly to the claimant and authorized staff.
  - Client + PostgreSQL write rate limiting, strict MIME/size file checks (`JPEG`/`PNG`/`WebP` ≤ 2 MB), and XSS/script pattern sanitization.

See [docs/architecture.md](docs/architecture.md) for the system architecture and database ER diagrams.

## 2-Minute Demo Walkthrough

1. Open the app and inspect the interactive match preview on the landing page, then click **Explore Demo**.
2. Go to **Report Item** (`/report`), choose *I Lost Something*, enter **Casio fx-991ES Scientific Calculator** (`Electronics`, `Silver`, brand `Casio`, zone `Lecture Hall Complex (LHC)`), watch the **Live Match Preview** surface the seeded found calculator, and publish.
3. On the Item Detail page, review the 6-factor match breakdown and click **Submit Claim** on the matched found calculator with an ownership statement and identifying details.
4. Click **Staff View** in the top demo bar and open **Staff Desk** (`/staff`). Approve the pending Casio claim to generate a 6-character pickup code.
5. Open the **Handover Desk** tab, enter the generated pickup code, and click **Confirm Handover & Mark Returned**. Verify the updated analytics and **Audit History** log.
6. Click **Reset Sample Data** anytime to restore the initial campus records.

## Local Development & Testing

```bash
# 1. Install dependencies (uses committed package-lock.json)
npm ci

# 2. Start local dev server (Demo Mode works immediately)
npm run dev

# 3. Run TypeScript, ESLint, unit tests, and PostgreSQL RLS policy tests
npm run typecheck
npm run lint
npm test

# 4. Build for production & run Playwright E2E tests (1280px, 768px, 390px)
npm run build
npx playwright install chromium
npm run test:e2e
```

## Connected Mode Setup (Supabase)

1. Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable key:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
2. Verify migrations & apply schema to your linked Supabase project:
   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   npm run db:provision -- --apply
   ```
3. Promote designated campus staff accounts directly in SQL (role promotion is intentionally blocked from client APIs):
   ```sql
   SELECT set_config('campusrecover.allow_role_grant', 'true', true);
   UPDATE public.profiles SET role = 'staff' WHERE campus_email = 'security.desk@nalandatech.edu.in';
   ```

## Publish & Deploy Guide (Client Handoff)

Pre-configured for zero-cost static hosting on **Vercel** ([vercel.json](vercel.json)), **Netlify** ([netlify.toml](netlify.toml)), and **Cloudflare Pages** ([public/_redirects](public/_redirects)):

1. **Build settings:**
   - Build command: `npm run build`
   - Output directory: `dist`
   - Node version: `22` (or `20+`)
2. **Immediate Demo Deployment (No Env Vars Needed):**
   - Deploy branch `campusrecover-flagship` directly. Without environment variables, the site automatically starts in **Demo Mode** with full local workflows.
3. **Enabling Live Connected Mode Later:**
   - Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in your hosting provider's Environment Variables settings (never add a `service_role` key to client env vars).
   - Add your deployed production URL to **Supabase Dashboard → Authentication → URL Configuration** (`Site URL` and `Redirect URLs`).
   - Redeploy to switch default startup to **Connected Mode**.

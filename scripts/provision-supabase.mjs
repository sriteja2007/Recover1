#!/usr/bin/env node
/**
 * Automated Supabase Backend Provisioning & Verification Helper
 * Checks environment variables, validates migration files, and runs Supabase CLI push/link
 * when authorized and authenticated. Never prints secrets or modifies remote DBs without explicit --apply.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const migrationsDir = path.join(root, 'supabase', 'migrations');
const shouldApply = process.argv.includes('--apply');

function checkMigrations() {
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Missing migrations directory: ${migrationsDir}`);
  }
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  if (files.length === 0) {
    throw new Error('No SQL migration files found.');
  }
  console.log(`Verified ${files.length} SQL migration(s): ${files.join(', ')}`);
  return files;
}

function checkEnvConfig() {
  const envPath = path.join(root, '.env.local');
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (url && key) {
    console.log('Connected Mode environment variables detected in shell.');
    return true;
  }
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const hasUrl = /^VITE_SUPABASE_URL=.+/m.test(content);
    const hasKey = /^VITE_SUPABASE_PUBLISHABLE_KEY=.+/m.test(content);
    if (hasUrl && hasKey) {
      console.log('Connected Mode configuration detected in .env.local (values redacted).');
      return true;
    }
  }
  console.log('Connected Mode env variables not set yet (Demo Mode runs with zero config).');
  return false;
}

function main() {
  console.log('=== CampusRecover Supabase Provisioning Check ===');
  checkMigrations();
  checkEnvConfig();

  if (!shouldApply) {
    console.log('\nDry-run complete. To push migrations to a linked Supabase project:');
    console.log('  1. npx supabase login');
    console.log('  2. npx supabase link --project-ref <YOUR_PROJECT_REF>');
    console.log('  3. npm run db:provision -- --apply');
    return;
  }

  console.log('\nApplying database migrations via Supabase CLI...');
  execFileSync('npx', ['supabase', 'db', 'push'], { stdio: 'inherit', shell: process.platform === 'win32' });
  console.log('Migrations applied successfully.');
}

main();

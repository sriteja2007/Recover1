import type { AppMode } from '@/domain/models';
import type { ICampusRecoverRepository } from '@/domain/repository';
import { DemoRepository } from './demoRepository';
import { isSupabaseConfigured } from './supabaseClient';
import { SupabaseRepository } from './supabaseRepository';

const demoRepo = new DemoRepository();
const supabaseRepo = new SupabaseRepository();

export function getDefaultAppMode(): AppMode {
  if (typeof window !== 'undefined') {
    const requested = window.localStorage.getItem('campusrecover_preferred_mode');
    if (requested === 'demo') return 'demo';
    if (requested === 'connected' && isSupabaseConfigured()) return 'connected';
  }
  return isSupabaseConfigured() ? 'connected' : 'demo';
}

export function setPreferredAppMode(mode: AppMode): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('campusrecover_preferred_mode', mode);
  }
}

export function getRepository(mode: AppMode): ICampusRecoverRepository {
  return mode === 'connected' ? supabaseRepo : demoRepo;
}

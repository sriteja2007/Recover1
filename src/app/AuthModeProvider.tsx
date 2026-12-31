import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getDefaultAppMode,
  getRepository,
  setPreferredAppMode,
} from '@/data/repositoryFactory';
import { isSupabaseConfigured } from '@/data/supabaseClient';
import type { AppMode, UserProfile, UserRole } from '@/domain/models';
import type { ICampusRecoverRepository } from '@/domain/repository';

interface AuthModeContextValue {
  mode: AppMode;
  isSupabaseReady: boolean;
  repository: ICampusRecoverRepository;
  user: UserProfile | null;
  loadingUser: boolean;
  authError: string | null;
  unreadNotificationsCount: number;
  refreshUser: () => Promise<void>;
  refreshNotificationsCount: () => Promise<void>;
  switchAppMode: (nextMode: AppMode) => Promise<void>;
  switchDemoRole: (role: UserRole) => Promise<void>;
  resetDemoData: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthModeContext = createContext<AuthModeContextValue | null>(null);

export function AuthModeProvider({ children }: { children: ReactNode }) {
  const isSupabaseReady = isSupabaseConfigured();
  const [mode, setMode] = useState<AppMode>(getDefaultAppMode);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingUser, setLoadingUser] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);

  const repository = useMemo(() => getRepository(mode), [mode]);

  const refreshNotificationsCount = useCallback(async () => {
    try {
      const current = await repository.getCurrentUser();
      if (!current) {
        setUnreadNotificationsCount(0);
        return;
      }
      const list = await repository.listNotifications();
      setUnreadNotificationsCount(list.filter((n) => !n.isRead).length);
    } catch {
      // Non-blocking badge update
    }
  }, [repository]);

  const refreshUser = useCallback(async () => {
    setLoadingUser(true);
    setAuthError(null);
    try {
      const current = await repository.getCurrentUser();
      setUser(current);
      if (current) {
        const list = await repository.listNotifications();
        setUnreadNotificationsCount(list.filter((n) => !n.isRead).length);
      } else {
        setUnreadNotificationsCount(0);
      }
    } catch (err) {
      setUser(null);
      setAuthError(err instanceof Error ? err.message : 'Unable to connect to backend service.');
    } finally {
      setLoadingUser(false);
    }
  }, [repository]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const current = await repository.getCurrentUser();
        if (!active) return;
        setUser(current);
        setAuthError(null);
        if (current) {
          const list = await repository.listNotifications();
          if (active) setUnreadNotificationsCount(list.filter((n) => !n.isRead).length);
        } else {
          setUnreadNotificationsCount(0);
        }
      } catch (err) {
        if (!active) return;
        setUser(null);
        setAuthError(err instanceof Error ? err.message : 'Unable to connect to backend service.');
      } finally {
        if (active) setLoadingUser(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository]);

  const switchAppMode = useCallback(
    async (nextMode: AppMode) => {
      if (nextMode === 'connected' && !isSupabaseReady) {
        setAuthError(
          'Connected Mode requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.',
        );
        return;
      }
      setPreferredAppMode(nextMode);
      setMode(nextMode);
    },
    [isSupabaseReady],
  );

  const switchDemoRole = useCallback(
    async (role: UserRole) => {
      // Security invariant: demo role switching is strictly impossible in Connected Mode.
      if (mode !== 'demo' || !repository.switchDemoRole) {
        throw new Error('Role switching is disabled in Connected Mode.');
      }
      const nextUser = await repository.switchDemoRole(role);
      setUser(nextUser);
      await refreshNotificationsCount();
    },
    [mode, repository, refreshNotificationsCount],
  );

  const resetDemoData = useCallback(async () => {
    if (mode !== 'demo' || !repository.resetDemoData) return;
    await repository.resetDemoData();
    await refreshUser();
  }, [mode, repository, refreshUser]);

  const signOut = useCallback(async () => {
    await repository.signOut();
    await refreshUser();
  }, [repository, refreshUser]);

  return (
    <AuthModeContext.Provider
      value={{
        mode,
        isSupabaseReady,
        repository,
        user,
        loadingUser,
        authError,
        unreadNotificationsCount,
        refreshUser,
        refreshNotificationsCount,
        switchAppMode,
        switchDemoRole,
        resetDemoData,
        signOut,
      }}
    >
      {children}
    </AuthModeContext.Provider>
  );
}

export function useAuthMode(): AuthModeContextValue {
  const ctx = useContext(AuthModeContext);
  if (!ctx) throw new Error('useAuthMode must be used inside AuthModeProvider');
  return ctx;
}

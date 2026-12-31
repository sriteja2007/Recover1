import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  FilePlus2,
  LayoutDashboard,
  Menu,
  Moon,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { useTheme } from '@/app/ThemeProvider';
import { CAMPUS_INFO } from '@/domain/constants';
import { Badge, Button, cn } from '@/components/ui/primitives';

export function AppLayout({ children }: { children: ReactNode }) {
  const {
    mode,
    user,
    unreadNotificationsCount,
    switchDemoRole,
    resetDemoData,
    switchAppMode,
    isSupabaseReady,
    signOut,
  } = useAuthMode();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isLanding = location.pathname === '/';

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/browse', label: 'Browse', icon: Search },
    { to: '/report', label: 'Report Item', icon: FilePlus2 },
    { to: '/claims', label: 'Claims', icon: ShieldCheck },
    {
      to: '/activity',
      label: 'Activity',
      icon: Bell,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
    },
    { to: '/staff', label: 'Staff Desk', icon: UserCheck },
  ];

  async function handleResetDemo() {
    setResetting(true);
    try {
      await resetDemoData();
      if (location.pathname.startsWith('/items/')) {
        navigate('/browse');
      }
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5] text-[#0F1E36] dark:bg-[#091322] dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#059669] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Mode Transparency & Demo Role Switcher Bar */}
      <div
        className={cn(
          'border-b px-4 py-2 text-xs',
          mode === 'demo'
            ? 'border-[#1E3A5F] bg-[#0F1E36] text-slate-100'
            : 'border-emerald-800 bg-emerald-950 text-emerald-50',
        )}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {mode === 'demo' ? 'DEMO MODE (Simulated Local Data)' : 'CONNECTED MODE (Live Supabase)'}
            </span>
            <span className="text-slate-300">
              {mode === 'demo'
                ? 'Fictional campus records stored locally in your browser. Zero accounts required.'
                : 'Authenticated via Supabase Auth with PostgreSQL Row-Level Security.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'demo' ? (
              <>
                <div
                  role="group"
                  aria-label="Simulated demo role switcher"
                  className="inline-flex items-center rounded-lg border border-slate-700 bg-[#172944] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => void switchDemoRole('student')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                      user?.role === 'student'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white',
                    )}
                  >
                    Student View
                  </button>
                  <button
                    type="button"
                    onClick={() => void switchDemoRole('staff')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                      user?.role === 'staff'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white',
                    )}
                  >
                    Staff View
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleResetDemo()}
                  disabled={resetting}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-transparent px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  {resetting ? 'Resetting...' : 'Reset Sample Data'}
                </button>
                {isSupabaseReady ? (
                  <button
                    type="button"
                    onClick={() => void switchAppMode('connected')}
                    className="rounded-lg border border-emerald-500/40 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                  >
                    Use Live Backend
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void switchAppMode('demo')}
                  className="rounded-lg border border-emerald-600/50 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-900 cursor-pointer"
                >
                  Switch to Demo Mode
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="rounded-lg border border-emerald-600/50 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer"
                  >
                    Sign Out
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-[#E5E0D5] bg-[#FAF8F5]/95 backdrop-blur-md dark:border-[#223656] dark:bg-[#091322]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F1E36] text-emerald-400 shadow-xs dark:bg-emerald-500 dark:text-slate-950">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-[#0F1E36] dark:text-white leading-none">
                CampusRecover
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {CAMPUS_INFO.shortName}
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {navItems.map(({ to, label, icon: Icon, badge }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950 dark:font-semibold'
                      : 'text-slate-700 hover:bg-[#EFEAE0] hover:text-[#0F1E36] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                {badge ? (
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white dark:bg-slate-950 dark:text-emerald-300">
                    {badge}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {user ? (
              <div className="hidden items-center gap-2 rounded-xl border border-[#E5E0D5] bg-white px-2.5 py-1.5 dark:border-[#223656] dark:bg-[#111F35] sm:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1E36] text-[11px] font-bold text-emerald-300 dark:bg-emerald-500 dark:text-slate-950">
                  {user.avatarInitials}
                </span>
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-[#0F1E36] dark:text-white">{user.displayName}</p>
                  <p className="text-[10px] uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    {user.role}
                  </p>
                </div>
              </div>
            ) : (
              <Link to="/auth">
                <Button size="sm" variant="secondary">
                  Sign In
                </Button>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E0D5] bg-white text-[#0F1E36] hover:bg-[#F3EFE6] dark:border-[#223656] dark:bg-[#111F35] dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5E0D5] bg-white text-[#0F1E36] lg:hidden dark:border-[#223656] dark:bg-[#111F35] dark:text-slate-100 cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#E5E0D5] bg-white px-4 py-3 lg:hidden dark:border-[#223656] dark:bg-[#111F35]"
          >
            <div className="grid grid-cols-2 gap-2">
              {navItems.map(({ to, label, icon: Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium',
                      isActive
                        ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                        : 'bg-[#FAF8F5] text-slate-700 dark:bg-[#091322] dark:text-slate-200',
                    )
                  }
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </span>
                  {badge ? <Badge tone="emerald">{badge}</Badge> : null}
                </NavLink>
              ))}
            </div>
          </nav>
        ) : null}
      </header>

      <main
        id="main-content"
        className={cn('min-w-0 flex-1', isLanding ? '' : 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8')}
      >
        {children}
      </main>

      <footer className="border-t border-[#E5E0D5] bg-white/70 py-6 text-xs text-slate-600 dark:border-[#223656] dark:bg-[#0D192B] dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-semibold text-[#0F1E36] dark:text-slate-200">
              CampusRecover — {CAMPUS_INFO.name}
            </p>
            <p>{CAMPUS_INFO.securityDeskLocation}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>Privacy-first Lost &amp; Found • Human-verified handovers</span>
            <Badge tone={mode === 'demo' ? 'amber' : 'emerald'}>
              {mode === 'demo' ? 'Demo Mode' : 'Connected Mode'}
            </Badge>
          </div>
        </div>
      </footer>
    </div>
  );
}

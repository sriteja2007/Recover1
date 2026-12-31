import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Archive,
  Bell,
  Bookmark,
  CheckCheck,
  History,
  Moon,
  RotateCcw,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { useTheme } from '@/app/ThemeProvider';
import type { ItemReport, NotificationItem } from '@/domain/models';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SkeletonCard,
  cn,
} from '@/components/ui/primitives';
import { ItemCard } from '@/components/items/ItemCard';
import { ItemStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';

export function ActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'notifications';
  const [tab, setTab] = useState(initialTab);
  const { theme, toggleTheme } = useTheme();
  const { mode, user, loadingUser, repository, refreshNotificationsCount, resetDemoData } = useAuthMode();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [savedItems, setSavedItems] = useState<ItemReport[]>([]);
  const [myHistory, setMyHistory] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [notifs, savedIds, mine] = await Promise.all([
        repository.listNotifications(),
        repository.listSavedItemIds(),
        repository.listMyItems(),
      ]);
      setNotifications(notifs);
      setMyHistory(mine);

      const resolvedSaved = (
        await Promise.all(savedIds.map((id) => repository.getItemById(id)))
      ).filter((item): item is ItemReport => item !== null);
      setSavedItems(resolvedSaved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activity hub.');
    } finally {
      setLoading(false);
    }
  }, [repository, user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    void (async () => {
      try {
        const [notifs, savedIds, mine] = await Promise.all([
          repository.listNotifications(),
          repository.listSavedItemIds(),
          repository.listMyItems(),
        ]);
        if (!active) return;
        setNotifications(notifs);
        setMyHistory(mine);
        const resolvedSaved = (
          await Promise.all(savedIds.map((id) => repository.getItemById(id)))
        ).filter((item): item is ItemReport => item !== null);
        if (!active) return;
        setSavedItems(resolvedSaved);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load activity hub.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository, user]);

  function handleTabChange(next: string) {
    setTab(next);
    setSearchParams({ tab: next });
  }

  async function handleMarkRead(id: string) {
    await repository.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    await refreshNotificationsCount();
  }

  async function handleMarkAllRead() {
    await repository.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await refreshNotificationsCount();
  }

  async function handleRemoveSaved(itemId: string) {
    await repository.toggleSaveItem(itemId);
    setSavedItems((prev) => prev.filter((item) => item.id !== itemId));
  }

  async function handleArchiveReport(itemId: string) {
    await repository.archiveItem(itemId);
    await loadActivity();
  }

  if (!user && !loadingUser) {
    return (
      <EmptyState
        icon={<UserCircle2 className="h-6 w-6" />}
        title="Sign in to view activity"
        description="Notifications, saved items, report history, and profile preferences require an active session."
        action={
          <Link to="/auth">
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Personal Hub"
        title="Notifications, Saved Items & Profile"
        description="Stay updated on match alerts, review bookmarked items, manage past reports, and inspect your campus account."
      />

      {error ? (
        <AlertBanner
          tone="error"
          title="Could not load activity"
          message={error}
          action={
            <Button size="sm" variant="outline" onClick={() => void loadActivity()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <Tabs.Root value={tab} onValueChange={handleTabChange}>
        <Tabs.List
          aria-label="Activity sections"
          className="flex flex-wrap gap-2 border-b border-[#E5E0D5] pb-3 dark:border-[#223656]"
        >
          {[
            { id: 'notifications', label: `Notifications (${unreadCount})`, icon: Bell },
            { id: 'saved', label: `Saved Items (${savedItems.length})`, icon: Bookmark },
            { id: 'history', label: `Report History (${myHistory.length})`, icon: History },
            { id: 'profile', label: 'Profile & Preferences', icon: UserCircle2 },
          ].map(({ id, label, icon: Icon }) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer',
                tab === id
                  ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                  : 'border border-[#E5E0D5] bg-white text-slate-700 hover:bg-[#F3EFE6] dark:border-[#223656] dark:bg-[#111F35] dark:text-slate-200',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="notifications" className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Match &amp; Claim Alerts</h2>
            {unreadCount > 0 ? (
              <Button size="sm" variant="outline" onClick={() => void handleMarkAllRead()}>
                <CheckCheck className="h-4 w-4" />
                Mark All Read
              </Button>
            ) : null}
          </div>

          {loading ? (
            <SkeletonCard />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" />}
              title="No notifications yet"
              description="You will receive alerts when a match appears or when staff review your claims."
            />
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <Card
                  key={n.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center',
                    !n.isRead && 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20',
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!n.isRead ? <Badge tone="emerald">Unread</Badge> : <Badge tone="neutral">Read</Badge>}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {n.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#0F1E36] dark:text-white">{n.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {n.relatedItemId ? (
                      <Link to={`/items/${n.relatedItemId}`}>
                        <Button size="sm" variant="outline">
                          Open Item
                        </Button>
                      </Link>
                    ) : null}
                    {!n.isRead ? (
                      <Button size="sm" variant="ghost" onClick={() => void handleMarkRead(n.id)}>
                        Mark Read
                      </Button>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="saved" className="mt-6">
          {savedItems.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-5 w-5" />}
              title="No saved items"
              description="Bookmark items while browsing to monitor updates or compare details later."
              action={
                <Link to="/browse">
                  <Button variant="outline">Browse Items</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {savedItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isSaved
                  onToggleSave={(id) => void handleRemoveSaved(id)}
                />
              ))}
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="history" className="mt-6 space-y-3">
          {myHistory.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No report history"
              description="Lost and found reports you publish will appear here."
              action={
                <Link to="/report">
                  <Button>Create Report</Button>
                </Link>
              }
            />
          ) : (
            myHistory.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindBadge kind={item.kind} />
                    <ItemStatusBadge status={item.status} />
                  </div>
                  <Link
                    to={`/items/${item.id}`}
                    className="block text-base font-bold text-[#0F1E36] hover:underline dark:text-white"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {item.campusZone} · {item.areaHint} · {item.eventDate}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link to={`/items/${item.id}`}>
                    <Button size="sm" variant="outline">
                      View Details
                    </Button>
                  </Link>
                  {['open', 'matched'].includes(item.status) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleArchiveReport(item.id)}
                    >
                      <Archive className="h-4 w-4" />
                      Archive
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </Tabs.Content>

        <Tabs.Content value="profile" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F1E36] text-base font-bold text-emerald-300">
                  {user?.avatarInitials}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#0F1E36] dark:text-white">
                    {user?.fullName}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{user?.campusEmail}</p>
                </div>
              </div>
              <dl className="space-y-2 border-t border-[#E5E0D5] pt-4 text-sm dark:border-[#223656]">
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Public Display Name</dt>
                  <dd className="font-semibold">{user?.displayName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Department</dt>
                  <dd className="font-semibold">{user?.department}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Authorized Role</dt>
                  <dd>
                    <Badge tone={user?.role === 'staff' ? 'emerald' : 'navy'}>
                      {user?.role.toUpperCase()}
                    </Badge>
                  </dd>
                </div>
              </dl>
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="text-base font-bold text-[#0F1E36] dark:text-white">
                Workspace &amp; Accessibility Preferences
              </h2>
              <div className="flex items-center justify-between rounded-xl border border-[#E5E0D5] p-3.5 dark:border-[#223656]">
                <div>
                  <p className="text-sm font-semibold">Appearance Theme</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current: {theme === 'light' ? 'Ivory & Navy (Light)' : 'Midnight Navy (Dark)'}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={toggleTheme}>
                  {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  Toggle Theme
                </Button>
              </div>

              {mode === 'demo' ? (
                <div className="flex items-center justify-between rounded-xl border border-[#E5E0D5] p-3.5 dark:border-[#223656]">
                  <div>
                    <p className="text-sm font-semibold">Reset Sample Campus Data</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Restore initial seeded reports, claims, and notifications.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void resetDemoData().then(() => loadActivity())}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </Button>
                </div>
              ) : null}
            </Card>
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

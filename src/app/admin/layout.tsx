'use client';

import React, { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  ChevronRight,
  Command as CommandIcon,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
} from 'lucide-react';
import { auth, getUserProfile } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  ADMIN_NAV_GROUPS,
  findAdminNavGroup,
  findAdminNavItem,
  isAdminRouteActive,
  type AdminNavItem,
} from '@/components/admin/admin-navigation';
import { AdminCommandPalette } from '@/components/admin/AdminCommandPalette';
import { AdminThemeToggle, useAdminTheme } from '@/components/admin/AdminThemeToggle';

const SIDEBAR_STORAGE_KEY = 'glaura-admin-sidebar-collapsed';

interface AdminLayoutProps {
  children: ReactNode;
}

function initialsFrom(value?: string | null) {
  if (!value) return 'GA';
  const parts = value
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase());
  return parts.join('') || 'GA';
}

function AdminBootScreen() {
  return (
    <div className="admin-shell flex min-h-dvh items-center justify-center bg-admin-content-background p-6">
      <div className="flex flex-col items-center gap-6 text-center">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-400 shadow-xl shadow-primary/25">
          <Sparkles className="h-7 w-7 text-white" />
          <span className="absolute inset-0 animate-ping rounded-2xl bg-primary/20" />
        </div>
        <div className="space-y-2">
          <p className="text-lg font-semibold tracking-tight">Glaura Admin</p>
          <p className="text-sm text-muted-foreground">Зареждаме работното пространство…</p>
        </div>
        <div className="h-1 w-48 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/2 animate-[admin-loading_1.2s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-primary to-fuchsia-500" />
        </div>
      </div>
    </div>
  );
}

function NavLink({
  item,
  collapsed,
  active,
  onNavigate,
}: {
  item: AdminNavItem;
  collapsed: boolean;
  active: boolean;
  onNavigate?: () => void;
}) {
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-all duration-200',
        collapsed && 'justify-center px-0',
        active
          ? 'bg-primary/10 text-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.65)] dark:bg-primary/15 dark:shadow-none'
          : 'text-admin-sidebar-foreground/80 hover:bg-muted/70 hover:text-foreground'
      )}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-primary to-fuchsia-500" />
      )}
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent transition-colors',
          active
            ? 'border-primary/20 bg-primary/10 text-primary'
            : 'text-muted-foreground group-hover:border-border/70 group-hover:bg-background group-hover:text-foreground'
        )}
      >
        <item.icon className="h-[18px] w-[18px]" />
      </span>
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="text-xs">
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { theme, toggle: toggleTheme, mounted: themeMounted } = useAdminTheme();

  const [isLoading, setIsLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [account, setAccount] = useState<{ name: string; email: string } | null>(null);

  const currentItem = useMemo(() => findAdminNavItem(pathname), [pathname]);
  const currentGroup = useMemo(() => findAdminNavGroup(pathname), [pathname]);
  const pageTitle = currentItem?.label ?? 'Табло';

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (stored === '1') setIsSidebarCollapsed(true);
    } catch {
      /* localStorage can be unavailable in private mode */
    }
  }, []);

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (user) {
          try {
            const profile = await getUserProfile(user.uid);
            if (profile?.role === 'admin') {
              setIsAuthorized(true);
              setAccount({
                name: profile.name || profile.displayName || user.displayName || 'Администратор',
                email: profile.email || user.email || '',
              });
            } else {
              toast({
                title: 'Достъп отказан',
                description: 'Нямате права за достъп до административния панел.',
                variant: 'destructive',
              });
              router.replace('/');
            }
          } catch {
            toast({
              title: 'Грешка при проверка на права',
              description: 'Неуспешно извличане на потребителски данни.',
              variant: 'destructive',
            });
            router.replace('/');
          } finally {
            setIsLoading(false);
          }
        } else {
          toast({
            title: 'Необходимо е удостоверяване',
            description: 'Моля, влезте, за да достъпите административния панел.',
          });
          router.replace('/login');
          setIsLoading(false);
        }
      });
    } catch (error) {
      console.error('Admin auth listener could not start:', error);
      setIsLoading(false);
    }
    return () => unsubscribe();
  }, [router, toast]);

  const handleLogout = useCallback(async () => {
    try {
      await signOut(auth);
      toast({ title: 'Успешен изход', description: 'Излязохте от системата.' });
      router.replace('/login');
    } catch {
      toast({ title: 'Грешка при изход', variant: 'destructive' });
    }
  }, [router, toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        setIsPaletteOpen((open) => !open);
      } else if (key === 'b') {
        event.preventDefault();
        setSidebarCollapsed(!isSidebarCollapsed);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSidebarCollapsed, setSidebarCollapsed]);

  if (isLoading) return <AdminBootScreen />;
  if (!isAuthorized) return null;

  const renderSidebar = (collapsed: boolean) => (
    <>
      <div className={cn('flex items-center px-3 pb-2 pt-1', collapsed ? 'justify-center' : 'gap-3')}>
        <Link
          href="/admin"
          onClick={() => setIsMobileMenuOpen(false)}
          className="group flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          aria-label="Glaura Admin — табло"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-rose-400 shadow-lg shadow-primary/25 transition-transform duration-300 group-hover:scale-105">
            <Sparkles className="h-[18px] w-[18px] text-white" />
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-tight tracking-tight">Glaura</span>
              <span className="block truncate text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Admin console
              </span>
            </span>
          )}
        </Link>
      </div>

      <div className="admin-scroll mt-2 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3">
        <div className="space-y-5">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1">
              {collapsed ? (
                <div className="mx-auto my-2 h-px w-7 bg-border/70" />
              ) : (
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                  {group.label}
                </p>
              )}
              <nav className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink
                    key={item.href}
                    item={item}
                    collapsed={collapsed}
                    active={isAdminRouteActive(pathname, item.href)}
                    onNavigate={() => setIsMobileMenuOpen(false)}
                  />
                ))}
              </nav>
            </div>
          ))}
        </div>
      </div>

      <div className={cn('border-t border-border/70 p-2', collapsed && 'px-1')}>
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl border border-border/60 bg-background/60 p-2',
            collapsed && 'flex-col border-0 bg-transparent p-0'
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary/15 to-fuchsia-500/15 text-[11px] font-semibold text-primary ring-1 ring-inset ring-primary/20">
            {initialsFrom(account?.name)}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{account?.name || 'Администратор'}</p>
              <p className="truncate text-[11px] text-muted-foreground">{account?.email}</p>
            </div>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label="Изход"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side={collapsed ? 'right' : 'top'} className="text-xs">
              Изход
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </>
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="admin-shell flex h-dvh overflow-hidden bg-admin-content-background text-foreground">
        <aside
          className={cn(
            'relative z-20 hidden shrink-0 flex-col border-r border-border/70 bg-admin-sidebar-background/95 shadow-[1px_0_0_0_rgba(15,23,42,0.02)] backdrop-blur-xl transition-[width] duration-300 ease-out md:flex',
            isSidebarCollapsed ? 'w-[76px]' : 'w-[268px]'
          )}
        >
          {renderSidebar(isSidebarCollapsed)}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="z-10 flex h-16 shrink-0 items-center gap-2 border-b border-border/70 bg-admin-topbar-background/85 px-3 backdrop-blur-xl md:gap-3 md:px-5">
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl md:hidden" aria-label="Отвори менюто">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="flex w-[300px] flex-col border-r-border/70 p-0">
                <SheetTitle className="sr-only">Административна навигация</SheetTitle>
                {renderSidebar(false)}
              </SheetContent>
            </Sheet>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarCollapsed(!isSidebarCollapsed)}
              aria-label={isSidebarCollapsed ? 'Отвори страничната лента' : 'Затвори страничната лента'}
              className="hidden h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground md:inline-flex"
            >
              {isSidebarCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
            </Button>

            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span className="hidden sm:inline">Админ</span>
                <ChevronRight className="hidden h-3 w-3 sm:inline" />
                <span className="hidden truncate text-muted-foreground/80 sm:inline">{currentGroup?.label ?? 'Преглед'}</span>
              </div>
              <h1 className="truncate text-[15px] font-semibold leading-tight tracking-tight md:text-base">{pageTitle}</h1>
            </div>

            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              className="ml-auto hidden h-9 w-56 items-center gap-2 rounded-xl border border-border/70 bg-background/70 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-background hover:text-foreground lg:flex xl:w-64"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Търсене в панела…</span>
              <kbd className="ml-auto inline-flex items-center gap-0.5 rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground">
                <CommandIcon className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsPaletteOpen(true)}
              className="ml-auto h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground lg:hidden"
              aria-label="Търсене"
            >
              <Search className="h-[18px] w-[18px]" />
            </Button>

            <div className="flex items-center gap-1">
              <AdminThemeToggle theme={theme} onToggle={toggleTheme} mounted={themeMounted} />
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden h-9 gap-1.5 rounded-xl px-2.5 text-muted-foreground hover:text-foreground sm:inline-flex"
              >
                <Link href="/" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  <span className="hidden xl:inline">Към сайта</span>
                </Link>
              </Button>
            </div>
          </header>

          <main className="admin-scroll flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1560px] px-4 py-5 sm:px-5 md:py-6 lg:px-8">{children}</div>
          </main>
        </div>

        <AdminCommandPalette
          open={isPaletteOpen}
          onOpenChange={setIsPaletteOpen}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
        />
      </div>
    </TooltipProvider>
  );
}

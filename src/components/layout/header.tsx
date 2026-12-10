
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useEffect, type ReactNode, useCallback } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet';
import { Menu, Sparkles as AppIcon, User, LogOut, Bell, LogIn, Sun, Moon, LayoutDashboard, Laptop, Smartphone, Flame, Gift } from 'lucide-react';
import { auth, getUserProfile, getUserNotifications, markAllUserNotificationsAsRead, markNotificationAsRead, firestore } from '@/lib/firebase';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, onSnapshot, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import type { Notification } from '@/types';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { formatDistanceToNow } from 'date-fns/formatDistanceToNow';
import { bg } from 'date-fns/locale/bg';
import { Badge } from '@/components/ui/badge';
import { setCookie, getCookie, deleteCookie } from '@/lib/cookies';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { mapNotification } from '@/utils/mappers';
import { isChristmasCalendarActive } from '@/lib/christmas-calendar';
// DropdownMenu components are no longer needed here for profile

const navItems = [
  { href: '/', label: 'Начало' },
  { href: '/salons', label: 'Салони' },
  { href: '/contact', label: 'Контакти' },
];

const THEME_COOKIE_KEY = 'glowy-theme';
const APP_NAME = 'Glaura';

export function Header() {
  const router = useRouter();
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [themeSetting, setThemeSetting] = useState<'light' | 'dark' | 'system'>('system');
  const [isMobileView, setIsMobileView] = useState(false);
  const [dailyCheckInEnabled, setDailyCheckInEnabled] = useState(true);
  const [christmasCalendarEnabled, setChristmasCalendarEnabled] = useState(true);
  const [christmasCalendarActive, setChristmasCalendarActive] = useState(false);

  useEffect(() => {
    // Theme initialization
    if (typeof window !== 'undefined') {
      const savedTheme = getCookie(THEME_COOKIE_KEY) || 'system';
      setThemeSetting(savedTheme as 'light' | 'dark' | 'system');

      const handleResize = () => {
        setIsMobileView(window.innerWidth < 768); // Using Tailwind's 'md' breakpoint
      };
      handleResize();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);
  
  const applyTheme = useCallback((theme: 'light' | 'dark') => {
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.classList.add(theme);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (themeSetting === 'system') {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        applyTheme(mediaQuery.matches ? 'dark' : 'light');
        const handleChange = (e: MediaQueryListEvent) => applyTheme(e.matches ? 'dark' : 'light');
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
      } else {
        applyTheme(themeSetting);
      }
    }
  }, [themeSetting, applyTheme]);
  

  // Load the global Daily Check-in and Christmas calendar settings from the admin panel.
  useEffect(() => {
    if (!firestore || !firestore.type) {
      setChristmasCalendarActive(isChristmasCalendarActive(new Date()));
      return;
    }
    let isMounted = true;

    setChristmasCalendarActive(isChristmasCalendarActive(new Date()));

    getDoc(doc(firestore, 'settings', 'websiteSettings'))
      .then((snapshot) => {
        if (!isMounted) return;
        if (snapshot.exists()) {
          const data = snapshot.data();
          setDailyCheckInEnabled(data.dailyCheckInEnabled !== false);
          setChristmasCalendarEnabled(data.christmasCalendarEnabled !== false);
        }
      })
      .catch((error) => {
        console.debug('Could not load check-in settings:', error);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSetTheme = useCallback((theme: 'light' | 'dark' | 'system') => {
    setThemeSetting(theme);
    setCookie(THEME_COOKIE_KEY, theme, 365);
    if(theme !== 'system') {
      toast({
        title: 'Темата е променена',
        description: `Темата е успешно сменена на ${theme === 'dark' ? 'тъмна' : 'светла'}.`,
      });
    }
  }, [toast]);


  // Auth and real-time notifications listener
  useEffect(() => {
    let unsubscribeNotifications: () => void = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      // Clean up previous notification listener
      if (unsubscribeNotifications) {
        unsubscribeNotifications();
      }

      setCurrentUser(user);
      if (user) {
        try {
          const profile = await getUserProfile(user.uid);
          setUserRole(profile?.role || null);
          if (typeof window !== 'undefined') {
            localStorage.setItem('isUserLoggedIn', 'true');
          }
          
          // Set up real-time listener for notifications
          const notificationsQuery = query(
            collection(firestore, 'notifications'),
            where('userId', '==', user.uid),
            orderBy('createdAt', 'desc'),
            limit(20)
          );
          
          unsubscribeNotifications = onSnapshot(notificationsQuery, (querySnapshot) => {
              const userNotifications = querySnapshot.docs.map(doc => mapNotification({ id: doc.id, ...doc.data() }));
              setNotifications(userNotifications);
              setUnreadCount(userNotifications.filter(n => !n.read).length);
          }, (error) => {
              console.error("Error with real-time notifications listener:", error);
              setNotifications([]);
              setUnreadCount(0);
          });

        } catch (error) {
            console.error("Error fetching user profile in Header:", error);
            setUserRole(null);
            if (typeof window !== 'undefined') {
              localStorage.removeItem('isUserLoggedIn');
            }
        }
      } else {
        setUserRole(null);
        setNotifications([]);
        setUnreadCount(0);
        if (typeof window !== 'undefined') {
          localStorage.removeItem('isUserLoggedIn');
        }
      }
      setIsLoading(false);
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeNotifications) {
        unsubscribeNotifications();
      }
    };
  }, []);


  const isLoggedIn = !!currentUser;

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUserRole(null);
      setNotifications([]);
      setUnreadCount(0);
      setIsMobileMenuOpen(false);
      setIsPopoverOpen(false);
      if (typeof window !== 'undefined') {
          localStorage.removeItem('isUserLoggedIn');
      }
      router.push('/login');
    } catch (error) {
      console.error("Error signing out: ", error);
    }
  };

  const handleOpenPopover = async () => {
    setIsPopoverOpen(true);
    if (unreadCount > 0 && currentUser?.uid) {
      try {
        await markAllUserNotificationsAsRead(currentUser.uid);
        // No need to manually fetch, the listener will update the UI
      } catch (error) {
          console.error("Error marking notifications as read:", error);
      }
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!currentUser?.uid) return;
    if (!notification.read) {
        try {
            await markNotificationAsRead(notification.id);
            // No need to manually fetch, the listener will update the UI
        } catch (error) {
            console.error("Error marking single notification as read:", error);
        }
    }
    if (notification.link) {
      if (notification.type === 'new_contact_admin') {
        notification.link = '/admin/contacts';
      }
      router.push(notification.link);
    }
    setIsPopoverOpen(false);
    setIsMobileMenuOpen(false);
  };


  if (isLoading) {
    return (
      <header className="sticky top-0 z-50 w-full border-b border-border/60 glass-header shadow-sm">
        <div className="container flex h-16 items-center px-6">
          <div className="mr-6 flex items-center space-x-2.5">
            <Skeleton className="h-8 w-8 rounded-xl" />
            <Skeleton className="h-6 w-24 rounded-lg" />
          </div>
          <div className="hidden md:flex flex-1 items-center space-x-2">
            <Skeleton className="h-9 w-20 rounded-xl" />
            <Skeleton className="h-9 w-20 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
          <div className="flex flex-1 items-center justify-end space-x-2 md:flex-initial">
             <Skeleton className="h-9 w-9 rounded-xl" />
             <Skeleton className="h-9 w-9 rounded-xl" />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/60 glass-header shadow-sm transition-all">
      <div className="container flex h-16 items-center px-6">
        <Link href="/" className="mr-6 flex items-center space-x-2.5 group">
          <div className="p-1.5 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-all duration-300 shadow-sm">
            <AppIcon className="h-5 w-5" />
          </div>
          <span className="font-extrabold sm:inline-block text-xl tracking-tight bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">
            {APP_NAME}
          </span>
        </Link>

        <nav className="hidden flex-1 items-center space-x-1.5 md:flex pr-4">
          {navItems.map((item) => (
            <Button key={item.label} variant="ghost" asChild className="rounded-xl font-medium text-sm text-foreground/80 hover:text-foreground hover:bg-primary/10 transition-colors">
              <Link href={item.href}>{item.label}</Link>
            </Button>
          ))}
          {isLoggedIn && (userRole === 'business' || userRole === 'business+') && (
            <Button variant="ghost" asChild className="rounded-xl font-medium text-sm text-primary hover:bg-primary/10 transition-colors">
              <Link href="/business/manage">Управление на Бизнеса</Link>
            </Button>
          )}
        </nav>

        <div className="flex flex-1 items-center justify-end space-x-2 md:flex-initial">
          {themeSetting !== null && (
             <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Смяна на тема">
                  {themeSetting === 'dark' ? (
                    <Moon className="h-5 w-5 rotate-0 scale-100 transition-all text-gray-200 dark:text-gray-200" />
                  ) : themeSetting === 'light' ? (
                    <Sun className="h-5 w-5 rotate-0 scale-100 transition-all text-yellow-500 dark:text-yellow-500" />
                   ) : (
                      isMobileView ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />
                    )}
                  <span className="sr-only">Смяна на тема</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-2xl border-border/70 shadow-xl bg-popover/95 backdrop-blur-md p-1.5 min-w-[140px]">
                <DropdownMenuItem onClick={() => handleSetTheme('light')} className="rounded-xl cursor-pointer">
                  Светла
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleSetTheme('dark')} className="rounded-xl cursor-pointer">
                  Тъмна
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleSetTheme('system')} className="rounded-xl cursor-pointer">Системна</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {isLoggedIn && dailyCheckInEnabled && (
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex rounded-xl text-xs font-bold text-orange-500 hover:bg-orange-500/10 hover:text-orange-600 transition-colors px-2.5">
              <Link href="/account#daily-checkin" title="Daily Check-in">
                <Flame className="h-4 w-4 mr-1 text-orange-500 animate-pulse" />
                Check-in
              </Link>
            </Button>
          )}

          {isLoggedIn && christmasCalendarEnabled && christmasCalendarActive && (
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 hover:text-red-700 transition-colors px-2.5">
              <Link href="/account#christmas-calendar" title="Коледен календар">
                <Gift className="h-4 w-4 mr-1 text-red-500" />
                Коледен
              </Link>
            </Button>
          )}

          {isLoggedIn && userRole === 'admin' && (
            <Button variant="ghost" size="icon" asChild className="hidden md:inline-flex rounded-xl">
              <Link href="/admin" aria-label="Админ панел">
                <LayoutDashboard className="h-5 w-5" />
              </Link>
            </Button>
          )}

          {isLoggedIn && (
             <Popover open={isPopoverOpen} onOpenChange={(open) => {
                if (open) {
                  handleOpenPopover();
                } else {
                  setIsPopoverOpen(false);
                }
              }}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative rounded-xl">
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="absolute -top-1 -right-1 h-4 w-4 p-0 flex items-center justify-center text-[10px] font-bold rounded-full shadow-sm"
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </Badge>
                  )}
                  <span className="sr-only">Отвори известия</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0 rounded-2xl border-border/70 shadow-xl bg-popover/95 backdrop-blur-md overflow-hidden" align="end">
                <div className="p-4 font-bold border-b border-border/50 bg-muted/20 text-sm">Известия</div>
                <ScrollArea className="h-[300px]">
                  {notifications.length === 0 ? (
                    <p className="p-6 text-sm text-muted-foreground text-center">Няма нови известия.</p>
                  ) : (
                    <div className="divide-y">
                      {notifications.map((notification) => (
                        <div
                          key={notification.id}
                          onClick={() => handleNotificationClick(notification)}
                          className={`p-3 hover:bg-muted cursor-pointer ${
                            !notification.read ? 'font-semibold bg-secondary/50' : ''
                          }`}
                        >
                          <p className="text-sm leading-tight">{notification.message}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {notification.createdAt
                              ? (notification.createdAt as any).seconds
                                ? formatDistanceToNow(new Date((notification.createdAt as any).seconds * 1000), { addSuffix: true, locale: bg })
                                : formatDistanceToNow(new Date(notification.createdAt as string), { addSuffix: true, locale: bg })
                              : 'Преди малко'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
                 {notifications.length > 0 && (
                    <div className="p-2 border-t text-center">
                        <Button variant="link" size="sm" onClick={() => {setIsPopoverOpen(false); router.push('/notifications')}}>
                            Виж всички
                        </Button>
                    </div>
                )}
              </PopoverContent>
            </Popover>
          )}

          {isLoggedIn ? (
            <>
              <Button variant="outline" asChild className="hidden md:inline-flex">
                <Link href="/account">
                  <User className="mr-2 h-4 w-4" /> Профил
                </Link>
              </Button>
              <Button variant="ghost" size="icon" onClick={handleLogout} className="hidden md:inline-flex" aria-label="Изход">
                <LogOut className="h-5 w-5 text-destructive" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" asChild className="hidden md:inline-flex">
                <Link href="/login"><LogIn className="mr-2 h-4 w-4" />Вход</Link>
              </Button>
              <Button variant="default" asChild className="hidden md:inline-flex">
                <Link href="/register">Регистрация</Link>
              </Button>
            </>
          )}

          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Отвори менюто">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[400px]">
              <SheetTitle className="sr-only">Меню за навигация</SheetTitle>
              <nav className="flex flex-col space-y-2 mt-6">
                {navItems.map((item) => (
                  <Button key={item.label} variant="ghost" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                    <Link href={item.href}>{item.label}</Link>
                  </Button>
                ))}
                {isLoggedIn && (userRole === 'business' || userRole === 'business+') && (
                   <Button variant="ghost" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                    <Link href="/business/manage">Управление на Бизнеса</Link>
                  </Button>
                )}
                {isLoggedIn && userRole === 'admin' && (
                  <Button variant="ghost" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                    <Link href="/admin">Админ панел</Link>
                  </Button>
                )}

                <hr className="my-2"/>

                {isLoggedIn ? (
                  <>
                    {dailyCheckInEnabled && (
                      <Button variant="ghost" asChild className="justify-start text-base py-3 text-orange-500 hover:text-orange-600 hover:bg-orange-500/10 font-bold" onClick={() => setIsMobileMenuOpen(false)}>
                          <Link href="/account#daily-checkin">
                              <Flame className="mr-2 h-5 w-5 text-orange-500" /> Daily Check-in
                          </Link>
                      </Button>
                    )}
                    {christmasCalendarEnabled && christmasCalendarActive && (
                      <Button variant="ghost" asChild className="justify-start text-base py-3 text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-500/10 font-bold" onClick={() => setIsMobileMenuOpen(false)}>
                          <Link href="/account#christmas-calendar">
                              <Gift className="mr-2 h-5 w-5 text-red-500" /> Коледен календар
                          </Link>
                      </Button>
                    )}
                    <Button variant="outline" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                        <Link href="/account">
                            <User className="mr-2 h-4 w-4" /> Профил
                        </Link>
                    </Button>
                    <Button variant="ghost" onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }} className="justify-start text-base py-3 text-destructive hover:text-destructive">
                        <LogOut className="mr-2 h-4 w-4" /> Изход
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                        <Link href="/login"><LogIn className="mr-2 h-4 w-4" />Вход</Link>
                    </Button>
                    <Button variant="default" asChild className="justify-start text-base py-3" onClick={() => setIsMobileMenuOpen(false)}>
                        <Link href="/register">Регистрация</Link>
                    </Button>
                  </>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}


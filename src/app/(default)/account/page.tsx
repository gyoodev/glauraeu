'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { UserProfileForm } from '@/components/user/user-profile-form';
import { BookingHistoryItem } from '@/components/user/booking-history-item';
import { ReviewCard } from '@/components/salon/review-card';
import { SalonCard } from '@/components/salon/salon-card';
import { DailyCheckInCalendar } from '@/components/user/DailyCheckInCalendar';
import { ChristmasCalendar } from '@/components/user/ChristmasCalendar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { UserProfile, Booking, Review, Salon, Payment } from '@/types';
import { 
  UserCircle, 
  UserCircle2, 
  History, 
  Edit3, 
  AlertTriangle, 
  MessageSquareText, 
  Heart, 
  Briefcase, 
  Star, 
  Settings2, 
  Flame, 
  CreditCard,
  Crown,
  Gift,
  Sparkles,
  CalendarCheck,
  CheckCircle2,
  Building2,
  ArrowRight
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { auth, getUserProfile, getNewsletterSubscriptionStatus, getUserBookings, getUserPayments, firestore } from '@/lib/firebase';
import { doc, collection, query, where, getDocs, Timestamp, orderBy, getDoc as getFirestoreDoc, updateDoc, arrayRemove, arrayUnion, addDoc, runTransaction } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useToast } from "@/hooks/use-toast";
import { mapSalon, mapReview } from '@/utils/mappers';
import {
  CHRISTMAS_MILESTONES,
  createChristmasVoucher,
  getChristmasProgress,
  isChristmasCalendarActive,
  rollChristmasDailyPoints,
  type ChristmasVoucher,
} from '@/lib/christmas-calendar';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { format } from 'date-fns';
import { formatPrice } from '@/lib/utils';
import { bg } from 'date-fns/locale';
import { AnimeGlowBackdrop } from '@/components/ui/AnimeGlowBackdrop';

export const dynamic = "force-dynamic";

interface AccountPageError extends Error {
  code?: string;
  customMessage?: string;
  details?: string;
}

function getRoleBadge(role?: string) {
  switch (role) {
    case 'admin':
      return { label: 'Администратор', icon: Settings2, className: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30' };
    case 'business+':
      return { label: 'Бизнес+ Премиум', icon: Crown, className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 shadow-sm' };
    case 'business':
      return { label: 'Бизнес Партньор', icon: Briefcase, className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' };
    case 'customer':
    default:
      return { label: 'Клиент', icon: Star, className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
  }
}

export default function AccountPage() {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [fetchError, setFetchError] = useState<AccountPageError | null>(null);
  const [newsletterSubscriptionStatus, setNewsletterStatus] = useState<boolean | null>(null);
  const [favoriteSalonDetails, setFavoriteSalonDetails] = useState<Salon[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [dailyCheckInEnabled, setDailyCheckInEnabled] = useState(true);
  const [christmasCalendarEnabled, setChristmasCalendarEnabled] = useState(true);
  const [christmasCalendarActive, setChristmasCalendarActive] = useState(false);
  const [isChristmasCheckingIn, setIsChristmasCheckingIn] = useState(false);
  const [activeTab, setActiveTab] = useState('profile');
  const router = useRouter();
  const { toast } = useToast();

  const handleExplicitCheckIn = async () => {
    if (!currentUser || !userProfile) return;
    if (!dailyCheckInEnabled) {
      toast({
        title: "Daily Check-in е изключен",
        description: "Тази функция е временно недостъпна. Моля, опитайте по-късно.",
      });
      return;
    }
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    if (userProfile.dailyCheckIns?.includes(todayStr)) {
      toast({
        title: "Вече сте маркирали за днес!",
        description: "Вашият дневен бонус вече е получен.",
      });
      return;
    }

    setIsCheckingIn(true);
    try {
      const userDocRef = doc(firestore, 'users', currentUser.uid);
      const updatedCheckIns = [...(userProfile.dailyCheckIns || []), todayStr];
      const newPoints = (userProfile.glowPoints || 0) + 10;
      const newMaxStreak = Math.max(userProfile.maxStreak || 0, updatedCheckIns.length);

      await updateDoc(userDocRef, {
        dailyCheckIns: arrayUnion(todayStr),
        glowPoints: newPoints,
        maxStreak: newMaxStreak,
        lastUpdatedAt: new Date().toISOString(),
      });

      try {
        await addDoc(collection(firestore, 'notifications'), {
          userId: currentUser.uid,
          message: `Успешен Daily Check-in! Получихте +10 Glow Точки. Продължавайте серията си!`,
          link: '/account#daily-checkin',
          read: false,
          createdAt: Timestamp.now(),
          type: 'info',
        });
      } catch (notifErr) {
        console.debug("Notification write failed:", notifErr);
      }

      setUserProfile(prev => prev ? {
        ...prev,
        dailyCheckIns: updatedCheckIns,
        glowPoints: newPoints,
        maxStreak: newMaxStreak,
      } : null);

      toast({
        title: "🔥 Успешен Check-in!",
        description: "Получихте +10 Glow Точки! Серията Ви продължава.",
      });
    } catch (err: any) {
      console.error("Check-in error:", err);
      toast({
        title: "Грешка при Check-in",
        description: err.message || "Моля, опитайте отново.",
        variant: "destructive",
      });
    } finally {
      setIsCheckingIn(false);
    }
  };

  const handleChristmasCheckIn = async () => {
    if (!currentUser || !userProfile) return;
    if (!christmasCalendarEnabled) {
      toast({
        title: "Коледният календар е изключен",
        description: "Тази функция е временно недостъпна. Моля, опитайте по-късно.",
      });
      return;
    }

    const today = new Date();
    if (!isChristmasCalendarActive(today)) {
      toast({
        title: "Календарът не е активен",
        description: "Коледният календар е активен от 01.12.2026 до 31.01.2027.",
      });
      return;
    }

    const todayStr = format(today, 'yyyy-MM-dd');
    if ((userProfile.christmasCheckIns || []).includes(todayStr)) {
      toast({
        title: "Днес вече отворихте прозорчето!",
        description: "Елате отново утре за нова награда.",
      });
      return;
    }

    setIsChristmasCheckingIn(true);
    try {
      const userDocRef = doc(firestore, 'users', currentUser.uid);
      const dailyPoints = rollChristmasDailyPoints(today);

      const result = await runTransaction(firestore, async (transaction) => {
        const snapshot = await transaction.get(userDocRef);
        if (!snapshot.exists()) {
          throw new Error('Профилът не е намерен.');
        }

        const data = snapshot.data();
        const currentCheckIns: string[] = Array.isArray(data.christmasCheckIns) ? data.christmasCheckIns : [];
        if (currentCheckIns.includes(todayStr)) {
          return { alreadyCheckedIn: true as const };
        }

        const newCheckIns = [...currentCheckIns, todayStr];
        const claimed: string[] = Array.isArray(data.christmasClaimedRewards) ? data.christmasClaimedRewards : [];
        const currentBadges: string[] = Array.isArray(data.badges) ? data.badges : [];
        const currentVouchers: ChristmasVoucher[] = Array.isArray(data.vouchers) ? data.vouchers : [];
        const currentGlow = typeof data.glowPoints === 'number' ? data.glowPoints : 0;

        let pointsToAdd = dailyPoints;
        const newBadges = [...currentBadges];
        const newVouchers = [...currentVouchers];
        const newClaimed = [...claimed];
        const unlockedTitles: string[] = [];
        let newVipUntil = typeof data.vipUntil === 'string' ? data.vipUntil : undefined;

        for (const milestone of CHRISTMAS_MILESTONES) {
          if (newClaimed.includes(milestone.id)) continue;

          const progress = getChristmasProgress(milestone, newCheckIns);
          if (progress < milestone.threshold) continue;

          newClaimed.push(milestone.id);
          unlockedTitles.push(milestone.title);

          if (milestone.kind === 'points' && milestone.points) {
            pointsToAdd += milestone.points;
          } else if (milestone.kind === 'badge' && milestone.badge) {
            if (!newBadges.includes(milestone.badge)) newBadges.push(milestone.badge);
          } else if (milestone.kind === 'vip' && milestone.vipDays) {
            const base = newVipUntil ? Math.max(new Date(newVipUntil).getTime(), Date.now()) : Date.now();
            newVipUntil = new Date(base + milestone.vipDays * 24 * 60 * 60 * 1000).toISOString();
          } else if (milestone.kind === 'voucher') {
            const voucher = createChristmasVoucher(milestone, currentUser.uid);
            if (voucher) newVouchers.push(voucher);
          }
        }

        const newGlow = currentGlow + pointsToAdd;

        transaction.update(userDocRef, {
          christmasCheckIns: newCheckIns,
          christmasClaimedRewards: newClaimed,
          badges: newBadges,
          vouchers: newVouchers,
          glowPoints: newGlow,
          ...(newVipUntil ? { vipUntil: newVipUntil } : {}),
          lastUpdatedAt: new Date().toISOString(),
        });

        return {
          alreadyCheckedIn: false as const,
          checkIns: newCheckIns,
          claimedRewards: newClaimed,
          badges: newBadges,
          vouchers: newVouchers,
          glowPoints: newGlow,
          vipUntil: newVipUntil,
          dailyPoints,
          unlockedTitles,
        };
      });

      if (result.alreadyCheckedIn) {
        toast({
          title: "Днес вече отворихте прозорчето!",
          description: "Елате отново утре за нова награда.",
        });
        return;
      }

      setUserProfile(prev => prev ? {
        ...prev,
        christmasCheckIns: result.checkIns,
        christmasClaimedRewards: result.claimedRewards,
        badges: result.badges,
        vouchers: result.vouchers,
        glowPoints: result.glowPoints,
        vipUntil: result.vipUntil,
      } : null);

      try {
        await addDoc(collection(firestore, 'notifications'), {
          userId: currentUser.uid,
          message: result.unlockedTitles.length > 0
            ? `Коледен Check-in! Получихте +${result.dailyPoints} Glow точки и отключихте: ${result.unlockedTitles.join(', ')}.`
            : `Коледен Check-in! Получихте +${result.dailyPoints} Glow точки.`,
          link: '/account#christmas-calendar',
          read: false,
          createdAt: Timestamp.now(),
          type: 'info',
        });
      } catch (notifErr) {
        console.debug("Notification write failed:", notifErr);
      }

      toast({
        title: `🎁 +${result.dailyPoints} Glow точки!`,
        description: result.unlockedTitles.length > 0
          ? `Отключихте: ${result.unlockedTitles.join(', ')}`
          : "Продължавайте серията, за да отключите още награди.",
      });
    } catch (err: any) {
      console.error("Christmas check-in error:", err);
      toast({
        title: "Грешка при коледен Check-in",
        description: err.message || "Моля, опитайте отново.",
        variant: "destructive",
      });
    } finally {
      setIsChristmasCheckingIn(false);
    }
  };

  const handleSubscriptionChange = useCallback(() => {
    if (userProfile?.email) {
      getNewsletterSubscriptionStatus(userProfile.email).then(setNewsletterStatus);
    }
  }, [userProfile?.email]);

  // Load the global Daily Check-in and Christmas calendar settings from the admin panel.
  useEffect(() => {
    if (!firestore || !firestore.type) {
      setChristmasCalendarActive(isChristmasCalendarActive(new Date()));
      return;
    }
    let isMounted = true;

    setChristmasCalendarActive(isChristmasCalendarActive(new Date()));

    getFirestoreDoc(doc(firestore, 'settings', 'websiteSettings'))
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

  // Open a specific tab when navigating with a hash (e.g. from the header).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.replace('#', '');
    if (hash === 'daily-checkin') {
      setActiveTab(dailyCheckInEnabled ? 'daily-checkin' : 'profile');
    } else if (hash === 'christmas-calendar') {
      setActiveTab(christmasCalendarEnabled && christmasCalendarActive ? 'christmas' : 'profile');
    }
  }, [dailyCheckInEnabled, christmasCalendarEnabled, christmasCalendarActive]);

  // Auth and profile listener
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setIsLoading(true);
      setCurrentUser(user);
      if (user) {
        try {
          const profile = await getUserProfile(user.uid);
          setUserProfile(profile);

          if (profile?.email) {
            getNewsletterSubscriptionStatus(profile.email).then(setNewsletterStatus);
          }

          const userBookings = await getUserBookings(user.uid);
          setBookings(userBookings);

          const userPayments = await getUserPayments(user.uid);
          setPayments(userPayments);

        } catch (error: any) {
          console.error("Error loading account profile:", error);
          setFetchError(error);
        } finally {
          setIsLoading(false);
        }
      } else {
        setUserProfile(null);
        setBookings([]);
        setPayments([]);
        setIsLoading(false);
        router.push('/login');
      }
    });

    return () => unsubscribeAuth();
  }, [router]);

  // Fetch reviews for current user
  useEffect(() => {
    if (currentUser?.uid) {
      setIsLoadingReviews(true);
      const reviewsCol = collection(firestore, 'reviews');
      const q = query(
        reviewsCol, 
        where('userId', '==', currentUser.uid), 
        orderBy('createdAt', 'desc')
      );

      getDocs(q).then((querySnapshot) => {
        const fetchedReviews = querySnapshot.docs.map(doc => mapReview(doc.data(), doc.id));
        setReviews(fetchedReviews);
      }).catch((err) => {
        console.error("Error fetching user reviews:", err);
      }).finally(() => {
        setIsLoadingReviews(false);
      });
    }
  }, [currentUser?.uid]);

  // Fetch favorite salon objects
  useEffect(() => {
    const favoriteIds = userProfile?.preferences?.favoriteSalons;
    if (favoriteIds && favoriteIds.length > 0) {
      setIsLoadingFavorites(true);
      const fetchFavorites = async () => {
        try {
          const salonPromises = favoriteIds.map(id => getFirestoreDoc(doc(firestore, 'salons', id)));
          const salonDocs = await Promise.all(salonPromises);
          const salons = salonDocs
            .filter(d => d.exists())
            .map(d => mapSalon(d.data(), d.id));
          setFavoriteSalonDetails(salons);
        } catch (err) {
          console.error("Error loading favorite salons:", err);
        } finally {
          setIsLoadingFavorites(false);
        }
      };
      fetchFavorites();
    } else {
      setFavoriteSalonDetails([]);
      setIsLoadingFavorites(false);
    }
  }, [userProfile?.preferences?.favoriteSalons]);

  const handleToggleFavorite = useCallback(async (salonId: string, isCurrentlyFavorite: boolean) => {
    if (!currentUser) return;
    try {
      const userDocRef = doc(firestore, 'users', currentUser.uid);
      if (isCurrentlyFavorite) {
        await updateDoc(userDocRef, {
          'preferences.favoriteSalons': arrayRemove(salonId)
        });
      } else {
        await updateDoc(userDocRef, {
          'preferences.favoriteSalons': arrayUnion(salonId)
        });
      }

      setUserProfile(prevProfile => {
        if (!prevProfile) return null;
        const newFavoriteSalons = isCurrentlyFavorite
          ? (prevProfile.preferences?.favoriteSalons || []).filter(id => id !== salonId)
          : [...(prevProfile.preferences?.favoriteSalons || []), salonId];
        return {
          ...prevProfile,
          preferences: {
            ...(prevProfile.preferences || {}),
            favoriteSalons: newFavoriteSalons,
          },
        };
      });
    } catch (error) {
      console.error("Error toggling favorite status:", error);
      toast({
        title: "Грешка",
        description: "Неуспешно обновяване на списъка с любими. Моля, опитайте отново.",
        variant: "destructive",
      });
    }
  }, [currentUser, toast]);

  const roleInfo = useMemo(() => getRoleBadge(userProfile?.role), [userProfile?.role]);
  const RoleIcon = roleInfo.icon;
  const streakCount = userProfile?.dailyCheckIns?.length || 0;

  if (isLoading && !userProfile) {
    return (
      <div className="container mx-auto py-8 sm:py-12 px-3.5 sm:px-6 lg:px-8 max-w-5xl space-y-6">
        <Card className="rounded-3xl p-6 sm:p-8 border border-border/70 bg-card/60 backdrop-blur-xl shadow-xl">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
            <Skeleton className="h-24 w-24 sm:h-28 sm:w-28 rounded-full" />
            <div className="space-y-2.5 flex-1 text-center sm:text-left w-full">
              <Skeleton className="h-7 w-44 mx-auto sm:mx-0" />
              <Skeleton className="h-4 w-56 mx-auto sm:mx-0" />
              <Skeleton className="h-6 w-28 mx-auto sm:mx-0 mt-2 rounded-full" />
            </div>
          </div>
        </Card>
        <div className="space-y-4">
          <Skeleton className="h-12 w-full rounded-2xl" /> 
          <Card className="rounded-3xl p-6 sm:p-8"><Skeleton className="h-64 w-full" /></Card>
        </div>
      </div>
    );
  }
  
  if (fetchError && (!userProfile || !currentUser)) {
    return (
      <div className="container mx-auto py-12 sm:py-16 px-4 sm:px-6 lg:px-8 max-w-2xl">
        <Card className="text-center border-destructive/40 bg-destructive/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
          <CardHeader className="p-0">
            <div className="mx-auto bg-destructive/20 p-4 rounded-2xl w-fit mb-4">
              <AlertTriangle className="w-10 h-10 text-destructive" />
            </div>
            <CardTitle className="text-xl sm:text-2xl font-extrabold text-destructive">Грешка при достъп до данни</CardTitle>
          </CardHeader>
          <CardContent className="p-0 pt-4 text-xs sm:text-sm text-foreground/80">
            <p>{fetchError.customMessage || fetchError.message}</p>
            <Button onClick={() => window.location.reload()} variant="outline" className="mt-6 rounded-xl">
              Опитайте отново
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-6 sm:py-10 px-3 sm:px-6 lg:px-8 relative overflow-hidden">
      <AnimeGlowBackdrop />

      <div className="container mx-auto max-w-5xl space-y-6 sm:space-y-8 relative">
        {/* Profile Hero Header Card */}
        {userProfile && (
          <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-border/70 bg-card/85 backdrop-blur-xl">
            {/* Top decorative gradient mesh bar */}
            <div className="h-24 sm:h-32 bg-gradient-to-r from-primary/30 via-primary/15 to-transparent border-b border-border/30 relative">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent" />
            </div>

            <div className="p-4 sm:p-6 md:p-8 pt-0 -mt-12 sm:-mt-16 relative flex flex-col md:flex-row items-center md:items-end justify-between gap-5 sm:gap-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 sm:gap-6 text-center sm:text-left w-full sm:w-auto">
                <div className="relative group shrink-0">
                  <Avatar className="h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 ring-4 ring-background shadow-2xl border-2 border-primary/30 transition-transform duration-300 group-hover:scale-105">
                    <AvatarImage src={userProfile.profilePhotoUrl || undefined} alt={userProfile.name || 'User Avatar'} data-ai-hint="person avatar" />
                    <AvatarFallback className="text-3xl sm:text-4xl bg-primary/15 text-primary font-black">
                      {userProfile.name ? userProfile.name.charAt(0).toUpperCase() : <UserCircle className="h-14 w-14" />}
                    </AvatarFallback>
                  </Avatar>
                  <span className="absolute bottom-1 right-1 w-4 h-4 sm:w-5 sm:h-5 bg-emerald-500 border-2 border-background rounded-full shadow-sm" title="Онлайн" />
                </div>

                <div className="space-y-1 w-full">
                  <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black tracking-tight text-foreground break-words">
                    {userProfile.displayName || userProfile.name || 'Потребител'}
                  </h1>

                  <p className="text-xs sm:text-sm font-medium text-muted-foreground flex items-center justify-center sm:justify-start gap-1.5 break-all">
                    <UserCircle2 className="w-3.5 h-3.5 text-primary shrink-0 opacity-80"/> {userProfile.email}
                  </p>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <Badge variant="outline" className={`text-[11px] sm:text-xs py-0.5 sm:py-1 px-2.5 sm:px-3 rounded-full font-bold border flex items-center gap-1.5 ${roleInfo.className}`}>
                      <RoleIcon className="w-3.5 h-3.5 shrink-0" />
                      {roleInfo.label}
                    </Badge>
                    {userProfile.phoneNumber && (
                      <Badge variant="secondary" className="text-[11px] sm:text-xs py-0.5 sm:py-1 px-2.5 sm:px-3 rounded-full font-medium bg-muted/60 text-muted-foreground border border-border/50">
                        {userProfile.phoneNumber}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons for Business / Admin */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 w-full md:w-auto pt-2 md:pt-0">
                {(userProfile.role === 'business' || userProfile.role === 'business+') && (
                  <Button asChild size="default" className="w-full sm:w-auto rounded-2xl font-bold shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 transition-all hover:-translate-y-0.5 text-xs sm:text-sm h-10 px-5">
                    <Link href="/business/manage">
                      <Briefcase className="mr-2 h-4 w-4 shrink-0"/> Бизнес Панел
                    </Link>
                  </Button>
                )}
                {userProfile.role === 'business' && (
                  <Button asChild variant="outline" size="default" className="w-full sm:w-auto rounded-2xl font-bold border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-all text-xs sm:text-sm h-10 px-5">
                    <Link href="/business/plus">
                      <Crown className="mr-2 h-4 w-4 text-amber-500 shrink-0"/> Премини на Бизнес+
                    </Link>
                  </Button>
                )}
                {userProfile.role === 'admin' && (
                  <Button asChild variant="outline" size="default" className="w-full sm:w-auto rounded-2xl font-bold hover:bg-muted/70 transition-all text-xs sm:text-sm h-10 px-5">
                    <Link href="/admin">
                      <Settings2 className="mr-2 h-4 w-4 text-primary shrink-0"/> Админ Конзола
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            {/* Quick Stat Pill Bar - Mobile friendly 2x2 grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-border/40 bg-muted/20 p-3 sm:p-4 gap-2 sm:gap-4 text-center">
              <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-card/60 border border-border/40 sm:border-0 sm:bg-transparent">
                <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Резервации</span>
                <span className="text-lg sm:text-xl md:text-2xl font-extrabold text-foreground mt-0.5">{bookings.length}</span>
              </div>
              {dailyCheckInEnabled && (
                <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-card/60 border border-border/40 sm:border-0 sm:bg-transparent">
                  <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-orange-500" /> Серия Check-in
                  </span>
                  <span className="text-lg sm:text-xl md:text-2xl font-extrabold text-orange-500 mt-0.5">{streakCount} дни</span>
                </div>
              )}
              <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-card/60 border border-border/40 sm:border-0 sm:bg-transparent">
                <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Написани отзиви</span>
                <span className="text-lg sm:text-xl md:text-2xl font-extrabold text-foreground mt-0.5">{reviews.length}</span>
              </div>
              <div className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-card/60 border border-border/40 sm:border-0 sm:bg-transparent">
                <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground">Любими салони</span>
                <span className="text-lg sm:text-xl md:text-2xl font-extrabold text-foreground mt-0.5">{userProfile.preferences?.favoriteSalons?.length || 0}</span>
              </div>
            </div>
          </div>
        )}

        {/* Profile Tabs Navigation - Scrollable on mobile */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6 sm:space-y-8">
          <div className="w-full overflow-x-auto no-scrollbar pb-1">
            <TabsList className="inline-flex h-auto min-w-full sm:min-w-0 flex-nowrap items-center justify-start rounded-2xl bg-muted/60 backdrop-blur-md p-1.5 text-muted-foreground gap-1.5 border border-border/70 shadow-sm">
              <TabsTrigger value="profile" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md hover:bg-background/40">
                <Edit3 className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Профил
              </TabsTrigger>
              {dailyCheckInEnabled && (
                <TabsTrigger value="daily-checkin" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-orange-500 data-[state=active]:shadow-md hover:bg-background/40">
                  <Flame className="mr-1.5 sm:mr-2 h-4 w-4 text-orange-500 shrink-0" /> Check-in
                  {streakCount > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400">
                      {streakCount}
                    </span>
                  )}
                </TabsTrigger>
              )}
              {christmasCalendarEnabled && christmasCalendarActive && (
                <TabsTrigger value="christmas" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-red-600 data-[state=active]:shadow-md hover:bg-background/40">
                  <Gift className="mr-1.5 sm:mr-2 h-4 w-4 text-red-500 shrink-0" /> Коледен календар
                  {(userProfile?.christmasCheckIns?.length || 0) > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-red-500/15 text-red-600 dark:text-red-400">
                      {userProfile?.christmasCheckIns?.length}
                    </span>
                  )}
                </TabsTrigger>
              )}
              <TabsTrigger value="bookings" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md hover:bg-background/40">
                <History className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Резервации
                {bookings.length > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-primary/15 text-primary">
                    {bookings.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="payments" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md hover:bg-background/40">
                <CreditCard className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Плащания
                {payments.length > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-primary/15 text-primary">
                    {payments.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="reviews" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md hover:bg-background/40">
                <MessageSquareText className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Отзиви
                {reviews.length > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-primary/15 text-primary">
                    {reviews.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="favorites" className="rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md hover:bg-background/40">
                <Heart className="mr-1.5 sm:mr-2 h-4 w-4 shrink-0" /> Любими
                {(userProfile?.preferences?.favoriteSalons?.length || 0) > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-primary/15 text-primary">
                    {userProfile?.preferences?.favoriteSalons?.length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Profile Form Tab */}
          <TabsContent value="profile" className="mt-0">
            {userProfile ? (
              <UserProfileForm
                userProfile={userProfile}
                newsletterSubscriptionStatus={newsletterSubscriptionStatus}
                onNewsletterSubscriptionChange={handleSubscriptionChange}
              />
            ) : (
              <Card className="rounded-3xl p-6 sm:p-8"><Skeleton className="h-64 w-full" /></Card>
            )}
          </TabsContent>

          {/* Daily Check-in Tab */}
          {dailyCheckInEnabled && (
            <TabsContent value="daily-checkin" id="daily-checkin" className="mt-0">
              {userProfile ? (
                <DailyCheckInCalendar 
                  checkIns={userProfile.dailyCheckIns || []}
                  userRole={userProfile.role}
                  glowPoints={userProfile.glowPoints}
                  maxStreak={userProfile.maxStreak}
                  onCheckIn={handleExplicitCheckIn}
                  isCheckingIn={isCheckingIn}
                />
              ) : (
                <Card className="rounded-3xl p-6 sm:p-8"><Skeleton className="h-64 w-full" /></Card>
              )}
            </TabsContent>
          )}

          {/* Christmas Calendar Tab */}
          {christmasCalendarEnabled && christmasCalendarActive && (
            <TabsContent value="christmas" id="christmas-calendar" className="mt-0">
              {userProfile ? (
                <ChristmasCalendar
                  checkIns={userProfile.christmasCheckIns || []}
                  claimedRewards={userProfile.christmasClaimedRewards || []}
                  glowPoints={userProfile.glowPoints}
                  badges={userProfile.badges || []}
                  vouchers={userProfile.vouchers || []}
                  vipUntil={userProfile.vipUntil}
                  onCheckIn={handleChristmasCheckIn}
                  isCheckingIn={isChristmasCheckingIn}
                />
              ) : (
                <Card className="rounded-3xl p-6 sm:p-8"><Skeleton className="h-64 w-full" /></Card>
              )}
            </TabsContent>
          )}

          {/* Bookings Tab */}
          <TabsContent value="bookings" className="mt-0">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="p-5 sm:p-6 md:p-8 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/40">
                <CardTitle className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight flex items-center gap-2">
                  <CalendarCheck className="h-5 w-5 sm:h-6 sm:w-6 text-primary shrink-0" />
                  История на Резервациите
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground">
                  Преглед и статус на всички Ваши минали и предстоящи резервации в салони.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 md:p-8">
                {isLoading && bookings.length === 0 ? (
                  <div className="space-y-4">
                    {[...Array(3)].map((_, i) => (
                      <Card key={i} className="rounded-2xl p-5 shadow-sm animate-pulse border border-border/60">
                        <Skeleton className="h-5 w-3/4 mb-3" />
                        <Skeleton className="h-4 w-1/2 mb-2" />
                        <Skeleton className="h-4 w-5/6" />
                      </Card>
                    ))}
                  </div>
                ) : bookings.length > 0 ? (
                  <div className="space-y-4">
                    {bookings.map(booking => (
                      <BookingHistoryItem key={booking.id} booking={booking} />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 sm:py-16 px-4 space-y-4">
                    <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <History className="h-7 w-7 sm:h-8 sm:w-8" />
                    </div>
                    <div className="space-y-1 max-w-sm mx-auto">
                      <p className="font-bold text-sm sm:text-base text-foreground">Все още нямате резервации</p>
                      <p className="text-xs text-muted-foreground">Разгледайте топ салоните в Glaura и запазете своя първи час бързо и лесно.</p>
                    </div>
                    <Button asChild className="rounded-xl font-bold shadow-md text-xs sm:text-sm">
                      <Link href="/salons">
                        Разгледай салони <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* Payments Tab */}
          <TabsContent value="payments" className="mt-0">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="p-5 sm:p-6 md:p-8 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/40">
                <CardTitle className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight flex items-center gap-2">
                  <CreditCard className="h-5 w-5 sm:h-6 sm:w-6 text-primary shrink-0" />
                  История на Плащанията
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground">
                  Преглед на всички Ваши трансакции, абонаменти и пакети за промоции.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 md:p-8">
                {isLoading && payments.length === 0 ? (
                  <div className="space-y-3">
                    <Skeleton className="h-12 w-full rounded-xl" />
                    <Skeleton className="h-12 w-full rounded-xl" />
                  </div>
                ) : payments.length > 0 ? (
                  <div className="rounded-2xl border border-border/60 overflow-x-auto shadow-inner">
                    <Table className="min-w-[600px]">
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="font-bold text-xs uppercase tracking-wider">Дата</TableHead>
                          <TableHead className="font-bold text-xs uppercase tracking-wider">Описание / Пакет</TableHead>
                          <TableHead className="font-bold text-xs uppercase tracking-wider">Сума</TableHead>
                          <TableHead className="font-bold text-xs uppercase tracking-wider">Метод</TableHead>
                          <TableHead className="font-bold text-xs uppercase tracking-wider">Статус</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {payments.map((payment) => (
                          <TableRow key={payment.id} className="hover:bg-muted/30">
                            <TableCell className="font-medium text-xs whitespace-nowrap">
                              {format(new Date(payment.createdAt), 'dd.MM.yyyy HH:mm', { locale: bg })}
                            </TableCell>
                            <TableCell className="font-semibold text-xs sm:text-sm">
                              {payment.promotionDetails || 'Плащане'}
                            </TableCell>
                            <TableCell className="font-extrabold text-xs sm:text-sm text-primary whitespace-nowrap">
                              {formatPrice(payment.amount)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="rounded-lg text-[10px] sm:text-[11px] font-bold uppercase bg-muted/40 whitespace-nowrap">
                                {payment.paymentMethod}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge className="rounded-full text-[10px] sm:text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                {payment.status || 'Завършено'}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-12 sm:py-16 px-4 space-y-3">
                    <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <CreditCard className="h-7 w-7 sm:h-8 sm:w-8" />
                    </div>
                    <p className="font-bold text-sm sm:text-base text-foreground">Няма намерени плащания</p>
                    <p className="text-xs text-muted-foreground">Тук ще се показват фактурите за закупени абонаменти и промоционални пакети.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Reviews Tab */}
          <TabsContent value="reviews" className="mt-0">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="p-5 sm:p-6 md:p-8 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/40">
                <CardTitle className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight flex items-center gap-2">
                  <MessageSquareText className="h-5 w-5 sm:h-6 sm:w-6 text-primary shrink-0" />
                  Вашите Отзиви
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground">
                  Отзиви и оценки, които сте оставили за посетени салони и услуги.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 md:p-8">
                {isLoadingReviews ? (
                  <div className="space-y-4">
                    {[...Array(2)].map((_, i) => (
                      <Card key={i} className="rounded-2xl p-5 shadow-sm animate-pulse border border-border/60">
                        <Skeleton className="h-5 w-1/3 mb-3" />
                        <Skeleton className="h-4 w-1/4 mb-3" />
                        <Skeleton className="h-4 w-full" />
                      </Card>
                    ))}
                  </div>
                ) : reviews.length > 0 ? (
                  <div className="space-y-4">
                    {reviews.map(review => (
                      <ReviewCard key={review.id} review={review} />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 sm:py-16 px-4 space-y-3">
                    <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <MessageSquareText className="h-7 w-7 sm:h-8 sm:w-8" />
                    </div>
                    <p className="font-bold text-sm sm:text-base text-foreground">Все още не сте оставили отзиви</p>
                    <p className="text-xs text-muted-foreground">След завършване на резервация можете да споделите Вашите впечатления.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Favorites Tab */}
          <TabsContent value="favorites" className="mt-0">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="p-5 sm:p-6 md:p-8 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/40">
                <CardTitle className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight flex items-center gap-2">
                  <Heart className="h-5 w-5 sm:h-6 sm:w-6 text-primary shrink-0" />
                  Любими Салони
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground">
                  Вашият персонализиран списък със запазени любими студиа и салони.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 md:p-8">
                {isLoadingFavorites ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    {[...Array(2)].map((_, i) => (
                      <div key={i} className="rounded-3xl border border-border/60 bg-card shadow-sm p-4 sm:p-5 space-y-4 animate-pulse">
                        <Skeleton className="h-40 sm:h-44 w-full rounded-2xl" />
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-4 w-full" />
                      </div>
                    ))}
                  </div>
                ) : favoriteSalonDetails.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                    {favoriteSalonDetails.map(salon => (
                      <SalonCard
                        key={salon.id}
                        salon={salon}
                        isFavoriteMode={true}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 sm:py-16 px-4 space-y-4">
                    <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <Heart className="h-7 w-7 sm:h-8 sm:w-8 text-primary" />
                    </div>
                    <div className="space-y-1 max-w-sm mx-auto">
                      <p className="font-bold text-sm sm:text-base text-foreground">Нямате запазени любими салони</p>
                      <p className="text-xs text-muted-foreground">Натиснете иконата със сърце на всеки салон, за да го добавите тук за бърз достъп.</p>
                    </div>
                    <Button asChild className="rounded-xl font-bold shadow-md text-xs sm:text-sm">
                      <Link href="/salons">
                        Открий салони <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

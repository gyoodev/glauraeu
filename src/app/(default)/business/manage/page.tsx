'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import type { UserProfile, Salon, Booking } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { 
  PlusCircle, 
  Edit3, 
  Eye, 
  List, 
  CalendarCheck, 
  Gift, 
  MessageSquareText, 
  BarChart3, 
  LineChart as LineChartIcon, 
  Scissors, 
  CalendarDays, 
  Zap, 
  Info, 
  TrendingUp, 
  Users, 
  Activity, 
  BadgePercent,
  Sparkles,
  MapPin,
  Store,
  ArrowRight,
  ShieldCheck,
  Star,
  CheckCircle2,
  Crown,
  ChevronRight,
  Copy,
  Check
} from 'lucide-react';
import Image from 'next/image'; 
import { Skeleton } from '@/components/ui/skeleton';
import { format, subMonths, isFuture } from 'date-fns';
import { bg } from 'date-fns/locale'; 
import { mapSalon, mapBooking } from '@/utils/mappers';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import AnalyticsCharts from '@/components/analytics/AnalyticsCharts';

export const dynamic = "force-dynamic";

const NUM_MONTHS_FOR_CHARTS = 6; // Display data for the last 6 months

export default function BusinessManagePage() {
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userBusinesses, setUserBusinesses] = useState<Salon[]>([]);
  const [isFetchingBusinesses, setIsFetchingBusinesses] = useState(true);
  
  const [monthlyReservationsData, setMonthlyReservationsData] = useState<Record<string, Array<{ month: string; count: number }>>>({});
  const [monthlyViewsData, setMonthlyViewsData] = useState<Record<string, Array<{ month: string; count: number }>>>({});
  const [loadingCharts, setLoadingCharts] = useState(true);

  const router = useRouter();

  const monthYearFormatter = (date: Date) => format(date, 'LLL yy', { locale: bg });

  const generateMonthlyPlaceholders = (numMonths: number) => {
    const placeholders = [];
    for (let i = numMonths - 1; i >= 0; i--) {
      placeholders.push({ month: monthYearFormatter(subMonths(new Date(), i)), count: 0 });
    }
    return placeholders;
  };
  
  const isBusinessPlusUser = userProfile?.role === 'business+' || userProfile?.businessplus === true;
  const isPlusActive = isBusinessPlusUser && userProfile?.businessPlusExpiresAt && isFuture(new Date(userProfile.businessPlusExpiresAt));

  const handleCopyId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(id);
    }
    setCopiedId(id);
    toast({
      title: 'Копирано ID',
      description: `ID-то на салона беше успешно копирано.`,
    });
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        setIsLoading(false);
        setIsFetchingBusinesses(false);
        setLoadingCharts(false);
      } else {
        const profile = await getUserProfile(user.uid);
        if (!profile || (profile.role !== 'business' && profile.role !== 'business+')) {
          router.push('/');
          setIsLoading(false);
          setIsFetchingBusinesses(false);
          setLoadingCharts(false);
        } else {
          setUserProfile(profile);
          setIsLoading(false); 
          
          // Fetch Businesses
          setIsFetchingBusinesses(true);
          const businessesCollection = collection(firestore, 'salons');
          const q = query(businessesCollection, where('ownerId', '==', user.uid), orderBy('createdAt', 'desc'));
          
          try {
            const querySnapshot = await getDocs(q);
            const businesses: Salon[] = querySnapshot.docs.map(doc => mapSalon(doc.data(), doc.id));
            setUserBusinesses(businesses);

            if (businesses.length > 0) {
              setLoadingCharts(true);
              const salonIds = businesses.map(b => b.id);
              const bookingsRef = collection(firestore, 'bookings');
              const bookingsQuery = query(bookingsRef, where('salonId', 'in', salonIds));
              const bookingsSnapshot = await getDocs(bookingsQuery);
              const allBookings: Booking[] = bookingsSnapshot.docs.map(docSnap => mapBooking(docSnap.data()));
              const monthlyPlaceholders = generateMonthlyPlaceholders(NUM_MONTHS_FOR_CHARTS);
              
              const perSalonReservations: Record<string, Array<{ month: string, count: number }>> = {};
              const perSalonViews: Record<string, Array<{ month: string, count: number }>> = {};

              businesses.forEach(salon => {
                const salonBookings = allBookings.filter(b => b.salonId === salon.id);
                const aggregatedSalonBookings: Record<string, number> = {};
                 monthlyPlaceholders.forEach(p => {
                  aggregatedSalonBookings[p.month] = 0;
                });
                salonBookings.forEach(booking => {
                  if (booking.createdAt) {
                    try {
                      const date = new Date(booking.createdAt);
                      if (!isNaN(date.getTime())) {
                        const monthKey = monthYearFormatter(date);
                        aggregatedSalonBookings[monthKey] = (aggregatedSalonBookings[monthKey] || 0) + 1;
                      }
                    } catch (e) { console.warn("Error parsing booking date for salon chart", e); }
                  }
                });
                 perSalonReservations[salon.id] = monthlyPlaceholders.map(p => ({ ...p, count: aggregatedSalonBookings[p.month] || 0 }));
                 
                // Process views
                const aggregatedSalonViews: Record<string, number> = {};
                 monthlyPlaceholders.forEach(p => {
                  aggregatedSalonViews[p.month] = 0;
                });
                if (salon.monthlyViews) {
                   Object.entries(salon.monthlyViews).forEach(([yearMonth, count]) => {
                     try {
                        const date = new Date(`${yearMonth}-01`);
                        const monthKey = monthYearFormatter(date);
                        if(aggregatedSalonViews.hasOwnProperty(monthKey)) {
                            aggregatedSalonViews[monthKey] += count;
                        }
                     } catch(e) { console.warn("Error parsing monthlyView key", e); }
                   });
                }
                perSalonViews[salon.id] = monthlyPlaceholders.map(p => ({ ...p, count: aggregatedSalonViews[p.month] || 0 }));

              });
              setMonthlyReservationsData(perSalonReservations);
              setMonthlyViewsData(perSalonViews);

              setLoadingCharts(false);
            } else {
              setLoadingCharts(false); 
            }

          } catch (error) {
            console.error("Error fetching businesses or bookings:", error);
            setLoadingCharts(false);
          } finally {
             setIsFetchingBusinesses(false);
          }
        }
      }
    });

    return () => unsubscribe();
  }, [router]);

  const salonNameToSlug = (name?: string, id?: string) => {
    if (!name || !id) return 'unknown-salon';
    return `${name.replace(/\s+/g, '_')}_${id}`;
  };

  const totalBookingsCount = useMemo(() => {
    let total = 0;
    Object.values(monthlyReservationsData).forEach(salonData => {
      salonData.forEach(m => { total += m.count; });
    });
    return total;
  }, [monthlyReservationsData]);

  const totalViewsCount = useMemo(() => {
    let total = 0;
    userBusinesses.forEach(b => {
      total += b.totalViews || 0;
    });
    return total;
  }, [userBusinesses]);

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4 px-4">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
        </div>
        <p className="text-sm font-semibold text-muted-foreground animate-pulse">Зареждане на бизнес профил...</p>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="container mx-auto py-16 px-4 text-center max-w-md">
        <Card className="rounded-3xl border border-destructive/30 bg-destructive/5 p-8 space-y-4">
          <Info className="h-12 w-12 text-destructive mx-auto" />
          <h2 className="text-xl font-bold">Няма достъп до страницата</h2>
          <p className="text-sm text-muted-foreground">Моля, влезте в профила си с бизнес акаунт, за да управлявате Вашите салони.</p>
          <Button asChild className="rounded-xl font-bold">
            <Link href="/login">Вход</Link>
          </Button>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient glowing background orbs */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-60 right-10 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-7xl space-y-8">
        {!isFetchingBusinesses && userBusinesses.length === 0 ? (
          <Card className="rounded-3xl border border-primary/20 bg-card/90 backdrop-blur-xl shadow-2xl overflow-hidden max-w-2xl mx-auto my-8 sm:my-12">
            <CardHeader className="text-center p-8 sm:p-12 pb-6 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/40">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-bold shadow-sm mx-auto mb-4">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Започнете с Glaura Партньорство</span>
              </div>
              
              <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-tr from-primary to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-primary/25 mb-4 transform hover:scale-105 transition-transform duration-300">
                <Store className="h-10 w-10" />
              </div>

              <CardTitle className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
                Все още нямате регистриран бизнес
              </CardTitle>
              <CardDescription className="text-sm sm:text-base text-muted-foreground max-w-md mx-auto leading-relaxed mt-2">
                Регистрирайте Вашия първи салон, за да приемате онлайн резервации, да управлявате графика си и да развивате клиентската си база.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              {/* Value Propositions / Key Benefits */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-muted/40 border border-border/40 text-center space-y-1">
                  <div className="font-bold text-xs sm:text-sm text-foreground flex items-center justify-center gap-1.5">
                    <Zap className="h-4 w-4 text-primary shrink-0" />
                    <span>24/7 Резервации</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Клиентите записват час по всяко време</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-muted/40 border border-border/40 text-center space-y-1">
                  <div className="font-bold text-xs sm:text-sm text-foreground flex items-center justify-center gap-1.5">
                    <Users className="h-4 w-4 text-purple-500 shrink-0" />
                    <span>Клиенти & График</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Автоматични напомняния и календар</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-muted/40 border border-border/40 text-center space-y-1">
                  <div className="font-bold text-xs sm:text-sm text-foreground flex items-center justify-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>AI Препоръки</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Показване пред целеви клиенти</p>
                </div>
              </div>
            </CardContent>

            <CardFooter className="p-6 sm:p-8 pt-0 flex flex-col items-center justify-center space-y-3">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto h-12 sm:h-13 px-8 rounded-2xl bg-gradient-to-r from-primary to-indigo-600 hover:from-primary/90 hover:to-indigo-600/90 text-primary-foreground font-extrabold text-sm sm:text-base shadow-xl shadow-primary/25 transition-all hover:scale-[1.02] flex items-center justify-center gap-2"
              >
                <Link href="/business/create" className="flex items-center justify-center gap-2 w-full">
                  <PlusCircle className="h-5 w-5 shrink-0" />
                  <span>Създай Първия си Салон</span>
                  <ArrowRight className="h-4 w-4 shrink-0 ml-1" />
                </Link>
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Процесът отнема по-малко от 3 минути.
              </p>
            </CardFooter>
          </Card>
        ) : (
          <>
            {/* Top Welcome Header */}
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 bg-card/85 backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-border/70 shadow-xl relative overflow-hidden">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold shadow-sm">
                  <Store className="h-3.5 w-3.5" />
                  <span>Бизнес Портал</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                  Управление на <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">Бизнеси</span>
                </h1>
                <p className="text-sm sm:text-base text-muted-foreground">
                  Добре дошли, <span className="font-bold text-foreground">{userProfile.name}</span>! Пълен контрол над Вашите локации, графици и маркетинг.
                </p>
              </div>

              <Button asChild size="lg" className="w-full sm:w-auto rounded-2xl font-extrabold text-sm sm:text-base py-6 px-7 shadow-lg hover:shadow-xl shadow-primary/20 transition-all hover:-translate-y-0.5 shrink-0 bg-gradient-to-r from-primary to-indigo-600">
                <Link href="/business/create">
                  <PlusCircle className="mr-2 h-5 w-5" />
                  Създай Нов Бизнес
                </Link>
              </Button>
            </header>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-card/85 backdrop-blur-xl border border-border/70 shadow-md space-y-1.5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-bold uppercase tracking-wider">Салони</span>
                  <Store className="h-4 w-4 text-primary" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-foreground">{userBusinesses.length}</p>
                <p className="text-[11px] text-muted-foreground font-medium">Активни локации</p>
              </div>

              <div className="p-5 rounded-3xl bg-card/85 backdrop-blur-xl border border-border/70 shadow-md space-y-1.5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-bold uppercase tracking-wider">Резервации</span>
                  <CalendarCheck className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-foreground">{totalBookingsCount}</p>
                <p className="text-[11px] text-muted-foreground font-medium">За последните 6 месеца</p>
              </div>

              <div className="p-5 rounded-3xl bg-card/85 backdrop-blur-xl border border-border/70 shadow-md space-y-1.5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-bold uppercase tracking-wider">Преглеждания</span>
                  <Eye className="h-4 w-4 text-purple-500" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-foreground">{totalViewsCount}</p>
                <p className="text-[11px] text-muted-foreground font-medium">Общ брой импресии</p>
              </div>

              <div className="p-5 rounded-3xl bg-card/85 backdrop-blur-xl border border-border/70 shadow-md space-y-1.5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-bold uppercase tracking-wider">План</span>
                  <Zap className={`h-4 w-4 ${isPlusActive ? 'text-amber-500' : 'text-primary'}`} />
                </div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xl sm:text-2xl font-black text-foreground">
                    {isPlusActive ? 'Бизнес+' : 'Стандартен'}
                  </p>
                </div>
                <p className="text-[11px] text-muted-foreground font-medium">
                  {isPlusActive ? 'Премиум активен' : 'Безплатен план'}
                </p>
              </div>
            </div>

            {/* Business+ VIP Status Card */}
            <Card className="rounded-3xl border border-border/70 shadow-2xl bg-gradient-to-br from-primary/95 via-primary to-indigo-900 text-white overflow-hidden relative">
              <div className="absolute top-0 right-0 -mt-10 -mr-10 w-60 h-60 bg-white/15 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-1/3 w-60 h-60 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
              
              <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-white/20 text-white hover:bg-white/30 backdrop-blur-md border border-white/20 font-extrabold text-xs px-3 py-1 rounded-full">
                      {isPlusActive ? '✨ СТАТУС НА АБОНАМЕНТА' : '🚀 НАДГРАДИ'}
                    </Badge>
                    {isPlusActive && userProfile?.businessPlusExpiresAt && (
                      <span className="text-xs text-white/80 font-semibold">
                        Валиден до: {format(new Date(userProfile.businessPlusExpiresAt), 'dd MMMM yyyy', { locale: bg })}
                      </span>
                    )}
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
                    {isPlusActive ? (
                      <>
                        <Crown className="h-7 w-7 text-amber-300 animate-pulse" />
                        Glaura Бизнес+ е активен
                      </>
                    ) : (
                      <>
                        <Zap className="h-7 w-7 text-amber-300" />
                        Отключете пълния растеж с Glaura Бизнес+
                      </>
                    )}
                  </h3>

                  <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                    {isPlusActive 
                      ? 'Всички премиум инструменти (CRM досиета, неограничен персонал, Last Minute оферти и приоритет при търсене) са активни за всички Ваши салони.'
                      : 'Добавете неограничен брой служители, CRM картотека за клиентите, Last Minute оферти и приоритетно класиране при търсене.'
                    }
                  </p>
                </div>

                <Button asChild size="lg" className="rounded-2xl font-black text-sm sm:text-base py-6 px-8 bg-white text-primary hover:bg-white/90 shadow-xl transition-all hover:scale-105 shrink-0">
                  <Link href="/business/plus">
                    {isPlusActive ? 'Управление на плана' : 'Научи повече и активирай'}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* Salons List Section */}
            {isFetchingBusinesses ? (
              <div className="space-y-6">
                {[...Array(2)].map((_, i) => (
                  <Card key={i} className="rounded-3xl p-6 shadow-md">
                    <Skeleton className="h-48 w-full rounded-2xl" />
                    <Skeleton className="h-6 w-1/3 mt-4" />
                    <Skeleton className="h-4 w-1/2 mt-2" />
                  </Card>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
                    <Store className="h-6 w-6 text-primary" />
                    Вашите Салони ({userBusinesses.length})
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-8">
                  {userBusinesses.map((business) => {
                    const hasActivePromo = business.promotion?.isActive && business.promotion.expiresAt && isFuture(new Date(business.promotion.expiresAt));

                    return (
                      <Card key={business.id} className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl hover:shadow-2xl transition-all overflow-hidden flex flex-col md:flex-row">
                        {/* Left: Hero Image & Key Badges */}
                        <div className="relative md:w-80 lg:w-96 shrink-0 h-60 md:h-auto overflow-hidden bg-muted/40 group">
                          <Image
                            src={business.heroImage || 'https://placehold.co/600x400.png'}
                            alt={`Изображение на ${business.name}`}
                            fill
                            sizes="(max-width: 768px) 100vw, 384px"
                            className="object-cover group-hover:scale-105 transition-transform duration-700"
                            data-ai-hint="salon exterior modern"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                          
                          {/* Image Badges */}
                          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                            {hasActivePromo && (
                              <Badge className="bg-purple-600 text-white font-bold text-[10px] px-2.5 py-0.5 rounded-full shadow-md">
                                <Crown className="h-3 w-3 mr-1" /> Промотиран
                              </Badge>
                            )}
                            {business.isBusinessPlus && (
                              <Badge className="bg-amber-500 text-white font-bold text-[10px] px-2.5 py-0.5 rounded-full shadow-md">
                                <Zap className="h-3 w-3 mr-1" /> Бизнес+
                              </Badge>
                            )}
                          </div>

                          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-bold shadow-md">
                            <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                            <span>{(business.rating || 0).toFixed(1)}</span>
                            <span className="text-white/70 font-medium text-[11px]">({business.reviewCount || 0})</span>
                          </div>
                        </div>

                        {/* Right: Content & Categorized Action Grid */}
                        <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-6">
                          <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <Link href={`/salons/${salonNameToSlug(business.name, business.id)}`}>
                                  <CardTitle className="text-2xl font-black tracking-tight text-foreground hover:text-primary transition-colors">
                                    {business.name}
                                  </CardTitle>
                                </Link>
                                <p className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1 mt-1 font-medium">
                                  <MapPin className="h-3.5 w-3.5 text-primary" />
                                  {business.city}{business.address ? `, ${business.address}` : ''}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => handleCopyId(business.id, e)}
                                className="self-start sm:self-center font-mono font-bold px-3 py-1 rounded-full text-xs bg-muted/40 hover:bg-muted/80 border border-border/60 hover:border-primary/40 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 group/copy"
                                title="Кликнете за копиране на ID"
                              >
                                {copiedId === business.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    <span className="text-emerald-600 dark:text-emerald-400 font-sans font-bold text-[11px]">Копирано!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3 opacity-60 group-hover/copy:opacity-100 group-hover/copy:text-primary transition-opacity" />
                                    <span>ID: {business.id.slice(0, 8)}...</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                              {business.description || 'Няма въведено описание.'}
                            </p>
                          </div>

                          {/* Categorized Action Buttons */}
                          <div className="space-y-4 pt-4 border-t border-border/40">
                            {/* Row 1: Core Operations */}
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                Основни настройки
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9">
                                  <Link href={`/salons/${salonNameToSlug(business.name, business.id)}`}>
                                    <Eye className="mr-1.5 h-3.5 w-3.5 text-primary" /> Преглед
                                  </Link>
                                </Button>
                                <Button variant="default" size="sm" asChild className="rounded-xl font-bold text-xs h-9">
                                  <Link href={`/business/edit/${business.id}`}>
                                    <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Редактирай
                                  </Link>
                                </Button>
                                <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9">
                                  <Link href={`/business/manage/${business.id}/services`}>
                                    <Scissors className="mr-1.5 h-3.5 w-3.5 text-primary" /> Услуги
                                  </Link>
                                </Button>
                                <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9">
                                  <Link href={`/business/manage/${business.id}/availability`}>
                                    <CalendarDays className="mr-1.5 h-3.5 w-3.5 text-primary" /> Работно Време
                                  </Link>
                                </Button>
                              </div>
                            </div>

                            {/* Row 2: Bookings & Clients */}
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                Резервации & Клиенти
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button variant="secondary" size="sm" asChild className="rounded-xl font-bold text-xs h-9 bg-primary/10 text-primary hover:bg-primary/20">
                                  <Link href={`/business/salon-bookings/${business.id}`}>
                                    <CalendarCheck className="mr-1.5 h-3.5 w-3.5" /> Резервации
                                  </Link>
                                </Button>
                                <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 border-purple-500/30 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10">
                                  <Link href={`/business/salon-reviews/${business.id}`}>
                                    <MessageSquareText className="mr-1.5 h-3.5 w-3.5" /> Отзиви
                                  </Link>
                                </Button>

                                {/* STAFF BUTTON */}
                                {isPlusActive ? (
                                  <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10">
                                    <Link href={`/business/manage/${business.id}/staff`}>
                                      <Users className="mr-1.5 h-3.5 w-3.5" /> Персонал
                                    </Link>
                                  </Button>
                                ) : (
                                  <Dialog>
                                    <DialogTrigger asChild>
                                      <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs h-9 opacity-80 border-border/70">
                                        <Users className="mr-1.5 h-3.5 w-3.5" /> Персонал <Zap className="ml-1 h-3 w-3 text-amber-500" />
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-md bg-card/95 backdrop-blur-xl">
                                      <DialogHeader>
                                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                                          <Users className="h-5 w-5 text-blue-500" /> Управление на Персонал
                                        </DialogTitle>
                                      </DialogHeader>
                                      <div className="text-center py-6 space-y-4">
                                        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-500 mx-auto">
                                          <Zap className="h-8 w-8" />
                                        </div>
                                        <div className="space-y-1">
                                          <h3 className="text-lg font-bold">Надградете до Бизнес+</h3>
                                          <p className="text-xs sm:text-sm text-muted-foreground">
                                            Добавете неограничен брой служители със собствени графици и услуги. Клиентите ви ще могат да избират при кого да си запазят час!
                                          </p>
                                        </div>
                                        <Button asChild className="w-full rounded-xl font-bold py-5">
                                          <Link href="/business/plus">Разгледай Бизнес+</Link>
                                        </Button>
                                      </div>
                                    </DialogContent>
                                  </Dialog>
                                )}

                                {/* CRM BUTTON */}
                                {isPlusActive ? (
                                  <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 border-teal-500/30 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10">
                                    <Link href={`/business/manage/${business.id}/clients`}>
                                      <Activity className="mr-1.5 h-3.5 w-3.5" /> Клиенти (CRM)
                                    </Link>
                                  </Button>
                                ) : (
                                  <Dialog>
                                    <DialogTrigger asChild>
                                      <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs h-9 opacity-80 border-border/70">
                                        <Activity className="mr-1.5 h-3.5 w-3.5" /> Клиенти <Zap className="ml-1 h-3 w-3 text-amber-500" />
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-md bg-card/95 backdrop-blur-xl">
                                      <DialogHeader>
                                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                                          <Activity className="h-5 w-5 text-teal-500" /> CRM и Картон на клиента
                                        </DialogTitle>
                                      </DialogHeader>
                                      <div className="text-center py-6 space-y-4">
                                        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-500 mx-auto">
                                          <Zap className="h-8 w-8" />
                                        </div>
                                        <div className="space-y-1">
                                          <h3 className="text-lg font-bold">Надградете до Бизнес+</h3>
                                          <p className="text-xs sm:text-sm text-muted-foreground">
                                            Достъп до пълна история на резервациите на всеки клиент и персонални бележки за индивидуално обслужване.
                                          </p>
                                        </div>
                                        <Button asChild className="w-full rounded-xl font-bold py-5">
                                          <Link href="/business/plus">Разгледай Бизнес+</Link>
                                        </Button>
                                      </div>
                                    </DialogContent>
                                  </Dialog>
                                )}
                              </div>
                            </div>

                            {/* Row 3: Growth & Marketing */}
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                Маркетинг & Растеж
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {/* OFFERS BUTTON */}
                                {isPlusActive ? (
                                  <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10">
                                    <Link href={`/business/manage/${business.id}/offers`}>
                                      <BadgePercent className="mr-1.5 h-3.5 w-3.5" /> Оферти & Капаро
                                    </Link>
                                  </Button>
                                ) : (
                                  <Dialog>
                                    <DialogTrigger asChild>
                                      <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs h-9 opacity-80 border-border/70">
                                        <BadgePercent className="mr-1.5 h-3.5 w-3.5" /> Оферти <Zap className="ml-1 h-3 w-3 text-amber-500" />
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-md bg-card/95 backdrop-blur-xl">
                                      <DialogHeader>
                                        <DialogTitle className="text-xl font-bold flex items-center gap-2">
                                          <BadgePercent className="h-5 w-5 text-orange-500" /> Оферти & Капаро
                                        </DialogTitle>
                                      </DialogHeader>
                                      <div className="text-center py-6 space-y-4">
                                        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-500 mx-auto">
                                          <Zap className="h-8 w-8" />
                                        </div>
                                        <div className="space-y-1">
                                          <h3 className="text-lg font-bold">Надградете до Бизнес+</h3>
                                          <p className="text-xs sm:text-sm text-muted-foreground">
                                            Създавайте "Last Minute" промоции за запълване на свободните часове и изисквайте капаро от клиентите.
                                          </p>
                                        </div>
                                        <Button asChild className="w-full rounded-xl font-bold py-5">
                                          <Link href="/business/plus">Разгледай Бизнес+</Link>
                                        </Button>
                                      </div>
                                    </DialogContent>
                                  </Dialog>
                                )}

                                <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 border-primary/40 text-primary hover:bg-primary/10">
                                  <Link href={`/business/promote/${business.id}`}>
                                    <Gift className="mr-1.5 h-3.5 w-3.5" /> Промотирай
                                  </Link>
                                </Button>

                                <Dialog>
                                  <DialogTrigger asChild>
                                    <Button variant="outline" size="sm" className={`rounded-xl font-bold text-xs h-9 ${isPlusActive ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10' : 'border-border/70'}`}>
                                      {isPlusActive && <Zap className="mr-1 h-3 w-3" />}
                                      <LineChartIcon className="mr-1.5 h-3.5 w-3.5" /> Статистика
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent className="sm:max-w-[750px] md:max-w-[850px] lg:max-w-[950px] rounded-3xl p-6 sm:p-8 bg-card/95 backdrop-blur-xl">
                                    <DialogHeader>
                                      <DialogTitle className="text-2xl font-extrabold flex items-center gap-2">
                                        <BarChart3 className="h-6 w-6 text-primary" /> Статистика: {business.name}
                                      </DialogTitle>
                                    </DialogHeader>
                                    {loadingCharts ? (
                                      <div className="py-12 text-center text-sm font-semibold text-muted-foreground animate-pulse">
                                        Зареждане на данни...
                                      </div>
                                    ) : !isPlusActive ? (
                                      <div className="text-center py-10 space-y-4">
                                        <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-500 mx-auto">
                                          <Zap className="h-8 w-8" />
                                        </div>
                                        <div className="space-y-1 max-w-sm mx-auto">
                                          <h3 className="text-xl font-bold">Разширени Анализи & Графики</h3>
                                          <p className="text-xs sm:text-sm text-muted-foreground">
                                            Следете посещенията на профила, конверсията на резервациите и месечните тенденции с Glaura Бизнес+.
                                          </p>
                                        </div>
                                        <Button asChild className="rounded-xl font-bold px-8 py-5">
                                          <Link href="/business/plus">Научи повече за Бизнес+</Link>
                                        </Button>
                                      </div>
                                    ) : (
                                      <AnalyticsCharts
                                        salon={business}
                                        monthlyReservationsData={monthlyReservationsData[business.id] || []}
                                        monthlyViewsData={monthlyViewsData[business.id] || []}
                                      />
                                    )}
                                  </DialogContent>
                                </Dialog>
                              </div>
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

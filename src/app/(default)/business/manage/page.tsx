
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
import { PlusCircle, Edit3, Eye, List, CalendarCheck, Gift, MessageSquareText, BarChart3, LineChart as LineChartIcon, Scissors, CalendarDays, Zap, Info, TrendingUp, Users, Activity, BadgePercent } from 'lucide-react';
import Image from 'next/image'; 
import { Skeleton } from '@/components/ui/skeleton';
import { format, subMonths } from 'date-fns';
import { bg } from 'date-fns/locale'; 
import { mapSalon, mapBooking } from '@/utils/mappers';
import { Badge } from '@/components/ui/badge';
import AnalyticsCharts from '@/components/analytics/AnalyticsCharts';

export const dynamic = "force-dynamic";

const NUM_MONTHS_FOR_CHARTS = 6; // Display data for the last 6 months

export default function BusinessManagePage() {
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
  
  const isBusinessPlusUser = userProfile?.role === 'business+';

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

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-6 text-center">
        <p>Зареждане на потребителски данни...</p>
        <Skeleton className="h-12 w-1/2 mx-auto mt-4" />
        <Skeleton className="h-8 w-1/3 mx-auto mt-2" />
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="container mx-auto py-10 px-6 text-center">
        <p>Грешка: Неуспешно зареждане на потребителски профил. Моля, опитайте да влезете отново.</p>
      </div>
    );
  }
  
  return (
    <div className="container mx-auto py-10 px-6">
      {!isFetchingBusinesses && userBusinesses.length === 0 ? (
        <div className="text-center py-20">
          <List className="mx-auto h-24 w-24 text-muted-foreground mb-6" />
          <h2 className="text-2xl font-semibold mb-3">Все още нямате регистрирани бизнеси.</h2>
          <p className="text-muted-foreground mb-6">
            Започнете, като добавите Вашия първи салон или студио.
          </p>
          <Button asChild size="lg">
            <Link href="/business/create">
              <PlusCircle className="mr-2 h-5 w-5" />
              Създай Първия си Бизнес
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <header className="mb-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 bg-card p-6 md:p-8 rounded-2xl shadow-sm border border-border/50">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">Управление на Бизнеси</h1>
              <p className="text-lg text-muted-foreground mt-2">Добре дошли, <span className="font-semibold text-foreground">{userProfile.name}</span>! Тук можете да управлявате Вашите салони.</p>
            </div>
            <Button asChild size="lg" className="w-full sm:w-auto shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5">
              <Link href="/business/create">
                <PlusCircle className="mr-2 h-5 w-5" />
                Създай Нов Бизнес
              </Link>
            </Button>
          </header>

          <Card className="mb-12 shadow-xl bg-gradient-to-br from-primary via-primary/90 to-primary/80 text-primary-foreground border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 -mt-10 -mr-10 w-40 h-40 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
            <CardHeader className="relative z-10">
              <CardTitle className="text-2xl flex items-center gap-3">
                 {isBusinessPlusUser ? <Zap className="h-7 w-7 text-amber-300" /> : <Zap className="h-7 w-7" />}
                 {isBusinessPlusUser ? 'Вашият План: Glaura Бизнес+' : 'Отключете пълния потенциал с Glaura Бизнес+'}
                {!isBusinessPlusUser && <Badge variant="secondary" className="text-sm">НОВО</Badge>}
              </CardTitle>
              <CardDescription className="text-primary-foreground/80">
                 {isBusinessPlusUser ? 'Вие използвате премиум инструменти за растеж. Управлявайте абонамента си оттук.' : 'Надградете до нашия премиум план, за да получите достъп до разширени анализи, маркетингови инструменти и много други.'}
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button asChild variant="secondary" size="lg">
                <Link href="/business/plus">
                   {isBusinessPlusUser ? 'Управление на Абонамента' : 'Научи повече и се абонирай'}
                </Link>
              </Button>
            </CardFooter>
          </Card>


          {isFetchingBusinesses ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(3)].map((_, i) => (
                <Card key={i} className="shadow-lg">
                  <CardHeader>
                    <Skeleton className="h-48 w-full rounded-md" />
                    <Skeleton className="h-6 w-3/4 mt-4" />
                    <Skeleton className="h-4 w-1/2 mt-2" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6 mt-2" />
                  </CardContent>
                  <CardFooter className="flex justify-between flex-wrap gap-2">
                    <Skeleton className="h-10 w-24" />
                    <Skeleton className="h-10 w-24" />
                  </CardFooter>
                </Card>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-1 gap-8">
                {userBusinesses.map((business) => (
                  <div key={business.id} className="space-y-0">
                    <Card className="shadow-md hover:shadow-2xl transition-all duration-300 flex flex-col overflow-hidden border border-border/50 group bg-card hover:-translate-y-1">
                      <CardHeader className="p-0 relative">
                        <Link href={`/salons/${salonNameToSlug(business.name, business.id)}`} aria-label={`Преглед на ${business.name}`}>
                          <div className="relative h-56 w-full overflow-hidden">
                            <Image
                              src={business.heroImage || 'https://placehold.co/400x200.png'}
                              alt={`Изображение на ${business.name}`}
                              layout="fill"
                              objectFit="cover"
                              className="group-hover:scale-105 transition-transform duration-500"
                              data-ai-hint="salon exterior modern"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                          </div>
                        </Link>
                      </CardHeader>
                      <CardContent className="p-5 flex-grow">
                        <Link href={`/salons/${salonNameToSlug(business.name, business.id)}`} className="hover:text-primary transition-colors">
                          <CardTitle className="mb-2 text-2xl font-bold">{business.name}</CardTitle>
                        </Link>
                        <CardDescription className="text-sm text-muted-foreground line-clamp-3 mt-2 leading-relaxed">
                          {business.description}
                        </CardDescription>
                      </CardContent>
                      <CardFooter className="p-5 border-t bg-muted/20 flex flex-wrap justify-start items-center gap-2.5">
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/salons/${salonNameToSlug(business.name, business.id)}`}>
                            <Eye className="mr-2 h-4 w-4" /> Преглед
                          </Link>
                        </Button>
                        <Button variant="default" size="sm" asChild>
                          <Link href={`/business/edit/${business.id}`}>
                            <Edit3 className="mr-2 h-4 w-4" /> Редактирай
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/business/manage/${business.id}/services`}>
                            <Scissors className="mr-2 h-4 w-4" /> Услуги
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/business/manage/${business.id}/availability`}>
                            <CalendarDays className="mr-2 h-4 w-4" /> Наличност
                          </Link>
                        </Button>
                        
                        {/* STAFF BUTTON */}
                        {isBusinessPlusUser ? (
                          <Button variant="outline" size="sm" asChild className="border-blue-500 text-blue-600 hover:bg-blue-500/10 hover:text-blue-700 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-blue-400/10 dark:hover:text-blue-300">
                            <Link href={`/business/manage/${business.id}/staff`}>
                              <Users className="mr-2 h-4 w-4" /> Персонал
                            </Link>
                          </Button>
                        ) : (
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm" className="opacity-70">
                                <Users className="mr-2 h-4 w-4" /> Персонал <Zap className="ml-1 h-3 w-3 text-amber-500" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Управление на Персонал</DialogTitle>
                              </DialogHeader>
                              <div className="text-center py-6">
                                <Zap className="mx-auto h-12 w-12 text-amber-500 mb-4" />
                                <h3 className="text-xl font-semibold mb-2">Надградете до Бизнес+</h3>
                                <p className="text-muted-foreground mb-4">
                                  Добавете неограничен брой служители със собствени графици и услуги. Клиентите ви ще могат да избират при кого да си запазят час!
                                </p>
                                <Button asChild>
                                  <Link href="/business/plus">Разгледай Бизнес+</Link>
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}

                        {/* CRM BUTTON */}
                        {isBusinessPlusUser ? (
                          <Button variant="outline" size="sm" asChild className="border-teal-500 text-teal-600 hover:bg-teal-500/10 hover:text-teal-700 dark:border-teal-400 dark:text-teal-400 dark:hover:bg-teal-400/10 dark:hover:text-teal-300">
                            <Link href={`/business/manage/${business.id}/clients`}>
                              <Activity className="mr-2 h-4 w-4" /> Клиенти (CRM)
                            </Link>
                          </Button>
                        ) : (
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm" className="opacity-70">
                                <Activity className="mr-2 h-4 w-4" /> Клиенти <Zap className="ml-1 h-3 w-3 text-amber-500" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>CRM и Картон на клиента</DialogTitle>
                              </DialogHeader>
                              <div className="text-center py-6">
                                <Zap className="mx-auto h-12 w-12 text-amber-500 mb-4" />
                                <h3 className="text-xl font-semibold mb-2">Надградете до Бизнес+</h3>
                                <p className="text-muted-foreground mb-4">
                                  Достъп до пълна история на резервациите на всеки клиент, както и възможност за водене на персонални бележки (напр. "предпочита кафе").
                                </p>
                                <Button asChild>
                                  <Link href="/business/plus">Разгледай Бизнес+</Link>
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}
                        <Button variant="secondary" size="sm" asChild>
                          <Link href={`/business/salon-bookings/${business.id}`}>
                            <CalendarCheck className="mr-2 h-4 w-4" /> Резервации
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild className="border-purple-500 text-purple-600 hover:bg-purple-500/10 hover:text-purple-700 dark:border-purple-400 dark:text-purple-400 dark:hover:bg-purple-400/10 dark:hover:text-purple-300">
                          <Link href={`/business/salon-reviews/${business.id}`}>
                            <MessageSquareText className="mr-2 h-4 w-4" /> Отзиви
                          </Link>
                        </Button>

                        {/* OFFERS & DEPOSITS BUTTON */}
                        {isBusinessPlusUser ? (
                          <Button variant="outline" size="sm" asChild className="border-orange-500 text-orange-600 hover:bg-orange-500/10 hover:text-orange-700 dark:border-orange-400 dark:text-orange-400 dark:hover:bg-orange-400/10 dark:hover:text-orange-300">
                            <Link href={`/business/manage/${business.id}/offers`}>
                              <BadgePercent className="mr-2 h-4 w-4" /> Оферти & Капаро
                            </Link>
                          </Button>
                        ) : (
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="outline" size="sm" className="opacity-70">
                                <BadgePercent className="mr-2 h-4 w-4" /> Оферти <Zap className="ml-1 h-3 w-3 text-amber-500" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Специални Оферти и Капаро</DialogTitle>
                              </DialogHeader>
                              <div className="text-center py-6">
                                <Zap className="mx-auto h-12 w-12 text-amber-500 mb-4" />
                                <h3 className="text-xl font-semibold mb-2">Надградете до Бизнес+</h3>
                                <p className="text-muted-foreground mb-4">
                                  Създавайте "Last Minute" отстъпки за запълване на графика и изисквайте капаро от клиентите, за да намалите неявяванията!
                                </p>
                                <Button asChild>
                                  <Link href="/business/plus">Разгледай Бизнес+</Link>
                                </Button>
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}
                        <Button variant="outline" size="sm" asChild className="border-primary text-primary hover:bg-primary/10 hover:text-primary">
                          <Link href={`/business/promote/${business.id}`}>
                            <Gift className="mr-2 h-4 w-4" /> Промотирай
                          </Link>
                        </Button>
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button variant="outline" size="sm" className={isBusinessPlusUser ? 'border-amber-500 text-amber-600 hover:bg-amber-500/10 hover:text-amber-700 dark:border-amber-400 dark:text-amber-400 dark:hover:bg-amber-400/10 dark:hover:text-purple-300' : ''}>
                               {isBusinessPlusUser && <Zap className="mr-2 h-4 w-4" />}
                               <LineChartIcon className="mr-2 h-4 w-4" /> Статистика
                            </Button>
                          </DialogTrigger>
                           <DialogContent className="sm:max-w-[700px] md:max-w-[800px] lg:max-w-[900px]">
                            <DialogHeader>
                              <DialogTitle>Статистика за: {business.name}</DialogTitle>
                            </DialogHeader>
                            {loadingCharts ? <p>Зареждане...</p> : !isBusinessPlusUser ? (
                                <div className="text-center py-10">
                                  <Zap className="mx-auto h-12 w-12 text-amber-500 mb-4" />
                                  <h3 className="text-xl font-semibold">Разширени Анализи</h3>
                                  <p className="text-muted-foreground mt-2 mb-4">Тази функция е налична само за абонати на Glaura Бизнес+.</p>
                                  <Button asChild>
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
                      </CardFooter>
                    </Card>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

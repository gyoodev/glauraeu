'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getFirestore, collection, query, where, getDocs, doc, getDoc, updateDoc, orderBy, Timestamp, addDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type { Booking, Salon, UserProfile } from '@/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format, isToday, isFuture } from 'date-fns';
import { bg } from 'date-fns/locale';
import { auth, getUserProfile, firestore as db } from '@/lib/firebase';
import { AlertTriangle, CalendarX2, Info, Loader2, ArrowLeft, Phone, Mail, Clock, CalendarCheck, CheckCircle2, XCircle, Clock4, Filter, Sparkles, User, Scissors } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

interface ExtendedBooking extends Booking {
  clientProfile?: UserProfile | null;
}

const statusOptions: Booking['status'][] = ['pending', 'confirmed', 'completed', 'cancelled'];
const statusTranslations: Record<Booking['status'], string> = {
  pending: 'чакаща',
  confirmed: 'потвърдена',
  completed: 'завършена',
  cancelled: 'отказана',
};

const statusBadgeStyles: Record<Booking['status'], { bg: string; text: string; border: string; icon: React.ElementType }> = {
  pending: { bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/30', icon: Clock4 },
  confirmed: { bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/30', icon: CheckCircle2 },
  completed: { bg: 'bg-blue-500/10', text: 'text-blue-600 dark:text-blue-400', border: 'border-blue-500/30', icon: CalendarCheck },
  cancelled: { bg: 'bg-rose-500/10', text: 'text-rose-600 dark:text-rose-400', border: 'border-rose-500/30', icon: XCircle },
};

export default function SalonBookingsPage() {
  const params = useParams();
  const router = useRouter();
  const businessId = typeof params?.businessId === 'string' ? params.businessId : null;
  const firestore = getFirestore();
  const { toast } = useToast();

  const [salon, setSalon] = useState<Salon | null>(null);
  const [bookings, setBookings] = useState<ExtendedBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUpdatingStatusFor, setIsUpdatingStatusFor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        router.push('/login');
      }
    });
    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    if (!businessId) {
      setError('Невалиден ID на бизнес.');
      setIsLoading(false);
      return;
    }
    if (!currentUser) {
      return;
    }

    const fetchSalonAndBookings = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const salonRef = doc(firestore, 'salons', businessId);
        const salonSnap = await getDoc(salonRef);

        if (!salonSnap.exists()) {
          setError(`Салон с ID ${businessId} не е намерен.`);
          setSalon(null);
          setIsLoading(false);
          return;
        }

        const salonData = { id: salonSnap.id, ...salonSnap.data() } as Salon;
        setSalon(salonData);

        if (salonData.ownerId !== currentUser.uid) {
          setError('Нямате права за достъп до резервациите на този салон.');
          setIsOwner(false);
          setIsLoading(false);
          return;
        }
        setIsOwner(true);

        const bookingsQuery = query(
          collection(firestore, 'bookings'),
          where('salonId', '==', businessId),
          orderBy('createdAt', 'desc')
        );
        const bookingsSnapshot = await getDocs(bookingsQuery);
        
        const fetchedBookingsPromises = bookingsSnapshot.docs.map(async (bookingDoc) => {
          const data = bookingDoc.data();
          let clientProfileData: UserProfile | null = null;
          if (data.userId) {
            try {
              clientProfileData = await getUserProfile(data.userId);
            } catch (profileError) {
              console.warn(`Could not fetch profile for userId ${data.userId}:`, profileError);
            }
          }
          return {
            id: bookingDoc.id,
            ...data,
            clientName: clientProfileData?.name || clientProfileData?.displayName || data.clientName || 'Клиент',
            clientPhoneNumber: clientProfileData?.phoneNumber || data.clientPhoneNumber || '',
            clientEmail: clientProfileData?.email || data.clientEmail || '',
            clientProfile: clientProfileData,
          } as ExtendedBooking;
        });

        const resolvedBookings = await Promise.all(fetchedBookingsPromises);
        setBookings(resolvedBookings);

      } catch (err: any) {
        console.error("Error fetching salon bookings:", err);
        setError('Възникна грешка при зареждане на резервациите.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchSalonAndBookings();
  }, [currentUser, businessId, firestore]);

  const handleStatusChange = async (bookingId: string, newStatus: Booking['status'], booking: ExtendedBooking) => {
    setIsUpdatingStatusFor(bookingId);
    const oldStatus = booking.status;
    try {
      const bookingRef = doc(firestore, 'bookings', bookingId);
      await updateDoc(bookingRef, { status: newStatus });
      
      const bookingDate = new Date(booking.date);
      const dateKey = format(bookingDate, 'yyyy-MM-dd');
      const salonRef = doc(firestore, 'salons', booking.salonId);

      if (newStatus === 'cancelled' && oldStatus !== 'cancelled' && (isToday(bookingDate) || isFuture(bookingDate))) {
        await updateDoc(salonRef, {
            [`availability.${dateKey}`]: arrayUnion(booking.time)
        });
      } else if (newStatus !== 'cancelled' && oldStatus === 'cancelled' && (isToday(bookingDate) || isFuture(bookingDate))) {
        await updateDoc(salonRef, {
            [`availability.${dateKey}`]: arrayRemove(booking.time)
        });
      }

      setBookings(prevBookings =>
        prevBookings.map(b => (b.id === bookingId ? { ...b, status: newStatus } : b))
      );
      toast({
        title: 'Статусът е обновен',
        description: `Резервацията е маркирана като '${statusTranslations[newStatus]}'.`,
      });

      if (newStatus !== oldStatus && booking.userId) {
        const notificationMessage = `Статусът на Вашата резервация за '${booking.serviceName}' в '${booking.salonName}' на ${format(new Date(booking.date), 'dd.MM.yyyy', { locale: bg })} в ${booking.time} беше променен на '${statusTranslations[newStatus]}'.`;
        await addDoc(collection(db, 'notifications'), {
          userId: booking.userId,
          message: notificationMessage,
          link: `/account`, 
          read: false,
          createdAt: Timestamp.fromDate(new Date()),
          type: 'booking_status_change_customer',
          relatedEntityId: bookingId,
        });
      }
      
      if (booking.clientEmail && newStatus !== oldStatus) {
        try {
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
          await fetch(`${appUrl}/api/send-email/booking-status-change-client`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientEmail: booking.clientEmail,
              clientName: booking.clientName || 'Клиент',
              salonName: booking.salonName,
              serviceName: booking.serviceName,
              bookingDate: format(new Date(booking.date), 'dd.MM.yyyy', { locale: bg }),
              bookingTime: booking.time,
              newStatus: statusTranslations[newStatus],
            }),
          });
        } catch (emailError) {
          console.debug('Email notification ignored:', emailError);
        }
      }

    } catch (err) {
      console.error("Error updating booking status:", err);
      toast({
        title: 'Грешка при актуализация',
        description: 'Неуспешна промяна на статуса на резервацията.',
        variant: 'destructive',
      });
    } finally {
      setIsUpdatingStatusFor(null);
    }
  };

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings;
    return bookings.filter(b => b.status === statusFilter);
  }, [bookings, statusFilter]);

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <Card className="rounded-3xl p-6">
          <Skeleton className="h-64 w-full rounded-2xl" />
        </Card>
      </div>
    );
  }

  if (error || !isOwner) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
        <Card className="rounded-3xl border border-destructive/30 bg-destructive/5 p-8 space-y-4">
          <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
          <h2 className="text-xl font-bold">{error || 'Нямате достъп'}</h2>
          <Button asChild className="rounded-xl font-bold">
            <Link href="/business/manage">Обратно към управление</Link>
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
        {/* Header with Back button */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card/85 backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-border/70 shadow-xl">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl px-2 text-muted-foreground hover:text-foreground">
                <Link href="/business/manage">
                  <ArrowLeft className="h-4 w-4 mr-1" /> Бизнеси
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-primary/10 text-primary border-primary/20">
                Резервации
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Резервации: <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon?.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Преглеждайте графиците, потвърждавайте часове и комуникирайте с клиентите.
            </p>
          </div>

          <div className="flex items-center gap-2 self-stretch md:self-auto">
            <Badge variant="secondary" className="px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm">
              Общо: {bookings.length} {bookings.length === 1 ? 'резервация' : 'резервации'}
            </Badge>
          </div>
        </header>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 bg-card/60 backdrop-blur-md p-2 rounded-2xl border border-border/60">
          <Button
            variant={statusFilter === 'all' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setStatusFilter('all')}
            className="rounded-xl font-bold text-xs"
          >
            Всички ({bookings.length})
          </Button>
          {statusOptions.map(status => {
            const count = bookings.filter(b => b.status === status).length;
            const style = statusBadgeStyles[status];
            return (
              <Button
                key={status}
                variant={statusFilter === status ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setStatusFilter(status)}
                className="rounded-xl font-bold text-xs flex items-center gap-1.5 capitalize"
              >
                <style.icon className="h-3.5 w-3.5" />
                {statusTranslations[status]} ({count})
              </Button>
            );
          })}
        </div>

        {/* Main Content: Table on Desktop, Cards on Mobile */}
        {filteredBookings.length === 0 ? (
          <Card className="text-center py-16 rounded-3xl border border-dashed border-border/80 bg-card/80 backdrop-blur-xl">
            <CardHeader className="space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center mx-auto text-muted-foreground">
                <CalendarX2 className="h-8 w-8" />
              </div>
              <CardTitle className="text-xl font-bold">Няма намерени резервации</CardTitle>
              <CardDescription className="text-xs sm:text-sm max-w-sm mx-auto">
                {statusFilter === 'all'
                  ? 'Все още няма направени резервации за този салон.'
                  : `Няма резервации със статус "${statusTranslations[statusFilter as Booking['status']]}".`}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
            {/* Desktop Table View */}
            <div className="hidden lg:block overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider">Услуга</TableHead>
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider">Дата & Час</TableHead>
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider">Клиент</TableHead>
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider">Контакти</TableHead>
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider">Статус</TableHead>
                    <TableHead className="font-extrabold text-xs uppercase tracking-wider text-right">Действие</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBookings.map((booking) => {
                    const badgeStyle = statusBadgeStyles[booking.status] || statusBadgeStyles.pending;
                    const isBusy = isUpdatingStatusFor === booking.id;

                    return (
                      <TableRow key={booking.id} className="border-border/40 hover:bg-muted/30 transition-colors">
                        <TableCell className="font-bold text-foreground">
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
                              <Scissors className="h-4 w-4" />
                            </div>
                            <span>{booking.serviceName}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5">
                            <p className="font-semibold text-sm text-foreground">
                              {format(new Date(booking.date), 'dd MMMM yyyy', { locale: bg })}
                            </p>
                            <p className="text-xs text-muted-foreground font-mono flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {booking.time} ч.
                            </p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center font-bold text-xs text-foreground">
                              {booking.clientName.slice(0, 1).toUpperCase()}
                            </div>
                            <span className="font-semibold text-sm text-foreground">{booking.clientName}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-2">
                            {booking.clientPhoneNumber && (
                              <Button asChild size="sm" variant="outline" className="rounded-xl h-8 px-2 text-xs font-semibold">
                                <a href={`tel:${booking.clientPhoneNumber}`}>
                                  <Phone className="h-3 w-3 mr-1 text-emerald-500" /> {booking.clientPhoneNumber}
                                </a>
                              </Button>
                            )}
                            {booking.clientEmail && (
                              <Button asChild size="sm" variant="ghost" className="rounded-xl h-8 px-2 text-xs" title={booking.clientEmail}>
                                <a href={`mailto:${booking.clientEmail}`}>
                                  <Mail className="h-3 w-3 text-primary" />
                                </a>
                              </Button>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <Badge variant="outline" className={`py-1 px-2.5 text-xs font-bold rounded-full border flex items-center gap-1 w-fit ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}>
                            <badgeStyle.icon className="h-3.5 w-3.5" />
                            <span className="capitalize">{statusTranslations[booking.status]}</span>
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          {isBusy ? (
                            <Loader2 className="h-5 w-5 animate-spin ml-auto text-primary" />
                          ) : (
                            <Select
                              value={booking.status}
                              onValueChange={(newStatus) => handleStatusChange(booking.id, newStatus as Booking['status'], booking)}
                            >
                              <SelectTrigger className="w-[140px] h-9 text-xs rounded-xl ml-auto bg-muted/30 border-border/60">
                                <SelectValue placeholder="Смени статус" />
                              </SelectTrigger>
                              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                {statusOptions.map(status => (
                                  <SelectItem key={status} value={status} className="text-xs font-semibold capitalize rounded-lg">
                                    {statusTranslations[status]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Cards View */}
            <div className="lg:hidden p-4 space-y-4">
              {filteredBookings.map((booking) => {
                const badgeStyle = statusBadgeStyles[booking.status] || statusBadgeStyles.pending;
                const isBusy = isUpdatingStatusFor === booking.id;

                return (
                  <div key={booking.id} className="p-4 rounded-2xl bg-muted/20 border border-border/50 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-foreground">{booking.serviceName}</h4>
                        <p className="text-xs text-muted-foreground font-semibold flex items-center gap-1 mt-0.5">
                          <Clock className="h-3 w-3" />
                          {format(new Date(booking.date), 'dd.MM.yyyy', { locale: bg })} в {booking.time} ч.
                        </p>
                      </div>
                      <Badge variant="outline" className={`py-0.5 px-2 text-[11px] font-bold rounded-full border flex items-center gap-1 shrink-0 ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}>
                        <badgeStyle.icon className="h-3 w-3" />
                        <span className="capitalize">{statusTranslations[booking.status]}</span>
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-border/40">
                      <span className="font-bold text-foreground">{booking.clientName}</span>
                      <div className="flex items-center gap-2">
                        {booking.clientPhoneNumber && (
                          <a href={`tel:${booking.clientPhoneNumber}`} className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600">
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {booking.clientEmail && (
                          <a href={`mailto:${booking.clientEmail}`} className="p-1.5 rounded-lg bg-primary/10 text-primary">
                            <Mail className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="pt-2">
                      <Select
                        value={booking.status}
                        onValueChange={(newStatus) => handleStatusChange(booking.id, newStatus as Booking['status'], booking)}
                        disabled={isBusy}
                      >
                        <SelectTrigger className="w-full h-9 text-xs rounded-xl bg-background/80 border-border/60 font-semibold">
                          <SelectValue placeholder="Смени статус" />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                          {statusOptions.map(status => (
                            <SelectItem key={status} value={status} className="text-xs font-semibold capitalize rounded-lg">
                              {statusTranslations[status]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

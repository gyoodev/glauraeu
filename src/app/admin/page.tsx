'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building,
  CalendarCheck,
  CreditCard,
  Crown,
  DollarSign,
  Gift,
  Megaphone,
  RefreshCw,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { getFirestore, collection, query, orderBy, where, getDocs, Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';
import { auth } from '@/lib/firebase';
import { mapSalon, mapUserProfile } from '@/utils/mappers';
import type { Salon, UserProfile } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const AnalyticsCharts = dynamic(() => import('@/components/analytics/AnalyticsCharts'), {
  ssr: false,
  loading: () => (
    <div className="grid gap-5 xl:grid-cols-3">
      <div className="h-[420px] animate-pulse rounded-2xl border bg-muted/30 xl:col-span-2" />
      <div className="h-[420px] animate-pulse rounded-2xl border bg-muted/30" />
    </div>
  ),
});

interface PromotionPayment {
  id: string;
  businessId: string;
  businessName?: string;
  promotionId: string;
  promotionDetails?: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: Timestamp;
}

type PaymentStatus = PromotionPayment['status'];

interface Kpi {
  key: string;
  title: string;
  value: string;
  icon: React.ElementType;
  href: string;
  tone: 'violet' | 'emerald' | 'amber' | 'sky' | 'rose';
  delta?: number;
  hint: string;
}

const TONES: Record<Kpi['tone'], { icon: string; glow: string; bar: string }> = {
  violet: {
    icon: 'bg-violet-500/10 text-violet-600 dark:text-violet-300 ring-violet-500/20',
    glow: 'from-violet-500/10',
    bar: 'from-violet-500 to-fuchsia-500',
  },
  emerald: {
    icon: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 ring-emerald-500/20',
    glow: 'from-emerald-500/10',
    bar: 'from-emerald-500 to-teal-500',
  },
  amber: {
    icon: 'bg-amber-500/10 text-amber-600 dark:text-amber-300 ring-amber-500/20',
    glow: 'from-amber-500/10',
    bar: 'from-amber-500 to-orange-500',
  },
  sky: {
    icon: 'bg-sky-500/10 text-sky-600 dark:text-sky-300 ring-sky-500/20',
    glow: 'from-sky-500/10',
    bar: 'from-sky-500 to-indigo-500',
  },
  rose: {
    icon: 'bg-rose-500/10 text-rose-600 dark:text-rose-300 ring-rose-500/20',
    glow: 'from-rose-500/10',
    bar: 'from-rose-500 to-pink-500',
  },
};

function monthKeys() {
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(new Date().getFullYear(), index, 1);
    return format(date, 'LLL yy', { locale: bg });
  });
}

function percentChange(current: number, previous: number) {
  if (!previous) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

function DeltaBadge({ value, loading }: { value?: number; loading: boolean }) {
  if (loading) return <Skeleton className="h-5 w-24 rounded-full" />;
  if (value === undefined) return <span className="text-xs text-muted-foreground">няма данни</span>;

  const positive = value >= 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        positive
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
      )}
    >
      {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {positive ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  );
}

function KpiCard({ kpi, loading }: { kpi: Kpi; loading: boolean }) {
  const tone = TONES[kpi.tone];
  return (
    <Link
      href={kpi.href}
      className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:shadow-lg hover:shadow-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent opacity-70', tone.glow)} />
      <div className="relative flex items-start justify-between gap-2">
        <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset', tone.icon)}>
          <kpi.icon className="h-[18px] w-[18px]" />
        </span>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground/40 opacity-0 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
      </div>
      <p className="relative mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{kpi.title}</p>
      <div className="relative mt-1.5 flex items-baseline gap-1.5">
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{kpi.value}</span>
        )}
      </div>
      <div className="relative mt-3 flex items-center gap-2">
        <DeltaBadge value={kpi.delta} loading={loading} />
        <span className="truncate text-[11px] text-muted-foreground">{kpi.hint}</span>
      </div>
      <div className={cn('absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r transition-transform duration-300 group-hover:scale-x-100', tone.bar)} />
    </Link>
  );
}

function AttentionRow({
  icon: Icon,
  label,
  description,
  count,
  href,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  description: string;
  count: number;
  href: string;
  tone: 'amber' | 'rose' | 'sky';
}) {
  const toneClass =
    tone === 'amber'
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-300'
      : tone === 'rose'
        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300'
        : 'bg-sky-500/10 text-sky-600 dark:text-sky-300';

  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-xl border border-transparent px-2.5 py-2.5 transition-colors hover:border-border/70 hover:bg-muted/40"
    >
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', toneClass)}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{description}</span>
      </span>
      <span
        className={cn(
          'flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold',
          count > 0 ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground'
        )}
      >
        {count}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  if (status === 'completed') {
    return <Badge className="rounded-full bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400">Завършено</Badge>;
  }
  if (status === 'pending') {
    return <Badge variant="outline" className="rounded-full border-amber-500/30 text-amber-600 dark:text-amber-400">Чакащо</Badge>;
  }
  if (status === 'failed') {
    return <Badge variant="destructive" className="rounded-full">Неуспешно</Badge>;
  }
  return <Badge variant="secondary" className="rounded-full">Неизвестно</Badge>;
}

const quickActions = [
  { href: '/admin/mobile', label: 'Изгради APK', icon: Smartphone },
  { href: '/admin/promotions', label: 'Нова промоция', icon: Gift },
  { href: '/admin/site-alerts', label: 'Системно съобщение', icon: Megaphone },
  { href: '/admin/bookings', label: 'Резервации', icon: CalendarCheck },
];

export default function AdminIndexPage() {
  const [greeting, setGreeting] = useState('Добър ден');
  const [today, setToday] = useState('');

  const [totalUsers, setTotalUsers] = useState(0);
  const [totalSalons, setTotalSalons] = useState(0);
  const [businessPlus, setBusinessPlus] = useState(0);
  const [activeBookings, setActiveBookings] = useState(0);
  const [pendingBookings, setPendingBookings] = useState(0);
  const [pendingSalons, setPendingSalons] = useState(0);
  const [failedPayments, setFailedPayments] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);

  const [monthlyUserData, setMonthlyUserData] = useState<{ month: string; users: number }[]>([]);
  const [monthlySalonData, setMonthlySalonData] = useState<{ month: string; salons: number }[]>([]);
  const [monthlyPaymentData, setMonthlyPaymentData] = useState<{ month: string; payments: number }[]>([]);

  const [latestUsers, setLatestUsers] = useState<UserProfile[]>([]);
  const [latestSalons, setLatestSalons] = useState<Salon[]>([]);
  const [latestPayments, setLatestPayments] = useState<PromotionPayment[]>([]);
  const [activityFeed, setActivityFeed] = useState<{ id: string; icon: React.ElementType; text: string; time: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    setGreeting(hour < 12 ? 'Добро утро' : hour < 18 ? 'Добър ден' : 'Добър вечер');
    const label = format(now, 'EEEE, d MMMM yyyy', { locale: bg });
    setToday(label.charAt(0).toUpperCase() + label.slice(1));
  }, []);

  const firestore = useMemo(() => {
    try {
      return getFirestore(auth.app);
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!firestore) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const run = async () => {
      try {
        const usersRef = collection(firestore, 'users');
        const salonsRef = collection(firestore, 'salons');
        const paymentsRef = collection(firestore, 'promotionsPayments');
        const bookingsRef = collection(firestore, 'bookings');

        const [usersSnapshot, salonsSnapshot, paymentsSnapshot, bookingsSnapshot] = await Promise.all([
          getDocs(usersRef),
          getDocs(salonsRef),
          getDocs(query(paymentsRef, orderBy('createdAt', 'desc'))),
          getDocs(query(bookingsRef, where('status', 'in', ['pending', 'confirmed']))),
        ]);

        if (cancelled) return;

        const users = usersSnapshot.docs.map((doc) => mapUserProfile(doc.data(), doc.id));
        const salons = salonsSnapshot.docs.map((doc) => mapSalon(doc.data(), doc.id));
        const payments = paymentsSnapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() } as PromotionPayment))
          .filter((payment) => payment.createdAt && typeof payment.createdAt.toDate === 'function');
        const bookings = bookingsSnapshot.docs.map((doc) => doc.data() as { status?: string });

        const months = monthKeys();
        const usersByMonth: Record<string, number> = {};
        const salonsByMonth: Record<string, number> = {};
        const paymentsByMonth: Record<string, number> = {};

        users.forEach((user) => {
          if (!user.createdAt) return;
          const date = new Date(user.createdAt);
          if (Number.isNaN(date.getTime())) return;
          const key = format(date, 'LLL yy', { locale: bg });
          usersByMonth[key] = (usersByMonth[key] || 0) + 1;
        });

        salons.forEach((salon) => {
          if (!salon.createdAt) return;
          const date = new Date(salon.createdAt);
          if (Number.isNaN(date.getTime())) return;
          const key = format(date, 'LLL yy', { locale: bg });
          salonsByMonth[key] = (salonsByMonth[key] || 0) + 1;
        });

        payments.forEach((payment) => {
          try {
            const key = format(payment.createdAt.toDate(), 'LLL yy', { locale: bg });
            paymentsByMonth[key] = (paymentsByMonth[key] || 0) + (payment.amount || 0);
          } catch {
            /* ignore malformed timestamps */
          }
        });

        setMonthlyUserData(months.map((month) => ({ month, users: usersByMonth[month] || 0 })));
        setMonthlySalonData(months.map((month) => ({ month, salons: salonsByMonth[month] || 0 })));
        setMonthlyPaymentData(months.map((month) => ({ month, payments: paymentsByMonth[month] || 0 })));

        setTotalUsers(usersSnapshot.size);
        setTotalSalons(salonsSnapshot.size);
        setBusinessPlus(users.filter((user) => user.role === 'business+' || user.businessplus).length);
        setActiveBookings(bookingsSnapshot.size);
        setPendingBookings(bookings.filter((booking) => booking.status === 'pending').length);
        setPendingSalons(salons.filter((salon) => salon.status !== 'approved').length);
        setFailedPayments(payments.filter((payment) => payment.status === 'failed').length);
        setTotalRevenue(
          payments.filter((payment) => payment.status === 'completed').reduce((sum, payment) => sum + (payment.amount || 0), 0)
        );

        const validUsers = users
          .filter((user) => user.createdAt && !Number.isNaN(new Date(user.createdAt).getTime()))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const validSalons = salons
          .filter((salon) => salon.createdAt)
          .sort((a, b) => {
            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return dateB - dateA;
          });

        setLatestUsers(validUsers.slice(0, 4));
        setLatestSalons(validSalons.slice(0, 4));
        setLatestPayments(payments.slice(0, 5));

        const feed: { id: string; icon: React.ElementType; text: string; time: string }[] = [];
        if (validUsers[0]) {
          feed.push({
            id: 'activity-user',
            icon: UserPlus,
            text: `Нов потребител: ${validUsers[0].name || validUsers[0].displayName || 'N/A'}`,
            time: format(new Date(validUsers[0].createdAt), 'dd.MM.yyyy HH:mm', { locale: bg }),
          });
        }
        if (validSalons[0]) {
          feed.push({
            id: 'activity-salon',
            icon: Building,
            text: `Нов салон: ${validSalons[0].name || 'N/A'}`,
            time: validSalons[0].createdAt
              ? format(new Date(validSalons[0].createdAt), 'dd.MM.yyyy HH:mm', { locale: bg })
              : '',
          });
        }
        if (payments[0]) {
          feed.push({
            id: 'activity-payment',
            icon: CreditCard,
            text: `Плащане: ${(payments[0].amount || 0).toFixed(2)} ${payments[0].currency || 'EUR'}`,
            time: format(payments[0].createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg }),
          });
        }
        setActivityFeed(feed);
      } catch (error) {
        console.error('Error fetching admin dashboard data:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [firestore, reloadKey]);

  const kpis = useMemo(() => {
    const usersNow = monthlyUserData[monthlyUserData.length - 1]?.users ?? 0;
    const usersBefore = monthlyUserData[monthlyUserData.length - 2]?.users ?? 0;
    const salonsNow = monthlySalonData[monthlySalonData.length - 1]?.salons ?? 0;
    const salonsBefore = monthlySalonData[monthlySalonData.length - 2]?.salons ?? 0;
    const revenueNow = monthlyPaymentData[monthlyPaymentData.length - 1]?.payments ?? 0;
    const revenueBefore = monthlyPaymentData[monthlyPaymentData.length - 2]?.payments ?? 0;

    const userDelta = percentChange(usersNow, usersBefore);
    const salonDelta = percentChange(salonsNow, salonsBefore);
    const paymentDelta = percentChange(revenueNow, revenueBefore);

    const items: Kpi[] = [
      {
        key: 'users',
        title: 'Общо потребители',
        value: totalUsers.toLocaleString('bg-BG'),
        icon: Users,
        href: '/admin/users',
        tone: 'violet',
        delta: userDelta,
        hint: 'спрямо предходния месец',
      },
      {
        key: 'salons',
        title: 'Салони в каталога',
        value: totalSalons.toLocaleString('bg-BG'),
        icon: Briefcase,
        href: '/admin/business',
        tone: 'emerald',
        delta: salonDelta,
        hint: 'спрямо предходния месец',
      },
      {
        key: 'subscriptions',
        title: 'Business+ абонати',
        value: businessPlus.toLocaleString('bg-BG'),
        icon: Crown,
        href: '/admin/subscriptions',
        tone: 'amber',
        hint: 'активни планове',
      },
      {
        key: 'bookings',
        title: 'Активни резервации',
        value: activeBookings.toLocaleString('bg-BG'),
        icon: CalendarCheck,
        href: '/admin/bookings',
        tone: 'sky',
        hint: `${pendingBookings} чакащи потвърждение`,
      },
      {
        key: 'revenue',
        title: 'Приходи от промоции',
        value: `${totalRevenue.toFixed(2)} €`,
        icon: DollarSign,
        href: '/admin/payments',
        tone: 'rose',
        delta: paymentDelta,
        hint: 'спрямо предходния месец',
      },
    ];

    return items;
  }, [activeBookings, businessPlus, monthlyPaymentData, monthlySalonData, monthlyUserData, pendingBookings, totalRevenue, totalSalons, totalUsers]);

  const attentionTotal = pendingSalons + pendingBookings + failedPayments;

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-card p-5 shadow-sm md:p-6 lg:col-span-2">
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-transparent blur-2xl" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-gradient-to-tr from-sky-500/10 via-emerald-500/10 to-transparent blur-3xl" />
          <div className="relative flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                  <Sparkles className="h-3 w-3" />
                  Glaura Admin
                </span>
                <h2 className="text-2xl font-semibold tracking-tight md:text-[28px]">
                  {greeting}, {auth.currentUser?.displayName?.split(' ')[0] || 'администратор'} 👋
                </h2>
                <p className="text-sm text-muted-foreground">
                  {today} · Ето актуалната картина на платформата.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-background/80 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground disabled:opacity-60"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
                Обнови
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group inline-flex items-center gap-2 rounded-xl border border-border/70 bg-background/80 px-3 py-2 text-xs font-medium shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
                >
                  <action.icon className="h-4 w-4 text-primary" />
                  {action.label}
                  <ArrowUpRight className="h-3 w-3 text-muted-foreground/50 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-border/70 bg-card p-3 shadow-sm">
          <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-lg',
                  attentionTotal > 0 ? 'bg-amber-500/10 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                )}
              >
                {attentionTotal > 0 ? <AlertTriangle className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">Изисква внимание</p>
                <p className="text-[11px] text-muted-foreground">
                  {attentionTotal > 0 ? `${attentionTotal} отворени задачи` : 'Всичко е под контрол'}
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-0.5">
            <AttentionRow
              icon={Building}
              label="Салони за одобрение"
              description="Чакащи и отказани профили"
              count={pendingSalons}
              href="/admin/business"
              tone="amber"
            />
            <AttentionRow
              icon={CalendarCheck}
              label="Чакащи резервации"
              description="Непотвърдени от салоните"
              count={pendingBookings}
              href="/admin/bookings"
              tone="sky"
            />
            <AttentionRow
              icon={CreditCard}
              label="Неуспешни плащания"
              description="Плащания за промоции"
              count={failedPayments}
              href="/admin/payments"
              tone="rose"
            />
          </div>
        </section>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.key} kpi={kpi} loading={loading} />
        ))}
      </section>

      <AnalyticsCharts
        loading={loading}
        monthlyUserData={monthlyUserData}
        monthlySalonData={monthlySalonData}
        monthlyPaymentData={monthlyPaymentData}
        activityFeed={activityFeed}
        chartConfig={{
          users: { label: 'Потребители', color: 'hsl(var(--chart-1))' },
          salons: { label: 'Салони', color: 'hsl(var(--chart-2))' },
          payments: { label: 'Плащания (EUR)', color: 'hsl(var(--chart-3))' },
        }}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
                <UserPlus className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold">Последни потребители</h3>
                <p className="text-[11px] text-muted-foreground">Нови регистрации</p>
              </div>
            </div>
            <Link href="/admin/users" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Всички <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {loading
              ? Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3 px-5 py-3">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-32" />
                      <Skeleton className="h-3 w-44" />
                    </div>
                  </div>
                ))
              : latestUsers.map((user) => (
                  <Link key={user.id} href="/admin/users" className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/15 to-fuchsia-500/15 text-[11px] font-semibold uppercase text-primary">
                      {(user.displayName || user.name || user.email || 'G').slice(0, 2)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{user.displayName || user.name || 'Без име'}</p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline" className="hidden rounded-full text-[10px] sm:inline-flex">
                        {user.role === 'admin' ? 'Админ' : user.role === 'business+' ? 'Business+' : user.role === 'business' ? 'Бизнес' : 'Клиент'}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {user.createdAt ? format(new Date(user.createdAt), 'dd.MM.yy', { locale: bg }) : '—'}
                      </span>
                    </div>
                  </Link>
                ))}
            {!loading && latestUsers.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Няма регистрирани потребители.</p>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                <Building className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold">Последни бизнеси</h3>
                <p className="text-[11px] text-muted-foreground">Нови салони в каталога</p>
              </div>
            </div>
            <Link href="/admin/business" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Всички <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-border/60">
            {loading
              ? Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3 px-5 py-3">
                    <Skeleton className="h-9 w-9 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-36" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                ))
              : latestSalons.map((salon) => (
                  <Link
                    key={salon.id}
                    href={`/salons/${salon.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500/15 to-teal-500/15 text-emerald-600 dark:text-emerald-300">
                      <Building className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{salon.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {salon.city || 'Без град'}
                        {salon.region ? ` · ${salon.region}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          'hidden rounded-full text-[10px] sm:inline-flex',
                          salon.status === 'approved'
                            ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                            : salon.status === 'rejected'
                              ? 'border-rose-500/30 text-rose-600 dark:text-rose-400'
                              : 'border-amber-500/30 text-amber-600 dark:text-amber-400'
                        )}
                      >
                        {salon.status === 'approved' ? 'Одобрен' : salon.status === 'rejected' ? 'Отказан' : 'Чака'}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {salon.createdAt ? format(new Date(salon.createdAt), 'dd.MM.yy', { locale: bg }) : '—'}
                      </span>
                    </div>
                  </Link>
                ))}
            {!loading && latestSalons.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Няма добавени салони.</p>
            )}
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">Последни плащания</h3>
              <p className="text-[11px] text-muted-foreground">Промоции и кампании</p>
            </div>
          </div>
          <Link href="/admin/payments" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Всички <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Бизнес</TableHead>
                <TableHead>Сума</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead>Дата</TableHead>
                <TableHead className="pr-5 text-right">ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell className="pl-5"><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell className="pr-5"><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                  </TableRow>
                ))
              ) : latestPayments.length > 0 ? (
                latestPayments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="pl-5 font-medium">{payment.businessName || payment.businessId || 'N/A'}</TableCell>
                    <TableCell className="tabular-nums">
                      {(payment.amount || 0).toFixed(2)} {payment.currency || 'EUR'}
                    </TableCell>
                    <TableCell><PaymentStatusBadge status={payment.status} /></TableCell>
                    <TableCell className="text-muted-foreground">
                      {payment.createdAt ? format(payment.createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg }) : '—'}
                    </TableCell>
                    <TableCell className="pr-5 text-right font-mono text-[11px] text-muted-foreground">
                      {payment.id.slice(0, 8)}…
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    Няма скорошни плащания.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

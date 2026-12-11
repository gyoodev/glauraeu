'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3, Eye, LineChart as LineChartIcon, TrendingUp, Users } from 'lucide-react';
import type { Salon } from '@/types';
import { cn } from '@/lib/utils';

interface ChartData {
  month: string;
  count: number;
}

interface AnalyticsChartsProps {
  salon?: Salon;
  monthlyReservationsData?: ChartData[];
  monthlyViewsData?: ChartData[];
  monthlyUserData?: { month: string; users: number }[];
  monthlySalonData?: { month: string; salons: number }[];
  monthlyPaymentData?: { month: string; payments: number }[];
  activityFeed?: { id: string; icon: React.ElementType; text: string; time: string }[];
  chartConfig?: {
    users?: { label: string; color: string };
    salons?: { label: string; color: string };
    payments?: { label: string; color: string };
    views?: { color: string };
    reservations?: { color: string };
  };
  loading?: boolean;
}

const AXIS_STYLE = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' } as const;

function ActivityCard({ activityFeed, loading }: { activityFeed?: AnalyticsChartsProps['activityFeed']; loading?: boolean }) {
  return (
    <Card className="flex flex-col overflow-hidden rounded-2xl border-border/70 shadow-sm">
      <CardHeader className="border-b border-border/60 pb-4">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <TrendingUp className="h-4 w-4" />
          </span>
          Последна активност
        </CardTitle>
        <CardDescription className="text-xs">Най-скорошните събития в платформата</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-5 py-4">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-36 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : activityFeed && activityFeed.length > 0 ? (
          <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[17px] before:top-2 before:w-px before:bg-border/80">
            {activityFeed.map((item) => (
              <li key={item.id} className="relative flex items-start gap-3">
                <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background text-muted-foreground shadow-sm">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block text-sm font-medium leading-snug">{item.text}</span>
                  <span className="block text-xs text-muted-foreground">{item.time}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <TrendingUp className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium">Все още няма активност</p>
            <p className="max-w-[220px] text-xs text-muted-foreground">Новите потребители, салони и плащания ще се показват тук.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AnalyticsCharts({
  salon,
  monthlyReservationsData,
  monthlyViewsData,
  monthlyUserData,
  monthlySalonData,
  monthlyPaymentData,
  activityFeed,
  chartConfig,
  loading,
}: AnalyticsChartsProps) {
  const totalBookings = monthlyReservationsData?.reduce((acc, cur) => acc + cur.count, 0) ?? 0;
  const totalViews = salon?.totalViews || 0;
  const conversionRate = totalViews > 0 ? (totalBookings / totalViews) * 100 : 0;

  const combinedSalonData =
    monthlyReservationsData && monthlyViewsData
      ? monthlyReservationsData.map((resData, index) => ({
          month: resData.month,
          reservations: resData.count,
          views: monthlyViewsData[index]?.count || 0,
        }))
      : [];

  const combinedAdminData = React.useMemo(
    () =>
      monthlyUserData?.map((userItem, index) => ({
        month: userItem.month,
        users: userItem.users,
        salons: monthlySalonData?.[index]?.salons || 0,
        payments: monthlyPaymentData?.[index]?.payments || 0,
      })) || [],
    [monthlyUserData, monthlySalonData, monthlyPaymentData]
  );

  const usersColor = chartConfig?.users?.color || 'hsl(var(--chart-1))';
  const salonsColor = chartConfig?.salons?.color || 'hsl(var(--chart-2))';
  const paymentsColor = chartConfig?.payments?.color || 'hsl(var(--chart-3))';

  // Salon specific analytics
  if (salon) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { title: 'Общо прегледи', value: totalViews, icon: Eye },
            { title: 'Общо резервации', value: totalBookings, icon: Users },
            { title: 'Конверсия', value: `${conversionRate.toFixed(2)}%`, icon: TrendingUp },
          ].map((item) => (
            <Card key={item.title} className="rounded-2xl border-border/70 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{item.title}</CardTitle>
                <item.icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">{item.value}</div>
                {item.title === 'Конверсия' && (
                  <p className="mt-1 text-xs text-muted-foreground">От прегледите са се превърнали в резервации</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
          <CardHeader className="border-b border-border/60 pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BarChart3 className="h-4 w-4" />
              </span>
              Прегледи и резервации
            </CardTitle>
            <CardDescription className="text-xs">Сравнение на месечните прегледи спрямо направените резервации.</CardDescription>
          </CardHeader>
          <CardContent className="h-[350px] px-2 pb-4 pt-6 md:px-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={combinedSalonData} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="4 6" vertical={false} className="stroke-border/50" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS_STYLE} />
                <YAxis tickLine={false} axisLine={false} tick={AXIS_STYLE} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted) / 0.6)', radius: 8 }}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--popover))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.75rem',
                    fontSize: 12,
                    boxShadow: '0 12px 30px -12px rgba(15,23,42,.25)',
                  }}
                  labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
                />
                <Bar dataKey="views" fill={salonsColor} name="Прегледи" radius={[6, 6, 0, 0]} barSize={18} />
                <Bar dataKey="reservations" fill={usersColor} name="Резервации" radius={[6, 6, 0, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm xl:col-span-2">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <LineChartIcon className="h-4 w-4" />
              </span>
              Активност през годината
            </CardTitle>
            <CardDescription className="text-xs">Нови потребители, салони и приходи по месеци.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-muted-foreground">
            {[
              { label: 'Потребители', color: usersColor },
              { label: 'Салони', color: salonsColor },
              { label: 'Приходи', color: paymentsColor },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent className="h-[340px] px-2 pb-4 pt-6 md:px-4">
          {loading ? (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                Зареждаме графиката…
              </div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={combinedAdminData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminUsersGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={usersColor} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={usersColor} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="adminSalonsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={salonsColor} stopOpacity={0.24} />
                    <stop offset="100%" stopColor={salonsColor} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="adminPaymentsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={paymentsColor} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={paymentsColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" vertical={false} className="stroke-border/50" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS_STYLE} dy={6} />
                <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_STYLE} allowDecimals={false} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickLine={false}
                  axisLine={false}
                  tick={AXIS_STYLE}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1, strokeDasharray: '4 4' }}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--popover))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.75rem',
                    fontSize: 12,
                    boxShadow: '0 16px 40px -18px rgba(15,23,42,.35)',
                  }}
                  labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600, marginBottom: 4 }}
                  formatter={(value: number, name: string) => {
                    const label =
                      name === 'users' ? 'Потребители' : name === 'salons' ? 'Салони' : 'Приходи';
                    return [name === 'payments' ? `${Number(value).toFixed(2)} €` : value, label];
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="users"
                  stroke={usersColor}
                  strokeWidth={2.5}
                  fill="url(#adminUsersGradient)"
                  activeDot={{ r: 4, strokeWidth: 2 }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="salons"
                  stroke={salonsColor}
                  strokeWidth={2.5}
                  fill="url(#adminSalonsGradient)"
                  activeDot={{ r: 4, strokeWidth: 2 }}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="payments"
                  stroke={paymentsColor}
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  fill="url(#adminPaymentsGradient)"
                  activeDot={{ r: 4, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <ActivityCard activityFeed={activityFeed} loading={loading} />
    </div>
  );
}

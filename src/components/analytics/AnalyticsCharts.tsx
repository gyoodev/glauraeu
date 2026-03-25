
'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { BarChart3, TrendingUp, Users, Activity, Eye, LineChart as LineChartIcon } from 'lucide-react';
import type { Salon } from '@/types';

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
  activityFeed?: any[]; // Keep as any for flexibility for now
  chartConfig?: any; // Keep as any for flexibility
  loading?: boolean;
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
  loading
}: AnalyticsChartsProps) {
  
  const totalBookings = monthlyReservationsData?.reduce((acc, cur) => acc + cur.count, 0) ?? 0;
  const totalViews = salon?.totalViews || 0;
  
  const conversionRate = totalViews > 0 ? (totalBookings / totalViews) * 100 : 0;

  const combinedSalonData = monthlyReservationsData && monthlyViewsData ? monthlyReservationsData.map((resData, index) => ({
    month: resData.month,
    reservations: resData.count,
    views: monthlyViewsData[index]?.count || 0,
  })) : [];
  
  const combinedAdminData = React.useMemo(() => {
    return monthlyUserData?.map((userItem, index) => ({
        month: userItem.month,
        users: userItem.users,
        salons: monthlySalonData?.[index]?.salons || 0,
        payments: monthlyPaymentData?.[index]?.payments || 0,
    })) || [];
  }, [monthlyUserData, monthlySalonData, monthlyPaymentData]);


  // Render for Salon Specific Analytics
  if (salon) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Общо прегледи</CardTitle>
              <Eye className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalViews}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Общо резервации</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalBookings}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Конверсия</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{conversionRate.toFixed(2)}%</div>
               <p className="text-xs text-muted-foreground">
                От прегледите са се превърнали в резервации
              </p>
            </CardContent>
          </Card>
        </div>

         <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <BarChart3 className="mr-2 h-5 w-5 text-primary" />
              Прегледи и Резервации
            </CardTitle>
             <CardDescription>
              Сравнение на месечните прегледи на профила спрямо направените резервации.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[350px] p-2 md:p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={combinedSalonData} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted))', radius: 4 }}
                  contentStyle={{ backgroundColor: 'hsl(var(--background))', borderColor: 'hsl(var(--border))', borderRadius: '0.5rem' }}
                  labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 'bold' }}
                />
                <Legend iconSize={10} wrapperStyle={{fontSize: "12px", paddingTop: "10px"}} />
                <Bar dataKey="views" fill={chartConfig?.views?.color || "hsl(var(--chart-2))"} name="Прегледи" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="reservations" fill={chartConfig?.reservations?.color || "hsl(var(--chart-1))"} name="Резервации" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render for Admin Dashboard Analytics
  return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="shadow-lg lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center">
              <LineChartIcon className="mr-2 h-5 w-5 text-primary" />
              Месечна активност
            </CardTitle>
            <CardDescription>
              Преглед на нови потребители, салони и приходи по месеци.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[350px] p-2 md:p-4">
            {loading ? (
                <div className="flex h-full items-center justify-center">
                  <p>Зареждане на графики...</p>
                </div>
              ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={combinedAdminData} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" stroke={chartConfig?.users.color} fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" stroke={chartConfig?.payments.color} fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--background))', borderColor: 'hsl(var(--border))', borderRadius: '0.5rem' }}
                    labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 'bold' }}
                  />
                  <Legend iconSize={10} wrapperStyle={{fontSize: "12px", paddingTop: "10px"}}/>
                  <Line yAxisId="left" type="monotone" dataKey="users" name="Потребители" stroke={chartConfig?.users.color} strokeWidth={2} dot={{ r: 4, fill: chartConfig?.users.color }} activeDot={{ r: 6 }} />
                  <Line yAxisId="left" type="monotone" dataKey="salons" name="Салони" stroke={chartConfig?.salons.color} strokeWidth={2} dot={{ r: 4, fill: chartConfig?.salons.color }} activeDot={{ r: 6 }} />
                  <Line yAxisId="right" type="monotone" dataKey="payments" name="Плащания (EUR)" stroke={chartConfig?.payments.color} strokeWidth={2} dot={{ r: 4, fill: chartConfig?.payments.color }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center"><Activity className="mr-2 h-5 w-5 text-primary" />Последна Активност</CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            {loading ? <p>Зареждане...</p> : (
              <ul className="space-y-4">
                {activityFeed && activityFeed.map((item) => (
                  <li key={item.id} className="flex items-center">
                    <div className="p-2 bg-muted rounded-full mr-3">
                      <item.icon className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{item.text}</p>
                      <p className="text-xs text-muted-foreground">{item.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
  );
}

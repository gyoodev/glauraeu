
'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Users,
  Briefcase,
  CalendarCheck,
  DollarSign,
  Activity,
  BarChart3,
  UserPlus,
  Building,
  CreditCard,
  PieChart as PieChartIcon,
  TrendingUp,
  TrendingDown,
  ListFilter, 
  Search, 
  LineChart as LineChartLucide,
  Crown
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getFirestore, collection, query, orderBy, limit, getDocs, Timestamp, where } from 'firebase/firestore';
import type { UserProfile, Salon, Booking } from '@/types';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';
import { auth } from '@/lib/firebase';
import Link from 'next/link';
import { mapUserProfile, mapSalon } from '@/utils/mappers';
import AnalyticsCharts from '@/components/analytics/AnalyticsCharts';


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

const initialStats = [
  { title: 'Общо Потребители', value: '0', icon: Users, color: 'text-blue-500', bgColor: 'bg-stat-blue-light dark:bg-stat-blue-light/30', trendInfo: '', dataKey: 'totalUsers', href: '/admin/users' },
  { title: 'Общо Салони', value: '0', icon: Briefcase, color: 'text-green-500', bgColor: 'bg-stat-green-light dark:bg-stat-green-light/30', trendInfo: '', dataKey: 'totalSalons', href: '/admin/business' },
  { title: 'Абонаменти (Бизнес+)', value: '0', icon: Crown, color: 'text-amber-500', bgColor: 'bg-amber-500/10 dark:bg-amber-500/30', trendInfo: '', dataKey: 'activeSubscriptions', href: '/admin/subscriptions' },
  { title: 'Активни Резервации', value: '0', icon: CalendarCheck, color: 'text-purple-500', bgColor: 'bg-purple-500/10 dark:bg-purple-500/30', trendInfo: '', dataKey: 'activeBookings', href: '/admin/bookings' }, 
  { title: 'Приходи (Промоции)', value: '0.00 €', icon: DollarSign, color: 'text-orange-500', bgColor: 'bg-stat-orange-light dark:bg-stat-orange-light/30', trendInfo: '', dataKey: 'totalRevenue', href: '/admin/payments' },
];

const monthlyDataPlaceholder = Array(12).fill(null).map((_, i) => {
  const monthDate = new Date(new Date().getFullYear(), i, 1);
  return {
    month: format(monthDate, 'LLL yy', { locale: bg }), 
    users: 0,
    salons: 0,
    payments: 0,
  };
});

const recentActivityDataPlaceholder = [
  { id: 'placeholder-1', icon: Activity, text: 'Все още няма скорошна активност.', time: '', type: 'placeholder' },
];


export default function AdminIndexPage() {
  const [stats, setStats] = useState(initialStats);
  const [monthlyUserData, setMonthlyUserData] = useState(monthlyDataPlaceholder.map(d => ({ month: d.month, users: d.users })));
  const [monthlySalonData, setMonthlySalonData] = useState(monthlyDataPlaceholder.map(d => ({ month: d.month, salons: d.salons })));
  const [monthlyPaymentData, setMonthlyPaymentData] = useState(monthlyDataPlaceholder.map(d => ({ month: d.month, payments: d.payments })));

  const [activityFeed, setActivityFeed] = useState(recentActivityDataPlaceholder);

  const [latestUsers, setLatestUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [latestSalons, setLatestSalons] = useState<Salon[]>([]);
  const [loadingSalons, setLoadingSalons] = useState(true);
  const [latestPayments, setLatestPayments] = useState<PromotionPayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);

  const [loadingCharts, setLoadingCharts] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);


  const firestore = getFirestore(auth.app);

  useEffect(() => {
    const fetchData = async () => {
      setLoadingUsers(true);
      setLoadingSalons(true);
      setLoadingPayments(true);
      setLoadingCharts(true);
      setLoadingStats(true);

      try {
        // Fetch Users
        const usersRef = collection(firestore, 'users');
        const usersSnapshot = await getDocs(usersRef);
        const usersList = usersSnapshot.docs.map(doc => mapUserProfile(doc.data(), doc.id));
        
        const validUsersWithDate = usersList.filter(user => user.createdAt);
        setLatestUsers(validUsersWithDate.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 3));
        
        const aggregatedMonthlyUsers: { [key: string]: number } = {};
        validUsersWithDate.forEach(user => {
          try {
            const date = new Date(user.createdAt); 
            if (!isNaN(date.getTime())) { 
              const monthKey = format(date, 'LLL yy', { locale: bg });
              aggregatedMonthlyUsers[monthKey] = (aggregatedMonthlyUsers[monthKey] || 0) + 1;
            } else {
              console.warn(`Invalid createdAt date for user ${'${user.id}'}: ${'${user.createdAt}'}`);
            }
          } catch (e) {
            console.warn(`Error parsing date for user ${'${user.id}'}: ${'${user.createdAt}'}`, e);
          }
        });
        setMonthlyUserData(monthlyDataPlaceholder.map(item => ({
          ...item,
          users: aggregatedMonthlyUsers[item.month] || 0,
        })));

        // Fetch Salons
        const salonsRef = collection(firestore, 'salons');
        const salonsSnapshot = await getDocs(salonsRef);
        const salonsList = salonsSnapshot.docs.map(doc => mapSalon(doc.data(), doc.id));
        
        const validSalonsWithDate = salonsList.filter(salon => salon.createdAt); 
        setLatestSalons(validSalonsWithDate.sort((a, b) => {
          // Add a check to ensure createdAt is not undefined before creating a new Date
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        }).slice(0, 3));

        const aggregatedMonthlySalons: { [key: string]: number } = {};
         validSalonsWithDate.forEach(salon => {
          try {
            if (salon.createdAt) { // Ensure createdAt exists
              const date = new Date(salon.createdAt); 
              if (!isNaN(date.getTime())) {
                const monthKey = format(date, 'LLL yy', { locale: bg });
                aggregatedMonthlySalons[monthKey] = (aggregatedMonthlySalons[monthKey] || 0) + 1;
              } else {
                console.warn(`Invalid createdAt date for salon ${'${salon.id}'}: ${'${salon.createdAt}'}`);
              }
            }
          } catch (e) {
            console.warn(`Error parsing date for salon ${'${salon.id}'}: ${'${salon.createdAt}'}`, e);
          }
        });
        setMonthlySalonData(monthlyDataPlaceholder.map(item => ({
          ...item,
          salons: aggregatedMonthlySalons[item.month] || 0,
        })));

        // Fetch Payments
        const paymentsRef = collection(firestore, 'promotionsPayments');
        const paymentsQuery = query(paymentsRef, orderBy('createdAt', 'desc')); 
        const paymentsSnapshot = await getDocs(paymentsQuery);
        const paymentsList = paymentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PromotionPayment));

        const validPaymentsWithDate = paymentsList.filter(p => p.createdAt && p.createdAt.toDate); 
        setLatestPayments(validPaymentsWithDate.slice(0, 10));

        const aggregatedMonthlyPayments: { [key: string]: number } = {};
        validPaymentsWithDate.forEach(payment => {
          try {
            const date = payment.createdAt.toDate(); 
            if (!isNaN(date.getTime())) {
              const monthKey = format(date, 'LLL yy', { locale: bg });
              aggregatedMonthlyPayments[monthKey] = (aggregatedMonthlyPayments[monthKey] || 0) + (payment.amount || 0);
            } else {
               console.warn(`Invalid createdAt date for payment ${'${payment.id}'}`);
            }
          } catch (e) {
            console.warn(`Error processing date for payment ${'${payment.id}'}`, e);
          }
        });
        setMonthlyPaymentData(monthlyDataPlaceholder.map(item => ({
          ...item,
          payments: aggregatedMonthlyPayments[item.month] || 0,
        })));
        
        const totalRevenue = validPaymentsWithDate
          .filter(p => p.status === 'completed')
          .reduce((sum, p) => sum + (p.amount || 0), 0);

        // Fetch Active Bookings
        const bookingsRef = collection(firestore, 'bookings');
        const activeBookingsQuery = query(bookingsRef, where('status', 'in', ['pending', 'confirmed']));
        const activeBookingsSnapshot = await getDocs(activeBookingsQuery);
        const activeBookingsCount = activeBookingsSnapshot.size;

        const activeSubscriptionsCount = usersList.filter(u => u.role === 'business+' || u.businessplus).length;

        setStats(prevStats => prevStats.map(stat => {
          if (stat.dataKey === 'totalUsers') return { ...stat, value: usersSnapshot.size.toString() };
          if (stat.dataKey === 'totalSalons') return { ...stat, value: salonsSnapshot.size.toString() };
          if (stat.dataKey === 'activeSubscriptions') return { ...stat, value: activeSubscriptionsCount.toString() };
          if (stat.dataKey === 'activeBookings') return { ...stat, value: activeBookingsCount.toString() };
          if (stat.dataKey === 'totalRevenue') return { ...stat, value: `${totalRevenue.toFixed(2)} €` };
          return stat;
        }));
        setLoadingStats(false);


        const newActivityFeed = [];
        if (usersList.length > 0 && validUsersWithDate[0]?.createdAt) {
            try {
                const userDate = new Date(validUsersWithDate[0].createdAt);
                newActivityFeed.push({ id: 'activity-user', icon: UserPlus, text: `Нов потребител: ${validUsersWithDate[0].name || validUsersWithDate[0].displayName || 'N/A'}`, time: format(userDate, 'dd.MM.yyyy HH:mm', { locale: bg }), type: 'user' });
            } catch (e) { console.warn("Error formatting user activity time", e); }
        }
        if (salonsList.length > 0 && validSalonsWithDate[0]?.createdAt) {
            try {
                 const salonDate = new Date(validSalonsWithDate[0].createdAt);
                 newActivityFeed.push({ id: 'activity-salon', icon: Building, text: `Нов салон: ${validSalonsWithDate[0].name || 'N/A'}`, time: format(salonDate, 'dd.MM.yyyy HH:mm', { locale: bg }), type: 'salon' });
            } catch (e) { console.warn("Error formatting salon activity time", e); }
        }
        if (paymentsList.length > 0 && validPaymentsWithDate[0]?.createdAt) {
            try {
                newActivityFeed.push({ id: 'activity-payment', icon: CreditCard, text: `Плащане: ${(validPaymentsWithDate[0].amount || 0).toFixed(2)} ${validPaymentsWithDate[0].currency || ''}`, time: format(validPaymentsWithDate[0].createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg }), type: 'payment' });
            } catch (e) { console.warn("Error formatting payment activity time", e); }
        }
        setActivityFeed(newActivityFeed.length > 0 ? newActivityFeed.slice(0, 5) : recentActivityDataPlaceholder);

      } catch (error) {
        console.error("Error fetching admin dashboard data:", error);
      } finally {
        setLoadingUsers(false);
        setLoadingSalons(false);
        setLoadingPayments(false);
        setLoadingCharts(false);
      }
    };

    fetchData();
  }, [firestore]);

  const getRoleDisplayName = (role?: UserProfile['role']) => {
    switch (role) {
      case 'admin': return 'Администратор';
      case 'business': return 'Бизнес';
      case 'business+': return 'Бизнес+';
      case 'customer': return 'Клиент';
      default: return 'Неопределена';
    }
  };
  
  const getPaymentStatusDisplayName = (status?: PromotionPayment['status']) => {
    switch (status) {
      case 'completed': return <Badge variant="default" className="bg-green-500 hover:bg-green-600">Завършено</Badge>;
      case 'pending': return <Badge variant="outline">Чакащо</Badge>;
      case 'failed': return <Badge variant="destructive">Неуспешно</Badge>;
      default: return <Badge variant="secondary">Неизвестен</Badge>;
    }
  };

  const chartConfig = {
    users: { label: "Потребители", color: "hsl(var(--chart-1))" },
    salons: { label: "Салони", color: "hsl(var(--chart-2))" },
    payments: { label: "Плащания (EUR)", color: "hsl(var(--chart-3))" },
  };


  return (
    <div className="space-y-8">
      {/* Stats Cards Section */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link href={stat.href || '#'} key={stat.title} className="block">
            <Card className={`shadow-lg hover:shadow-xl transition-shadow duration-300 ${stat.bgColor} h-full`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className={`text-sm font-medium ${stat.color}`}>{stat.title}</CardTitle>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </CardHeader>
              <CardContent>
                {loadingStats ? (
                    <Skeleton className="h-8 w-20" />
                ) : (
                    <div className={`text-3xl font-bold ${stat.color}`}>{stat.value}</div>
                )}
                {stat.trendInfo && (
                  <p className={`text-xs mt-1 ${stat.trendInfo.startsWith('+') ? 'text-green-600' : stat.trendInfo.startsWith('-') ? 'text-red-600' : 'text-muted-foreground'}`}>
                    {stat.trendInfo.startsWith('+') && <TrendingUp className="inline h-3 w-3 mr-1" />}
                    {stat.trendInfo.startsWith('-') && <TrendingDown className="inline h-3 w-3 mr-1" />}
                    {stat.trendInfo}
                  </p>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <AnalyticsCharts 
        loading={loadingCharts}
        monthlyUserData={monthlyUserData}
        monthlySalonData={monthlySalonData}
        monthlyPaymentData={monthlyPaymentData}
        activityFeed={activityFeed}
        chartConfig={chartConfig}
      />


      {/* Latest Users, Salons, Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center"><UserPlus className="mr-2 h-5 w-5 text-primary" />Последни регистрирани потребители</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingUsers ? <p className="text-center text-muted-foreground pt-4">Зареждане...</p> : latestUsers.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име</TableHead>
                    <TableHead>Имейл</TableHead>
                    <TableHead>Роля</TableHead>
                    <TableHead>Дата</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {latestUsers.map(user => (
                    <TableRow key={user.id}>
                      <TableCell>{user.displayName || user.name || 'N/A'}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell><Badge variant={user.role === 'admin' ? 'destructive' : user.role === 'business' ? 'secondary' : 'outline'}>{getRoleDisplayName(user.role)}</Badge></TableCell>
                      <TableCell>{user.createdAt ? format(new Date(user.createdAt), 'dd.MM.yyyy', { locale: bg }) : 'N/A'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <p className="text-center text-muted-foreground pt-4">Няма наскоро регистрирани потребители.</p>}
          </CardContent>
        </Card>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center"><Building className="mr-2 h-5 w-5 text-primary" />Последни създадени бизнеси</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingSalons ? <p className="text-center text-muted-foreground pt-4">Зареждане...</p> : latestSalons.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име на салон</TableHead>
                    <TableHead>Град</TableHead>
                    <TableHead>Собственик ID</TableHead>
                    <TableHead>Дата</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {latestSalons.map(salon => (
                    <TableRow key={salon.id}>
                      <TableCell>{salon.name}</TableCell>
                      <TableCell>{salon.city || 'N/A'}</TableCell>
                      <TableCell className="text-xs">{salon.ownerId || 'N/A'}</TableCell>
                      <TableCell>{salon.createdAt ? format(new Date(salon.createdAt), 'dd.MM.yyyy', { locale: bg }) : 'N/A'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : <p className="text-center text-muted-foreground pt-4">Няма наскоро създадени бизнеси.</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center"><CreditCard className="mr-2 h-5 w-5 text-primary" />Последни плащания за промоции</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 flex flex-col items-center justify-center p-6 bg-muted/30 rounded-lg border border-dashed">
            <PieChartIcon className="h-16 w-16 text-primary/70 mb-4" />
            <p className="text-center text-muted-foreground text-sm">
              Място за кръгова диаграма на плащанията (напр. по тип пакет или по месеци).
            </p>
            <p className="text-xs text-muted-foreground mt-1">(Ще бъде добавено по-късно)</p>
          </div>
          <div className="md:col-span-2">
            {loadingPayments ? <p className="text-center text-muted-foreground pt-4">Зареждане...</p> : latestPayments.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Плащане ID</TableHead>
                      <TableHead>Име на бизнес</TableHead>
                      <TableHead>Сума</TableHead>
                      <TableHead>Статус</TableHead>
                      <TableHead>Дата</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {latestPayments.map(payment => (
                      <TableRow key={payment.id}>
                        <TableCell className="text-xs">{payment.id}</TableCell>
                        <TableCell>{payment.businessName || payment.businessId || 'N/A'}</TableCell>
                        <TableCell>{(payment.amount || 0).toFixed(2)} {payment.currency}</TableCell>
                        <TableCell>{getPaymentStatusDisplayName(payment.status)}</TableCell>
                        <TableCell>{payment.createdAt ? format(payment.createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg }) : 'N/A'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : <p className="text-center text-muted-foreground pt-4">Няма скорошни плащания.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

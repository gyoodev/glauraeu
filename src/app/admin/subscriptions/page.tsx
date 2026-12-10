'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { collection, getDocs, doc, setDoc, query, orderBy, Timestamp } from 'firebase/firestore';
import { auth, firestore } from '@/lib/firebase';
import type { UserProfile, Salon, Payment } from '@/types';
import { mapUserProfile, mapSalon, mapPayment } from '@/utils/mappers';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { 
  Crown, 
  Sparkles, 
  Search, 
  RefreshCcw, 
  UserCheck, 
  UserX, 
  CalendarClock, 
  Edit, 
  CheckCircle2, 
  AlertTriangle, 
  CreditCard,
  Building2,
  Clock,
  ShieldAlert,
  Loader2,
  Zap,
} from 'lucide-react';
import { format, isFuture, addDays, addMonths, addYears } from 'date-fns';
import { bg } from 'date-fns/locale';

interface UserSubscriptionDetails {
  user: UserProfile;
  isActive: boolean;
  isLifetime: boolean;
  expiresAt: Date | null;
  packageId?: string;
}

interface SalonPromotionDetails {
  salon: Salon;
  isActive: boolean;
  expiresAt: Date | null;
  packageName?: string;
  packageId?: string;
}

export default function AdminSubscriptionsPage() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [activeTab, setActiveTab] = useState('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired'>('all');

  // Dialog States
  const [isUserActivateOpen, setIsUserActivateOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [userDurationType, setUserDurationType] = useState('1_month');
  const [userCustomDate, setUserCustomDate] = useState('');

  const [isSalonActivateOpen, setIsSalonActivateOpen] = useState(false);
  const [selectedSalonId, setSelectedSalonId] = useState('');
  const [salonDurationType, setSalonDurationType] = useState('30_days');
  const [salonCustomDate, setSalonCustomDate] = useState('');

  const [isEditDateOpen, setIsEditDateOpen] = useState(false);
  const [editTargetType, setEditTargetType] = useState<'user' | 'salon'>('user');
  const [editTargetId, setEditTargetId] = useState('');
  const [editTargetName, setEditTargetName] = useState('');
  const [newExpirationDate, setNewExpirationDate] = useState('');

  const [isDeactivateOpen, setIsDeactivateOpen] = useState(false);
  const [deactivateTargetType, setDeactivateTargetType] = useState<'user' | 'salon'>('user');
  const [deactivateTargetId, setDeactivateTargetId] = useState('');
  const [deactivateTargetName, setDeactivateTargetName] = useState('');

  const [isRunningWorker, setIsRunningWorker] = useState(false);

  const handleRunCleanupWorker = async () => {
    setIsRunningWorker(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        toast({
          title: 'Сесията е изтекла',
          description: 'Влезте отново, за да стартирате синхронизацията.',
          variant: 'destructive',
        });
        return;
      }

      const res = await fetch('/api/admin/cleanup-promotions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "Worker синхронизацията завърши",
          description: `Върнати потребители към стара роля: ${data.stats?.usersCleaned ?? 0}, Деактивирани промоции: ${data.stats?.salonsCleaned ?? 0}, Изтекли абонаменти: ${data.stats?.subscriptionsExpired ?? 0}.`,
        });
        await fetchData();
      } else {
        toast({
          title: "Грешка при изпълнение на Worker",
          description: data.message || "Неуспешна синхронизация.",
          variant: "destructive",
        });
      }
    } catch (e: any) {
      toast({
        title: "Грешка",
        description: e.message || "Неуспешно свързване със сървъра.",
        variant: "destructive",
      });
    } finally {
      setIsRunningWorker(false);
    }
  };

  const fetchData = useCallback(async () => {
    if (!firestore || !firestore.type) return;
    setIsLoading(true);
    try {
      // 1. Fetch Users
      const usersSnap = await getDocs(collection(firestore, 'users'));
      const usersList = usersSnap.docs.map(d => mapUserProfile(d.data(), d.id));
      setUsers(usersList);

      // 2. Fetch Salons
      const salonsSnap = await getDocs(collection(firestore, 'salons'));
      const salonsList = salonsSnap.docs.map(d => mapSalon(d.data(), d.id));
      setSalons(salonsList);

      // 3. Fetch Payments
      try {
        const paymentsQuery = query(collection(firestore, 'promotionsPayments'), orderBy('createdAt', 'desc'));
        const paymentsSnap = await getDocs(paymentsQuery);
        const paymentsList = paymentsSnap.docs.map(d => mapPayment(d.data(), d.id));
        setPayments(paymentsList);
      } catch (pErr) {
        console.debug('No promotionsPayments collection or ordering index, fetching default:', pErr);
        const paymentsSnap = await getDocs(collection(firestore, 'promotionsPayments'));
        const paymentsList = paymentsSnap.docs.map(d => mapPayment(d.data(), d.id));
        setPayments(paymentsList);
      }
    } catch (err: any) {
      console.error('Error fetching admin subscription data:', err);
      toast({
        title: 'Грешка при зареждане',
        description: err.message || 'Неуспешно зареждане на абонаментите.',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Process User Subscriptions
  const userSubscriptions = useMemo<UserSubscriptionDetails[]>(() => {
    return users.map(user => {
      const isBusinessPlusRole = user.role === 'business+';
      let expiresAt: Date | null = null;
      let isLifetime = false;
      let isActive = false;

      if (isBusinessPlusRole || user.businessplus) {
        if (user.businessPlusExpiresAt) {
          const parsed = new Date(user.businessPlusExpiresAt);
          if (!isNaN(parsed.getTime())) {
            expiresAt = parsed;
            isActive = isFuture(parsed);
          }
        } else {
          isLifetime = true;
          isActive = true;
        }
      }

      return {
        user,
        isActive,
        isLifetime,
        expiresAt,
        packageId: user.businessPlusPackageId,
      };
    });
  }, [users]);

  // Process Salon Promotions
  const salonPromotions = useMemo<SalonPromotionDetails[]>(() => {
    return salons.map(salon => {
      let expiresAt: Date | null = null;
      let isActive = false;

      if (salon.promotion && salon.promotion.expiresAt) {
        const parsed = new Date(salon.promotion.expiresAt);
        if (!isNaN(parsed.getTime())) {
          expiresAt = parsed;
          isActive = !!salon.promotion.isActive && isFuture(parsed);
        }
      }

      return {
        salon,
        isActive,
        expiresAt,
        packageName: salon.promotion?.packageName,
        packageId: salon.promotion?.packageId,
      };
    });
  }, [salons]);

  // Statistics Summary
  const stats = useMemo(() => {
    const activeBusinessPlus = userSubscriptions.filter(u => u.isActive).length;
    const activePromotions = salonPromotions.filter(s => s.isActive).length;

    const sevenDaysFromNow = addDays(new Date(), 7);
    const expiringSoonUsers = userSubscriptions.filter(u => u.isActive && !u.isLifetime && u.expiresAt && u.expiresAt <= sevenDaysFromNow).length;
    const expiringSoonSalons = salonPromotions.filter(s => s.isActive && s.expiresAt && s.expiresAt <= sevenDaysFromNow).length;

    const totalRevenue = payments.reduce((acc, p) => acc + (p.amount || 0), 0);

    return {
      activeBusinessPlus,
      activePromotions,
      expiringSoon: expiringSoonUsers + expiringSoonSalons,
      totalPayments: payments.length,
      totalRevenue,
    };
  }, [userSubscriptions, salonPromotions, payments]);

  // Filtered Users Table
  const filteredUsers = useMemo(() => {
    return userSubscriptions.filter(item => {
      const searchMatch = !searchQuery.trim() || 
        item.user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.user.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.user.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.user.id?.toLowerCase().includes(searchQuery.toLowerCase());

      if (statusFilter === 'active') return searchMatch && item.isActive;
      if (statusFilter === 'expired') return searchMatch && !item.isActive && (item.user.role === 'business+' || item.user.businessplus || item.expiresAt);
      return searchMatch;
    });
  }, [userSubscriptions, searchQuery, statusFilter]);

  // Filtered Salons Table
  const filteredSalons = useMemo(() => {
    return salonPromotions.filter(item => {
      const searchMatch = !searchQuery.trim() || 
        item.salon.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.salon.city?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.salon.id?.toLowerCase().includes(searchQuery.toLowerCase());

      if (statusFilter === 'active') return searchMatch && item.isActive;
      if (statusFilter === 'expired') return searchMatch && !item.isActive && item.salon.promotion;
      return searchMatch;
    });
  }, [salonPromotions, searchQuery, statusFilter]);

  // Handler: Manual Activate Business+
  const handleActivateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      toast({ title: 'Грешка', description: 'Моля, изберете потребител.', variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = new Date();
      let expiryDate: Date | null = null;
      let pkgName = 'Бизнес+ (Админ)';

      if (userDurationType === '1_month') {
        expiryDate = addMonths(now, 1);
        pkgName = 'Бизнес+ 1 Месец (Админ)';
      } else if (userDurationType === '3_months') {
        expiryDate = addMonths(now, 3);
        pkgName = 'Бизнес+ 3 Месеца (Админ)';
      } else if (userDurationType === '6_months') {
        expiryDate = addMonths(now, 6);
        pkgName = 'Бизнес+ 6 Месеца (Админ)';
      } else if (userDurationType === '1_year') {
        expiryDate = addYears(now, 1);
        pkgName = 'Бизнес+ 1 Година (Админ)';
      } else if (userDurationType === 'custom' && userCustomDate) {
        expiryDate = new Date(userCustomDate);
        pkgName = 'Бизнес+ Персонализиран (Админ)';
      } else if (userDurationType === 'lifetime') {
        expiryDate = null;
        pkgName = 'Бизнес+ Безсрочен (Админ)';
      }

      const targetUser = users.find(u => u.id === selectedUserId);
      const previousRole = (targetUser?.role && targetUser.role !== 'business+') ? targetUser.role : (targetUser?.previousRole || 'business');

      const userRef = doc(firestore, 'users', selectedUserId);
      await setDoc(userRef, {
        role: 'business+',
        previousRole,
        businessplus: true,
        businessPlusActivatedAt: now.toISOString(),
        businessPlusExpiresAt: expiryDate ? expiryDate.toISOString() : null,
        businessPlusPackageId: userDurationType,
        lastUpdatedAt: now.toISOString(),
      }, { merge: true });
      await setDoc(doc(firestore, 'promotionsPayments', `admin_grant_${selectedUserId}_${now.getTime()}`), {
        businessId: null,
        businessName: targetUser?.name || targetUser?.displayName || 'Потребител',
        promotionId: userDurationType,
        promotionDetails: pkgName,
        amount: 0,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'admin_grant',
        transactionId: `admin_grant_${now.getTime()}`,
        createdAt: Timestamp.fromDate(now),
        userId: selectedUserId,
        ownerName: targetUser?.name || targetUser?.displayName || null,
        ownerEmail: targetUser?.email || null,
        type: 'subscription',
      }, { merge: true });

      toast({
        title: 'Успешна активация!',
        description: `Бизнес+ абонаментът е активиран успешно за ${targetUser?.name || 'потребителя'}.`,
      });

      setIsUserActivateOpen(false);
      setSelectedUserId('');
      fetchData();
    } catch (err: any) {
      console.error('Error activating user:', err);
      toast({ title: 'Грешка', description: err.message || 'Неуспешна активация.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Manual Activate Salon Promotion
  const handleActivateSalon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSalonId) {
      toast({ title: 'Грешка', description: 'Моля, изберете салон.', variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = new Date();
      let expiryDate: Date = addDays(now, 30);
      let pkgName = 'Промоция 30 дни (Админ)';

      if (salonDurationType === '7_days') {
        expiryDate = addDays(now, 7);
        pkgName = 'Промоция 7 дни (Админ)';
      } else if (salonDurationType === '30_days') {
        expiryDate = addDays(now, 30);
        pkgName = 'Промоция 30 дни (Админ)';
      } else if (salonDurationType === '90_days') {
        expiryDate = addDays(now, 90);
        pkgName = 'Промоция 90 дни (Админ)';
      } else if (salonDurationType === 'custom' && salonCustomDate) {
        expiryDate = new Date(salonCustomDate);
        pkgName = 'Промоция Персонализирана (Админ)';
      }

      const targetSalon = salons.find(s => s.id === selectedSalonId);
      const salonRef = doc(firestore, 'salons', selectedSalonId);

      await setDoc(salonRef, {
        promotion: {
          isActive: true,
          packageId: salonDurationType,
          packageName: pkgName,
          purchasedAt: Timestamp.fromDate(now),
          expiresAt: expiryDate.toISOString(),
          paymentMethod: 'admin_grant',
          transactionId: `admin_promo_${now.getTime()}`,
          type: 'one_time',
        },
        lastUpdatedAt: now.toISOString(),
      }, { merge: true });

      await setDoc(doc(firestore, 'promotionsPayments', `admin_promo_${selectedSalonId}_${now.getTime()}`), {
        businessId: selectedSalonId,
        businessName: targetSalon?.name || 'Салон',
        promotionId: salonDurationType,
        promotionDetails: pkgName,
        amount: 0,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'admin_grant',
        transactionId: `admin_promo_${now.getTime()}`,
        createdAt: Timestamp.fromDate(now),
        userId: targetSalon?.ownerId || null,
        ownerName: null,
        ownerEmail: null,
        type: 'one_time',
      }, { merge: true });

      toast({
        title: 'Успешна промоция!',
        description: `Промоцията е активирана успешно за салон "${targetSalon?.name}".`,
      });

      setIsSalonActivateOpen(false);
      setSelectedSalonId('');
      fetchData();
    } catch (err: any) {
      console.error('Error activating salon promotion:', err);
      toast({ title: 'Грешка', description: err.message || 'Неуспешна промоция.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Open Edit Expiration Modal
  const openEditDateModal = (type: 'user' | 'salon', id: string, name: string, currentDate: Date | null) => {
    setEditTargetType(type);
    setEditTargetId(id);
    setEditTargetName(name);
    setNewExpirationDate(currentDate ? format(currentDate, "yyyy-MM-dd'T'HH:mm") : format(addMonths(new Date(), 1), "yyyy-MM-dd'T'HH:mm"));
    setIsEditDateOpen(true);
  };

  // Handler: Save New Expiration Date
  const handleSaveExpirationDate = async () => {
    if (!editTargetId || !newExpirationDate) return;
    setIsSubmitting(true);
    try {
      const parsedDate = new Date(newExpirationDate);
      if (isNaN(parsedDate.getTime())) {
        throw new Error('Невалидна дата');
      }

      if (editTargetType === 'user') {
        const userRef = doc(firestore, 'users', editTargetId);
        await setDoc(userRef, {
          businessPlusExpiresAt: parsedDate.toISOString(),
          lastUpdatedAt: new Date().toISOString(),
        }, { merge: true });
        toast({ title: 'Срокът е обновен', description: `Новият срок за ${editTargetName} е записан.` });
      } else {
        const salonRef = doc(firestore, 'salons', editTargetId);
        await setDoc(salonRef, {
          'promotion.expiresAt': parsedDate.toISOString(),
          'promotion.isActive': isFuture(parsedDate),
          lastUpdatedAt: new Date().toISOString(),
        }, { merge: true });
        toast({ title: 'Срокът е обновен', description: `Новият срок за салон "${editTargetName}" е записан.` });
      }

      setIsEditDateOpen(false);
      fetchData();
    } catch (err: any) {
      toast({ title: 'Грешка', description: err.message || 'Неуспешно обновяване на дата.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Open Deactivate Confirmation
  const openDeactivateModal = (type: 'user' | 'salon', id: string, name: string) => {
    setDeactivateTargetType(type);
    setDeactivateTargetId(id);
    setDeactivateTargetName(name);
    setIsDeactivateOpen(true);
  };

  // Handler: Confirm Deactivation
  const handleConfirmDeactivation = async () => {
    if (!deactivateTargetId) return;
    setIsSubmitting(true);
    try {
      if (deactivateTargetType === 'user') {
        const targetUser = users.find(u => u.id === deactivateTargetId);
        const restoredRole = targetUser?.previousRole || 'business';
        const userRef = doc(firestore, 'users', deactivateTargetId);
        await setDoc(userRef, {
          role: restoredRole,
          businessplus: false,
          businessPlusExpiresAt: null,
          lastUpdatedAt: new Date().toISOString(),
        }, { merge: true });
        toast({ title: 'Абонаментът е деактивиран', description: `Бизнес+ правата за ${deactivateTargetName} бяха отнети (роля върната на "${restoredRole === 'business' ? 'Бизнес' : 'Потребител'}").` });
      } else {
        const salonRef = doc(firestore, 'salons', deactivateTargetId);
        await setDoc(salonRef, {
          'promotion.isActive': false,
          lastUpdatedAt: new Date().toISOString(),
        }, { merge: true });
        toast({ title: 'Промоцията е спряна', description: `Промоцията за салон "${deactivateTargetName}" беше деактивирана.` });
      }

      setIsDeactivateOpen(false);
      fetchData();
    } catch (err: any) {
      toast({ title: 'Грешка', description: err.message || 'Неуспешна деактивация.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Crown className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
                Управление на Абонаменти и Промоции
              </h1>
              <p className="text-muted-foreground text-sm mt-1">
                Пълен административен контрол: активиране, удължаване, промяна на срокове и деактивиране.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button 
            variant="outline" 
            onClick={handleRunCleanupWorker} 
            disabled={isRunningWorker || isLoading} 
            className="rounded-xl border-dashed border-primary/40 text-primary hover:bg-primary/10 shadow-sm"
          >
            <Zap className={`h-4 w-4 mr-2 text-amber-500 ${isRunningWorker ? 'animate-bounce' : ''}`} />
            {isRunningWorker ? 'Синхронизиране...' : 'Синхронизирай изтекли (Worker)'}
          </Button>
          <Button variant="outline" onClick={fetchData} disabled={isLoading} className="rounded-xl">
            <RefreshCcw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Обнови
          </Button>
          <Button onClick={() => setIsUserActivateOpen(true)} className="rounded-xl font-semibold shadow-sm">
            <UserCheck className="h-4 w-4 mr-2" />
            Активирай Бизнес+
          </Button>
          <Button onClick={() => setIsSalonActivateOpen(true)} variant="secondary" className="rounded-xl font-semibold shadow-sm">
            <Sparkles className="h-4 w-4 mr-2 text-primary" />
            Промотирай Салон
          </Button>
        </div>
      </div>

      {/* Top Metrics Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Активни Бизнес+ Абонати</CardTitle>
            <Crown className="h-5 w-5 text-amber-500" />
          </CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-8 w-16" /> : (
              <div className="text-3xl font-extrabold tracking-tight">{stats.activeBusinessPlus}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Потребители с премиум достъп</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Активни Промотирани Салони</CardTitle>
            <Sparkles className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-8 w-16" /> : (
              <div className="text-3xl font-extrabold tracking-tight">{stats.activePromotions}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Салони в списъка с промотирани</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Изтичащи до 7 дни</CardTitle>
            <CalendarClock className="h-5 w-5 text-orange-500" />
          </CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-8 w-16" /> : (
              <div className="text-3xl font-extrabold tracking-tight text-orange-500">{stats.expiringSoon}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Абонаменти, изискващи подновяване</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Общо Плащания & Записи</CardTitle>
            <CreditCard className="h-5 w-5 text-emerald-500" />
          </CardHeader>
          <CardContent>
            {isLoading ? <Skeleton className="h-8 w-20" /> : (
              <div className="text-3xl font-extrabold tracking-tight">{stats.totalPayments}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Оборот: {stats.totalRevenue.toFixed(2)} €</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs Container */}
      <Card className="rounded-2xl border-border/70 shadow-sm overflow-hidden">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="border-b border-border/70 px-6 pt-4 bg-muted/20 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <TabsList className="bg-muted/60 p-1 rounded-xl">
              <TabsTrigger value="users" className="rounded-lg font-semibold text-sm gap-2 data-[state=active]:shadow-sm">
                <Crown className="h-4 w-4 text-amber-500" />
                Бизнес+ Потребители ({userSubscriptions.filter(u => u.isActive).length})
              </TabsTrigger>
              <TabsTrigger value="salons" className="rounded-lg font-semibold text-sm gap-2 data-[state=active]:shadow-sm">
                <Building2 className="h-4 w-4 text-primary" />
                Промоции на Салони ({salonPromotions.filter(s => s.isActive).length})
              </TabsTrigger>
              <TabsTrigger value="payments" className="rounded-lg font-semibold text-sm gap-2 data-[state=active]:shadow-sm">
                <CreditCard className="h-4 w-4 text-emerald-500" />
                История на Плащанията ({payments.length})
              </TabsTrigger>
            </TabsList>

            {/* Filter and Search Bar */}
            <div className="flex items-center gap-3 pb-3 md:pb-0">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Търсене..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 text-sm rounded-xl h-9 bg-background/80"
                />
              </div>

              {activeTab !== 'payments' && (
                <Select value={statusFilter} onValueChange={(val: any) => setStatusFilter(val)}>
                  <SelectTrigger className="w-36 h-9 rounded-xl text-xs bg-background/80">
                    <SelectValue placeholder="Статус" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">Всички</SelectItem>
                    <SelectItem value="active">Само Активни</SelectItem>
                    <SelectItem value="expired">Само Изтекли</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* TAB 1: USERS SUBSCRIPTIONS */}
          <TabsContent value="users" className="p-0 m-0">
            {isLoading ? (
              <div className="p-8 space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground">
                <Crown className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                <h3 className="text-lg font-semibold text-foreground">Няма намерени потребители</h3>
                <p className="text-sm mt-1">Опитайте с други критерии за търсене или филтър.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="font-bold">Потребител</TableHead>
                      <TableHead className="font-bold">Роля</TableHead>
                      <TableHead className="font-bold">Статус</TableHead>
                      <TableHead className="font-bold">Изтича на</TableHead>
                      <TableHead className="font-bold">Пакет / ID</TableHead>
                      <TableHead className="font-bold text-right">Действия</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map(({ user, isActive, isLifetime, expiresAt }) => (
                      <TableRow key={user.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell>
                          <div className="font-semibold text-foreground">{user.name || user.displayName || 'Потребител'}</div>
                          <div className="text-xs text-muted-foreground">{user.email || 'Няма имейл'}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={user.role === 'business+' ? 'default' : user.role === 'business' ? 'secondary' : 'outline'} className="rounded-lg">
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isActive ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 rounded-lg">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Активен
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground rounded-lg">
                              Неактивен / Изтекъл
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {isLifetime ? (
                            <span className="text-xs font-semibold text-primary">Безсрочен (Lifetime)</span>
                          ) : expiresAt ? (
                            <div className="flex items-center gap-1.5 text-sm">
                              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{format(expiresAt, 'dd.MM.yyyy HH:mm', { locale: bg })}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-mono text-muted-foreground">
                            {user.businessPlusPackageId || (isActive ? 'admin_grant' : '-')}
                          </span>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {isActive ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-xl h-8 text-xs"
                                onClick={() => openEditDateModal('user', user.id, user.name || user.displayName || 'Потребител', expiresAt)}
                              >
                                <Edit className="h-3.5 w-3.5 mr-1" />
                                Срок
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="rounded-xl h-8 text-xs"
                                onClick={() => openDeactivateModal('user', user.id, user.name || user.displayName || 'Потребител')}
                              >
                                <UserX className="h-3.5 w-3.5 mr-1" />
                                Деактивирай
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              className="rounded-xl h-8 text-xs"
                              onClick={() => {
                                setSelectedUserId(user.id);
                                setIsUserActivateOpen(true);
                              }}
                            >
                              <UserCheck className="h-3.5 w-3.5 mr-1" />
                              Активирай
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: SALON PROMOTIONS */}
          <TabsContent value="salons" className="p-0 m-0">
            {isLoading ? (
              <div className="p-8 space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}
              </div>
            ) : filteredSalons.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground">
                <Sparkles className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                <h3 className="text-lg font-semibold text-foreground">Няма намерени салони</h3>
                <p className="text-sm mt-1">Няма промоции, съответстващи на избрания филтър.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="font-bold">Салон</TableHead>
                      <TableHead className="font-bold">Град</TableHead>
                      <TableHead className="font-bold">Пакет</TableHead>
                      <TableHead className="font-bold">Статус</TableHead>
                      <TableHead className="font-bold">Изтича на</TableHead>
                      <TableHead className="font-bold text-right">Действия</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSalons.map(({ salon, isActive, expiresAt, packageName }) => (
                      <TableRow key={salon.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell>
                          <div className="font-semibold text-foreground">{salon.name}</div>
                          <div className="text-xs text-muted-foreground">ID: {salon.id}</div>
                        </TableCell>
                        <TableCell>{salon.city || '-'}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="rounded-lg">
                            {packageName || (isActive ? 'Промоция' : 'Няма')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isActive ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 rounded-lg">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Активна Промоция
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground rounded-lg">
                              Няма активна
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {expiresAt ? (
                            <div className="flex items-center gap-1.5 text-sm">
                              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{format(expiresAt, 'dd.MM.yyyy HH:mm', { locale: bg })}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {isActive ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-xl h-8 text-xs"
                                onClick={() => openEditDateModal('salon', salon.id, salon.name, expiresAt)}
                              >
                                <Edit className="h-3.5 w-3.5 mr-1" />
                                Срок
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="rounded-xl h-8 text-xs"
                                onClick={() => openDeactivateModal('salon', salon.id, salon.name)}
                              >
                                Спри
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              className="rounded-xl h-8 text-xs"
                              onClick={() => {
                                setSelectedSalonId(salon.id);
                                setIsSalonActivateOpen(true);
                              }}
                            >
                              <Sparkles className="h-3.5 w-3.5 mr-1" />
                              Промотирай
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          {/* TAB 3: PAYMENT RECORDS */}
          <TabsContent value="payments" className="p-0 m-0">
            {isLoading ? (
              <div className="p-8 space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}
              </div>
            ) : payments.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground">
                <CreditCard className="mx-auto h-12 w-12 text-muted-foreground/50 mb-3" />
                <h3 className="text-lg font-semibold text-foreground">Няма регистрирани плащания</h3>
                <p className="text-sm mt-1">Все още няма извършени абонаментни или промоционални трансакции.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="font-bold">Дата</TableHead>
                      <TableHead className="font-bold">Тип / План</TableHead>
                      <TableHead className="font-bold">Сума</TableHead>
                      <TableHead className="font-bold">Метод</TableHead>
                      <TableHead className="font-bold">Трансакция ID</TableHead>
                      <TableHead className="font-bold">Обект / Потребител</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((payment) => (
                      <TableRow key={payment.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="text-sm">
                          {payment.createdAt ? format(new Date(payment.createdAt), 'dd.MM.yyyy HH:mm', { locale: bg }) : '-'}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-foreground">{payment.promotionDetails || payment.promotionId || 'Абонамент'}</div>
                          <div className="text-xs text-muted-foreground uppercase">{payment.type}</div>
                        </TableCell>
                        <TableCell className="font-bold">
                          {payment.amount > 0 ? `${payment.amount.toFixed(2)} ${payment.currency || 'EUR'}` : <span className="text-muted-foreground">Безплатно (Админ)</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant={payment.paymentMethod === 'paypal' ? 'default' : payment.paymentMethod === 'stripe' ? 'secondary' : 'outline'} className="rounded-lg uppercase text-xs">
                            {payment.paymentMethod}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {payment.transactionId || payment.id}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium">{payment.businessName || payment.ownerName || payment.userId}</div>
                          {payment.ownerEmail && <div className="text-xs text-muted-foreground">{payment.ownerEmail}</div>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Card>

      {/* DIALOG 1: Manual Activate User Business+ */}
      <Dialog open={isUserActivateOpen} onOpenChange={setIsUserActivateOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Crown className="h-5 w-5 text-amber-500" />
              Ръчно Активиране на Бизнес+
            </DialogTitle>
            <DialogDescription>
              Предоставяне на премиум права и Бизнес+ функционалност на потребител.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleActivateUser} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="user-select">Изберете Потребител</Label>
              <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={isSubmitting}>
                <SelectTrigger id="user-select" className="rounded-xl">
                  <SelectValue placeholder="Изберете потребител..." />
                </SelectTrigger>
                <SelectContent className="max-h-60 rounded-xl">
                  {users.map(u => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name || u.displayName || 'Потребител'} ({u.email || u.id})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="duration-select">Срок на абонамента</Label>
              <Select value={userDurationType} onValueChange={setUserDurationType} disabled={isSubmitting}>
                <SelectTrigger id="duration-select" className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1_month">1 Месец (30 дни)</SelectItem>
                  <SelectItem value="3_months">3 Месеца (90 дни)</SelectItem>
                  <SelectItem value="6_months">6 Месеца (180 дни)</SelectItem>
                  <SelectItem value="1_year">1 Година (365 дни)</SelectItem>
                  <SelectItem value="lifetime">Безсрочен (Lifetime / Неограничен)</SelectItem>
                  <SelectItem value="custom">Конкретна крайна дата...</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {userDurationType === 'custom' && (
              <div className="space-y-2">
                <Label htmlFor="user-custom-date">Крайна дата и час</Label>
                <Input
                  id="user-custom-date"
                  type="datetime-local"
                  value={userCustomDate}
                  onChange={(e) => setUserCustomDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>
            )}

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsUserActivateOpen(false)} className="rounded-xl">
                Отказ
              </Button>
              <Button type="submit" disabled={isSubmitting || !selectedUserId} className="rounded-xl font-semibold">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <UserCheck className="h-4 w-4 mr-2" />}
                Активирай Абонамент
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: Manual Activate Salon Promotion */}
      <Dialog open={isSalonActivateOpen} onOpenChange={setIsSalonActivateOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Sparkles className="h-5 w-5 text-primary" />
              Ръчно Промотиране на Салон
            </DialogTitle>
            <DialogDescription>
              Поставяне на салона в списъка с промотирани обекти на челни позиции.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleActivateSalon} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="salon-select">Изберете Салон</Label>
              <Select value={selectedSalonId} onValueChange={setSelectedSalonId} disabled={isSubmitting}>
                <SelectTrigger id="salon-select" className="rounded-xl">
                  <SelectValue placeholder="Изберете салон..." />
                </SelectTrigger>
                <SelectContent className="max-h-60 rounded-xl">
                  {salons.map(s => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({s.city || 'Без град'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="salon-duration-select">Период на промоция</Label>
              <Select value={salonDurationType} onValueChange={setSalonDurationType} disabled={isSubmitting}>
                <SelectTrigger id="salon-duration-select" className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="7_days">7 Дни (Седмичен план)</SelectItem>
                  <SelectItem value="30_days">30 Дни (Месечен план)</SelectItem>
                  <SelectItem value="90_days">90 Дни (Тримесечен план)</SelectItem>
                  <SelectItem value="custom">Конкретна крайна дата...</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {salonDurationType === 'custom' && (
              <div className="space-y-2">
                <Label htmlFor="salon-custom-date">Крайна дата и час</Label>
                <Input
                  id="salon-custom-date"
                  type="datetime-local"
                  value={salonCustomDate}
                  onChange={(e) => setUserCustomDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>
            )}

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsSalonActivateOpen(false)} className="rounded-xl">
                Отказ
              </Button>
              <Button type="submit" disabled={isSubmitting || !selectedSalonId} className="rounded-xl font-semibold">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
                Активирай Промоция
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: Edit Expiration Date */}
      <Dialog open={isEditDateOpen} onOpenChange={setIsEditDateOpen}>
        <DialogContent className="sm:max-w-[450px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <CalendarClock className="h-5 w-5 text-primary" />
              Промяна на Срок
            </DialogTitle>
            <DialogDescription>
              Редактиране на крайната дата за <strong>{editTargetName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="new-expiry">Нова крайна дата и час</Label>
              <Input
                id="new-expiry"
                type="datetime-local"
                value={newExpirationDate}
                onChange={(e) => setNewExpirationDate(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button 
                type="button" 
                variant="outline" 
                size="sm" 
                className="rounded-lg text-xs"
                onClick={() => setNewExpirationDate(format(addDays(new Date(), 7), "yyyy-MM-dd'T'HH:mm"))}
              >
                +7 Дни
              </Button>
              <Button 
                type="button" 
                variant="outline" 
                size="sm" 
                className="rounded-lg text-xs"
                onClick={() => setNewExpirationDate(format(addMonths(new Date(), 1), "yyyy-MM-dd'T'HH:mm"))}
              >
                +1 Месец
              </Button>
              <Button 
                type="button" 
                variant="outline" 
                size="sm" 
                className="rounded-lg text-xs"
                onClick={() => setNewExpirationDate(format(addYears(new Date(), 1), "yyyy-MM-dd'T'HH:mm"))}
              >
                +1 Година
              </Button>
            </div>
          </div>
          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={() => setIsEditDateOpen(false)} className="rounded-xl">
              Отказ
            </Button>
            <Button onClick={handleSaveExpirationDate} disabled={isSubmitting || !newExpirationDate} className="rounded-xl font-semibold">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Запази Срока
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: Deactivate Confirmation */}
      <Dialog open={isDeactivateOpen} onOpenChange={setIsDeactivateOpen}>
        <DialogContent className="sm:max-w-[450px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-destructive">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Потвърждение за Деактивация
            </DialogTitle>
            <DialogDescription>
              Сигурни ли сте, че искате да спрете активния абонамент / промоция за <strong>{deactivateTargetName}</strong>?
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground bg-muted/40 p-3 rounded-xl">
            {deactivateTargetType === 'user' 
              ? 'Потребителят ще загуби достъп до Бизнес+ функциите и ролята му ще бъде върната на стандартна.'
              : 'Салонът ще бъде премахнат от челната промоционална секция.'}
          </p>
          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={() => setIsDeactivateOpen(false)} className="rounded-xl">
              Отказ
            </Button>
            <Button variant="destructive" onClick={handleConfirmDeactivation} disabled={isSubmitting} className="rounded-xl font-semibold">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldAlert className="h-4 w-4 mr-2" />}
              Потвърди Деактивация
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

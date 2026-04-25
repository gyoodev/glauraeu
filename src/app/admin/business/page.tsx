
'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { getFirestore, collection, getDocs, query, orderBy, addDoc, deleteDoc, doc, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth } from '@/lib/firebase';
import type { Salon, BadgeType, UserProfile } from '@/types';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, List, Trash2, UserPlus, Loader2, Search, ArrowUpDown, ShieldCheck, Award } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getDoc } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { mapSalon, mapUserProfile } from '@/utils/mappers';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { isFuture } from 'date-fns';


const allBadgeTypes: BadgeType[] = [
  'top_rated', 'client_favorite', 'verified', 'premium_partner', 'newly_listed', 'excellent_service',
  'consistent_partner', 'most_booked_month', 'reservations_100', 'gold_rating', 'best_value',
  'customer_service_star', 'photos_verified', 'fast_response', 'punctual_partner',
  'elite_partner', 'eco_friendly', 'trendsetter', 'business_plus'
];

const badgeTranslations: Record<BadgeType, string> = {
  top_rated: 'Топ Рейтинг',
  client_favorite: 'Любимец на клиентите',
  verified: 'Потвърден',
  premium_partner: 'Промотиран',
  newly_listed: 'Нов в Glaura',
  excellent_service: 'Отлично обслужване',
  consistent_partner: 'Последователен партньор',
  most_booked_month: 'Най-резервиран този месец',
  reservations_100: 'Над 100 резервации',
  gold_rating: 'Златна оценка',
  best_value: 'Най-добро съотношение цена/качество',
  customer_service_star: 'Обичан заради обслужването',
  photos_verified: 'Проверени снимки',
  fast_response: 'Бърз отклик',
  punctual_partner: 'Точност и коректност',
  elite_partner: 'Елитен партньор',
  eco_friendly: 'Еко Салон',
  trendsetter: 'Моден лидер',
  business_plus: 'Glaura Бизнес+',
};

// This function calculates badges that are assigned automatically based on salon data.
function getDynamicBadges(salon: Salon): BadgeType[] {
  const dynamicBadges: BadgeType[] = [];

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const createdAtDate = salon.createdAt ? new Date(salon.createdAt) : null;
  const isNew = createdAtDate && createdAtDate > sevenDaysAgo;

  if (isNew) {
    dynamicBadges.push('newly_listed');
  }

  if (salon.rating && salon.reviewCount && salon.rating >= 4.5 && salon.reviewCount >= 10) {
    dynamicBadges.push('top_rated');
  }

  if (salon.isVerified) {
    dynamicBadges.push('verified');
  }
  
  const isPromoted = salon.promotion?.isActive && salon.promotion.expiresAt && isFuture(new Date(salon.promotion.expiresAt));
  if(isPromoted) {
      dynamicBadges.push('premium_partner');
  }
  
  if (salon.isBusinessPlus) {
      dynamicBadges.push('business_plus');
  }

  // Combine dynamic badges with manually assigned ones, ensuring no duplicates
  return [...new Set([...dynamicBadges, ...(salon.badges || [])])];
}


interface NewBusinessFormState {
  name: string;
  city: string;
  address: string;
  ownerId: string;
}
export default function AdminBusinessPage() {
  const [salons, setSalons] = useState<Salon[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'approved' | 'pending_approval' | 'rejected' | 'all'>('approved');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firestoreInstance = getFirestore(auth.app);
  const { toast } = useToast();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof Salon; direction: 'ascending' | 'descending' } | null>({ key: 'name', direction: 'ascending' });

  const [editingBadgesFor, setEditingBadgesFor] = useState<Salon | null>(null);
  const [selectedBadges, setSelectedBadges] = useState<BadgeType[]>([]);

  const [newBusiness, setNewBusiness] = useState<NewBusinessFormState>({
    name: '',
    city: '',
    address: '',
    ownerId: '',
  });

  const userMap = useMemo(() => {
    return new Map(users.map(user => [user.id, user.name]));
  }, [users]);

  const fetchSalonsAndUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Fetch users
      const usersCollection = collection(firestoreInstance, 'users');
      const userSnapshot = await getDocs(usersCollection);
      const usersList = userSnapshot.docs.map(docSnap => mapUserProfile(docSnap.data(), docSnap.id));
      setUsers(usersList);

      // Fetch salons based on filter
      let salonsQuery = collection(firestoreInstance, 'salons');
      let q;
      if (filterStatus === 'all') {
         q = query(salonsQuery, orderBy('createdAt', 'desc'));
      } else {
        q = query(salonsQuery, where('status', '==', filterStatus), orderBy('createdAt', 'desc'));
      }
      const salonsSnapshot = await getDocs(q);
      const salonsList = salonsSnapshot.docs.map(docSnap => mapSalon(docSnap.data(), docSnap.id));
      setSalons(salonsList);

    } catch (err: any) {
      console.error('Error fetching data:', err);
      setError('Неуспешно зареждане на данните. Проверете конзолата за грешки.');
      toast({ title: 'Грешка', description: err.message, variant: 'destructive'});
    } finally {
      setIsLoading(false); 
    }  
  }, [firestoreInstance, filterStatus, toast]);

  useEffect(() => {
    fetchSalonsAndUsers();
  }, [fetchSalonsAndUsers]);
  
  const sortedAndFilteredSalons = useMemo(() => {
    let sortableSalons = [...salons];
    if (searchTerm) {
      sortableSalons = sortableSalons.filter(salon => 
        salon.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        salon.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
        salon.ownerId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (userMap.get(salon.ownerId) || '').toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    if (sortConfig !== null) {
      sortableSalons.sort((a, b) => {
        const aValue = a[sortConfig.key];
        const bValue = b[sortConfig.key];
        if (aValue === undefined || aValue === null) return 1;
        if (bValue === undefined || bValue === null) return -1;
        if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }
    return sortableSalons;
  }, [salons, searchTerm, sortConfig, userMap]);

  const requestSort = (key: keyof Salon) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
    }
    setSortConfig({ key, direction });
  };


  const handleCreateBusiness = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newBusiness.name || !newBusiness.city || !newBusiness.address || !newBusiness.ownerId) {
      toast({ title: 'Грешка', description: 'Моля, попълнете всички полета.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const salonsCollectionRef = collection(firestoreInstance, 'salons');
      const docRef = await addDoc(salonsCollectionRef, {
        ...newBusiness,
        createdAt: serverTimestamp(),
        status: 'approved', 
        description: 'Новосъздаден салон. Моля, редактирайте детайлите.',
        rating: 0,
        reviewCount: 0,
        photos: [],
        services: [],
        isVerified: false,
        badges: [],
      });
      toast({
        title: 'Бизнесът е създаден',
        description: `Нов салон "${newBusiness.name}" е добавен с ID: ${docRef.id}`,
      });
      setNewBusiness({ name: '', city: '', address: '', ownerId: '' });
      await fetchSalonsAndUsers(); 
    } catch (err: any) {
      setError('Неуспешно създаване на бизнес.');
      toast({ title: 'Грешка', description: err.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeStatus = useCallback(async (businessId: string, newStatus: 'approved' | 'pending_approval' | 'rejected') => {
    setIsSubmitting(true);
    try {
        const businessDocRef = doc(firestoreInstance, 'salons', businessId);
        const businessDocSnap = await getDoc(businessDocRef);
        if (!businessDocSnap.exists()) {
            throw new Error('Бизнесът не беше намерен.');
        }
        const businessData = businessDocSnap.data();
        const ownerId = businessData?.ownerId;
        const salonName = businessData?.name || 'Вашия салон';

        await updateDoc(businessDocRef, { status: newStatus });
        toast({ title: 'Статусът е променен', description: `Статусът на бизнеса е успешно променен на "${newStatus}".` });

        // Refresh the list after the status change
        fetchSalonsAndUsers();

    } catch (err: any) {
        toast({ title: 'Грешка при промяна на статуса', description: `Неуспешна промяна на статуса: ${err.message}`, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
}, [firestoreInstance, toast, fetchSalonsAndUsers]);

  const handleDeleteBusiness = useCallback(async (businessId: string, businessName: string) => {
    if (!window.confirm(`Сигурни ли сте, че искате да изтриете салон "${businessName}"? Тази операция е необратима и ще премахне салона от системата.`)) {
        return;
    }

    setIsSubmitting(true);
    try {
        const businessDocRef = doc(firestoreInstance, 'salons', businessId);
        await deleteDoc(businessDocRef);
        toast({ title: 'Салонът е изтрит', description: `Салон "${businessName}" беше успешно изтрит.` });
        await fetchSalonsAndUsers(); 
    } catch (err: any) {
        toast({ title: 'Грешка при изтриване', description: `Неуспешно изтриване на салон: ${err.message}`, variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
    }
  }, [firestoreInstance, toast, fetchSalonsAndUsers]);

  const handleToggleVerified = useCallback(async (salonId: string, currentStatus: boolean) => {
      try {
        const salonDocRef = doc(firestoreInstance, 'salons', salonId);
        await updateDoc(salonDocRef, { isVerified: !currentStatus });
        toast({ title: 'Успех', description: `Салонът е маркиран като ${!currentStatus ? 'потвърден' : 'непотвърден'}` });
        setSalons(prev => prev.map(s => s.id === salonId ? { ...s, isVerified: !currentStatus } : s));
      } catch (err: any) {
        toast({ title: 'Грешка', description: `Неуспешна промяна на статус на потвърждение: ${err.message}`, variant: 'destructive' });
      }
  }, [firestoreInstance, toast]);

  const openBadgeEditor = (salon: Salon) => {
    setEditingBadgesFor(salon);
    // Use the getDynamicBadges function to get ALL current badges, auto + manual
    const allCurrentBadges = getDynamicBadges(salon);
    setSelectedBadges(allCurrentBadges);
  };
  
  const handleBadgeSelectionChange = (badge: BadgeType, isChecked: boolean) => {
    setSelectedBadges(prev => 
      isChecked ? [...prev, badge] : prev.filter(b => b !== badge)
    );
  };

  const handleSaveBadges = async () => {
    if (!editingBadgesFor) return;
    setIsSubmitting(true);
    try {
      const salonRef = doc(firestoreInstance, 'salons', editingBadgesFor.id);
      await updateDoc(salonRef, { badges: selectedBadges });
      toast({ title: "Успех", description: `Значките за "${editingBadgesFor.name}" бяха актуализирани.` });
      setEditingBadgesFor(null);
      await fetchSalonsAndUsers();
    } catch (error: any) {
      toast({ title: "Грешка", description: error.message || "Неуспешно запазване на значките.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8">
        <Skeleton className="h-8 w-1/3 mb-2" />
        <Skeleton className="h-6 w-1/2 mb-6" />
        <Card>
          <CardContent className="pt-6">
             <Table>
              <TableHeader>
                <TableRow>
                  {[...Array(6)].map((_, i) => <TableHead key={i}><Skeleton className="h-5 w-full" /></TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...Array(5)].map((_, i) => (
                  <TableRow key={i}>
                    {[...Array(6)].map((_, j) => <TableCell key={j}><Skeleton className="h-5 w-full" /></TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
     return (
      <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8 text-center">
        <AlertTriangle className="mx-auto h-12 w-12 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold text-destructive mb-2">Грешка при зареждане на бизнеси</h2>
        <p className="text-muted-foreground mb-6">{error}</p>
        <Button onClick={fetchSalonsAndUsers}>Опитай отново</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold mb-6">Управление на бизнеси (Салони)</h1>
      
      <Card className="mb-8 shadow-md">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold flex items-center">
            <UserPlus className="mr-2 h-6 w-6 text-primary" />
            Ръчно създаване на бизнес
          </CardTitle>
          <CardDescription>
            Създайте нов салон и го асоциирайте със съществуващ потребител (собственик).
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleCreateBusiness}>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="name">Име на салона</Label>
              <Input id="name" value={newBusiness.name} onChange={(e) => setNewBusiness({ ...newBusiness, name: e.target.value })} required disabled={isSubmitting} />
            </div>
            <div>
              <Label htmlFor="city">Град</Label>
              <Input id="city" value={newBusiness.city} onChange={(e) => setNewBusiness({ ...newBusiness, city: e.target.value })} required disabled={isSubmitting} />
            </div>
            <div>
              <Label htmlFor="address">Адрес</Label>
              <Input id="address" value={newBusiness.address} onChange={(e) => setNewBusiness({ ...newBusiness, address: e.target.value })} required disabled={isSubmitting} />
            </div>
            <div>
              <Label htmlFor="ownerId">ID на собственик</Label>
              <Input id="ownerId" value={newBusiness.ownerId} onChange={(e) => setNewBusiness({ ...newBusiness, ownerId: e.target.value })} required disabled={isSubmitting} />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              {isSubmitting ? 'Създаване...' : 'Създай бизнес'}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card className="shadow-md">
          <CardHeader>
            <CardTitle>Списък със салони ({sortedAndFilteredSalons.length})</CardTitle>
             <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <div className="relative flex-grow">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/>
                    <Input 
                        placeholder="Търсене по име, град, ID/име на собственик..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <div className="flex items-center space-x-2">
                    <Label htmlFor="statusFilter" className="flex-shrink-0">Статус:</Label>
                    <Select onValueChange={(value: typeof filterStatus) => setFilterStatus(value)} value={filterStatus}>
                      <SelectTrigger id="statusFilter" className="w-full sm:w-[200px]">
                        <SelectValue placeholder="Избери статус" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="approved">Одобрени</SelectItem>
                        <SelectItem value="pending_approval">Очаква одобрение</SelectItem>
                        <SelectItem value="rejected">Отхвърлени</SelectItem>
                        <SelectItem value="all">Всички</SelectItem>
                      </SelectContent>
                    </Select>
                     {isLoading && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
                </div>
            </div>
          </CardHeader>
          <CardContent>
           {sortedAndFilteredSalons.length === 0 ? (
             <div className="text-center text-muted-foreground py-10">
                <List className="mx-auto h-12 w-12 mb-4 text-inherit" />
                <p>Няма намерени салони с избраните критерии.</p>
              </div>
           ) : (
           <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-6 py-3">
                     <Button variant="ghost" onClick={() => requestSort('name')}>Име на Салона <ArrowUpDown className="ml-2 h-4 w-4 inline-block" /></Button>
                  </TableHead>
                  <TableHead>Собственик</TableHead>
                  <TableHead>Адрес</TableHead>
                  <TableHead>Статус</TableHead>
                  <TableHead>Потвърден</TableHead>
                  <TableHead>Действия</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="bg-card divide-y divide-border">
                {sortedAndFilteredSalons.map(salon => (
                  <TableRow key={salon.id}>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">{salon.name}</TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">{userMap.get(salon.ownerId) || salon.ownerId}</TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">{salon.address || 'N/A'}, {salon.city || 'N/A'}</TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-sm">
                      <Select onValueChange={(value: 'approved' | 'pending_approval' | 'rejected') => handleChangeStatus(salon.id, value)} value={salon.status}>
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Избери статус" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="approved">Одобрен</SelectItem>
                          <SelectItem value="pending_approval">Очаква одобрение</SelectItem>
                          <SelectItem value="rejected">Отхвърлен</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <Switch
                          id={`verified-switch-${salon.id}`}
                          checked={salon.isVerified}
                          onCheckedChange={() => handleToggleVerified(salon.id, !!salon.isVerified)}
                        />
                        <Label htmlFor={`verified-switch-${salon.id}`} className="flex items-center text-sm">
                           {salon.isVerified ? <ShieldCheck className="w-4 h-4 text-blue-600"/> : <ShieldCheck className="w-4 h-4 text-muted-foreground"/>}
                        </Label>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                      <Dialog onOpenChange={(open) => {
                        if (open) openBadgeEditor(salon);
                        else setEditingBadgesFor(null);
                      }}>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <Award className="mr-2 h-4 w-4" /> Значки
                          </Button>
                        </DialogTrigger>
                        {editingBadgesFor && editingBadgesFor.id === salon.id && (
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Управление на значки за {editingBadgesFor.name}</DialogTitle>
                              <DialogDescription>
                                Изберете ръчно значки, които да се показват за този салон.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="grid grid-cols-2 gap-4 py-4">
                              {allBadgeTypes.map(badgeKey => (
                                <div key={badgeKey} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`badge-${badgeKey}`}
                                    checked={selectedBadges.includes(badgeKey)}
                                    onCheckedChange={(checked) => handleBadgeSelectionChange(badgeKey, !!checked)}
                                  />
                                  <label
                                    htmlFor={`badge-${badgeKey}`}
                                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                  >
                                    {badgeTranslations[badgeKey] || badgeKey}
                                  </label>
                                </div>
                              ))}
                            </div>
                            <DialogFooter>
                              <Button type="button" variant="secondary" onClick={() => setEditingBadgesFor(null)}>Отказ</Button>
                              <Button type="button" onClick={handleSaveBadges} disabled={isSubmitting}>
                                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                                Запази значки
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        )}
                      </Dialog>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/business/edit/${salon.id}`}>
                          Редактирай
                        </Link>
                      </Button>
                       <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteBusiness(salon.id, salon.name)}
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                        Изтрий
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          )}
          </CardContent>
        </Card>
    </div>
  );
}

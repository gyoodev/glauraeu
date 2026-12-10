
'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { getFirestore, collection, getDocs, query, orderBy, Timestamp } from 'firebase/firestore';
import { auth } from '@/lib/firebase';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, DollarSign, Loader2, Search, ArrowUpDown, User, CheckCircle, Copy, Check, RefreshCcw, Eye } from 'lucide-react';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge'; 
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { getDoc, doc, setDoc, updateDoc, addDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { addDays } from 'date-fns';

interface PromotionPayment {
  id: string;
  businessId: string;
  businessName: string;
  promotionId: string;
  promotionDetails: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: Timestamp;
  transactionId?: string;
  type?: 'one_time' | 'subscription';
  ownerName?: string; 
  ownerEmail?: string; 
  userId: string;
  stripeCustomerId?: string;
  paymentMethod: 'stripe' | 'paypal' | 'other';
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<PromotionPayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof PromotionPayment; direction: 'ascending' | 'descending' } | null>({ key: 'createdAt', direction: 'descending' });
  const firestoreInstance = getFirestore(auth.app);
  const { toast } = useToast();

  // Manual Payment Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [manualType, setManualType] = useState<'promotion' | 'business_plus'>('promotion');
  const [targetId, setTargetId] = useState('');
  const [packageId, setPackageId] = useState('7days');
  const [manualAmount, setManualAmount] = useState('');
  const [manualTransactionId, setManualTransactionId] = useState('');
  const [showManualSuccess, setShowManualSuccess] = useState(false);
  const [lastManualId, setLastManualId] = useState('');
  const [selectedPayment, setSelectedPayment] = useState<PromotionPayment | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);

  const [promotionPackages, setPromotionPackages] = useState([
    { id: '7days', name: 'Сребърен план', durationDays: 7, price: 5 },
    { id: '30days', name: 'Златен план', durationDays: 30, price: 15 },
    { id: '90days', name: 'Диамантен план', durationDays: 90, price: 35 },
  ]);

  const [businessPlusPackages, setBusinessPlusPackages] = useState([
    { id: 'business_plus_monthly', name: 'Бизнес+ Месечен', durationDays: 30, price: 15 },
    { id: 'business_plus_yearly', name: 'Бизнес+ Годишен', durationDays: 365, price: 162 },
  ]);

  useEffect(() => {
    const fetchPrices = async () => {
      try {
        const settingsDoc = await getDoc(doc(firestoreInstance, 'settings', 'websiteSettings'));
        if (settingsDoc.exists()) {
          const data = settingsDoc.data();
          setPromotionPackages([
            { id: '7days', name: 'Сребърен план', durationDays: 7, price: data.silverPromotionPrice || 5 },
            { id: '30days', name: 'Златен план', durationDays: 30, price: data.goldPromotionPrice || 15 },
            { id: '90days', name: 'Диамантен план', durationDays: 90, price: data.diamondPromotionPrice || 35 },
          ]);
          setBusinessPlusPackages([
            { id: 'business_plus_monthly', name: 'Бизнес+ Месечен', durationDays: 30, price: data.businessPlusMonthlyPrice || 15 },
            { id: 'business_plus_yearly', name: 'Бизнес+ Годишен', durationDays: 365, price: data.businessPlusYearlyPrice || 162 },
          ]);
          
          // Pre-set manual amount
          if (manualType === 'promotion') {
            setManualAmount((data.silverPromotionPrice || 5).toString());
          } else {
            setManualAmount((data.businessPlusMonthlyPrice || 15).toString());
          }
        }
      } catch (err) {
        console.error("Error fetching prices for manual tool:", err);
      }
    };
    fetchPrices();
  }, [firestoreInstance, manualType]);

  const fetchPayments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const paymentsCollectionRef = collection(firestoreInstance, 'promotionsPayments');
      const q = query(paymentsCollectionRef, orderBy('createdAt', 'desc'));
      const paymentsSnapshot = await getDocs(q);

      const paymentsList = paymentsSnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          businessId: data.businessId || 'N/A',
          businessName: data.businessName || 'Неизвестен Бизнес',
          promotionId: data.promotionId || 'N/A',
          promotionDetails: data.promotionDetails || 'Без Детайли',
          amount: data.amount || 0,
          currency: data.currency || 'eur',
          status: data.status || 'pending',
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt : Timestamp.fromDate(new Date()),
          transactionId: data.transactionId,
          type: data.type || 'one_time',
          ownerName: data.ownerName,
          ownerEmail: data.ownerEmail,
          userId: data.userId,
          stripeCustomerId: data.stripeCustomerId,
          paymentMethod: data.paymentMethod || 'other',
        } as PromotionPayment;
      });
      setPayments(paymentsList);
    } catch (err: any) {
      console.error('Error fetching payments:', err);
      setError('Неуспешно зареждане на плащанията. Моля, проверете правилата на Firestore и името на колекцията.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, [firestoreInstance]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId || !manualAmount) {
      toast({ title: "Грешка", description: "Моля попълнете всички полета", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = new Date();
      const amount = Number(manualAmount);
      const transactionId = manualTransactionId || `manual_${Date.now()}`;
      
      const pkg = [...promotionPackages, ...businessPlusPackages].find(p => p.id === packageId);
      const durationDays = pkg?.durationDays || 30;
      const expiryDate = addDays(now, durationDays);

      if (manualType === 'promotion') {
        const salonRef = doc(firestoreInstance, 'salons', targetId);
        const salonSnap = await getDoc(salonRef);
        if (!salonSnap.exists()) throw new Error("Салонът не е намерен");
        
        const salonData = salonSnap.data();
        
        // 1. Update Salon Promotion
        await updateDoc(salonRef, {
          promotion: {
            isActive: true,
            packageId: packageId,
            packageName: pkg?.name || 'Manual',
            purchasedAt: Timestamp.fromDate(now),
            expiresAt: expiryDate.toISOString(),
            paymentMethod: 'manual',
            transactionId: transactionId,
            type: 'one_time'
          }
        });

        // 2. Create Payment Record
        await setDoc(doc(firestoreInstance, 'promotionsPayments', transactionId), {
          businessId: targetId,
          businessName: salonData.name || 'Manual Business',
          promotionId: packageId,
          promotionDetails: pkg?.name || 'Manual Promotion',
          amount: amount,
          currency: 'EUR',
          status: 'completed',
          paymentMethod: 'manual',
          transactionId: transactionId,
          createdAt: Timestamp.fromDate(now),
          userId: salonData.ownerId || null,
          type: 'one_time'
        });
      } else {
        const userRef = doc(firestoreInstance, 'users', targetId);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) throw new Error("Потребителят не е намерен");
        
        const userData = userSnap.data();

        // 1. Update User Role
        await updateDoc(userRef, {
          role: 'business+',
          businessPlusExpiresAt: expiryDate.toISOString(),
          businessplus: true
        });

        // 2. Create Payment Record
        await setDoc(doc(firestoreInstance, 'promotionsPayments', transactionId), {
          businessId: null,
          businessName: `Абонамент за ${userData.name || 'Потребител'}`,
          promotionId: packageId,
          promotionDetails: pkg?.name || 'Manual Business+',
          amount: amount,
          currency: 'EUR',
          status: 'completed',
          paymentMethod: 'manual',
          transactionId: transactionId,
          createdAt: Timestamp.fromDate(now),
          userId: targetId,
          ownerName: userData.name || null,
          ownerEmail: userData.email || null,
          type: 'one_time'
        });
      }

      toast({ title: "Успех", description: "Плащането е записано и услугата е активирана" });
      setLastManualId(transactionId);
      setIsModalOpen(false);
      setShowManualSuccess(true);
      fetchPayments();
      // Reset form
      setTargetId('');
      setManualTransactionId('');
      setManualAmount('');
    } catch (err: any) {
      console.error("Manual payment error:", err);
      toast({ title: "Грешка", description: err.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestSort = (key: keyof PromotionPayment) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const sortedAndFilteredPayments = useMemo(() => {
      let sortablePayments = [...payments];
      if (searchTerm) {
          sortablePayments = sortablePayments.filter(p => 
              p.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
              (p.ownerName && p.ownerName.toLowerCase().includes(searchTerm.toLowerCase())) ||
              (p.ownerEmail && p.ownerEmail.toLowerCase().includes(searchTerm.toLowerCase())) ||
              p.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
              (p.transactionId && p.transactionId.toLowerCase().includes(searchTerm.toLowerCase())) ||
              (p.stripeCustomerId && p.stripeCustomerId.toLowerCase().includes(searchTerm.toLowerCase()))
          );
      }
      if (sortConfig !== null) {
          sortablePayments.sort((a, b) => {
              const aValue = a[sortConfig.key];
              const bValue = b[sortConfig.key];

              if (aValue === undefined || aValue === null) return 1;
              if (bValue === undefined || bValue === null) return -1;
              
              if (sortConfig.key === 'createdAt') {
                const dateA = aValue instanceof Timestamp ? aValue.toDate() : new Date();
                const dateB = bValue instanceof Timestamp ? bValue.toDate() : new Date();
                return (dateA.getTime() - dateB.getTime()) * (sortConfig.direction === 'ascending' ? 1 : -1);
              }
              
              if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
              if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
              return 0;
          });
      }
      return sortablePayments;
  }, [payments, searchTerm, sortConfig]);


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
                  {[...Array(7)].map((_, i) => <TableHead key={i}><Skeleton className="h-5 w-full" /></TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...Array(5)].map((_, i) => (
                  <TableRow key={i}>
                    {[...Array(7)].map((_, j) => <TableCell key={j}><Skeleton className="h-5 w-full" /></TableCell>)}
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
        <h2 className="text-2xl font-semibold text-destructive mb-2">Грешка при зареждане на плащания</h2>
        <p className="text-muted-foreground mb-6">{error}</p>
        <Button onClick={() => window.location.reload()}>Опитай отново</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <h1 className="text-3xl font-bold flex items-center">
          <DollarSign className="mr-3 h-8 w-8 text-primary shrink-0"/>
          Управление на плащания
        </h1>
        
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <Button 
            variant="outline" 
            onClick={async () => {
              setIsCleaning(true);
              try {
                const token = await auth.currentUser?.getIdToken();
                const res = await fetch('/api/admin/cleanup-promotions', {
                  method: 'POST',
                  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                });
                const data = await res.json();
                if (!res.ok) {
                  toast({
                    title: "Грешка",
                    description: data?.message || "Неуспешно обновяване на статусите.",
                    variant: "destructive",
                  });
                  return;
                }
                toast({ 
                  title: "Статусът е обновен", 
                  description: `Изтекли: ${data.stats?.salonsCleaned ?? 0} салона, ${data.stats?.usersCleaned ?? 0} абонамента и ${data.stats?.subscriptionsExpired ?? 0} записа за абонамент.` 
                });
                fetchPayments(); // Refresh the list to show updated statuses
              } catch (e) {
                toast({ title: "Грешка", description: "Неуспешно обновяване на статусите.", variant: "destructive" });
              } finally {
                setIsCleaning(false);
              }
            }}
            disabled={isCleaning}
            className="w-full sm:w-auto"
          >
            {isCleaning ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCcw className="h-4 w-4 mr-2" />}
            Обнови статуси
          </Button>

          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto">Добави ръчно плащане</Button>
            </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>Добавяне на ръчно плащане</DialogTitle>
              <DialogDescription>
                Използвайте това само ако автоматичното плащане е неуспешно, но сте получили парите по друг начин.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleManualSubmit} className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Тип плащане</Label>
                <Select value={manualType} onValueChange={(v: any) => {
                  setManualType(v);
                  setPackageId(v === 'promotion' ? '7days' : 'business_plus_monthly');
                }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="promotion">Промотиране на Салон</SelectItem>
                    <SelectItem value="business_plus">Glaura Бизнес+</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>{manualType === 'promotion' ? 'ID на Бизнес (Salon ID)' : 'ID на Потребител (User UID)'}</Label>
                <Input value={targetId} onChange={(e) => setTargetId(e.target.value)} placeholder="Копирайте ID-то от списъка" />
              </div>

              <div className="space-y-2">
                <Label>Пакет</Label>
                <Select value={packageId} onValueChange={(v) => {
                  setPackageId(v);
                  const pkg = [...promotionPackages, ...businessPlusPackages].find(p => p.id === v);
                  if (pkg) setManualAmount(pkg.price.toString());
                }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {manualType === 'promotion' ? 
                      promotionPackages.map(p => <SelectItem key={p.id} value={p.id}>{p.name} ({p.price} EUR)</SelectItem>) :
                      businessPlusPackages.map(p => <SelectItem key={p.id} value={p.id}>{p.name} ({p.price} EUR)</SelectItem>)
                    }
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Сума (EUR)</Label>
                  <Input type="number" value={manualAmount} onChange={(e) => setManualAmount(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>PayPal/Stripe ID (опция)</Label>
                  <Input value={manualTransactionId} onChange={(e) => setManualTransactionId(e.target.value)} placeholder="REF_123" />
                </div>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={isSubmitting} className="w-full">
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Активирай и Запиши
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>

    {payments.length === 0 ? (
        <Card className="text-center py-12">
           <CardHeader>
            <DollarSign className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
            <CardTitle className="text-2xl font-semibold">Няма намерени плащания</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription className="text-muted-foreground">
             Все още няма записани плащания.
            </CardDescription>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
              <CardTitle>Всички плащания ({sortedAndFilteredPayments.length})</CardTitle>
              <div className="relative pt-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/>
                <Input 
                    placeholder="Търсене по име на бизнес/собственик, ID..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                />
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto bg-card p-4 rounded-lg shadow">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead> <Button variant="ghost" onClick={() => requestSort('businessName')}>Бизнес / Абонат <ArrowUpDown className="ml-2 h-4 w-4 inline-block" /></Button></TableHead>
                    <TableHead>ID на плащане</TableHead>
                    <TableHead> <Button variant="ghost" onClick={() => requestSort('ownerName')}>Собственик <ArrowUpDown className="ml-2 h-4 w-4 inline-block" /></Button></TableHead>
                    <TableHead>Детайли</TableHead>
                    <TableHead>Тип</TableHead>
                    <TableHead> <Button variant="ghost" onClick={() => requestSort('amount')}>Сума <ArrowUpDown className="ml-2 h-4 w-4 inline-block" /></Button></TableHead>
                    <TableHead> <Button variant="ghost" onClick={() => requestSort('createdAt')}>Дата <ArrowUpDown className="ml-2 h-4 w-4 inline-block" /></Button></TableHead>
                    <TableHead>Статус</TableHead>
                    <TableHead className="text-right">Действия</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="bg-card divide-y divide-border">
                  {sortedAndFilteredPayments.map(payment => (
                    <TableRow key={payment.id}>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">{payment.businessName}</TableCell>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">
                        <div className="flex items-center gap-2 group">
                          <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono" title={payment.transactionId}>
                            {payment.transactionId ? (payment.transactionId.length > 12 ? payment.transactionId.substring(0, 12) + '...' : payment.transactionId) : 'N/A'}
                          </code>
                          {payment.transactionId && (
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => {
                                navigator.clipboard.writeText(payment.transactionId!);
                                toast({ title: "Копирано!", description: "ID на трансакцията е копирано." });
                              }}
                            >
                              <Copy className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground"/>
                          <div>
                            <div>{payment.ownerName || 'N/A'}</div>
                            <div className="text-xs text-muted-foreground">{payment.ownerEmail || 'N/A'}</div>
                          </div>
                        </div>
                      </TableCell>
                       <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">{payment.promotionDetails}</TableCell>
                       <TableCell className="px-6 py-4 whitespace-nowrap text-sm">
                        {payment.type === 'subscription' ? (
                            <Badge variant="secondary">Абонамент</Badge>
                        ) : (
                            <Badge variant="outline">Еднократна</Badge>
                        )}
                       </TableCell>
                       <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">{payment.amount.toFixed(2)} {payment.currency}</TableCell>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground">
                        {payment.createdAt ? format(payment.createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg }) : 'N/A'}
                      </TableCell>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-sm text-foreground capitalize">
                        {payment.status === 'completed' ? <Badge variant="default" className="bg-green-500 hover:bg-green-600">Завършено</Badge> 
                          : payment.status === 'failed' ? <Badge variant="destructive">Неуспешно</Badge>
                          : <Badge variant="outline">{payment.status}</Badge>
                        }
                      </TableCell>
                      <TableCell className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => {
                            setSelectedPayment(payment);
                            setIsDetailsOpen(true);
                          }}
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          Детайли
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Детайли за плащане</DialogTitle>
            <DialogDescription>
              Пълна информация за трансакцията
            </DialogDescription>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Бизнес / Абонат</Label>
                  <p className="font-medium">{selectedPayment.businessName}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Статус</Label>
                  <div>
                    {selectedPayment.status === 'completed' ? <Badge className="bg-green-500">Завършено</Badge> : <Badge variant="outline">{selectedPayment.status}</Badge>}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Сума</Label>
                  <p className="font-medium text-primary text-lg">{selectedPayment.amount.toFixed(2)} {selectedPayment.currency}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Дата</Label>
                  <p className="font-medium">{format(selectedPayment.createdAt.toDate(), 'dd.MM.yyyy HH:mm', { locale: bg })}</p>
                </div>
                <div className="space-y-1 col-span-2">
                  <Label className="text-muted-foreground">Пакет / Детайли</Label>
                  <p className="font-medium">{selectedPayment.promotionDetails}</p>
                </div>
                <div className="space-y-1 col-span-2">
                  <Label className="text-muted-foreground">ID на трансакция (PayPal/Stripe)</Label>
                  <div className="flex items-center gap-2">
                    <code className="bg-muted px-2 py-1 rounded text-xs font-mono flex-grow">{selectedPayment.transactionId || 'N/A'}</code>
                    {selectedPayment.transactionId && (
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => {
                        navigator.clipboard.writeText(selectedPayment.transactionId!);
                        toast({ title: "Копирано!" });
                      }}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Собственик</Label>
                  <p className="font-medium">{selectedPayment.ownerName || 'N/A'}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Имейл</Label>
                  <p className="font-medium">{selectedPayment.ownerEmail || 'N/A'}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Метод на плащане</Label>
                  <p className="font-medium capitalize">{selectedPayment.paymentMethod}</p>
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Тип</Label>
                  <p className="font-medium">{selectedPayment.type === 'subscription' ? 'Абонамент' : 'Еднократна'}</p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setIsDetailsOpen(false)} className="w-full">Затвори</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Success Dialog */}
      <Dialog open={showManualSuccess} onOpenChange={setShowManualSuccess}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-600">
              <CheckCircle className="h-6 w-6" />
              Плащането е записано успешно
            </DialogTitle>
            <DialogDescription>
              Ръчното плащане беше отразено в системата и услугата е активирана за клиента.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-muted p-4 rounded-lg space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Референтен номер:</span>
              <span className="font-mono font-medium">{lastManualId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Статус:</span>
              <Badge className="bg-green-500">Завършено</Badge>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowManualSuccess(false)} className="w-full">
              Затвори
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

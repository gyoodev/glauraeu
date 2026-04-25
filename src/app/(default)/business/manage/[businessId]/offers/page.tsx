'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import type { Salon, LastMinuteOffer, DepositSettings } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Zap, ShieldCheck, BadgePercent, Save, Trash2, Clock } from 'lucide-react';
import Link from 'next/link';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function OffersAndDepositsPage() {
  const [salon, setSalon] = useState<Salon | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Last Minute Offer state
  const [lmIsActive, setLmIsActive] = useState(false);
  const [lmDiscount, setLmDiscount] = useState(10);
  const [lmDescription, setLmDescription] = useState('');
  const [lmExpiresAt, setLmExpiresAt] = useState('');

  // Deposit state
  const [depIsEnabled, setDepIsEnabled] = useState(false);
  const [depType, setDepType] = useState<'percentage' | 'fixed'>('percentage');
  const [depAmount, setDepAmount] = useState(0);

  const router = useRouter();
  const params = useParams();
  const businessId = params?.businessId as string;
  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }

      const profile = await getUserProfile(user.uid);
      if (!profile || profile.role !== 'business+') {
        router.push('/business/manage');
        return;
      }

      if (businessId) {
        await fetchSalon(businessId, user.uid);
      }
    });

    return () => unsubscribe();
  }, [router, businessId]);

  const fetchSalon = async (id: string, userId: string) => {
    setIsLoading(true);
    try {
      const salonDocRef = doc(firestore, 'salons', id);
      const salonDocSnap = await getDoc(salonDocRef);

      if (salonDocSnap.exists()) {
        const salonData = salonDocSnap.data() as Salon;
        if (salonData.ownerId !== userId) {
          router.push('/business/manage');
          return;
        }
        setSalon({ ...salonData, id: salonDocSnap.id });

        // Set initial state from salon data
        if (salonData.lastMinuteOffer) {
          setLmIsActive(salonData.lastMinuteOffer.isActive);
          setLmDiscount(salonData.lastMinuteOffer.discountPercentage);
          setLmDescription(salonData.lastMinuteOffer.description);
          setLmExpiresAt(salonData.lastMinuteOffer.expiresAt.split('T')[0]); // YYYY-MM-DD
        }

        if (salonData.depositSettings) {
          setDepIsEnabled(salonData.depositSettings.isEnabled);
          setDepType(salonData.depositSettings.type);
          setDepAmount(salonData.depositSettings.amount);
        }
      } else {
        router.push('/business/manage');
      }
    } catch (error) {
      console.error("Error fetching salon:", error);
      toast({ title: 'Грешка', description: 'Възникна грешка при зареждане', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveAll = async () => {
    if (!salon) return;
    setIsSaving(true);
    try {
      const salonDocRef = doc(firestore, 'salons', salon.id);
      
      const lastMinuteOffer: LastMinuteOffer = {
        id: salon.lastMinuteOffer?.id || 'lm-' + Date.now(),
        isActive: lmIsActive,
        discountPercentage: Number(lmDiscount),
        description: lmDescription,
        expiresAt: lmExpiresAt ? new Date(lmExpiresAt).toISOString() : new Date().toISOString(),
      };

      const depositSettings: DepositSettings = {
        isEnabled: depIsEnabled,
        type: depType,
        amount: Number(depAmount),
      };

      await updateDoc(salonDocRef, {
        lastMinuteOffer,
        depositSettings
      });

      toast({ title: 'Успешно', description: 'Настройките са запазени.' });
    } catch (error) {
      console.error("Error saving settings:", error);
      toast({ title: 'Грешка', description: 'Неуспешно запазване', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteOffer = async () => {
    setLmIsActive(false);
    setLmDescription('');
    // We could also delete it from DB now or wait for Save All
    toast({ title: 'Офертата е деактивирана', description: 'Натиснете "Запази", за да приложите промените.' });
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-6">
        <Skeleton className="h-10 w-1/4 mb-6" />
        <Skeleton className="h-60 w-full mb-6" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (!salon) return null;

  return (
    <div className="container mx-auto py-10 px-6 max-w-4xl">
      <div className="flex items-center mb-8">
        <Button variant="ghost" asChild className="mr-4">
          <Link href="/business/manage"><ArrowLeft className="mr-2 h-4 w-4" /> Назад</Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Оферти и Капаро</h1>
          <p className="text-muted-foreground">{salon.name}</p>
        </div>
      </div>

      <div className="grid gap-8">
        {/* LAST MINUTE OFFERS */}
        <Card className="border-orange-200 shadow-sm overflow-hidden">
          <div className="h-2 bg-orange-500 w-full" />
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-2xl flex items-center gap-2">
                  <Zap className="h-6 w-6 text-orange-500" /> Last Minute Оферти
                </CardTitle>
                <CardDescription>
                  Привлечете клиенти за запълване на свободни часове в последния момент.
                </CardDescription>
              </div>
              <Switch checked={lmIsActive} onCheckedChange={setLmIsActive} />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="discount">Процент на отстъпката (%)</Label>
                <div className="flex items-center gap-2">
                  <BadgePercent className="h-5 w-5 text-muted-foreground" />
                  <Input 
                    id="discount" 
                    type="number" 
                    value={lmDiscount} 
                    onChange={(e) => setLmDiscount(Number(e.target.value))}
                    min="1" max="90"
                    disabled={!lmIsActive}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="expiry">Валидна до (краен срок)</Label>
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-muted-foreground" />
                  <Input 
                    id="expiry" 
                    type="date" 
                    value={lmExpiresAt} 
                    onChange={(e) => setLmExpiresAt(e.target.value)}
                    disabled={!lmIsActive}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Описание на офертата</Label>
              <Input 
                id="description" 
                value={lmDescription} 
                onChange={(e) => setLmDescription(e.target.value)}
                placeholder="Напр. -20% за всички часове утре до обед!"
                disabled={!lmIsActive}
              />
              <p className="text-xs text-muted-foreground">Това съобщение ще се появи като ярък банер във Вашия профил.</p>
            </div>

            {lmIsActive && (
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <p className="text-sm font-semibold text-orange-800 flex items-center gap-2">
                  <Zap className="h-4 w-4" /> Преглед на банера:
                </p>
                <div className="mt-2 p-3 bg-orange-500 text-white rounded font-bold text-center animate-pulse">
                   🔥 LAST MINUTE: {lmDescription || `${lmDiscount}% отстъпка!`}
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-muted/50 flex justify-end">
             <Button variant="ghost" size="sm" className="text-destructive" onClick={handleDeleteOffer}>
               <Trash2 className="h-4 w-4 mr-2" /> Изчисти офертата
             </Button>
          </CardFooter>
        </Card>

        {/* DEPOSITS */}
        <Card className="border-blue-200 shadow-sm overflow-hidden">
          <div className="h-2 bg-blue-500 w-full" />
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-2xl flex items-center gap-2">
                  <ShieldCheck className="h-6 w-6 text-blue-500" /> Изискване на Капаро
                </CardTitle>
                <CardDescription>
                  Намалете броя на неявилите се клиенти, като изисквате предплащане.
                </CardDescription>
              </div>
              <Switch checked={depIsEnabled} onCheckedChange={setDepIsEnabled} />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="depType">Тип капаро</Label>
                <Select value={depType} onValueChange={(val: any) => setDepType(val)} disabled={!depIsEnabled}>
                  <SelectTrigger id="depType">
                    <SelectValue placeholder="Изберете тип" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Процент от сумата (%)</SelectItem>
                    <SelectItem value="fixed">Фиксирана сума (лв.)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="depAmount">Стойност</Label>
                <Input 
                  id="depAmount" 
                  type="number" 
                  value={depAmount} 
                  onChange={(e) => setDepAmount(Number(e.target.value))}
                  disabled={!depIsEnabled}
                />
              </div>
            </div>
            
            {depIsEnabled && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
                <p><strong>Как работи:</strong> При резервация клиентът ще бъде подканен да заплати {depAmount}{depType === 'percentage' ? '%' : ' лв.'} от стойността на услугата чрез карта. Резервацията ще се счита за потвърдена само след успешно плащане.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end pt-4">
          <Button size="lg" onClick={handleSaveAll} disabled={isSaving} className="px-10">
            {isSaving ? 'Запазване...' : <><Save className="mr-2 h-5 w-5" /> Запази Всички Настройки</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

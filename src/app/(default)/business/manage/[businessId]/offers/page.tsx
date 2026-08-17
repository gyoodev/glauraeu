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
import { ArrowLeft, Zap, ShieldCheck, BadgePercent, Save, Trash2, Clock, Sparkles, Flame, Info } from 'lucide-react';
import Link from 'next/link';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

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
      if (!profile || (profile.role !== 'business+' && !profile.businessplus)) {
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

        if (salonData.lastMinuteOffer) {
          setLmIsActive(salonData.lastMinuteOffer.isActive);
          setLmDiscount(salonData.lastMinuteOffer.discountPercentage);
          setLmDescription(salonData.lastMinuteOffer.description);
          setLmExpiresAt(salonData.lastMinuteOffer.expiresAt ? salonData.lastMinuteOffer.expiresAt.split('T')[0] : '');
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

      toast({ title: 'Успешно', description: 'Настройките за оферти и капаро бяха запазени.' });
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
    toast({ title: 'Офертата е изключена', description: 'Натиснете "Запази настройките", за да приложите промените.' });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  if (!salon) return null;

  return (
    <div className="min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-60 right-10 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-5xl space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card/85 backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-border/70 shadow-xl">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl px-2 text-muted-foreground hover:text-foreground">
                <Link href="/business/manage">
                  <ArrowLeft className="h-4 w-4 mr-1" /> Бизнеси
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20">
                Оферти & Капаро
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Оферти и Капаро: <span className="bg-gradient-to-r from-orange-500 via-primary to-indigo-600 bg-clip-text text-transparent">{salon.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Създавайте "Last Minute" намаления за запълване на графика и активирайте гаранционно капаро.
            </p>
          </div>

          <Button 
            onClick={handleSaveAll} 
            disabled={isSaving} 
            className="rounded-2xl font-bold py-6 px-8 shadow-xl shadow-primary/20 hover:shadow-primary/35 transition-all bg-gradient-to-r from-primary to-orange-500 self-stretch md:self-auto"
          >
            <Save className="mr-2 h-4 w-4" /> {isSaving ? 'Запазване...' : 'Запази Настройките'}
          </Button>
        </header>

        <div className="grid gap-8">
          {/* LAST MINUTE OFFERS CARD */}
          <Card className="rounded-3xl border border-orange-500/30 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
            <CardHeader className="p-6 sm:p-8 pb-4 border-b border-border/40 bg-gradient-to-b from-orange-500/10 via-orange-500/5 to-transparent">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-xl sm:text-2xl font-black flex items-center gap-2.5 text-foreground">
                    <Flame className="h-6 w-6 text-orange-500" /> Last Minute Оферти
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Привлечете клиенти за запълване на свободните часове в последния момент с атрактивна отстъпка.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <span className="text-xs font-bold text-muted-foreground">{lmIsActive ? 'Активна' : 'Изключена'}</span>
                  <Switch checked={lmIsActive} onCheckedChange={setLmIsActive} />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="discount" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Процент на отстъпката (%)
                  </Label>
                  <div className="relative">
                    <Input 
                      id="discount" 
                      type="number" 
                      value={lmDiscount} 
                      onChange={(e) => setLmDiscount(Number(e.target.value))}
                      min="1" max="90"
                      disabled={!lmIsActive}
                      className="rounded-xl h-11 pl-10 bg-muted/30 border-border/70 font-mono text-base font-bold"
                    />
                    <BadgePercent className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="expiry" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Валидна до (краен срок)
                  </Label>
                  <div className="relative">
                    <Input 
                      id="expiry" 
                      type="date" 
                      value={lmExpiresAt} 
                      onChange={(e) => setLmExpiresAt(e.target.value)}
                      disabled={!lmIsActive}
                      className="rounded-xl h-11 pl-10 bg-muted/30 border-border/70"
                    />
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Описание на офертата (банер текст)
                </Label>
                <Input 
                  id="description" 
                  value={lmDescription} 
                  onChange={(e) => setLmDescription(e.target.value)}
                  placeholder="Напр. -20% за всички свободни часове днес и утре!"
                  disabled={!lmIsActive}
                  className="rounded-xl h-11 bg-muted/30 border-border/70 text-xs sm:text-sm"
                />
                <p className="text-[11px] text-muted-foreground">Този текст се появява като ярък огнен банер върху Вашия салон в каталога и профилната страница.</p>
              </div>

              {lmIsActive && (
                <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/30 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Преглед на банера на живо:
                  </p>
                  <div className="p-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-sm text-center shadow-md flex items-center justify-center gap-2">
                    <Flame className="h-4 w-4 fill-white" />
                    <span>LAST MINUTE: {lmDescription || `${lmDiscount}% отстъпка!`}</span>
                  </div>
                </div>
              )}
            </CardContent>

            <CardFooter className="p-6 sm:p-8 pt-0 flex justify-end border-t border-border/40 pt-4">
              <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 rounded-xl" onClick={handleDeleteOffer}>
                <Trash2 className="h-4 w-4 mr-2" /> Изключи офертата
              </Button>
            </CardFooter>
          </Card>

          {/* DEPOSITS CARD */}
          <Card className="rounded-3xl border border-blue-500/30 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
            <CardHeader className="p-6 sm:p-8 pb-4 border-b border-border/40 bg-gradient-to-b from-blue-500/10 via-blue-500/5 to-transparent">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-xl sm:text-2xl font-black flex items-center gap-2.5 text-foreground">
                    <ShieldCheck className="h-6 w-6 text-blue-500" /> Изискване на Капаро
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Намалете неявяванията на клиенти (No-Show), като изисквате предварително капаро при резервация.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <span className="text-xs font-bold text-muted-foreground">{depIsEnabled ? 'Активно' : 'Изключено'}</span>
                  <Switch checked={depIsEnabled} onCheckedChange={setDepIsEnabled} />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="depType" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Тип капаро
                  </Label>
                  <Select value={depType} onValueChange={(val: any) => setDepType(val)} disabled={!depIsEnabled}>
                    <SelectTrigger id="depType" className="rounded-xl h-11 bg-muted/30 border-border/70 text-xs sm:text-sm">
                      <SelectValue placeholder="Изберете тип" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                      <SelectItem value="percentage" className="rounded-lg text-xs font-semibold">Процент от сумата на услугата (%)</SelectItem>
                      <SelectItem value="fixed" className="rounded-lg text-xs font-semibold">Фиксирана сума (лв.)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="depAmount" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Стойност ({depType === 'percentage' ? '%' : 'лв.'})
                  </Label>
                  <Input 
                    id="depAmount" 
                    type="number" 
                    value={depAmount} 
                    onChange={(e) => setDepAmount(Number(e.target.value))}
                    disabled={!depIsEnabled}
                    className="rounded-xl h-11 bg-muted/30 border-border/70 font-mono text-base font-bold"
                  />
                </div>
              </div>
              
              {depIsEnabled && (
                <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs sm:text-sm text-foreground space-y-1.5">
                  <p className="font-extrabold flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                    <Info className="h-4 w-4" /> Как работи за вашите клиенти:
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    При резервация клиентът ще бъде таксуван <strong>{depAmount}{depType === 'percentage' ? '%' : ' лв.'}</strong> от стойността на процедурата. Резервацията ще се записва като потвърдена в графика веднага след успешно плащане.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

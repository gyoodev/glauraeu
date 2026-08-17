'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Salon } from '@/types';
import { auth, firestore } from '@/lib/firebase';
import { mapSalon } from '@/utils/mappers';

import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, ArrowLeft, CalendarPlus, Clock, Loader2, Trash2, CalendarDays, CheckCircle2, Sparkles, Plus, Save } from 'lucide-react';
import { format, parse } from 'date-fns';
import { bg } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';

// Generate predefined time slots for quick adding
const predefinedTimeSlots = Array.from({ length: 22 }, (_, i) => { // 08:00 to 18:30
  const hour = Math.floor(i / 2) + 8;
  const minute = (i % 2) * 30;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
});

export default function AvailabilityManagementPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();

  const businessId = params?.businessId as string;

  const [salon, setSalon] = useState<Salon | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [availability, setAvailability] = useState<Record<string, string[]>>({});
  const [manualTime, setManualTime] = useState('');

  const fetchSalonData = useCallback(async () => {
    if (!businessId) {
      setError('Невалиден ID на бизнес.');
      setIsLoading(false);
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      router.push('/login');
      return;
    }

    setIsLoading(true);
    try {
      const salonRef = doc(firestore, 'salons', businessId);
      const salonSnap = await getDoc(salonRef);
      if (!salonSnap.exists() || salonSnap.data().ownerId !== user.uid) {
        setError('Салонът не е намерен или нямате права за достъп.');
        setSalon(null);
        return;
      }
      const salonData = mapSalon(salonSnap.data(), salonSnap.id);
      setSalon(salonData);
      setAvailability(salonData.availability || {});
    } catch (err) {
      console.error("Error fetching salon data:", err);
      setError('Възникна грешка при зареждане на данните за салона.');
    } finally {
      setIsLoading(false);
    }
  }, [businessId, router]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) fetchSalonData();
      else router.push('/login');
    });
    return () => unsubscribe();
  }, [fetchSalonData, router]);

  const handleAddTimeSlot = useCallback((time: string) => {
    if (!selectedDate || !time.match(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)) {
        toast({ title: "Грешен формат", description: "Моля, въведете час във формат HH:mm.", variant: "destructive" });
        return;
    }
    
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    setAvailability(prev => {
      const currentSlots = prev[dateKey] || [];
      if (currentSlots.includes(time)) {
        toast({ title: "Дублиран час", description: `Часът ${time} вече съществува за тази дата.` });
        return prev;
      }
      const updatedSlots = [...currentSlots, time].sort();
      return { ...prev, [dateKey]: updatedSlots };
    });
    setManualTime('');
  }, [selectedDate, toast]);

  const handleRemoveTimeSlot = useCallback((time: string) => {
    if (!selectedDate) return;
    const dateKey = format(selectedDate, 'yyyy-MM-dd');
    setAvailability(prev => {
      const updatedSlots = (prev[dateKey] || []).filter(slot => slot !== time);
      return { ...prev, [dateKey]: updatedSlots };
    });
  }, [selectedDate]);

  const handleSaveChanges = async () => {
    if (!salon) return;
    setIsSaving(true);
    try {
      const salonRef = doc(firestore, 'salons', salon.id);
      await updateDoc(salonRef, { availability });
      toast({ title: 'Успех!', description: 'Промените в наличността бяха запазени успешно.' });
    } catch (err) {
      console.error("Error saving availability:", err);
      toast({ title: 'Грешка', description: 'Неуспешно запазване на промените.', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const selectedDateKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : '';
  const slotsForSelectedDate = availability[selectedDateKey] || [];

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <Skeleton className="h-96 rounded-3xl" />
          <Skeleton className="lg:col-span-2 h-96 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (error || !salon) {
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
      {/* Ambient background glow */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-60 right-10 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-7xl space-y-8">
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
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-primary/10 text-primary border-primary/20">
                Работен График
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Работен График & Часове: <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Изберете дата от календара и добавете свободни интервали за резервация.
            </p>
          </div>

          <Button 
            onClick={handleSaveChanges} 
            disabled={isSaving} 
            className="rounded-2xl font-bold px-6 py-6 shadow-xl shadow-primary/20 hover:shadow-primary/35 transition-all self-stretch sm:self-auto bg-gradient-to-r from-primary to-indigo-600"
          >
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {isSaving ? 'Запазване...' : 'Запази промените'}
          </Button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Calendar Picker Card */}
          <Card className="lg:col-span-1 rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
              <CardTitle className="text-base font-extrabold flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" /> Изберете дата
              </CardTitle>
              <CardDescription className="text-xs">
                Дните със свободни часове са маркирани.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 flex justify-center">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                className="rounded-2xl p-2"
                disabled={{ before: new Date() }}
                modifiers={{ available: (date) => (availability[format(date, 'yyyy-MM-dd')]?.length || 0) > 0 }}
                modifiersStyles={{ available: { fontWeight: 'bold', color: 'hsl(var(--primary))' } }}
                locale={bg}
              />
            </CardContent>
          </Card>

          {/* Time Slots Config */}
          <div className="lg:col-span-2 space-y-6">
            {/* Active Slots for Selected Day */}
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="pb-4 border-b border-border/40 flex flex-row items-center justify-between px-6 pt-6">
                <div>
                  <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary" />
                    Часове за: {selectedDate ? format(selectedDate, 'PPP', { locale: bg }) : 'Изберете дата'}
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {slotsForSelectedDate.length} свободни {slotsForSelectedDate.length === 1 ? 'интервал' : 'интервала'} за този ден.
                  </CardDescription>
                </div>
                {slotsForSelectedDate.length > 0 && (
                  <Badge variant="outline" className="text-xs font-bold rounded-full bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                    Активен ден
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="p-6">
                {slotsForSelectedDate.length > 0 ? (
                  <div className="flex flex-wrap gap-2.5">
                    {slotsForSelectedDate.map(time => (
                      <div key={time} className="flex items-center gap-2 rounded-2xl bg-muted/40 hover:bg-muted/70 border border-border/60 px-3.5 py-1.5 transition-all shadow-sm">
                        <span className="font-mono text-sm font-bold text-foreground">{time}</span>
                        <button 
                          onClick={() => handleRemoveTimeSlot(time)} 
                          className="text-muted-foreground hover:text-destructive p-0.5 rounded-md transition-colors"
                          title="Премахни час"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 bg-muted/20 rounded-2xl border border-dashed border-border/60">
                    <Clock className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-xs sm:text-sm font-semibold text-muted-foreground">
                      Няма въведени свободни часове за тази дата.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Add Slots Form */}
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
              <CardHeader className="pb-3 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
                <CardTitle className="text-base font-extrabold flex items-center gap-2">
                  <CalendarPlus className="h-4 w-4 text-primary" />
                  Добавяне на свободни часове
                </CardTitle>
                <CardDescription className="text-xs">
                  Изберете бърз интервал или въведете специфичен час.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 space-y-6">
                {/* Manual input */}
                <div className="space-y-2">
                  <Label htmlFor="manualTime" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Ръчно добавяне на точен час
                  </Label>
                  <div className="flex items-center gap-2 max-w-sm">
                    <Input
                      id="manualTime"
                      type="time"
                      value={manualTime}
                      onChange={(e) => setManualTime(e.target.value)}
                      className="font-mono rounded-xl h-11 bg-muted/30 border-border/70"
                    />
                    <Button 
                      onClick={() => handleAddTimeSlot(manualTime)} 
                      disabled={!manualTime}
                      className="rounded-xl h-11 px-5 font-bold"
                    >
                      <Plus className="h-4 w-4 mr-1" /> Добави
                    </Button>
                  </div>
                </div>

                {/* Predefined 30-min quick chips */}
                <div className="space-y-2.5 pt-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Бързо добавяне през 30 минути
                  </Label>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                    {predefinedTimeSlots.map(time => {
                      const isAlreadyAdded = slotsForSelectedDate.includes(time);
                      return (
                        <Button
                          key={time}
                          variant={isAlreadyAdded ? "secondary" : "outline"}
                          size="sm"
                          disabled={isAlreadyAdded}
                          className={`font-mono text-xs rounded-xl h-9 font-bold transition-all ${isAlreadyAdded ? 'opacity-40' : 'hover:border-primary/50'}`}
                          onClick={() => handleAddTimeSlot(time)}
                        >
                          {time}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>

              <CardFooter className="p-6 pt-0">
                <Button 
                  onClick={handleSaveChanges} 
                  disabled={isSaving} 
                  className="w-full rounded-2xl font-bold py-6 shadow-xl shadow-primary/20 hover:shadow-primary/35 transition-all"
                >
                  {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  {isSaving ? 'Запазване...' : 'Запази промените в наличността'}
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

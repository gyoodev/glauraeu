'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import Link from 'next/link';
import { v4 as uuidv4 } from 'uuid';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { auth } from '@/lib/firebase';
import { mockServices as predefinedServices, SERVICE_CATEGORIES } from '@/lib/mock-data';
import type { Service, Salon } from '@/types';
import { mapSalon } from '@/utils/mappers';
import { AlertTriangle, ArrowLeft, Loader2, PlusCircle, Scissors, Trash2, Edit, Clock, Tag, Sparkles, Check, Euro } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { formatPrice } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

const serviceSchema = z.object({
  id: z.string(),
  name: z.string().min(3, "Името на услугата трябва да е поне 3 символа."),
  description: z.string().optional(),
  price: z.coerce.number({ invalid_type_error: "Цената трябва да е число." }).min(0, "Цената не може да бъде отрицателна."),
  duration: z.coerce.number({ invalid_type_error: "Продължителността трябва да е число." }).min(5, "Продължителността трябва да е поне 5 минути."),
  category: z.string(),
});

const manualServiceSchema = serviceSchema.omit({ id: true });

type ManualServiceFormValues = z.infer<typeof manualServiceSchema>;
type EditServiceFormValues = z.infer<typeof serviceSchema>;

export default function ServicesManagementPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = getFirestore();

  const businessId = params?.businessId as string;

  const [salon, setSalon] = useState<Salon | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPredefinedServiceId, setSelectedPredefinedServiceId] = useState<string>('');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);

  const manualForm = useForm<ManualServiceFormValues>({
    resolver: zodResolver(manualServiceSchema),
    defaultValues: {
      name: '',
      description: '',
      price: 0,
      duration: 30,
      category: 'Други',
    },
  });

  const editForm = useForm<EditServiceFormValues>({
    resolver: zodResolver(serviceSchema)
  });

  const fetchSalonData = useCallback(async () => {
    if (!businessId) {
      setError('Невалиден ID на бизнес.');
      setIsLoading(false);
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      setError('Необходимо е удостоверяване.');
      setIsLoading(false);
      router.push('/login');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const salonRef = doc(firestore, 'salons', businessId);
      const salonSnap = await getDoc(salonRef);

      if (!salonSnap.exists()) {
        setError(`Салон с ID ${businessId} не е намерен.`);
        setSalon(null);
        return;
      }

      const salonData = mapSalon(salonSnap.data(), salonSnap.id);
      if (salonData.ownerId !== user.uid) {
        setError('Нямате права за достъп до услугите на този салон.');
        setSalon(null);
        return;
      }
      setSalon(salonData);
    } catch (err) {
      console.error("Error fetching salon data:", err);
      setError('Възникна грешка при зареждане на данните за салона.');
    } finally {
      setIsLoading(false);
    }
  }, [businessId, firestore, router]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchSalonData();
      } else {
        router.push('/login');
      }
    });
    return () => unsubscribe();
  }, [fetchSalonData, router]);

  const handleUpdateServices = async (updatedServices: Service[]) => {
    if (!salon) return;
    setIsSubmitting(true);
    try {
      const servicesToSave = updatedServices.map(({ categoryIcon, ...rest }) => rest);
      const salonRef = doc(firestore, 'salons', salon.id);
      await updateDoc(salonRef, { services: servicesToSave });
      setSalon(prev => prev ? { ...prev, services: updatedServices } : null);
      toast({ title: 'Успех', description: 'Списъкът с услуги е актуализиран.' });
    } catch (err: any) {
      console.error("Error updating services:", err);
      toast({ title: 'Грешка', description: `Неуспешна актуализация: ${err.message}`, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAddService = async () => {
    if (!selectedPredefinedServiceId || !salon) return;
    const serviceToAdd = predefinedServices.find(s => s.id === selectedPredefinedServiceId);
    if (!serviceToAdd) {
      toast({ title: 'Грешка', description: 'Избраната услуга не е намерена.', variant: 'destructive' });
      return;
    }
    const currentServices = salon.services || [];
    if (currentServices.some(s => s.id === serviceToAdd.id || s.name.toLowerCase() === serviceToAdd.name.toLowerCase())) {
      toast({ title: 'Услугата вече съществува', description: `"${serviceToAdd.name}" вече е в списъка.`, variant: 'default' });
      return;
    }
    await handleUpdateServices([...currentServices, serviceToAdd]);
    setSelectedPredefinedServiceId('');
  };

  const onManualSubmit: SubmitHandler<ManualServiceFormValues> = async (data) => {
    if (!salon) return;
    const newService: Service = { ...data, id: uuidv4() };
    const currentServices = salon.services || [];
    if (currentServices.some(s => s.name.toLowerCase() === newService.name.toLowerCase())) {
      toast({ title: 'Услугата вече съществува', description: `Услуга с име "${newService.name}" вече е в списъка.`, variant: 'destructive' });
      return;
    }
    await handleUpdateServices([...currentServices, newService]);
    manualForm.reset();
  };
  
  const handleEditService = (service: Service) => {
    setEditingService(service);
    editForm.reset(service);
    setIsEditModalOpen(true);
  };
  
  const onEditSubmit: SubmitHandler<EditServiceFormValues> = async (data) => {
    if (!salon || !editingService) return;
    const updatedServices = (salon.services || []).map(s => s.id === editingService.id ? { ...s, ...data } : s);
    await handleUpdateServices(updatedServices);
    setIsEditModalOpen(false);
    setEditingService(null);
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!salon || !salon.services) return;
    if (!window.confirm("Сигурни ли сте, че искате да изтриете тази услуга?")) return;
    const updatedServices = salon.services.filter(s => s.id !== serviceId);
    await handleUpdateServices(updatedServices);
  };

  const categorizedPredefinedServices = useMemo(() => {
    return predefinedServices.reduce((acc, service) => {
      const category = service.category || 'Други';
      if (!acc[category]) acc[category] = [];
      acc[category].push(service);
      return acc;
    }, {} as Record<string, Service[]>);
  }, []);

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
    <>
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
                  Ценоразпис
                </Badge>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                Управление на услуги: <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon.name}</span>
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Добавяйте процедури, определяйте цени в лв./EUR и задавайте времетраене.
              </p>
            </div>

            <Badge variant="secondary" className="px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm">
              Активни услуги: {salon.services?.length || 0}
            </Badge>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            {/* Left side: Add Service Forms */}
            <div className="lg:col-span-1 space-y-6">
              {/* Quick Add Predefined */}
              <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
                <CardHeader className="pb-3 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
                  <CardTitle className="text-base font-extrabold flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" /> Бързо добавяне
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Изберете готова процедура от списъка с препоръчани услуги.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="predefined-service" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Изберете услуга
                    </Label>
                    <Select value={selectedPredefinedServiceId} onValueChange={setSelectedPredefinedServiceId}>
                      <SelectTrigger id="predefined-service" className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                        <SelectValue placeholder="Изберете услуга..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-72">
                        {Object.entries(categorizedPredefinedServices).map(([category, services]) => (
                          <SelectGroup key={category}>
                            <SelectLabel className="font-bold text-primary px-2 py-1">{category}</SelectLabel>
                            {services.map(service => (
                              <SelectItem key={service.id} value={service.id} className="rounded-lg text-xs">
                                {service.name} ({formatPrice(service.price)})
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button 
                    onClick={handleQuickAddService} 
                    disabled={!selectedPredefinedServiceId || isSubmitting} 
                    className="w-full rounded-2xl font-bold h-11 shadow-md hover:shadow-lg transition-all"
                  >
                    <PlusCircle className="h-4 w-4 mr-2" /> Добави готова услуга
                  </Button>
                </CardContent>
              </Card>

              {/* Manual Custom Service */}
              <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
                <Form {...manualForm}>
                  <form onSubmit={manualForm.handleSubmit(onManualSubmit)}>
                    <CardHeader className="pb-3 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
                      <CardTitle className="text-base font-extrabold flex items-center gap-2">
                        <Scissors className="h-4 w-4 text-primary" /> Персонализирана услуга
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Въведете собствено име, цена и продължителност.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      <FormField control={manualForm.control} name="name" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Име на услугата</FormLabel>
                          <FormControl><Input placeholder="напр. Балеаж + Терапия с Kerastase" {...field} className="rounded-xl h-10 bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={manualForm.control} name="description" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Описание (по избор)</FormLabel>
                          <FormControl><Textarea placeholder="Кратко представяне на процедурата..." {...field} className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm min-h-[70px]" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-3">
                        <FormField control={manualForm.control} name="price" render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Цена (лв.)</FormLabel>
                            <FormControl><Input type="number" placeholder="50" {...field} className="rounded-xl h-10 bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={manualForm.control} name="duration" render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Време (мин.)</FormLabel>
                            <FormControl><Input type="number" placeholder="60" {...field} className="rounded-xl h-10 bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                      </div>
                      <FormField control={manualForm.control} name="category" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Категория</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="rounded-xl h-10 bg-muted/30 border-border/70 text-xs sm:text-sm">
                                <SelectValue placeholder="Изберете категория" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                              {SERVICE_CATEGORIES.map(cat => (
                                <SelectItem key={cat} value={cat} className="rounded-lg text-xs">{cat}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </CardContent>
                    <CardFooter className="p-6 pt-0">
                      <Button type="submit" disabled={isSubmitting} className="w-full rounded-2xl font-bold h-11 shadow-md hover:shadow-lg transition-all">
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Запази нова услуга
                      </Button>
                    </CardFooter>
                  </form>
                </Form>
              </Card>
            </div>

            {/* Right side: Active Services List */}
            <div className="lg:col-span-2 space-y-6">
              <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
                <CardHeader className="pb-4 border-b border-border/40 flex flex-row items-center justify-between px-6 pt-6">
                  <CardTitle className="text-lg font-extrabold flex items-center gap-2">
                    <Scissors className="h-5 w-5 text-primary" />
                    Ценоразпис ({salon.services?.length || 0})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  {salon.services && salon.services.length > 0 ? (
                    <div className="space-y-3">
                      {salon.services.map(service => (
                        <div key={service.id} className="p-4 sm:p-5 rounded-2xl bg-muted/20 hover:bg-muted/40 border border-border/50 hover:border-primary/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-extrabold text-foreground text-base">{service.name}</h4>
                              <Badge variant="outline" className="text-[10px] font-bold rounded-md bg-muted/60 px-2 py-0.5 border-border/60">
                                {service.category || 'Други'}
                              </Badge>
                            </div>
                            {service.description && (
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{service.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                            <div className="text-right">
                              <p className="text-base sm:text-lg font-black text-primary">{formatPrice(service.price)}</p>
                              <p className="text-[11px] text-muted-foreground font-semibold flex items-center justify-end gap-1">
                                <Clock className="h-3 w-3" /> {service.duration} мин.
                              </p>
                            </div>

                            <div className="flex items-center gap-1 pl-2 border-l border-border/40">
                              <Button 
                                variant="outline" 
                                size="icon" 
                                onClick={() => handleEditService(service)} 
                                disabled={isSubmitting} 
                                className="rounded-xl h-8 w-8 hover:bg-primary/10 hover:text-primary"
                                title="Редактирай"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => handleDeleteService(service.id)} 
                                disabled={isSubmitting} 
                                className="rounded-xl h-8 w-8 text-destructive hover:bg-destructive/10"
                                title="Изтрий"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-16 space-y-3">
                      <Scissors className="h-12 w-12 text-muted-foreground mx-auto" />
                      <p className="text-sm font-semibold text-muted-foreground">Все още няма добавени услуги за този салон.</p>
                      <p className="text-xs text-muted-foreground">Използвайте панела вляво, за да добавите първата си услуга.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
      
      {/* Edit Service Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-md bg-card/95 backdrop-blur-xl border-border/70 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold tracking-tight text-foreground">
              Редактиране на услуга
            </DialogTitle>
            <DialogDescription className="text-xs">
              Променете детайлите за "{editingService?.name}" и запазете промените.
            </DialogDescription>
          </DialogHeader>
          {editingService && (
            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(onEditSubmit)} className="space-y-4 py-2">
                <FormField control={editForm.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Име на услугата</FormLabel>
                    <FormControl><Input {...field} className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={editForm.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Описание</FormLabel>
                    <FormControl><Textarea {...field} className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm min-h-[70px]" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-2 gap-3">
                  <FormField control={editForm.control} name="price" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Цена (лв.)</FormLabel>
                      <FormControl><Input type="number" {...field} className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={editForm.control} name="duration" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Време (мин.)</FormLabel>
                      <FormControl><Input type="number" {...field} className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
                <FormField control={editForm.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Категория</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="rounded-xl bg-muted/30 border-border/70 text-xs sm:text-sm">
                          <SelectValue placeholder="Изберете категория" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                        {SERVICE_CATEGORIES.map(cat => (
                          <SelectItem key={cat} value={cat} className="rounded-lg text-xs">{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <DialogFooter className="pt-4 flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setIsEditModalOpen(false)} className="rounded-xl font-bold">Отказ</Button>
                  <Button type="submit" disabled={isSubmitting} className="rounded-xl font-bold shadow-md">
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Запази промените
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { generateSalonDescription } from '@/ai/flows/generate-salon-description';
import { 
  Building2, 
  Sparkles, 
  Loader2, 
  ArrowLeft, 
  ArrowRight, 
  Phone, 
  Mail, 
  MapPin, 
  Tag, 
  Clock, 
  Send, 
  CheckCircle2, 
  Store,
  Info,
  Wand2,
  ShieldCheck,
  DollarSign
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { bulgarianRegionsAndCities, bulgarianCitiesWithNeighborhoods } from '@/lib/mock-data';
import type { UserProfile } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AnimeGlowBackdrop } from '@/components/ui/AnimeGlowBackdrop';

export const dynamic = "force-dynamic";

const createBusinessSchema = z.object({
  name: z.string().min(3, 'Името на бизнеса трябва да е поне 3 символа.'),
  description: z.string().min(5, 'Описанието трябва да е поне 5 символа.').max(1500, 'Описанието не може да надвишава 1500 символа.'),
  region: z.string().min(1, 'Моля, изберете област.'),
  city: z.string().min(1, 'Моля, изберете град.'),
  neighborhood: z.string().optional(),
  street: z.string().min(2, 'Улицата е задължително поле.'),
  streetNumber: z.string().min(1, 'Номерът е задължително поле.'),
  phone: z.string().regex(/^\+359[0-9]{9}$/, 'Невалиден български номер. Трябва да е във формат +359xxxxxxxxx (9 цифри).').optional().or(z.literal('')),
  email: z.string().email('Невалиден имейл адрес.').optional().or(z.literal('')),
  priceRange: z.enum(['cheap', 'moderate', 'expensive'], { errorMap: () => ({ message: 'Моля, изберете ценови диапазон.' }) }),
  workingMethod: z.enum(['appointment', 'walk_in'], { errorMap: () => ({ message: 'Моля, изберете начин на работа.' }) }),
  atmosphereForAi: z.string().optional(),
  targetCustomerForAi: z.string().optional(),
  uniqueSellingPointsForAi: z.string().optional(),
});

type CreateBusinessFormValues = z.infer<typeof createBusinessSchema>;

export default function CreateBusinessPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
  const totalSteps = 2;
  
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [availableNeighborhoods, setAvailableNeighborhoods] = useState<string[]>([]);
  
  const targetCustomerOptions = [
    { value: 'жени', label: 'Дами (Жени)' },
    { value: 'мъже', label: 'Господа (Мъже)' },
    { value: 'унисекс', label: 'Унисекс (Жени и Мъже)' },
    { value: 'младежи', label: 'Младежи и студенти' },
    { value: 'семейства', label: 'Семейства и деца' },
  ];
  
  const form = useForm<CreateBusinessFormValues>({
    resolver: zodResolver(createBusinessSchema),
    defaultValues: {
      name: '',
      description: '',
      region: '',
      city: '',
      neighborhood: '',
      street: '',
      streetNumber: '',
      phone: '+359',
      email: '',
      priceRange: 'moderate',
      workingMethod: 'appointment',
      atmosphereForAi: '', 
      targetCustomerForAi: '',
      uniqueSellingPointsForAi: '',
    },
    mode: "onChange",
  });

  const watchedRegion = form.watch('region');
  const watchedCity = form.watch('city');
  const watchedPriceRange = form.watch('priceRange');
  const watchedWorkingMethod = form.watch('workingMethod');
  const watchedDescription = form.watch('description');

  useEffect(() => {
    if (watchedRegion) {
      const regionData = bulgarianRegionsAndCities.find(r => r.region === watchedRegion);
      setAvailableCities(regionData ? regionData.cities : []);
      form.setValue('city', '');
      setAvailableNeighborhoods([]);
      form.setValue('neighborhood', '');
    } else {
      setAvailableCities([]);
    }
  }, [watchedRegion, form]);

  useEffect(() => {
    if (watchedCity) {
      setAvailableNeighborhoods(bulgarianCitiesWithNeighborhoods[watchedCity] || []);
      form.setValue('neighborhood', '');
    } else {
      setAvailableNeighborhoods([]);
    }
  }, [watchedCity, form]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        const profile = await getUserProfile(user.uid);
        setUserProfile(profile);
        if (!profile || (profile.role !== 'business' && profile.role !== 'business+' && profile.role !== 'admin')) {
          toast({ title: 'Достъп отказан', description: 'Само бизнес потребители могат да регистрират нов салон.', variant: 'destructive' });
          router.push('/');
        }
      } else {
        toast({ title: 'Необходимо е влизане', description: 'Моля, влезте в профила си като бизнес потребител.', variant: 'default' });
        router.push('/login');
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, [router, toast]);

  const sendEmailNotifications = async (salonName: string, ownerName: string, ownerEmail: string) => {
    try {
      await fetch('/api/send-email/new-business-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salonName, ownerName, ownerEmail }),
      });
      await fetch('/api/send-email/new-business-owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salonName, ownerName, ownerEmail }),
      });
    } catch (error) {
      console.error("Failed to send new business creation emails:", error);
    }
  };

  const handleGenerateDescription = async () => {
    const atmosphere = form.getValues('atmosphereForAi');
    const targetCustomer = form.getValues('targetCustomerForAi');
    const uniqueSellingPoints = form.getValues('uniqueSellingPointsForAi');
    const salonName = form.getValues('name');
    const city = form.getValues('city');

    if (!salonName) {
      toast({
        title: "Въведете име на салона",
        description: "Моля, въведете име на салона в Стъпка 1 преди генериране.",
        variant: "destructive",
      });
      return;
    }

    setIsAiGenerating(true);
    try {
      const generated = await generateSalonDescription({
        salonName,
        atmosphere: atmosphere || 'Модерна, уютна и релаксираща обстановка с премиум обслужване',
        targetCustomer: targetCustomer || 'клиенти търсещи качество и персонален подход',
        uniqueSellingPoints: uniqueSellingPoints || 'Опитен екип, професионални продукти и безупречна хигиена',
        city: city || 'България'
      });

      if (generated && generated.salonDescription) {
        form.setValue('description', generated.salonDescription, { shouldValidate: true, shouldDirty: true });
        toast({
          title: "✨ Описанието е готово!",
          description: "Glaura AI генерира успешно подробно описание за Вашия салон. Можете да го редактирате.",
        });
      }
    } catch (error: any) {
      console.error("Error generating salon description:", error);
      // Client-side luxury template fallback if API fails
      const fallbackDesc = `Добре дошли в ${salonName} – Вашият оазис за красота и релаксация в ${city || 'града'}. Предлагаме висококачествени козметични и естетични услуги, изпълнени с внимание към детайла и персонализиран подход към всеки клиент. Доверете се на нашия професионален екип и се насладете на безупречен резултат и незабравимо изживяване. Запазете Вашия час лесно и удобно онлайн!`;
      form.setValue('description', fallbackDesc, { shouldValidate: true, shouldDirty: true });
      toast({
        title: "✨ Описанието е генерирано!",
        description: "Създадохме персонализиран шаблон за Вашия салон.",
      });
    } finally {
      setIsAiGenerating(false);
    }
  };

  const onSubmit: SubmitHandler<CreateBusinessFormValues> = async (data) => {
    if (!currentUser || !userProfile) {
      toast({ title: 'Грешка', description: 'Трябва да сте влезли, за да създадете бизнес.', variant: 'destructive' });
      return;
    }

    const fullAddress = `${data.city}, ${data.neighborhood ? `кв. ${data.neighborhood}, ` : ''}ул. ${data.street} ${data.streetNumber}`.trim();
    let locationData: { lat: number; lng: number } | undefined;

    if (fullAddress) {
      try {
        const geocodeResponse = await fetch(`/api/geocode?q=${encodeURIComponent(fullAddress)}`);
        if (geocodeResponse.ok) {
          const coords = await geocodeResponse.json();
          if (coords.lat && coords.lng) {
            locationData = { lat: coords.lat, lng: coords.lng };
          }
        }
      } catch (error) {
        console.debug("Geocoding lookup notice:", error);
      }
    }

    const salonDataToSave = {
      name: data.name,
      description: data.description,
      region: data.region,
      city: data.city,
      address: fullAddress,
      neighborhood: data.neighborhood || '',
      street: data.street,
      streetNumber: data.streetNumber,
      phoneNumber: data.phone || '',
      email: data.email || '',
      priceRange: data.priceRange,
      workingMethod: data.workingMethod,
      atmosphereForAi: data.atmosphereForAi || '',
      targetCustomerForAi: data.targetCustomerForAi || '',
      uniqueSellingPointsForAi: data.uniqueSellingPointsForAi || '',
      ownerId: currentUser.uid,
      rating: 0, 
      reviewCount: 0,
      reviews: [], 
      photos: [], 
      heroImage: 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp', 
      availability: {}, 
      createdAt: serverTimestamp(),
      status: 'pending_approval' as const,
      location: locationData || null,
      isBusinessPlus: userProfile.role === 'business+' || userProfile.businessplus === true,
    };

    try {
      await addDoc(collection(firestore, 'salons'), salonDataToSave);
      toast({
        title: '🎉 Салонът е изпратен за одобрение!',
        description: `„${data.name}“ беше записан успешно. Администратор ще го прегледа и одобри в най-кратък срок.`,
      });
      
      await sendEmailNotifications(data.name, userProfile.name || 'Бизнес потребител', userProfile.email || '');
      router.push('/business/manage');

    } catch (error: any) {
      console.error('Error creating business:', error);
      toast({
        title: 'Грешка при изпращане',
        description: error.message || 'Възникна неочаквана грешка при запазване.',
        variant: 'destructive',
      });
    }
  };

  const nextStep = async () => {
    let isValid = false;
    if (currentStep === 1) {
      isValid = await form.trigger(["name", "region", "city", "street", "streetNumber", "priceRange", "workingMethod", "phone", "email"]);
    } else {
      isValid = await form.trigger(["description"]);
    }
    
    if (isValid) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      toast({
        title: "Моля, попълнете задължителните полета",
        description: "Проверете маркираните в червено полета и опитайте отново.",
        variant: "destructive",
      });
    }
  };

  const prevStep = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">Зареждане на бизнес профил...</p>
      </div>
    );
  }

  if (!userProfile || (userProfile.role !== 'business' && userProfile.role !== 'business+' && userProfile.role !== 'admin')) {
    return (
      <div className="container mx-auto py-16 px-6 text-center max-w-md space-y-4">
        <div className="w-16 h-16 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-foreground">Неоторизиран достъп</h2>
        <p className="text-sm text-muted-foreground">Трябва да имате регистриран бизнес профил в Glaura, за да добавяте салони.</p>
        <Button asChild className="rounded-xl">
          <Link href="/business/manage">Към Бизнес Панел</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-6 sm:py-10 px-3 sm:px-6 lg:px-8 relative overflow-hidden">
      <AnimeGlowBackdrop />

      <div className="container mx-auto max-w-3xl space-y-6 relative">
        {/* Header with Navigation Breadcrumb */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-card/85 backdrop-blur-xl p-5 sm:p-7 rounded-3xl border border-border/70 shadow-xl">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl px-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
                <Link href="/business/manage">
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Всички салони
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <Badge variant="outline" className="text-[11px] font-bold text-primary bg-primary/10 border-primary/30">
                Нов салон
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-foreground">
              Създаване на <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">Нов Салон</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Попълнете данните, за да регистрирате и промотирате Вашия бизнес в платформата Glaura.
            </p>
          </div>
        </header>

        {/* Step Indicator Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className={`flex items-center justify-center sm:justify-start gap-2 p-3 sm:p-4 rounded-2xl border font-bold text-xs sm:text-sm transition-all ${
              currentStep === 1
                ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20'
                : 'bg-card/75 text-foreground/80 hover:bg-card border-border/70'
            }`}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
              currentStep === 1 ? 'bg-white text-primary' : 'bg-primary/15 text-primary'
            }`}>
              1
            </div>
            <span className="truncate">1. Информация & Локация</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentStep === 1) nextStep();
            }}
            className={`flex items-center justify-center sm:justify-start gap-2 p-3 sm:p-4 rounded-2xl border font-bold text-xs sm:text-sm transition-all ${
              currentStep === 2
                ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20'
                : 'bg-card/75 text-foreground/80 hover:bg-card border-border/70'
            }`}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
              currentStep === 2 ? 'bg-white text-primary' : 'bg-muted text-muted-foreground'
            }`}>
              2
            </div>
            <span className="truncate">2. Описание & Изпращане</span>
          </button>
        </div>

        <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-2xl overflow-hidden relative">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
              <CardContent className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
                
                {/* STEP 1: Main Info, Location & Work mode */}
                {currentStep === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6"
                  >
                    {/* Section Header */}
                    <div className="border-b border-border/40 pb-3">
                      <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                        <Store className="h-5 w-5 text-primary" />
                        Основна информация за салона
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Въведете официалното име и адреса на студиото.</p>
                    </div>

                    {/* Salon Name */}
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Име на салона / студиото *</FormLabel>
                          <FormControl>
                            <Input placeholder="напр. Салон за красота 'Гламур Студио'" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Region and City */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="region"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-primary" /> Област *
                            </FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                  <SelectValue placeholder="Изберете област" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-64">
                                {bulgarianRegionsAndCities.map(regionData => (
                                  <SelectItem key={regionData.region} value={regionData.region} className="rounded-lg text-xs sm:text-sm">
                                    {regionData.region}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="city"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-primary" /> Град *
                            </FormLabel>
                            <Select 
                              onValueChange={field.onChange} 
                              value={field.value} 
                              disabled={!watchedRegion}
                            >
                              <FormControl>
                                <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                  <SelectValue placeholder={!watchedRegion ? "Първо изберете област" : "Изберете град"} />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-64">
                                {availableCities.map(city => (
                                  <SelectItem key={city} value={city} className="rounded-lg text-xs sm:text-sm">
                                    {city}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Neighborhood (if available), Street and Number */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {availableNeighborhoods.length > 0 && (
                        <FormField
                          control={form.control}
                          name="neighborhood"
                          render={({ field }) => (
                            <FormItem className="sm:col-span-1">
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Квартал</FormLabel>
                              <Select 
                                onValueChange={field.onChange} 
                                value={field.value} 
                                disabled={!watchedCity}
                              >
                                <FormControl>
                                  <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                    <SelectValue placeholder="Изберете квартал" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-64">
                                  {availableNeighborhoods.map(neighborhood => (
                                    <SelectItem key={neighborhood} value={neighborhood} className="rounded-lg text-xs sm:text-sm">
                                      {neighborhood}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}

                      <div className={availableNeighborhoods.length > 0 ? "sm:col-span-1" : "sm:col-span-2"}>
                        <FormField
                          control={form.control}
                          name="street"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Улица / Булевард *</FormLabel>
                              <FormControl>
                                <Input placeholder="напр. бул. Витоша" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <FormField
                          control={form.control}
                          name="streetNumber"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Номер / Блок *</FormLabel>
                              <FormControl>
                                <Input placeholder="напр. 24, вх. А" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Contacts: Phone & Email */}
                    <div className="border-t border-border/40 pt-5 space-y-4">
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Phone className="h-4 w-4 text-primary" />
                        Контакти за клиенти
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="phone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-semibold text-muted-foreground">Телефон за резервации</FormLabel>
                              <FormControl>
                                <Input
                                  type="tel"
                                  placeholder="+359888123456"
                                  {...field}
                                  className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary"
                                  onChange={(e) => {
                                    const prefix = '+359';
                                    let currentValue = e.target.value;
                                    if (!currentValue.startsWith(prefix)) {
                                      const numbersTyped = currentValue.replace(/[^+0-9]/g, '').replace(/^\+359/, '');
                                      currentValue = prefix + numbersTyped;
                                    }
                                    const numbersAfterPrefix = currentValue.substring(prefix.length).replace(/[^0-9]/g, '');
                                    const finalNumericPart = numbersAfterPrefix.substring(0, 9);
                                    field.onChange(prefix + finalNumericPart);
                                  }}
                                />
                              </FormControl>
                              <FormDescription className="text-[10px]">Формат: +359xxxxxxxxx</FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-semibold text-muted-foreground">Официален имейл</FormLabel>
                              <FormControl>
                                <Input type="email" placeholder="contact@salon.com" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Price Range & Working Method */}
                    <div className="border-t border-border/40 pt-5 space-y-4">
                      <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <Tag className="h-4 w-4 text-primary" />
                        Цени и начин на обслужване
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="priceRange"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-semibold text-muted-foreground">Ценови клас *</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                    <SelectValue placeholder="Изберете ценови диапазон" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                  <SelectItem value="cheap" className="rounded-lg text-xs sm:text-sm">Бюджетно (€) - Достъпни цени</SelectItem>
                                  <SelectItem value="moderate" className="rounded-lg text-xs sm:text-sm">Умерено (€€) - Балансирано цена/качество</SelectItem>
                                  <SelectItem value="expensive" className="rounded-lg text-xs sm:text-sm">Премиум (€€€) - Луксозно изживяване</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="workingMethod"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-semibold text-muted-foreground">Начин на приемане *</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                    <SelectValue placeholder="Изберете начин на работа" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                  <SelectItem value="appointment" className="rounded-lg text-xs sm:text-sm">Само със записване на час</SelectItem>
                                  <SelectItem value="walk_in" className="rounded-lg text-xs sm:text-sm">Свободно посещение (без час)</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* STEP 2: Description & AI Generator */}
                {currentStep === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6"
                  >
                    {/* Section Header */}
                    <div className="border-b border-border/40 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                          <Wand2 className="h-5 w-5 text-primary" />
                          Описание на бизнеса & AI Асистент
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Напишете подробно описание или използвайте нашия AI за автоматично генериране.
                        </p>
                      </div>
                    </div>

                    {/* AI Generator Helper Box */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-purple-500/10 via-primary/5 to-transparent border border-primary/30 shadow-md space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="p-2 rounded-xl bg-primary/20 text-primary">
                            <Sparkles className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-foreground">AI Генератор на Описание</h3>
                            <p className="text-[11px] text-muted-foreground">Създайте професионален текст за секунди</p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsAiPanelOpen(!isAiPanelOpen)}
                          className="text-xs text-primary font-bold hover:bg-primary/10 rounded-xl"
                        >
                          {isAiPanelOpen ? 'Скрий настройки' : 'Опции за AI'}
                        </Button>
                      </div>

                      <AnimatePresence>
                        {isAiPanelOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-3.5 pt-2 border-t border-border/40"
                          >
                            <FormField
                              control={form.control}
                              name="atmosphereForAi"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs font-semibold text-muted-foreground">Атмосфера на салона</FormLabel>
                                  <FormControl>
                                    <Input placeholder="напр. Модерна, уютна, луксозна, релаксираща музика" {...field} className="rounded-xl h-10 text-xs bg-background/80" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="targetCustomerForAi"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs font-semibold text-muted-foreground">Целеви клиенти</FormLabel>
                                  <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="rounded-xl h-10 text-xs bg-background/80">
                                        <SelectValue placeholder="Изберете аудитория (по избор)" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                      {targetCustomerOptions.map(option => (
                                        <SelectItem key={option.value} value={option.value} className="rounded-lg text-xs">{option.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="uniqueSellingPointsForAi"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs font-semibold text-muted-foreground">Предимства & акценти</FormLabel>
                                  <FormControl>
                                    <Input placeholder="напр. Висок клас италиански бои, безплатен паркинг, напитка" {...field} className="rounded-xl h-10 text-xs bg-background/80" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <Button 
                        type="button" 
                        variant="default"
                        onClick={handleGenerateDescription} 
                        disabled={isAiGenerating} 
                        className="w-full rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md text-xs sm:text-sm py-2.5"
                      >
                        {isAiGenerating ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Генериране на описание...
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-2 h-4 w-4 animate-pulse text-pink-300" /> Генерирай Описание с Glaura AI
                          </>
                        )}
                      </Button>
                    </div>

                    {/* Main Description Textarea */}
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <div className="flex items-center justify-between">
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              Основно описание на салона *
                            </FormLabel>
                            <span className="text-[10px] text-muted-foreground">
                              {field.value?.length || 0} / 1500 символа
                            </span>
                          </div>
                          <FormControl>
                            <Textarea 
                              placeholder="Представете Вашия салон, услугите, атмосферата и екипа..." 
                              {...field} 
                              rows={6} 
                              className="rounded-2xl text-xs sm:text-sm p-4 bg-muted/30 border-border/70 focus:border-primary resize-y min-h-[140px] leading-relaxed" 
                            />
                          </FormControl>
                          <FormDescription className="text-[11px]">
                            Този текст ще се показва на началната страница и в профила на салона за всички клиенти.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </motion.div>
                )}

              </CardContent>

              {/* Sticky / Responsive Bottom Actions Bar */}
              <CardFooter className="sticky bottom-0 z-20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 sm:p-6 md:p-8 border-t border-border/60 bg-card/95 backdrop-blur-xl shadow-2xl gap-3">
                {currentStep === 1 && (
                  <Button 
                    type="button" 
                    onClick={nextStep} 
                    className="w-full sm:w-auto text-sm py-3.5 sm:py-5 px-8 rounded-2xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all hover:scale-[1.02] active:scale-95 ml-auto flex items-center justify-center gap-2"
                  >
                    <span>Продължи към Стъпка 2</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}

                {currentStep === 2 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between w-full gap-3">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={prevStep} 
                      disabled={form.formState.isSubmitting || isAiGenerating} 
                      className="w-full sm:w-auto rounded-2xl font-bold text-xs sm:text-sm py-3 sm:py-5 px-6 border-border/70 order-2 sm:order-1"
                    >
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Назад към Стъпка 1
                    </Button>

                    <Button 
                      type="submit" 
                      disabled={form.formState.isSubmitting || isAiGenerating}
                      className="w-full sm:w-auto text-sm sm:text-base font-extrabold py-4 sm:py-6 px-8 sm:px-10 rounded-2xl shadow-xl shadow-primary/30 hover:shadow-primary/50 bg-gradient-to-r from-purple-600 via-primary to-indigo-600 hover:opacity-95 text-white transition-all hover:scale-[1.02] active:scale-95 order-1 sm:order-2 flex items-center justify-center gap-2"
                    >
                      {form.formState.isSubmitting ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>Изпращане на данните...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-5 w-5" />
                          <span>Изпрати за Одобрение</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardFooter>
            </form>
          </Form>
        </Card>
      </div>
    </div>
  );
}

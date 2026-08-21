'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useForm, type SubmitHandler, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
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
  Globe,
  MapPin, 
  Tag, 
  Clock, 
  Send, 
  CheckCircle2, 
  Store,
  Wand2,
  ShieldCheck,
  DollarSign,
  Plus,
  Trash2,
  Image as ImageIcon,
  Check,
  Scissors,
  Brush,
  Eye,
  Calendar,
  Sparkle,
  Star,
  Layers,
  HelpCircle
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { bulgarianRegionsAndCities, bulgarianCitiesWithNeighborhoods, SERVICE_CATEGORIES, mockServices } from '@/lib/mock-data';
import type { UserProfile, Service, WorkingHoursStructure } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AnimeGlowBackdrop } from '@/components/ui/AnimeGlowBackdrop';
import { formatPrice } from '@/lib/utils';

export const dynamic = "force-dynamic";

// Preset Luxury Hero Images for salon cover selection
const LUXURY_COVER_PRESETS = [
  {
    id: 'modern-luxury',
    title: 'Модерен Лукс',
    url: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80',
    category: 'Фризьорство & СПА'
  },
  {
    id: 'hair-studio',
    title: 'Естетично Студио',
    url: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80',
    category: 'Грим & Козметика'
  },
  {
    id: 'barber-lounge',
    title: 'Barber & Men',
    url: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1200&q=80',
    category: 'Бръснарство'
  },
  {
    id: 'nail-spa',
    title: 'Nail & Wellness',
    url: 'https://images.unsplash.com/photo-1633681926022-84c23e8cb2d6?auto=format&fit=crop&w=1200&q=80',
    category: 'Маникюр & Педикюр'
  },
  {
    id: 'spa-relaxation',
    title: 'Релакс & Масаж',
    url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1200&q=80',
    category: 'Масажи и СПА'
  },
];

const DAYS_OF_WEEK = [
  { key: 'monday', label: 'Понеделник' },
  { key: 'tuesday', label: 'Вторник' },
  { key: 'wednesday', label: 'Сряда' },
  { key: 'thursday', label: 'Четвъртък' },
  { key: 'friday', label: 'Петък' },
  { key: 'saturday', label: 'Събота' },
  { key: 'sunday', label: 'Неделя' },
];

const serviceItemSchema = z.object({
  id: z.string(),
  name: z.string().min(2, 'Името на услугата е задължително.'),
  category: z.string().min(1, 'Изберете категория.'),
  description: z.string().optional(),
  price: z.number().min(1, 'Цената трябва да е положително число.'),
  duration: z.number().min(5, 'Времетраенето трябва да е поне 5 минути.'),
});

const createBusinessSchema = z.object({
  name: z.string().min(3, 'Името на бизнеса трябва да е поне 3 символа.'),
  primaryCategory: z.string().min(1, 'Моля, изберете основна категория.'),
  description: z.string().min(5, 'Описанието трябва да е поне 5 символа.').max(2000, 'Описанието не може да надвишава 2000 символа.'),
  region: z.string().min(1, 'Моля, изберете област.'),
  city: z.string().min(1, 'Моля, изберете град.'),
  neighborhood: z.string().optional(),
  street: z.string().min(2, 'Улицата е задължително поле.'),
  streetNumber: z.string().min(1, 'Номерът е задължително поле.'),
  phone: z.string().regex(/^\+359[0-9]{9}$/, 'Невалиден български номер. Трябва да е във формат +359xxxxxxxxx (9 цифри).').optional().or(z.literal('')),
  email: z.string().email('Невалиден имейл адрес.').optional().or(z.literal('')),
  website: z.string().url('Невалиден уеб адрес (вкл. https://)').optional().or(z.literal('')),
  priceRange: z.enum(['cheap', 'moderate', 'expensive'], { errorMap: () => ({ message: 'Моля, изберете ценови диапазон.' }) }),
  workingMethod: z.enum(['appointment', 'walk_in', 'both'], { errorMap: () => ({ message: 'Моля, изберете начин на работа.' }) }),
  heroImage: z.string().url('Моля, изберете или въведете валиден URL за снимка.'),
  atmosphereForAi: z.string().optional(),
  targetCustomerForAi: z.string().optional(),
  uniqueSellingPointsForAi: z.string().optional(),
  services: z.array(serviceItemSchema).optional(),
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
  const totalSteps = 4;
  
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [availableNeighborhoods, setAvailableNeighborhoods] = useState<string[]>([]);
  
  // Custom Service Add State
  const [customServiceName, setCustomServiceName] = useState('');
  const [customServiceCategory, setCustomServiceCategory] = useState<string>(SERVICE_CATEGORIES[0]);
  const [customServicePrice, setCustomServicePrice] = useState<number>(40);
  const [customServiceDuration, setCustomServiceDuration] = useState<number>(45);

  // Working Hours State
  const [workingHoursSchedule, setWorkingHoursSchedule] = useState<WorkingHoursStructure>({
    monday: { open: '09:00', close: '19:00', isOff: false },
    tuesday: { open: '09:00', close: '19:00', isOff: false },
    wednesday: { open: '09:00', close: '19:00', isOff: false },
    thursday: { open: '09:00', close: '19:00', isOff: false },
    friday: { open: '09:00', close: '19:00', isOff: false },
    saturday: { open: '10:00', close: '16:00', isOff: false },
    sunday: { open: '10:00', close: '16:00', isOff: true },
  });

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
      primaryCategory: SERVICE_CATEGORIES[0],
      description: '',
      region: '',
      city: '',
      neighborhood: '',
      street: '',
      streetNumber: '',
      phone: '+359',
      email: '',
      website: '',
      priceRange: 'moderate',
      workingMethod: 'appointment',
      heroImage: LUXURY_COVER_PRESETS[0].url,
      atmosphereForAi: '', 
      targetCustomerForAi: '',
      uniqueSellingPointsForAi: '',
      services: [
        { id: 'init-1', name: 'Консултация и първичен преглед', category: SERVICE_CATEGORIES[0], price: 20, duration: 20 },
        { id: 'init-2', name: 'Основна персонална процедура', category: SERVICE_CATEGORIES[0], price: 50, duration: 60 },
      ],
    },
    mode: "onChange",
  });

  const { fields: serviceFields, append: appendService, remove: removeService } = useFieldArray({
    control: form.control,
    name: "services",
  });

  const watchedValues = form.watch();
  const watchedRegion = form.watch('region');
  const watchedCity = form.watch('city');
  const watchedHeroImage = form.watch('heroImage');
  const watchedPriceRange = form.watch('priceRange');
  const watchedWorkingMethod = form.watch('workingMethod');
  const watchedPrimaryCategory = form.watch('primaryCategory');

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
        if (profile?.email && !form.getValues('email')) {
          form.setValue('email', profile.email);
        }
        if (profile?.phoneNumber && form.getValues('phone') === '+359') {
          form.setValue('phone', profile.phoneNumber);
        }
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
  }, [router, toast, form]);

  // Apply Schedule Presets
  const applySchedulePreset = (preset: 'standard' | 'everyday' | 'weekdaysOnly') => {
    if (preset === 'standard') {
      setWorkingHoursSchedule({
        monday: { open: '09:00', close: '19:00', isOff: false },
        tuesday: { open: '09:00', close: '19:00', isOff: false },
        wednesday: { open: '09:00', close: '19:00', isOff: false },
        thursday: { open: '09:00', close: '19:00', isOff: false },
        friday: { open: '09:00', close: '19:00', isOff: false },
        saturday: { open: '10:00', close: '16:00', isOff: false },
        sunday: { open: '10:00', close: '16:00', isOff: true },
      });
    } else if (preset === 'everyday') {
      setWorkingHoursSchedule({
        monday: { open: '09:00', close: '20:00', isOff: false },
        tuesday: { open: '09:00', close: '20:00', isOff: false },
        wednesday: { open: '09:00', close: '20:00', isOff: false },
        thursday: { open: '09:00', close: '20:00', isOff: false },
        friday: { open: '09:00', close: '20:00', isOff: false },
        saturday: { open: '09:00', close: '20:00', isOff: false },
        sunday: { open: '09:00', close: '20:00', isOff: false },
      });
    } else {
      setWorkingHoursSchedule({
        monday: { open: '09:00', close: '18:00', isOff: false },
        tuesday: { open: '09:00', close: '18:00', isOff: false },
        wednesday: { open: '09:00', close: '18:00', isOff: false },
        thursday: { open: '09:00', close: '18:00', isOff: false },
        friday: { open: '09:00', close: '18:00', isOff: false },
        saturday: { open: '10:00', close: '16:00', isOff: true },
        sunday: { open: '10:00', close: '16:00', isOff: true },
      });
    }
    toast({ title: "Графикът е приложен", description: "Работното време беше обновено успешно." });
  };

  const handleAddCustomService = () => {
    if (!customServiceName.trim()) {
      toast({ title: "Липсва име на услугата", description: "Моля, въведете наименование на процедурата.", variant: "destructive" });
      return;
    }
    appendService({
      id: `custom-${Date.now()}`,
      name: customServiceName.trim(),
      category: customServiceCategory,
      price: Number(customServicePrice) || 30,
      duration: Number(customServiceDuration) || 45,
    });
    setCustomServiceName('');
    toast({ title: "Услугата е добавена", description: `„${customServiceName}“ е добавена към ценоразписа.` });
  };

  const handleAddSuggestedService = (service: Service) => {
    appendService({
      id: `preset-${Date.now()}-${service.id}`,
      name: service.name,
      category: service.category,
      price: service.price,
      duration: service.duration,
    });
    toast({ title: "Услугата е добавена", description: `„${service.name}“ е добавена към Вашия салон.` });
  };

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
    const category = form.getValues('primaryCategory');

    if (!salonName) {
      toast({
        title: "Въведете име на салона",
        description: "Моля, попълнете името на салона преди AI генерация.",
        variant: "destructive",
      });
      return;
    }

    setIsAiGenerating(true);
    try {
      const generated = await generateSalonDescription({
        salonName,
        atmosphere: atmosphere || `Модерна, уютна и луксозна атмосфера за първокласно изживяване в категория ${category}`,
        targetCustomer: targetCustomer || 'клиенти търсещи качество, персонален подход и безупречен резултат',
        uniqueSellingPoints: uniqueSellingPoints || 'Опитен екип от сертифицирани професионалисти, висок клас сертифицирана козметика и безупречна хигиена',
        city: city || 'България'
      });

      if (generated && generated.salonDescription) {
        form.setValue('description', generated.salonDescription, { shouldValidate: true, shouldDirty: true });
        toast({
          title: "✨ Описанието е готово!",
          description: "Glaura AI генерира успешно завладяващо представяне за Вашия салон.",
        });
      }
    } catch (error: any) {
      console.error("Error generating salon description:", error);
      const fallbackDesc = `Добре дошли в ${salonName} – Вашият водещ салон за ${category.toLowerCase()} в ${city || 'града'}. Предлагаме висококачествени услуги, изпълнени с внимание към всеки детайл и персонализирана грижа за Вашия комфорт. Доверете се на нашия опитен екип и се насладете на релаксираща атмосфера и безупречен стил. Запазете Вашия час бързо и удобно онлайн през Glaura!`;
      form.setValue('description', fallbackDesc, { shouldValidate: true, shouldDirty: true });
      toast({
        title: "✨ Описанието е генерирано!",
        description: "Създадохме персонализиран луксозен шаблон за Вашия салон.",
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
      website: data.website || '',
      priceRange: data.priceRange,
      workingMethod: data.workingMethod,
      workingHours: workingHoursSchedule,
      services: data.services || [],
      heroImage: data.heroImage || LUXURY_COVER_PRESETS[0].url,
      photos: [data.heroImage || LUXURY_COVER_PRESETS[0].url],
      atmosphereForAi: data.atmosphereForAi || '',
      targetCustomerForAi: data.targetCustomerForAi || '',
      uniqueSellingPointsForAi: data.uniqueSellingPointsForAi || '',
      ownerId: currentUser.uid,
      rating: 5.0, 
      reviewCount: 0,
      reviews: [], 
      availability: {}, 
      createdAt: serverTimestamp(),
      status: 'pending_approval' as const,
      location: locationData || null,
      isBusinessPlus: userProfile.role === 'business+' || userProfile.businessplus === true,
      badges: ['newly_listed'],
    };

    try {
      await addDoc(collection(firestore, 'salons'), salonDataToSave);
      toast({
        title: '🎉 Салонът е създаден и изпратен!',
        description: `„${data.name}“ беше записан успешно и очаква одобрение от администратор.`,
      });
      
      await sendEmailNotifications(data.name, userProfile.name || 'Бизнес партньор', userProfile.email || '');
      router.push('/business/manage');

    } catch (error: any) {
      console.error('Error creating business:', error);
      toast({
        title: 'Грешка при създаване на салон',
        description: error.message || 'Възникна неочаквана грешка при запазване.',
        variant: 'destructive',
      });
    }
  };

  const validateCurrentStep = async (): Promise<boolean> => {
    if (currentStep === 1) {
      return await form.trigger(["name", "primaryCategory", "region", "city", "street", "streetNumber"]);
    } else if (currentStep === 2) {
      return await form.trigger(["priceRange", "workingMethod", "phone", "email"]);
    } else if (currentStep === 3) {
      return await form.trigger(["services"]);
    } else {
      return await form.trigger(["description", "heroImage"]);
    }
  };

  const nextStep = async () => {
    const isValid = await validateCurrentStep();
    if (isValid) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      toast({
        title: "Моля, попълнете задължителните полета",
        description: "Проверете маркираните полета на текущата стъпка.",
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
        <p className="text-sm font-medium text-muted-foreground">Зареждане на бизнес портал...</p>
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
        <p className="text-sm text-muted-foreground">Трябва да имате регистриран бизнес профил в Glaura, за да регистрирате салон.</p>
        <Button asChild className="rounded-xl">
          <Link href="/business/manage">Към Бизнес Панел</Link>
        </Button>
      </div>
    );
  }

  const stepsList = [
    { num: 1, title: 'Основна информация', subtitle: 'Име, Категория & Адрес', icon: Store },
    { num: 2, title: 'График & Цени', subtitle: 'Работно време & Контакти', icon: Clock },
    { num: 3, title: 'Ценоразпис & Услуги', subtitle: 'Процедури & Цени', icon: Scissors },
    { num: 4, title: 'Снимки & Описание', subtitle: 'Корица, AI & Live Преглед', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen py-6 sm:py-10 px-3 sm:px-6 lg:px-8 relative overflow-hidden">
      <AnimeGlowBackdrop />

      <div className="container mx-auto max-w-4xl space-y-6 relative">
        {/* Top Header Card with Back Link */}
        <header className="bg-card/85 backdrop-blur-xl p-5 sm:p-7 rounded-3xl border border-border/70 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl px-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
                <Link href="/business/manage">
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Бизнес Панел
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <Badge variant="outline" className="text-[11px] font-bold text-primary bg-primary/10 border-primary/30">
                Нова регистрация
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-foreground">
              Създаване на <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">Нов Салон</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Следвайте стъпките, за да конфигурирате Вашия салон и да започнете да приемате резервации в Glaura.
            </p>
          </div>

          <div className="flex items-center gap-2 self-stretch sm:self-auto bg-muted/40 p-2 rounded-2xl border border-border/50">
            <Badge className="bg-primary text-primary-foreground font-black text-xs px-3 py-1 rounded-xl">
              Стъпка {currentStep} от {totalSteps}
            </Badge>
            <span className="text-xs font-bold text-muted-foreground px-2">
              {Math.round((currentStep / totalSteps) * 100)}% завършено
            </span>
          </div>
        </header>

        {/* Interactive 4-Step Stepper Navigation Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
          {stepsList.map((step) => {
            const StepIcon = step.icon;
            const isActive = currentStep === step.num;
            const isCompleted = currentStep > step.num;

            return (
              <button
                key={step.num}
                type="button"
                onClick={async () => {
                  if (step.num < currentStep) {
                    setCurrentStep(step.num);
                  } else if (step.num === currentStep + 1) {
                    const isValid = await validateCurrentStep();
                    if (isValid) setCurrentStep(step.num);
                  }
                }}
                className={`flex items-center gap-3 p-3 sm:p-3.5 rounded-2xl border text-left transition-all relative overflow-hidden ${
                  isActive
                    ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/25 ring-2 ring-primary/40'
                    : isCompleted
                      ? 'bg-card/90 text-foreground border-emerald-500/30 hover:bg-card'
                      : 'bg-card/50 text-muted-foreground border-border/60 hover:bg-card/80 opacity-80'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 transition-all ${
                  isActive
                    ? 'bg-white text-primary shadow-md'
                    : isCompleted
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-muted text-muted-foreground'
                }`}>
                  {isCompleted ? <Check className="w-4 h-4 text-emerald-600" /> : <StepIcon className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate leading-tight">{step.title}</div>
                  <div className={`text-[10px] truncate ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                    {step.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Form Container Card */}
        <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-2xl overflow-hidden relative">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
              <CardContent className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
                
                {/* ============================================================ */}
                {/* STEP 1: Main Info, Category & Address                        */}
                {/* ============================================================ */}
                {currentStep === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-6"
                  >
                    <div className="border-b border-border/40 pb-3">
                      <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                        <Store className="h-5 w-5 text-primary" />
                        Стъпка 1: Основна информация & Локация
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Въведете официалното наименование, основната дейност и точния адрес на салона.</p>
                    </div>

                    {/* Salon Name & Category */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <FormField
                          control={form.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Име на салона / студиото *</FormLabel>
                              <FormControl>
                                <Input placeholder="напр. Glamour Beauty Lounge & Spa" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <FormField
                          control={form.control}
                          name="primaryCategory"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Основна дейност *</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl>
                                  <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                    <SelectValue placeholder="Изберете категория" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                  {SERVICE_CATEGORIES.map(cat => (
                                    <SelectItem key={cat} value={cat} className="rounded-lg text-xs sm:text-sm">{cat}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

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

                    {/* Neighborhood, Street and Number */}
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
                              <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Номер / Вход *</FormLabel>
                              <FormControl>
                                <Input placeholder="напр. 45, вх. Б" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ============================================================ */}
                {/* STEP 2: Working Hours, Prices & Contacts                     */}
                {/* ============================================================ */}
                {currentStep === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-6"
                  >
                    <div className="border-b border-border/40 pb-3">
                      <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                        <Clock className="h-5 w-5 text-primary" />
                        Стъпка 2: Работен режим, Цени & График
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">Определете работното време и ценовата политика на Вашия салон.</p>
                    </div>

                    {/* Price Range Selection Cards */}
                    <div className="space-y-2">
                      <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <DollarSign className="h-3.5 w-3.5 text-primary" /> Ценови клас на салона *
                      </FormLabel>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { id: 'cheap', title: 'Бюджетен ($)', desc: 'Достъпни цени и икономични услуги' },
                          { id: 'moderate', title: 'Умерен ($$)', desc: 'Баланс между първокласно качество и цена' },
                          { id: 'expensive', title: 'Премиум ($$$)', desc: 'Луксозно обслужване и ексклузивни брандове' },
                        ].map((tier) => (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => form.setValue('priceRange', tier.id as any, { shouldValidate: true })}
                            className={`p-4 rounded-2xl border text-left transition-all ${
                              watchedPriceRange === tier.id
                                ? 'bg-primary/10 border-primary ring-2 ring-primary/30 shadow-md text-foreground'
                                : 'bg-card/60 border-border/60 hover:bg-card text-muted-foreground'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs sm:text-sm text-foreground">{tier.title}</span>
                              {watchedPriceRange === tier.id && <CheckCircle2 className="h-4 w-4 text-primary" />}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{tier.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Working Method */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="workingMethod"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Начин на приемане на клиенти *</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                  <SelectValue placeholder="Изберете начин" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                <SelectItem value="appointment" className="rounded-lg text-xs sm:text-sm">Само със записване на час</SelectItem>
                                <SelectItem value="walk_in" className="rounded-lg text-xs sm:text-sm">Свободно посещение (без час)</SelectItem>
                                <SelectItem value="both" className="rounded-lg text-xs sm:text-sm">И двата начина (час + свободен вход)</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-primary" /> Телефон за връзка
                            </FormLabel>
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
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5 text-primary" /> Официален имейл
                            </FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="contact@salon.com" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="website"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <Globe className="h-3.5 w-3.5 text-primary" /> Уебсайт или Instagram (по избор)
                            </FormLabel>
                            <FormControl>
                              <Input placeholder="https://instagram.com/mysalon" {...field} className="rounded-xl h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Working Hours Weekly Schedule */}
                    <div className="border-t border-border/40 pt-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                            <Calendar className="h-4 w-4 text-primary" /> Седмичен работен график
                          </h3>
                          <p className="text-[11px] text-muted-foreground">Клиентите ще виждат часове само в тези интервали.</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button type="button" variant="outline" size="sm" onClick={() => applySchedulePreset('standard')} className="rounded-xl text-[11px] h-8 px-2.5">
                            Стандартен
                          </Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => applySchedulePreset('everyday')} className="rounded-xl text-[11px] h-8 px-2.5">
                            Всеки ден
                          </Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => applySchedulePreset('weekdaysOnly')} className="rounded-xl text-[11px] h-8 px-2.5">
                            Пон-Пет
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {DAYS_OF_WEEK.map((day) => {
                          const currentDaySchedule = workingHoursSchedule[day.key] || { open: '09:00', close: '18:00', isOff: false };

                          return (
                            <div key={day.key} className="flex items-center justify-between p-2.5 rounded-xl bg-muted/30 border border-border/50 text-xs">
                              <span className="font-bold text-foreground w-24">{day.label}</span>

                              {currentDaySchedule.isOff ? (
                                <Badge variant="secondary" className="bg-destructive/10 text-destructive border border-destructive/20 text-[10px]">
                                  Почивен ден
                                </Badge>
                              ) : (
                                <span className="font-semibold text-foreground/80">
                                  {currentDaySchedule.open} – {currentDaySchedule.close}
                                </span>
                              )}

                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setWorkingHoursSchedule(prev => ({
                                    ...prev,
                                    [day.key]: {
                                      ...prev[day.key],
                                      isOff: !prev[day.key]?.isOff,
                                      open: prev[day.key]?.open || '09:00',
                                      close: prev[day.key]?.close || '18:00',
                                    }
                                  }));
                                }}
                                className="text-[10px] h-7 px-2 rounded-lg text-muted-foreground hover:text-foreground"
                              >
                                {currentDaySchedule.isOff ? 'Отвори' : 'Почивен'}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ============================================================ */}
                {/* STEP 3: Services & Initial Price List                        */}
                {/* ============================================================ */}
                {currentStep === 3 && (
                  <motion.div
                    key="step3"
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-6"
                  >
                    <div className="border-b border-border/40 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                          <Scissors className="h-5 w-5 text-primary" />
                          Стъпка 3: Ценоразпис & Услуги
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Добавете началните услуги, които клиентите ще могат да резервират във Вашия салон.
                        </p>
                      </div>

                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 font-bold self-start sm:self-center">
                        {serviceFields.length} {serviceFields.length === 1 ? 'услуга' : 'услуги'}
                      </Badge>
                    </div>

                    {/* Quick Add Custom Service Box */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-primary/10 via-card to-transparent border border-primary/30 shadow-sm space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                        <Plus className="h-4 w-4 text-primary" /> Добави нова процедура
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-semibold text-muted-foreground">Име на услугата</label>
                          <Input
                            placeholder="напр. Балеаж и терапия с кератин"
                            value={customServiceName}
                            onChange={(e) => setCustomServiceName(e.target.value)}
                            className="rounded-xl h-10 text-xs bg-background"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-muted-foreground">Цена (лв.)</label>
                          <Input
                            type="number"
                            min="1"
                            value={customServicePrice}
                            onChange={(e) => setCustomServicePrice(Number(e.target.value))}
                            className="rounded-xl h-10 text-xs bg-background"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-muted-foreground">Време (мин.)</label>
                          <Input
                            type="number"
                            min="5"
                            step="5"
                            value={customServiceDuration}
                            onChange={(e) => setCustomServiceDuration(Number(e.target.value))}
                            className="rounded-xl h-10 text-xs bg-background"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                        <div className="flex-1 max-w-xs">
                          <Select value={customServiceCategory} onValueChange={setCustomServiceCategory}>
                            <SelectTrigger className="rounded-xl h-9 text-xs bg-background">
                              <SelectValue placeholder="Категория" />
                            </SelectTrigger>
                            <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                              {SERVICE_CATEGORIES.map(cat => (
                                <SelectItem key={cat} value={cat} className="rounded-lg text-xs">{cat}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <Button
                          type="button"
                          onClick={handleAddCustomService}
                          className="rounded-xl font-bold text-xs h-9 px-4 bg-primary text-primary-foreground shadow-sm"
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" /> Добави към списъка
                        </Button>
                      </div>
                    </div>

                    {/* Active Services List */}
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Текущ ценоразпис на салона ({serviceFields.length})
                      </h4>

                      {serviceFields.length === 0 ? (
                        <div className="p-8 text-center rounded-2xl border border-dashed border-border/70 text-muted-foreground space-y-2">
                          <Scissors className="h-8 w-8 mx-auto opacity-40 text-primary" />
                          <p className="text-xs font-semibold">Все още нямате добавени услуги.</p>
                          <p className="text-[11px]">Използвайте формуляра горе или готовите предложения по-долу.</p>
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {serviceFields.map((field, index) => (
                            <div key={field.id} className="flex items-center justify-between p-3.5 rounded-2xl bg-card border border-border/60 shadow-sm hover:border-primary/40 transition-all">
                              <div className="space-y-0.5 min-w-0 pr-3">
                                <div className="font-bold text-xs sm:text-sm text-foreground truncate">{field.name}</div>
                                <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                                  <Badge variant="outline" className="text-[10px] py-0 px-2 rounded-full border-border/50">{field.category}</Badge>
                                  <span>• {field.duration} мин.</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="font-black text-sm text-primary">{formatPrice(field.price)}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeService(index)}
                                  className="h-8 w-8 p-0 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Recommended / Preset Suggestions */}
                    <div className="border-t border-border/40 pt-4 space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-primary" /> Бързо добавяне на популярни процедури
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {mockServices.slice(0, 8).map((srv) => (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => handleAddSuggestedService(srv)}
                            className="text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-border/60 bg-muted/30 hover:bg-primary/10 hover:border-primary/30 text-foreground transition-all flex items-center gap-1.5"
                          >
                            <Plus className="h-3 w-3 text-primary" />
                            <span>{srv.name}</span>
                            <span className="text-muted-foreground">({formatPrice(srv.price)})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ============================================================ */}
                {/* STEP 4: Cover Image, AI Generator & Live Preview Card        */}
                {/* ============================================================ */}
                {currentStep === 4 && (
                  <motion.div
                    key="step4"
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-6"
                  >
                    <div className="border-b border-border/40 pb-3">
                      <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-primary" />
                        Стъпка 4: Снимки, AI Описание & Преглед на живо
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Изберете визия за профила и създайте завладяващо представяне с помощта на Glaura AI.
                      </p>
                    </div>

                    {/* Cover Selection Gallery */}
                    <div className="space-y-3">
                      <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <ImageIcon className="h-3.5 w-3.5 text-primary" /> Изберете корица (Hero Image) *
                      </FormLabel>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {LUXURY_COVER_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => form.setValue('heroImage', preset.url, { shouldValidate: true })}
                            className={`group relative rounded-2xl overflow-hidden aspect-[4/3] border-2 transition-all text-left ${
                              watchedHeroImage === preset.url
                                ? 'border-primary ring-2 ring-primary/40 scale-[1.02] shadow-lg'
                                : 'border-border/60 hover:border-primary/50 opacity-80 hover:opacity-100'
                            }`}
                          >
                            <Image src={preset.url} alt={preset.title} fill className="object-cover" />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-2 flex flex-col justify-end">
                              <span className="text-[10px] font-bold text-white leading-tight">{preset.title}</span>
                              <span className="text-[8px] text-white/70 truncate">{preset.category}</span>
                            </div>
                            {watchedHeroImage === preset.url && (
                              <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md">
                                <Check className="w-3 h-3" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>

                      {/* Custom Image URL Input */}
                      <div className="pt-1">
                        <FormField
                          control={form.control}
                          name="heroImage"
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input placeholder="Или поставете персонализиран URL адрес на снимка..." {...field} className="rounded-xl h-10 text-xs bg-muted/30" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* AI Generator Helper Box */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-purple-500/10 via-primary/5 to-transparent border border-primary/30 shadow-md space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="p-2 rounded-xl bg-primary/20 text-primary">
                            <Wand2 className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="text-xs sm:text-sm font-bold text-foreground">Glaura AI Генератор на Описание</h3>
                            <p className="text-[11px] text-muted-foreground">Създайте премиум текст с един клик</p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsAiPanelOpen(!isAiPanelOpen)}
                          className="text-xs text-primary font-bold hover:bg-primary/10 rounded-xl h-8 px-3"
                        >
                          {isAiPanelOpen ? 'Скрий детайли' : 'Персонализирай за AI'}
                        </Button>
                      </div>

                      <AnimatePresence>
                        {isAiPanelOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-3 pt-2 border-t border-border/40"
                          >
                            <FormField
                              control={form.control}
                              name="atmosphereForAi"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs font-semibold text-muted-foreground">Атмосфера на салона</FormLabel>
                                  <FormControl>
                                    <Input placeholder="напр. Модерен лукс, релаксираща музика, първокласно кафе" {...field} className="rounded-xl h-9 text-xs bg-background/80" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="uniqueSellingPointsForAi"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs font-semibold text-muted-foreground">Уникални акценти & предимства</FormLabel>
                                  <FormControl>
                                    <Input placeholder="напр. Сертифицирани мастър стилисти, био продукти, безплатен паркинг" {...field} className="rounded-xl h-9 text-xs bg-background/80" />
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
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Генериране на луксозен текст...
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
                              Основно представяне на бизнеса *
                            </FormLabel>
                            <span className="text-[10px] text-muted-foreground">
                              {field.value?.length || 0} / 2000 символа
                            </span>
                          </div>
                          <FormControl>
                            <Textarea 
                              placeholder="Представете Вашия салон, екипа, услугите и преживяването, което очаква клиентите..." 
                              {...field} 
                              rows={5} 
                              className="rounded-2xl text-xs sm:text-sm p-4 bg-muted/30 border-border/70 focus:border-primary resize-y min-h-[130px] leading-relaxed" 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* ============================================================ */}
                    {/* LIVE INTERACTIVE SALON PREVIEW CARD                          */}
                    {/* ============================================================ */}
                    <div className="border-t border-border/40 pt-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                          <Eye className="h-4 w-4 text-primary" /> Преглед на живо (Live Preview)
                        </h4>
                        <span className="text-[10px] text-muted-foreground">Как ще изглежда салонът в каталога на Glaura</span>
                      </div>

                      <div className="rounded-3xl border border-border/70 bg-card overflow-hidden shadow-xl max-w-md mx-auto transform hover:scale-[1.01] transition-transform duration-300">
                        {/* Cover Image */}
                        <div className="relative h-48 w-full bg-muted">
                          {watchedHeroImage ? (
                            <Image 
                              src={watchedHeroImage} 
                              alt={watchedValues.name || 'Салон'} 
                              fill 
                              className="object-cover" 
                            />
                          ) : (
                            <div className="flex items-center justify-center h-full text-muted-foreground">
                              <ImageIcon className="h-10 w-10 opacity-40" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                          
                          <div className="absolute top-3 left-3 flex gap-1.5">
                            <Badge className="bg-primary text-primary-foreground font-black text-[10px] rounded-full">
                              НОВО
                            </Badge>
                            <Badge variant="secondary" className="bg-black/60 backdrop-blur-md text-white font-bold text-[10px] rounded-full border-0">
                              {watchedPrimaryCategory}
                            </Badge>
                          </div>

                          <div className="absolute bottom-3 left-3 right-3 text-white">
                            <h5 className="font-black text-lg leading-tight truncate">
                              {watchedValues.name || 'Име на Вашия Салон'}
                            </h5>
                            <p className="text-xs text-white/85 flex items-center gap-1 mt-0.5">
                              <MapPin className="h-3 w-3 text-primary shrink-0" />
                              <span className="truncate">
                                {watchedValues.city ? `${watchedValues.city}, ул. ${watchedValues.street || ''} ${watchedValues.streetNumber || ''}` : 'Град, Адрес'}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Card Content Footer */}
                        <div className="p-4 space-y-3 bg-card">
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {watchedValues.description || 'Тук ще се показва Вашето описание за салона...'}
                          </p>

                          <div className="flex items-center justify-between border-t border-border/40 pt-3 text-xs">
                            <div className="flex items-center gap-1 text-amber-500 font-bold">
                              <Star className="h-3.5 w-3.5 fill-amber-500" />
                              <span>5.0</span>
                              <span className="text-muted-foreground font-normal">(Нов салон)</span>
                            </div>

                            <span className="font-extrabold text-primary text-xs">
                              {watchedPriceRange === 'cheap' ? '€ • Бюджетно' : watchedPriceRange === 'expensive' ? '€€€ • Премиум' : '€€ • Умерено'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

              </CardContent>

              {/* Sticky / Responsive Bottom Action Bar */}
              <CardFooter className="sticky bottom-0 z-20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 sm:p-6 md:p-8 border-t border-border/60 bg-card/95 backdrop-blur-xl shadow-2xl gap-3">
                {currentStep > 1 ? (
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={prevStep} 
                    disabled={form.formState.isSubmitting || isAiGenerating} 
                    className="w-full sm:w-auto rounded-2xl font-bold text-xs sm:text-sm py-3 sm:py-5 px-6 border-border/70 order-2 sm:order-1"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Предишна стъпка
                  </Button>
                ) : (
                  <div className="hidden sm:block" />
                )}

                {currentStep < totalSteps ? (
                  <Button 
                    type="button" 
                    onClick={nextStep} 
                    className="w-full sm:w-auto text-xs sm:text-sm py-3.5 sm:py-5 px-8 rounded-2xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all hover:scale-[1.02] active:scale-95 ml-auto flex items-center justify-center gap-2 order-1 sm:order-2"
                  >
                    <span>Продължи към Стъпка {currentStep + 1}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button 
                    type="submit" 
                    disabled={form.formState.isSubmitting || isAiGenerating}
                    className="w-full sm:w-auto text-sm sm:text-base font-black py-4 sm:py-6 px-8 sm:px-10 rounded-2xl shadow-xl shadow-primary/30 hover:shadow-primary/50 bg-gradient-to-r from-purple-600 via-primary to-indigo-600 hover:opacity-95 text-white transition-all hover:scale-[1.02] active:scale-95 order-1 sm:order-2 flex items-center justify-center gap-2"
                  >
                    {form.formState.isSubmitting ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>Изпращане на данните...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-5 w-5" />
                        <span>🚀 Изпрати за Одобрение</span>
                      </>
                    )}
                  </Button>
                )}
              </CardFooter>
            </form>
          </Form>
        </Card>
      </div>
    </div>
  );
}

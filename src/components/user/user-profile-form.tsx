'use client';

import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { UserProfile } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from "@/hooks/use-toast";
import { UserCircle2, X, Sparkles, MapPin, Tag, Heart, MailCheck, Loader2, Phone, KeyRound, UserX, ShieldCheck, UserCheck } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { mockServices, allBulgarianCities } from '@/lib/mock-data';
import { useState, useEffect } from 'react';
import { auth, subscribeToNewsletter } from '@/lib/firebase';
import { getFirestore, doc, setDoc, updateDoc } from 'firebase/firestore';
import { updatePassword } from 'firebase/auth';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

const ANY_PRICE_FORM_VALUE = "any";

const profileSchema = z.object({
  name: z.string().min(2, 'Името трябва да е поне 2 символа.'),
  email: z.string().email('Невалиден имейл адрес.'),
  phoneNumber: z.string().regex(/^\+359[0-9]{9}$/, 'Невалиден български телефонен номер. Трябва да е във формат +359xxxxxxxxx (9 цифри след +359).').optional().or(z.literal('')),
  favoriteServices: z.array(z.string()).optional(),
  priceRange: z.enum(['cheap', 'moderate', 'expensive', ANY_PRICE_FORM_VALUE]).optional(),
  preferredLocations: z.array(z.string()).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

interface UserProfileFormProps {
  userProfile: UserProfile;
  newsletterSubscriptionStatus?: boolean | null;
  onNewsletterSubscriptionChange?: () => void;
}

export function UserProfileForm({ userProfile, newsletterSubscriptionStatus, onNewsletterSubscriptionChange }: UserProfileFormProps) {
  const { toast } = useToast();
  const [servicePopoverOpen, setServicePopoverOpen] = useState(false);
  const [locationPopoverOpen, setLocationPopoverOpen] = useState(false);
  const [isSubscribingToNewsletter, setIsSubscribingToNewsletter] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isPasswordPopoverOpen, setIsPasswordPopoverOpen] = useState(false);
  const [isRequestingDeactivation, setIsRequestingDeactivation] = useState(false);

  const firestore = getFirestore();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: userProfile.displayName || userProfile.name || '',
      email: userProfile.email || '',
      phoneNumber: userProfile.phoneNumber || '',
      favoriteServices: userProfile.preferences?.favoriteServices || [],
      priceRange: (userProfile.preferences?.priceRange === '' || userProfile.preferences?.priceRange === undefined) ? ANY_PRICE_FORM_VALUE : userProfile.preferences?.priceRange,
      preferredLocations: userProfile.preferences?.preferredLocations || [],
    },
  });

  useEffect(() => {
    if (userProfile) {
      form.reset({
        name: userProfile.displayName || userProfile.name || '',
        email: userProfile.email || '',
        phoneNumber: userProfile.phoneNumber || '',
        favoriteServices: userProfile.preferences?.favoriteServices || [],
        priceRange: (userProfile.preferences?.priceRange === '' || userProfile.preferences?.priceRange === undefined) ? ANY_PRICE_FORM_VALUE : userProfile.preferences?.priceRange,
        preferredLocations: userProfile.preferences?.preferredLocations || [],
      });
    }
  }, [userProfile, form]);

  const onSubmit: SubmitHandler<ProfileFormValues> = async (data) => {
    if (!auth.currentUser) {
      toast({ title: "Грешка", description: "Трябва да сте влезли, за да актуализирате профила.", variant: "destructive" });
      return;
    }

    try {
      const userDocRef = doc(firestore, 'users', auth.currentUser.uid);
      const profileDataToSave: Partial<UserProfile> & { userId: string } = {
        userId: auth.currentUser.uid,
        name: data.name,
        displayName: data.name,
        email: data.email,
        phoneNumber: data.phoneNumber || '',
        preferences: {
          favoriteServices: data.favoriteServices || [],
          priceRange: data.priceRange === ANY_PRICE_FORM_VALUE ? '' : data.priceRange,
          preferredLocations: data.preferredLocations || [],
        },
        lastUpdatedAt: new Date().toISOString(),
      };

      if (userProfile.role) {
        profileDataToSave.role = userProfile.role;
      }
      if (userProfile.profilePhotoUrl) {
        profileDataToSave.profilePhotoUrl = userProfile.profilePhotoUrl;
      }

      await setDoc(userDocRef, profileDataToSave, { merge: true });

      toast({
        title: 'Профилът е актуализиран',
        description: 'Информацията за Вашия профил е успешно актуализирана.',
      });
    } catch (error: any) {
      console.error('Error updating profile:', error);
      toast({
        title: 'Грешка при актуализиране',
        description: error.message || 'Възникна грешка при запазването на промените.',
        variant: 'destructive',
      });
    }
  };

  const handleSubscribeToNewsletter = async () => {
    if (!userProfile.email) {
      toast({ title: 'Липсва имейл', description: 'Не може да се абонирате без имейл адрес.', variant: 'destructive' });
      return;
    }
    setIsSubscribingToNewsletter(true);
    const result = await subscribeToNewsletter(userProfile.email);
    if (result.success) {
      toast({
        title: 'Абонаментът е успешен!',
        description: result.message,
      });
      if (onNewsletterSubscriptionChange) {
        onNewsletterSubscriptionChange();
      }
    } else {
      toast({
        title: 'Грешка при абониране',
        description: result.message,
        variant: result.message.includes("вече е абониран") ? "default" : "destructive",
      });
    }
    setIsSubscribingToNewsletter(false);
  };
  
  const handlePasswordChange = async () => {
      setPasswordError('');
      if (newPassword.length < 6) {
          setPasswordError('Паролата трябва да е поне 6 символа.');
          return;
      }
      if (newPassword !== confirmPassword) {
          setPasswordError('Паролите не съвпадат.');
          return;
      }
      const user = auth.currentUser;
      if (!user) {
          toast({ title: 'Грешка', description: 'Потребителят не е удостоверен.', variant: 'destructive' });
          return;
      }

      setIsChangingPassword(true);
      try {
          await updatePassword(user, newPassword);
          toast({ title: 'Успех!', description: 'Паролата Ви е променена успешно.' });
          setNewPassword('');
          setConfirmPassword('');
          setIsPasswordPopoverOpen(false);
      } catch (error: any) {
          console.error("Error updating password:", error);
          let errorMessage = 'Възникна грешка при смяна на паролата.';
          if (error.code === 'auth/requires-recent-login') {
              errorMessage = 'Тази операция изисква скорошно влизане. Моля, излезте и влезте отново, преди да смените паролата.';
          }
          toast({ title: 'Грешка при смяна на парола', description: errorMessage, variant: 'destructive' });
      } finally {
          setIsChangingPassword(false);
      }
  };

  const handleDeactivationRequest = async () => {
    if (!auth.currentUser) {
        toast({ title: "Грешка", description: "Трябва да сте влезли, за да изпратите заявка.", variant: "destructive" });
        return;
    }
    setIsRequestingDeactivation(true);
    try {
        const userDocRef = doc(firestore, 'users', auth.currentUser.uid);
        await updateDoc(userDocRef, { deactivationRequested: true });
        toast({
            title: 'Заявката е изпратена',
            description: 'Вашата заявка за деактивиране на профил беше изпратена успешно. Администратор ще я прегледа.',
        });
    } catch (error) {
        console.error("Error requesting deactivation:", error);
        toast({ title: 'Грешка', description: 'Неуспешно изпращане на заявката.', variant: 'destructive' });
    } finally {
        setIsRequestingDeactivation(false);
    }
  };

  return (
    <Card className="shadow-2xl rounded-3xl max-w-3xl mx-auto border border-border/70 bg-card/85 backdrop-blur-xl overflow-hidden">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardHeader className="border-b border-border/40 p-4 sm:p-6 md:p-8 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
            <div className="flex items-center space-x-3 sm:space-x-4">
              <Avatar className="h-14 w-14 sm:h-16 sm:w-16 md:h-20 md:w-20 border-2 border-primary/40 ring-4 ring-primary/10 shadow-md shrink-0">
                <AvatarImage src={userProfile.profilePhotoUrl} alt={userProfile.name || 'User Avatar'} data-ai-hint="person avatar" />
                <AvatarFallback className="bg-primary/10 text-primary font-bold text-lg sm:text-xl md:text-2xl">
                  {userProfile.name ? userProfile.name.charAt(0).toUpperCase() : <UserCircle2 className="h-8 w-8 sm:h-10 sm:w-10"/>}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <CardTitle className="text-lg sm:text-xl md:text-2xl font-extrabold tracking-tight text-foreground truncate">
                  Редактиране на Профила
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5 line-clamp-2">
                  Управлявайте Вашите лични данни, настройки и предпочитания за търсене.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
            {/* Section: Personal Info */}
            <div className="space-y-4">
                <h3 className="text-sm sm:text-base font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <UserCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    Лична информация
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                    <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                        <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Вашите имена</FormLabel>
                        <FormControl>
                            <Input placeholder="Вашето пълно име" {...field} className="rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary"/>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                    <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Имейл адрес</FormLabel>
                        <FormControl>
                            <Input type="email" placeholder="vashiat.email@example.com" {...field} readOnly disabled className="rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/50 cursor-not-allowed border-border/70"/>
                        </FormControl>
                        <FormDescription className="text-[10px] sm:text-[11px]">Имейлът е свързан с Вашия акаунт.</FormDescription>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                    <FormField
                      control={form.control}
                      name="phoneNumber"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
                            <Phone className="mr-1.5 h-3.5 w-3.5" />Телефонен номер
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="tel"
                              placeholder="+359..."
                              className="rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/30 border-border/70 focus:border-primary"
                              {...field}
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
                          <FormDescription className="text-[10px] sm:text-[11px]">Формат: +359xxxxxxxxx (9 цифри)</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                </div>

                {/* Password & Security */}
                <div className="pt-2 flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <Popover open={isPasswordPopoverOpen} onOpenChange={setIsPasswordPopoverOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" type="button" className="w-full sm:w-auto rounded-xl border-border/70 hover:bg-muted/50 font-semibold text-xs py-2 px-4 shadow-sm">
                              <KeyRound className="mr-2 h-4 w-4 text-primary" />
                              Смяна на парола
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[calc(100vw-2.5rem)] sm:w-80 rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl shadow-2xl p-4 sm:p-5" align="start">
                            <div className="space-y-4">
                              <div className="space-y-1">
                                  <h4 className="font-bold text-sm leading-none flex items-center gap-2 text-foreground">
                                    <ShieldCheck className="h-4 w-4 text-primary" />
                                    Нова парола
                                  </h4>
                                  <p className="text-xs text-muted-foreground">
                                    Въведете нова сигурна парола за профила.
                                  </p>
                              </div>
                              <div className="space-y-2.5">
                                  <div className="space-y-1">
                                      <Label htmlFor="new-password" className="text-xs font-medium">Нова парола</Label>
                                      <Input
                                          id="new-password"
                                          type="password"
                                          value={newPassword}
                                          onChange={(e) => setNewPassword(e.target.value)}
                                          className="rounded-xl h-9 text-xs"
                                      />
                                  </div>
                                  <div className="space-y-1">
                                      <Label htmlFor="confirm-password" className="text-xs font-medium">Потвърди паролата</Label>
                                      <Input
                                          id="confirm-password"
                                          type="password"
                                          value={confirmPassword}
                                          onChange={(e) => setConfirmPassword(e.target.value)}
                                          className="rounded-xl h-9 text-xs"
                                      />
                                  </div>
                                  {passwordError && <p className="text-xs text-destructive font-medium">{passwordError}</p>}
                              </div>
                              <Button onClick={handlePasswordChange} disabled={isChangingPassword} className="w-full rounded-xl text-xs py-2 font-bold shadow-md">
                                  {isChangingPassword && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                  Запази новата парола
                              </Button>
                            </div>
                        </PopoverContent>
                    </Popover>

                    {/* Newsletter Subscription Status */}
                    {newsletterSubscriptionStatus ? (
                      <Badge variant="outline" className="rounded-xl px-3 py-1.5 text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 flex items-center gap-1.5">
                        <MailCheck className="h-3.5 w-3.5" />
                        Абониран за бюлетин
                      </Badge>
                    ) : (
                      <Button
                          type="button"
                          onClick={handleSubscribeToNewsletter}
                          variant="ghost"
                          size="sm"
                          className="rounded-xl text-xs font-semibold hover:bg-muted/50 text-muted-foreground"
                          disabled={isSubscribingToNewsletter || !userProfile.email}
                      >
                          {isSubscribingToNewsletter ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <MailCheck className="mr-2 h-3.5 w-3.5 text-primary" />}
                          Абонирай се за оферти
                      </Button>
                    )}
                </div>
            </div>

            {/* Section: Preferences */}
            <div className="border-t border-border/40 pt-6 space-y-6">
                <h3 className="text-sm sm:text-base font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    Предпочитания & Търсене
                </h3>
                
                <div className="space-y-5">
                  <FormField
                      control={form.control}
                      name="favoriteServices"
                      render={({ field }) => (
                          <FormItem className="flex flex-col">
                          <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
                            <Heart className="mr-1.5 h-3.5 w-3.5 text-primary" />Любими категории и услуги
                          </FormLabel>
                          <Popover open={servicePopoverOpen} onOpenChange={setServicePopoverOpen}>
                              <PopoverTrigger asChild>
                              <Button variant="outline" role="combobox" aria-expanded={servicePopoverOpen} className="w-full justify-between rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/30 border-border/70 font-normal">
                                  <span className="truncate">
                                    {field.value?.length ? `${field.value.length} избран${field.value.length === 1 ? 'а': 'и'} услуг${field.value.length === 1 ? 'а': 'и'}` : "Изберете предпочитани услуги..."}
                                  </span>
                                  <Sparkles className="ml-2 h-4 w-4 shrink-0 opacity-50 text-primary" />
                              </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-[calc(100vw-2.5rem)] sm:w-[--radix-popover-trigger-width] max-w-md p-0 rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl shadow-2xl" align="start">
                              <Command className="rounded-2xl">
                                  <CommandInput placeholder="Търсене на услуги..." className="text-xs sm:text-sm" />
                                  <CommandList>
                                  <CommandEmpty>Няма намерени услуги.</CommandEmpty>
                                  <CommandGroup>
                                      {mockServices.map((service) => {
                                      const isSelected = field.value?.includes(service.name);
                                      return (
                                          <CommandItem
                                          key={service.id}
                                          value={service.name}
                                          onSelect={() => {
                                              const currentServices = field.value || [];
                                              if (isSelected) {
                                              form.setValue('favoriteServices', currentServices.filter(s => s !== service.name), { shouldDirty: true, shouldValidate: true });
                                              } else {
                                              form.setValue('favoriteServices', [...currentServices, service.name], { shouldDirty: true, shouldValidate: true });
                                              }
                                          }}
                                          className="rounded-lg cursor-pointer text-xs sm:text-sm"
                                          >
                                          <Checkbox checked={isSelected} className="mr-2 rounded-md" />
                                          {service.name}
                                          </CommandItem>
                                      );
                                      })}
                                  </CommandGroup>
                                  </CommandList>
                              </Command>
                              </PopoverContent>
                          </Popover>
                          {field.value && field.value.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {field.value?.map(serviceName => (
                                <Badge key={serviceName} variant="secondary" className="flex items-center text-[11px] sm:text-xs py-0.5 px-2.5 rounded-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-all">
                                    {serviceName}
                                    <button
                                    type="button"
                                    aria-label={`Премахни ${serviceName}`}
                                    className="ml-1.5 rounded-full outline-none hover:text-destructive transition-colors"
                                    onClick={() => {
                                        form.setValue('favoriteServices', (field.value || []).filter(s => s !== serviceName), { shouldDirty: true, shouldValidate: true });
                                    }}
                                    >
                                    <X className="h-3 w-3" />
                                    </button>
                                </Badge>
                                ))}
                            </div>
                          )}
                          <FormMessage />
                          </FormItem>
                      )}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                        <FormField
                        control={form.control}
                        name="priceRange"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
                              <Tag className="mr-1.5 h-3.5 w-3.5" />Предпочитан ценови клас
                            </FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || ANY_PRICE_FORM_VALUE}>
                                <FormControl>
                                    <SelectTrigger className="rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/30 border-border/70">
                                    <SelectValue placeholder="Изберете ценови клас" />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl">
                                    <SelectItem value={ANY_PRICE_FORM_VALUE} className="rounded-lg text-xs sm:text-sm">Всички категории</SelectItem>
                                    <SelectItem value="cheap" className="rounded-lg text-xs sm:text-sm">Бюджетно (€)</SelectItem>
                                    <SelectItem value="moderate" className="rounded-lg text-xs sm:text-sm">Умерено (€€)</SelectItem>
                                    <SelectItem value="expensive" className="rounded-lg text-xs sm:text-sm">Премиум (€€€)</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                        />

                        <FormField
                        control={form.control}
                        name="preferredLocations"
                        render={({ field }) => (
                            <FormItem className="flex flex-col">
                            <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center">
                              <MapPin className="mr-1.5 h-3.5 w-3.5 text-primary" />Предпочитани градове
                            </FormLabel>
                            <Popover open={locationPopoverOpen} onOpenChange={setLocationPopoverOpen}>
                                <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" aria-expanded={locationPopoverOpen} className="w-full justify-between rounded-xl h-10 sm:h-11 text-xs sm:text-sm bg-muted/30 border-border/70 font-normal">
                                    <span className="truncate">
                                      {field.value?.length ? `${field.value.length} избран${field.value.length === 1 ? '' : 'и'} град${field.value.length === 1 ? '' : 'а'}` : "Изберете градове..."}
                                    </span>
                                    <MapPin className="ml-2 h-4 w-4 shrink-0 opacity-50 text-primary" />
                                </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[calc(100vw-2.5rem)] sm:w-[--radix-popover-trigger-width] max-w-md p-0 rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl shadow-2xl" align="start">
                                <Command className="rounded-2xl">
                                    <CommandInput placeholder="Търсене на градове..." className="text-xs sm:text-sm" />
                                    <CommandList>
                                    <CommandEmpty>Няма намерени градове.</CommandEmpty>
                                    <CommandGroup>
                                        {allBulgarianCities.map((city) => {
                                        const isSelected = field.value?.includes(city);
                                        return (
                                            <CommandItem
                                            key={city}
                                            value={city}
                                            onSelect={() => {
                                                const currentCities = field.value || [];
                                                if (isSelected) {
                                                form.setValue('preferredLocations', currentCities.filter(c => c !== city), { shouldDirty: true, shouldValidate: true });
                                                } else {
                                                form.setValue('preferredLocations', [...currentCities, city], { shouldDirty: true, shouldValidate: true });
                                                }
                                            }}
                                            className="rounded-lg cursor-pointer text-xs sm:text-sm"
                                            >
                                            <Checkbox checked={isSelected} className="mr-2 rounded-md" />
                                            {city}
                                            </CommandItem>
                                        );
                                        })}
                                    </CommandGroup>
                                    </CommandList>
                                </Command>
                                </PopoverContent>
                            </Popover>
                            {field.value && field.value.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                  {field.value?.map(cityName => (
                                  <Badge key={cityName} variant="secondary" className="flex items-center text-[11px] sm:text-xs py-0.5 px-2.5 rounded-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-all">
                                      {cityName}
                                      <button
                                      type="button"
                                      aria-label={`Премахни ${cityName}`}
                                      className="ml-1.5 rounded-full outline-none hover:text-destructive transition-colors"
                                      onClick={() => {
                                          form.setValue('preferredLocations', (field.value || []).filter(c => c !== cityName), { shouldDirty: true, shouldValidate: true });
                                      }}
                                      >
                                      <X className="h-3 w-3" />
                                      </button>
                                  </Badge>
                                  ))}
                              </div>
                            )}
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                      </div>
                </div>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-between border-t border-border/40 p-4 sm:p-6 md:p-8 bg-muted/20 gap-3 sm:gap-4">
            <Button type="submit" size="lg" className="w-full sm:w-auto text-xs sm:text-sm py-3 sm:py-5 px-6 sm:px-8 rounded-2xl font-bold shadow-md hover:shadow-lg transition-all order-1 sm:order-none" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Запазване...
                  </>
                ) : (
                  <>
                    <UserCheck className="mr-2 h-4 w-4" /> Запази промените
                  </>
                )}
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" type="button" className="w-full sm:w-auto text-[11px] sm:text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl font-semibold order-2 sm:order-none" disabled={userProfile.deactivationRequested}>
                  <UserX className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                  {userProfile.deactivationRequested ? 'Заявката за деактивиране е изпратена' : 'Заявка за деактивиране'}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg rounded-3xl border-border/70 bg-card/95 backdrop-blur-xl shadow-2xl p-5 sm:p-6 md:p-8">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-lg sm:text-xl font-extrabold text-foreground">Сигурни ли сте, че искате деактивиране?</AlertDialogTitle>
                  <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                    Това действие ще изпрати заявка до администратор за деактивиране на Вашия профил. След одобрение, всички лични данни и настройки ще бъдат премахнати.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="mt-6 gap-2 sm:gap-3 flex-col sm:flex-row">
                  <AlertDialogCancel className="rounded-xl w-full sm:w-auto">Отказ</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeactivationRequest} disabled={isRequestingDeactivation} className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 font-bold w-full sm:w-auto">
                    {isRequestingDeactivation && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Потвърди заявката
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}

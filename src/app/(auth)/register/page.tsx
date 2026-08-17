
'use client';

import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import RoleSelectionBubble from '@/components/RoleSelectionBubble';

import { UserPlus, Mail, KeyRound, Phone, Chrome, Eye, EyeOff } from 'lucide-react';
import { auth, firestore, subscribeToNewsletter } from '@/lib/firebase';
import { GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, setDoc, getDoc, Timestamp, addDoc, runTransaction, query, orderBy, limit, getDocs } from 'firebase/firestore';

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  name: z.string().min(2, 'Името трябва да е поне 2 символа.'),
  email: z.string().email('Невалиден имейл адрес.'),
  phoneNumber: z.string().regex(/^\+359[0-9]{9}$/, 'Невалиден български телефонен номер. Трябва да е във формат +359xxxxxxxxx (9 цифри след +359).'),
  password: z.string().min(6, 'Паролата трябва да е поне 6 символа.'),
  profileType: z.enum(['customer', 'business']),
  confirmPassword: z.string().min(6, 'Потвърждението на паролата трябва да е поне 6 символа.'),
  subscribeNewsletter: z.boolean().optional(),
}).refine(data => data.password === data.confirmPassword, {
  message: 'Паролите не съвпадат.',
  path: ['confirmPassword'],
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showRoleSelectionBubble, setShowRoleSelectionBubble] = useState(false);
  const [googleUserId, setGoogleUserId] = useState<string | null>(null);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '+359', 
      password: '',
      confirmPassword: '',
      profileType: 'customer',
      subscribeNewsletter: true,
    },
  });

  const onSubmit: SubmitHandler<RegisterFormValues> = async (data) => {
    if (!auth?.app || !firestore) return;
    setIsSubmitting(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;

      if (user) {
        let numericIdForUser = 1;
        try {
          // Query the latest numericId from users collection
          const usersRef = collection(firestore, 'users');
          const qLatest = query(usersRef, orderBy('numericId', 'desc'), limit(1));
          const latestSnapshot = await getDocs(qLatest);
          
          if (!latestSnapshot.empty) {
            const latestData = latestSnapshot.docs[0].data();
            numericIdForUser = (latestData.numericId || 0) + 1;
          }
        } catch (counterError) {
          console.error("Error fetching latest numericId:", counterError);
          numericIdForUser = Math.floor(Date.now() / 1000);
        }

        const userRef = doc(firestore, 'users', user.uid);
        await setDoc(userRef, {
          userId: user.uid,
          email: user.email,
          displayName: data.name,
          name: data.name, 
          numericId: numericIdForUser,
          phoneNumber: data.phoneNumber,
          createdAt: Timestamp.fromDate(new Date()),
          role: data.profileType === 'business' ? 'business' : 'customer',
        });

        await addDoc(collection(firestore, 'notifications'), {
          userId: user.uid,
          message: 'Добре дошли в Glaura! Радваме се да Ви видим.',
          link: '/account',
          read: false,
          createdAt: Timestamp.fromDate(new Date()),
          type: 'welcome_user',
        });

        if (data.subscribeNewsletter && user.email) {
          await subscribeToNewsletter(user.email);
        }

        localStorage.setItem('isUserLoggedIn', 'true');
        toast({ title: 'Регистрацията е успешна' });
        router.push('/');
      }
    } catch (error: any) {
      console.error("Error during registration:", error);
      toast({ title: 'Регистрацията неуспешна', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (!auth?.app || !firestore) return;
    setIsSubmitting(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      if (user) {
        const userRef = doc(firestore, 'users', user.uid);
        const docSnap = await getDoc(userRef);

        if (!docSnap.exists()) {
          // Get next numeric ID by querying the latest one
          let numericIdForUser = 1;
          try {
            const usersRef = collection(firestore, 'users');
            const qLatest = query(usersRef, orderBy('numericId', 'desc'), limit(1));
            const latestSnapshot = await getDocs(qLatest);
            
            if (!latestSnapshot.empty) {
              const latestData = latestSnapshot.docs[0].data();
              numericIdForUser = (latestData.numericId || 0) + 1;
            }
          } catch (counterError) {
            console.error("Error fetching latest numericId during Google sign-up:", counterError);
            numericIdForUser = Math.floor(Date.now() / 1000);
          }

          await setDoc(userRef, {
            userId: user.uid,
            email: user.email,
            displayName: user.displayName,
            name: user.displayName,
            numericId: numericIdForUser,
            phoneNumber: user.phoneNumber || '+359',
            createdAt: Timestamp.fromDate(new Date()),
            role: 'customer',
          });
          
          await addDoc(collection(firestore, 'notifications'), {
            userId: user.uid,
            message: 'Добре дошли в Glaura! Вашият профил е създаден чрез Google.',
            link: '/account',
            read: false,
            createdAt: Timestamp.fromDate(new Date()),
            type: 'welcome_user',
          });

          setGoogleUserId(user.uid);
          setShowRoleSelectionBubble(true);
        } else {
          localStorage.setItem('isUserLoggedIn', 'true');
          router.push('/');
        }
      }
    } catch (error: any) {
      console.error('Error during Google Sign-Up:', error);
      toast({ title: 'Грешка при регистрация с Google', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleSelected = () => {
    setShowRoleSelectionBubble(false);
    setGoogleUserId(null); 
    router.push('/account');
  };

  return (
    <div className="relative w-full max-w-lg mx-auto py-4">
      {/* Ambient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none -z-10" />

      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-2xl overflow-hidden">
        <CardHeader className="text-center pb-4 pt-8">
          <div className="mx-auto bg-primary/10 text-primary rounded-2xl p-3.5 w-fit mb-3 shadow-sm">
            <UserPlus className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Създаване на Акаунт
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground mt-1">
            Присъединете се към Glaura безплатно.
          </CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-4 px-6 md:px-8">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Пълно име</FormLabel>
                    <FormControl><Input placeholder="Вашето име и фамилия" {...field} disabled={isSubmitting} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Имейл адрес</FormLabel>
                    <FormControl><Input type="email" placeholder="vashiat.email@primer.com" {...field} disabled={isSubmitting} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Телефонен номер</FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        placeholder="+359"
                        {...field}
                        disabled={isSubmitting}
                        className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm"
                        onChange={(e) => {
                          const prefix = '+359';
                          let currentValue = e.target.value;
                          if (!currentValue.startsWith(prefix)) currentValue = prefix + currentValue.replace(/[^+0-9]/g, '').replace(/^\+359/, '');
                          field.onChange(prefix + currentValue.substring(prefix.length).replace(/[^0-9]/g, '').substring(0, 9));
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Парола</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input type={showPassword ? "text" : "password"} placeholder="••••••••" {...field} disabled={isSubmitting} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm pr-10" />
                          <Button type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-full px-3 hover:bg-transparent text-muted-foreground" onClick={() => setShowPassword(!showPassword)} disabled={isSubmitting}>
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Потвърдете паролата</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input type={showConfirmPassword ? "text" : "password"} placeholder="••••••••" {...field} disabled={isSubmitting} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm pr-10" />
                          <Button type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-full px-3 hover:bg-transparent text-muted-foreground" onClick={() => setShowConfirmPassword(!showConfirmPassword)} disabled={isSubmitting}>
                            {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="profileType"
                render={({ field }) => (
                  <FormItem className="space-y-2 pt-2">
                    <FormLabel className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Тип профил</FormLabel>
                    <FormControl>
                      <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-3" disabled={isSubmitting}>
                        <div className={`flex items-center space-x-3 p-3 rounded-2xl border transition-all cursor-pointer ${field.value === 'customer' ? 'border-primary bg-primary/10 shadow-sm' : 'border-border/70 bg-muted/30'}`}>
                          <RadioGroupItem value="customer" id="profileTypeCustomer" />
                          <Label htmlFor="profileTypeCustomer" className="cursor-pointer text-sm font-semibold">Клиент</Label>
                        </div>
                        <div className={`flex items-center space-x-3 p-3 rounded-2xl border transition-all cursor-pointer ${field.value === 'business' ? 'border-primary bg-primary/10 shadow-sm' : 'border-border/70 bg-muted/30'}`}>
                          <RadioGroupItem value="business" id="profileTypeBusiness" />
                          <Label htmlFor="profileTypeBusiness" className="cursor-pointer text-sm font-semibold">Салон / Бизнес</Label>
                        </div>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>

            <CardFooter className="flex flex-col gap-4 px-6 md:px-8 pb-8 pt-2">
              <Button type="submit" className="w-full text-base py-5 rounded-xl font-bold shadow-md hover:shadow-lg transition-all" disabled={isSubmitting}>
                {isSubmitting ? 'Регистриране...' : 'Регистрация'}
              </Button>

              <div className="relative flex py-1 items-center w-full">
                <div className="flex-grow border-t border-border/70"></div>
                <span className="flex-shrink mx-3 text-muted-foreground text-[11px] font-bold uppercase tracking-wider">ИЛИ</span>
                <div className="flex-grow border-t border-border/70"></div>
              </div>

              <Button variant="outline" className="w-full text-sm py-5 rounded-xl font-semibold border-border/80 hover:bg-muted/50 transition-colors shadow-sm" onClick={handleGoogleSignUp} type="button" disabled={isSubmitting}>
                <Chrome className="mr-2 h-4 w-4 text-red-500" /> Регистрация с Google
              </Button>

              <div className="text-center text-sm pt-2">
                <p className="text-muted-foreground text-xs">
                  Вече имате акаунт?{' '}
                  <Link href="/login" className="font-bold text-primary hover:underline">
                    Влезте
                  </Link>
                </p>
              </div>
            </CardFooter>
          </form>
        </Form>
      </Card>
      {showRoleSelectionBubble && googleUserId && <RoleSelectionBubble userId={googleUserId} onRoleSelected={handleRoleSelected} />}
    </div>
  );
}

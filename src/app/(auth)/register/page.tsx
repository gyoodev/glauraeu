
'use client';

import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { collection, doc, setDoc, getDoc, Timestamp, addDoc } from 'firebase/firestore';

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
          const { runTransaction } = await import('firebase/firestore');
          numericIdForUser = await runTransaction(firestore, async (transaction) => {
            const counterDocRef = doc(firestore, 'counters', 'users');
            const counterDocSnap = await transaction.get(counterDocRef);
            const newCount = (counterDocSnap.exists() ? counterDocSnap.data()?.count || 0 : 0) + 1;
            transaction.set(counterDocRef, { count: newCount }, { merge: true });
            return newCount;
          });
        } catch (counterError) {
          console.error("Error updating user counter:", counterError);
          // Fallback to time-based if counter fails to ensure we have something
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
          // Get next numeric ID
          let numericIdForUser = 1;
          try {
            const { runTransaction } = await import('firebase/firestore');
            numericIdForUser = await runTransaction(firestore, async (transaction) => {
              const counterDocRef = doc(firestore, 'counters', 'users');
              const counterDocSnap = await transaction.get(counterDocRef);
              const newCount = (counterDocSnap.exists() ? counterDocSnap.data()?.count || 0 : 0) + 1;
              transaction.set(counterDocRef, { count: newCount }, { merge: true });
              return newCount;
            });
          } catch (counterError) {
            console.error("Error updating user counter during Google sign-up:", counterError);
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
    <>
      <Card className="w-full max-w-md shadow-xl rounded-lg p-6 md:p-8">
        <CardHeader className="text-center space-y-2">
          <CardTitle className="text-3xl font-bold flex items-center justify-center gap-3">
            <UserPlus className="h-8 w-8 text-primary" />
            Създаване на Акаунт
          </CardTitle>
          <CardDescription>Присъединете се към Glaura.</CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="grid gap-6">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Пълно име</FormLabel>
                    <FormControl><Input placeholder="Вашето пълно име" {...field} disabled={isSubmitting} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Имейл</FormLabel>
                    <FormControl><Input type="email" placeholder="vashiat.email@primer.com" {...field} disabled={isSubmitting} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Телефонен номер</FormLabel>
                    <FormControl>
                      <Input
                        type="tel"
                        placeholder="+359"
                        {...field}
                        disabled={isSubmitting}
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
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Парола</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input type={showPassword ? "text" : "password"} placeholder="••••••••" {...field} disabled={isSubmitting} />
                        <Button type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-full px-3" onClick={() => setShowPassword(!showPassword)} disabled={isSubmitting}>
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
                  <FormItem>
                    <FormLabel>Потвърдете паролата</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input type={showConfirmPassword ? "text" : "password"} placeholder="••••••••" {...field} disabled={isSubmitting} />
                        <Button type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-full px-3" onClick={() => setShowConfirmPassword(!showConfirmPassword)} disabled={isSubmitting}>
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="profileType"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Тип профил</FormLabel>
                    <FormControl>
                      <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col space-y-1" disabled={isSubmitting}>
                        <FormItem className="flex items-center space-x-3 space-y-0">
                          <FormControl><RadioGroupItem value="customer" id="profileTypeCustomer" /></FormControl>
                          <FormLabel htmlFor="profileTypeCustomer">Клиент</FormLabel>
                        </FormItem>
                        <FormItem className="flex items-center space-x-3 space-y-0">
                          <FormControl><RadioGroupItem value="business" id="profileTypeBusiness" /></FormControl>
                          <FormLabel htmlFor="profileTypeBusiness">Бизнес</FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Регистриране...' : 'Регистрация'}</Button>
              <div className="relative flex py-2 items-center"><div className="flex-grow border-t"></div><span className="mx-4 text-xs">ИЛИ</span><div className="flex-grow border-t"></div></div>
              <Button variant="outline" className="w-full" onClick={handleGoogleSignUp} type="button" disabled={isSubmitting}><Chrome className="mr-2 h-5 w-5" /> Регистрация с Google</Button>
              <div className="text-center text-sm">Вече имате акаунт? <Link href="/login" className="font-medium text-primary">Влезте</Link></div>
            </CardFooter>
          </form>
        </Form>
      </Card>
      {showRoleSelectionBubble && googleUserId && <RoleSelectionBubble userId={googleUserId} onRoleSelected={handleRoleSelected} />}
    </>
  );
}


'use client';

import React from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { LogIn, Mail, KeyRound, Chrome, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { auth, firestore } from '@/lib/firebase'; 
import { GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().email('Невалиден имейл адрес.'),
  password: z.string().min(6, 'Паролата трябва да е поне 6 символа.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { toast } = useToast();
  const [showPassword, setShowPassword] = React.useState(false);
  const router = useRouter();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const [rememberMe, setRememberMe] = React.useState(false);

  React.useEffect(() => {
    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      form.setValue('email', savedEmail);
      setRememberMe(true);
    }
  }, [form]);

  const onSubmit: SubmitHandler<LoginFormValues> = async (data) => {
    if (!auth?.app) return;
    try {
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);
      localStorage.setItem('isUserLoggedIn', 'true');
      toast({
        title: 'Влизане успешно',
        description: 'Добре дошли отново!',
      });
      router.push('/');

      if (rememberMe) {
        localStorage.setItem('rememberedEmail', data.email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }
    } catch (error: any) {
      console.error('Error during Email/Password Sign-In:', error);
      toast({
        title: 'Грешка при влизане',
        description: error.message || 'Възникна неочаквана грешка.',
        variant: 'destructive',
      });
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth?.app || !firestore) return;
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      if (user) {
        const userRef = doc(firestore, 'users', user.uid);
        const docSnap = await getDoc(userRef);

        if (docSnap.exists()) {
          await setDoc(userRef, {
            displayName: user.displayName,
            name: user.displayName, 
            photoURL: user.photoURL,
            lastLoginAt: Timestamp.fromDate(new Date()),
          }, { merge: true });
        } else {
          await setDoc(userRef, {
            userId: user.uid,
            email: user.email,
            displayName: user.displayName,
            name: user.displayName,
            photoURL: user.photoURL,
            createdAt: Timestamp.fromDate(new Date()),
            role: 'customer',
          });
        }
      }
      localStorage.setItem('isUserLoggedIn', 'true'); 
      toast({
        title: 'Влизане с Google успешно',
        description: `Добре дошли, ${user.displayName || user.email}!`,
      });
      router.push('/');
    } catch (error: any) {
      console.error('Error during Google Sign-In:', error);
      toast({
        title: 'Грешка при влизане с Google',
        description: error.message || 'Възникна неочаквана грешка.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="relative w-full max-w-md mx-auto">
      {/* Ambient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-primary/20 rounded-full blur-3xl pointer-events-none -z-10" />

      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-2xl overflow-hidden">
        <CardHeader className="text-center pb-4 pt-8">
          <div className="mx-auto bg-primary/10 text-primary rounded-2xl p-3.5 w-fit mb-3 shadow-sm">
            <LogIn className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Вход в Профила
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground mt-1">
            Въведете Вашите данни за достъп.
          </CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-4 px-6 md:px-8">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="flex items-center text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                      <Mail className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                      Имейл адрес
                    </FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="vashiat.email@example.com" {...field} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <FormLabel className="flex items-center text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                        <KeyRound className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                        Парола
                      </FormLabel>
                      <Link href="/reset-password" className="text-xs text-primary hover:underline font-medium">
                        Забравена парола?
                      </Link>
                    </div>
                    <FormControl>
                      <div className="relative">
                        <Input type={showPassword ? "text" : "password"} placeholder="••••••••" {...field} className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 h-11 text-sm pr-10" />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-full px-3 hover:bg-transparent text-muted-foreground"
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex items-center space-x-2 pt-1">
                <Checkbox id="remember-me" checked={rememberMe} onCheckedChange={(checked) => setRememberMe(!!checked)} className="rounded-md" />
                <label htmlFor="remember-me" className="text-xs text-muted-foreground cursor-pointer font-medium select-none">
                  Запомни ме на това устройство
                </label>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col gap-4 px-6 md:px-8 pb-8 pt-2">
              <Button type="submit" className="w-full text-base py-5 rounded-xl font-bold shadow-md hover:shadow-lg transition-all" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Влизане...' : 'Вход'}
              </Button>

              <div className="relative flex py-1 items-center w-full">
                <div className="flex-grow border-t border-border/70"></div>
                <span className="flex-shrink mx-3 text-muted-foreground text-[11px] font-bold uppercase tracking-wider">ИЛИ</span>
                <div className="flex-grow border-t border-border/70"></div>
              </div>

              <Button variant="outline" className="w-full text-sm py-5 rounded-xl font-semibold border-border/80 hover:bg-muted/50 transition-colors shadow-sm" onClick={handleGoogleSignIn} type="button">
                <Chrome className="mr-2 h-4 w-4 text-red-500" /> Вход с Google
              </Button>

              <div className="text-center text-sm pt-2">
                <p className="text-muted-foreground text-xs">
                  Нямате акаунт?{' '}
                  <Link href="/register" className="font-bold text-primary hover:underline">
                    Регистрирайте се
                  </Link>
                </p>
              </div>
            </CardFooter>
          </form>
        </Form>
      </Card>
    </div>
  );
}

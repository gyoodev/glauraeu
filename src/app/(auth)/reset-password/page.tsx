
'use client';

import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { KeySquare, Mail } from 'lucide-react';
import Link from 'next/link';
import { auth } from '@/lib/firebase';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useState } from 'react';

export const dynamic = "force-dynamic";

const resetPasswordSchema = z.object({
  email: z.string().email('Невалиден имейл адрес.'),
});

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit: SubmitHandler<ResetPasswordFormValues> = async (data) => {
    if (!auth?.app) return;
    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, data.email);
      toast({
        title: 'Заявка за нулиране е изпратена',
        description: 'Ако съществува акаунт, ще получите имейл.',
      });
      form.reset();
    } catch (error: any) {
      console.error('Error sending password reset email:', error);
      toast({
        title: 'Грешка',
        description: 'Възникна грешка при изпращането.',
        variant: 'destructive',
      });
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Card className="shadow-xl">
      <CardHeader className="text-center">
        <CardTitle className="text-3xl font-bold flex items-center justify-center">
          <KeySquare className="mr-3 h-8 w-8 text-primary" />
          Нулиране на Парола
        </CardTitle>
        <CardDescription>Въведете Вашия имейл за нулиране на паролата.</CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center"><Mail className="mr-2 h-4 w-4 text-muted-foreground" />Имейл адрес</FormLabel>
                  <FormControl><Input type="email" placeholder="vashiat.email@example.com" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full text-lg py-6" disabled={isSubmitting}>{isSubmitting ? 'Изпращане...' : 'Изпрати инструкции'}</Button>
            <div className="text-center text-sm"><Link href="/login" className="font-medium text-primary">Влезте</Link></div>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}

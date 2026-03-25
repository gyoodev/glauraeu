
'use client';

import { Sparkles, Send, ArrowRightLeft, Facebook, Instagram, Twitter } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { subscribeToNewsletter, firestore } from '@/lib/firebase';
import { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import type { SystemStatusValue } from '@/types';
import { cn } from '@/lib/utils';
import { PWAInstallButton } from './PWAInstallButton';

const newsletterFormSchema = z.object({
  email: z.string().email({ message: "Моля, въведете валиден имейл адрес." }),
});

type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;

const socialLinks = [
  { name: 'Facebook', href: 'https://www.facebook.com/share/16bVpETLsL/', icon: <Facebook className="w-6 h-6" /> },
  { name: 'Instagram', href: 'https://www.instagram.com/glauraeu', icon: <Instagram className="w-6 h-6" /> },
  { name: 'TikTok', href: '#', icon: <Twitter className="w-6 h-6" /> },
];

const statusConfig: Record<SystemStatusValue, { text: string; color: string }> = {
  operational: { text: "Системата функционира нормално", color: "bg-green-500" },
  degraded: { text: "Натовареност на системата", color: "bg-yellow-500" },
  maintenance: { text: "Извършва се поддръжка", color: "bg-red-500" },
};

function SystemStatusIndicator() {
  const [status, setStatus] = useState<SystemStatusValue>('operational');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!firestore || !firestore.type) return;
    const settingsDocRef = doc(firestore, 'settings', 'websiteSettings');
    const unsubscribe = onSnapshot(settingsDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setStatus(data.systemStatus?.status || 'operational');
      }
      setIsLoading(false);
    }, () => setIsLoading(false));
    return () => unsubscribe();
  }, []);

  if (isLoading) return null;
  const currentStatus = statusConfig[status];

  return (
    <div className="flex justify-center items-center mt-6">
      <div className="inline-flex items-center gap-2 rounded-full bg-secondary text-secondary-foreground px-3 py-1.5 text-xs font-medium">
        <span className={cn("h-2.5 w-2.5 rounded-full animate-ping-slow", currentStatus.color)}></span>
        <span>{currentStatus.text}</span>
      </div>
    </div>
  );
}

export function ClientFooter() {
  const { toast } = useToast();
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const form = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterFormSchema),
    defaultValues: { email: '' },
  });

  const onNewsletterSubmit: SubmitHandler<NewsletterFormValues> = async (data) => {
    setIsSubscribing(true);
    const result = await subscribeToNewsletter(data.email);
    toast({
      title: result.success ? 'Абонаментът е успешен!' : 'Грешка',
      description: result.message,
      variant: result.success ? 'default' : 'destructive',
    });
    if (result.success) form.reset();
    setIsSubscribing(false);
  };

  if (!mounted) return null;

  return (
    <footer className="border-t bg-muted/40">
      <div className="container py-12 px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-8">
          <div>
            <h3 className="text-lg font-semibold mb-3">За Glaura</h3>
            <p className="text-sm text-muted-foreground">Glaura е Вашата дестинация за откриване на най-добрите салони за красота.</p>
          </div>
          <div>
            <h3 className="text-lg font-semibold mb-3">Връзки</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/about-glowy">За нас</Link></li>
              <li><Link href="/terms">Условия</Link></li>
              <li><Link href="/contact">Контакти</Link></li>
            </ul>
          </div>
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Бюлетин</h3>
            <form onSubmit={form.handleSubmit(onNewsletterSubmit)} className="flex gap-2">
              <Input placeholder="Имейл" {...form.register("email")} disabled={isSubscribing} />
              <Button type="submit" disabled={isSubscribing}><Send className="h-4 w-4" /></Button>
            </form>
            <PWAInstallButton />
          </div>
        </div>
        <div className="border-t pt-8 text-center text-sm text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} Glaura. Всички права запазени.</p>
          <div className="flex justify-center space-x-4 mt-4">
            {socialLinks.map(link => <a key={link.name} href={link.href} target="_blank" rel="noreferrer">{link.icon}</a>)}
          </div>
          <SystemStatusIndicator />
        </div>
      </div>
    </footer>
  );
}

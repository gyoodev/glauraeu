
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
    <footer className="border-t border-border/60 bg-muted/30 backdrop-blur-sm">
      <div className="container py-14 px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10 mb-10">
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <div className="p-1 rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-4 w-4" />
              </div>
              <h3 className="text-lg font-bold tracking-tight">Glaura</h3>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              Вашата платформа за бързо и лесно откриване на най-добрите салони за красота, процедури и спа центрове.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-wider uppercase text-foreground/80 mb-4">Бързи Връзки</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/about-glowy" className="text-muted-foreground hover:text-primary transition-colors">За нас</Link></li>
              <li><Link href="/terms" className="text-muted-foreground hover:text-primary transition-colors">Общи условия</Link></li>
              <li><Link href="/contact" className="text-muted-foreground hover:text-primary transition-colors">Контакти</Link></li>
            </ul>
          </div>
          <div className="space-y-4">
            <h3 className="text-sm font-semibold tracking-wider uppercase text-foreground/80">Бюлетин</h3>
            <p className="text-xs text-muted-foreground">Абонирайте се за актуални промоции и нови салони.</p>
            <form onSubmit={form.handleSubmit(onNewsletterSubmit)} className="flex gap-2">
              <Input 
                placeholder="Вашият имейл" 
                {...form.register("email")} 
                disabled={isSubscribing} 
                className="rounded-xl border-border/80 bg-background/80 focus:border-primary focus:ring-2 focus:ring-primary/20 text-sm"
              />
              <Button type="submit" disabled={isSubscribing} className="rounded-xl shadow-sm hover:shadow transition-all px-4">
                <Send className="h-4 w-4" />
              </Button>
            </form>
            <div className="pt-2">
              <PWAInstallButton />
            </div>
          </div>
        </div>
        <div className="border-t border-border/50 pt-8 text-center text-sm text-muted-foreground flex flex-col items-center">
          <div className="flex justify-center space-x-5 mb-4">
            {socialLinks.map(link => (
              <a 
                key={link.name} 
                href={link.href} 
                target="_blank" 
                rel="noreferrer" 
                aria-label={link.name}
                className="text-muted-foreground hover:text-primary hover:scale-110 transition-all duration-200"
              >
                {link.icon}
              </a>
            ))}
          </div>
          <p>&copy; {new Date().getFullYear()} Glaura. Всички права запазени.</p>
          <p className="mt-1.5">
            Developed by{' '}
            <a
              href="https://www.gkdev.org"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary hover:text-primary/80 hover:underline transition-colors"
            >
              GKDEV
            </a>
          </p>
          <SystemStatusIndicator />
        </div>
      </div>
    </footer>
  );
}

'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { firestore as db } from '@/lib/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Mail, User, MessageSquare, Send, Phone, Clock, MapPin, Sparkles, HelpCircle, CheckCircle2, Loader2, Headset } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const contactFormSchema = z.object({
  name: z.string().min(2, { message: "Името трябва да е поне 2 символа." }),
  email: z.string().email({ message: "Моля, въведете валиден имейл адрес." }),
  subject: z.string().min(5, { message: "Темата трябва да е поне 5 символа." }).optional(),
  message: z.string().min(10, { message: "Съобщението трябва да е поне 10 символа." }),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

export default function ContactPage() {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: '',
      email: '',
      subject: '',
      message: '',
    },
  });

  const onSubmit = async (data: ContactFormValues) => {
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'contacts'), {
        ...data,
        createdAt: Timestamp.fromDate(new Date()),
        isAnswered: false,
      });

      toast({
        title: '✨ Запитването е изпратено!',
        description: 'Благодарим Ви! Нашият екип ще се свърже с Вас възможно най-скоро.',
      });
      form.reset();

      // Send email notification to admin
      try {
        await fetch('/api/send-email/contact-form-admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(data),
        });
      } catch (emailError) {
        console.error('Error sending contact form email notification:', emailError);
      }

    } catch (error) {
      console.error("Error sending contact message:", error);
      toast({
        title: 'Грешка при изпращане',
        description: 'Възникна проблем при изпращането. Моля, опитайте отново.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen py-10 md:py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glow orbs */}
      <div className="absolute top-10 left-1/4 w-96 h-96 bg-primary/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-purple-500/15 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-6xl space-y-12">
        {/* Header */}
        <header className="text-center space-y-3 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold shadow-sm">
            <Headset className="h-4 w-4" />
            <span>Център за връзка & поддръжка</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground">
            Как можем да ви <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">помогнем?</span>
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Имате въпрос относно платформата, бизнес партньорства или резервация? Свържете се с нашия екип.
          </p>
        </header>

        {/* Main Grid: Info Cards (Left) + Form (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Contact info & Perks */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden p-6 md:p-8 space-y-6">
              <div>
                <h3 className="text-xl font-extrabold text-foreground tracking-tight">Информация за контакт</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Изберете най-удобния за вас начин за връзка.
                </p>
              </div>

              <div className="space-y-4">
                {/* Phone */}
                <a 
                  href="tel:+359893834036"
                  className="flex items-start gap-4 p-4 rounded-2xl bg-muted/30 border border-border/60 hover:bg-primary/10 hover:border-primary/30 transition-all group"
                >
                  <div className="p-3 rounded-xl bg-primary/15 text-primary group-hover:scale-105 transition-transform shrink-0">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Телефон</p>
                    <p className="text-sm font-extrabold text-foreground mt-0.5 group-hover:text-primary transition-colors">
                      +359 893834036
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Пон - Петък, 09:00 - 18:00 ч.</p>
                  </div>
                </a>

                {/* Email */}
                <a 
                  href="mailto:glaura@gkdev.org"
                  className="flex items-start gap-4 p-4 rounded-2xl bg-muted/30 border border-border/60 hover:bg-primary/10 hover:border-primary/30 transition-all group"
                >
                  <div className="p-3 rounded-xl bg-primary/15 text-primary group-hover:scale-105 transition-transform shrink-0">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Имейл адрес</p>
                    <p className="text-sm font-extrabold text-foreground mt-0.5 group-hover:text-primary transition-colors">
                      glaura@gkdev.org
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Отговор до 24 часа</p>
                  </div>
                </a>

                {/* Location */}
                <div className="flex items-start gap-4 p-4 rounded-2xl bg-muted/30 border border-border/60">
                  <div className="p-3 rounded-xl bg-primary/15 text-primary shrink-0">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Локация</p>
                    <p className="text-sm font-extrabold text-foreground mt-0.5">България</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Национално покритие на салони</p>
                  </div>
                </div>
              </div>

              {/* FAQ Highlight */}
              <div className="pt-2 border-t border-border/40 space-y-3">
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <HelpCircle className="h-4 w-4 text-primary" />
                  Често задавани въпроси
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Имате въпроси за добавяне на салон или абонамент за Бизнес+? Прегледайте нашите детайлни планове в раздел <span className="text-primary font-semibold">Бизнес</span>.
                </p>
              </div>
            </Card>
          </div>

          {/* Right Column: Contact Form */}
          <div className="lg:col-span-7">
            <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-2xl overflow-hidden">
              <CardHeader className="p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
                <CardTitle className="text-xl md:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-primary" />
                  Изпратете ни съобщение
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Попълнете полетата по-долу и ще се свържем с Вас по имейл или телефон.
                </CardDescription>
              </CardHeader>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                  <CardContent className="p-6 md:p-8 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Name */}
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5" /> Вашето име
                            </FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Иван Иванов" 
                                className="rounded-xl h-11 text-sm bg-muted/30 border-border/70 focus:border-primary"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Email */}
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5" /> Имейл адрес
                            </FormLabel>
                            <FormControl>
                              <Input 
                                type="email" 
                                placeholder="ivan@example.com" 
                                className="rounded-xl h-11 text-sm bg-muted/30 border-border/70 focus:border-primary"
                                {...field} 
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Subject */}
                    <FormField
                      control={form.control}
                      name="subject"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Тема на запитването (по избор)
                          </FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="напр. Въпрос относно регистрация на салон" 
                              className="rounded-xl h-11 text-sm bg-muted/30 border-border/70 focus:border-primary"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Message */}
                    <FormField
                      control={form.control}
                      name="message"
                      render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Вашето съобщение <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <Textarea 
                              placeholder="Напишете вашето запитване подробно тук..." 
                              rows={5} 
                              className="rounded-2xl text-sm bg-muted/30 border-border/70 focus:border-primary p-4"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>

                  <CardFooter className="p-6 md:p-8 bg-muted/20 border-t border-border/40">
                    <Button 
                      type="submit" 
                      size="lg" 
                      className="w-full text-sm sm:text-base py-6 rounded-2xl font-bold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:-translate-y-0.5" 
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                          Изпращане...
                        </>
                      ) : (
                        <>
                          <Send className="mr-2 h-5 w-5" />
                          Изпрати запитването
                        </>
                      )}
                    </Button>
                  </CardFooter>
                </form>
              </Form>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

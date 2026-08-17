'use client';

import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Wand2, Sparkles, History, TrendingUp, Loader2, Lightbulb, Compass } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const recommendationSchema = z.object({
  userPreferences: z.string().min(8, 'Моля, опишете предпочитанията си малко по-подробно.'),
  pastBookings: z.string().optional(),
  trendingChoices: z.string().optional(),
});

type RecommendationFormValues = z.infer<typeof recommendationSchema>;

interface RecommendationFormProps {
  onSubmit: (data: RecommendationFormValues) => Promise<void>;
  isLoading: boolean;
}

const PRESET_IDEAS = [
  "💇 Модерен балеаж и терапия за коса в центъра на София",
  "💅 Дълготраен гел лак и елегантен маникюр за специален повод",
  "💆 Релаксиращ масаж и хидратираща процедура за лице",
  "✂️ Стилна мъжка подстрижка и оформяне на брада във Варна",
];

export function RecommendationForm({ onSubmit, isLoading }: RecommendationFormProps) {
  const form = useForm<RecommendationFormValues>({
    resolver: zodResolver(recommendationSchema),
    defaultValues: {
      userPreferences: '',
      pastBookings: '',
      trendingChoices: '',
    },
  });

  const handleSubmit: SubmitHandler<RecommendationFormValues> = async (data) => {
    await onSubmit(data);
  };

  const handlePresetClick = (preset: string) => {
    form.setValue('userPreferences', preset, { shouldValidate: true, shouldDirty: true });
  };

  return (
    <Card className="w-full max-w-3xl mx-auto shadow-2xl rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl overflow-hidden">
      <CardHeader className="p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-primary/15 text-primary shadow-inner">
            <Wand2 className="h-6 w-6" />
          </div>
          <div>
            <CardTitle className="text-xl md:text-2xl font-black tracking-tight text-foreground">
              Какво търсите днес?
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Попълнете вашите желания или изберете от готовите идеи по-долу.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <CardContent className="p-6 md:p-8 space-y-6">
            {/* Quick Inspiration Chips */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                Бързи идеи за вдъхновение:
              </span>
              <div className="flex flex-wrap gap-2">
                {PRESET_IDEAS.map((idea, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handlePresetClick(idea)}
                    className="text-xs py-1.5 px-3 rounded-xl bg-muted/40 hover:bg-primary/15 hover:text-primary border border-border/60 hover:border-primary/30 transition-all text-left font-medium"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            {/* Field: User Preferences */}
            <FormField
              control={form.control}
              name="userPreferences"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Вашите предпочитания и изисквания <span className="text-destructive">*</span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Опишете каква услуга търсите, желания град, атмосфера или ценови диапазон (напр. 'Търся салон за балеаж в Пловдив с приятна атмосфера')..."
                      rows={3}
                      className="rounded-2xl text-sm bg-muted/30 border-border/70 focus:border-primary focus:ring-2 focus:ring-primary/20 p-4 transition-all"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Field: Past Bookings (Optional) */}
            <FormField
              control={form.control}
              name="pastBookings"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-muted-foreground" />
                    Предишен опит или любими салони (по избор)
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="напр. 'Хареса ми обслужването в Glamour Studio миналия месец.'"
                      rows={2}
                      className="rounded-2xl text-sm bg-muted/30 border-border/70 focus:border-primary focus:ring-2 focus:ring-primary/20 p-4 transition-all"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Field: Trending Choices (Optional) */}
            <FormField
              control={form.control}
              name="trendingChoices"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                    Интересуващи ви тенденции (по избор)
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="напр. 'Интересувам се от японска терапия за коса или ламиниране на мигли.'"
                      rows={2}
                      className="rounded-2xl text-sm bg-muted/30 border-border/70 focus:border-primary focus:ring-2 focus:ring-primary/20 p-4 transition-all"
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
              disabled={isLoading}
              className="w-full text-sm sm:text-base py-6 rounded-2xl font-bold bg-gradient-to-r from-purple-600 via-primary to-indigo-600 hover:from-purple-700 hover:to-indigo-700 shadow-xl shadow-primary/25 hover:shadow-primary/40 transition-all hover:-translate-y-0.5"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Генериране на AI препоръки...
                </>
              ) : (
                <>
                  <Wand2 className="mr-2 h-5 w-5" />
                  Генерирай Препоръки
                </>
              )}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Gift, ArrowRight, Sparkles, Crown, Zap } from 'lucide-react';
import { AnimeStaggerGrid } from '@/components/ui/AnimeInteractive';

const promotionPackages = [
  { 
    id: '7days', 
    name: 'Сребърен план', 
    durationDays: 7, 
    price: 5, 
    description: 'Вашият салон на челни позиции за 1 седмица.',
    icon: Sparkles,
    badge: 'Популярен'
  },
  { 
    id: '30days', 
    name: 'Златен план', 
    durationDays: 30, 
    price: 15, 
    description: 'Максимална видимост и приоритетно класиране за цял месец.',
    icon: Crown,
    badge: 'Препоръчан',
    highlight: true
  },
  { 
    id: '90days', 
    name: 'Диамантен план', 
    durationDays: 90, 
    price: 35, 
    description: 'Най-изгодният пакет за дългосрочен ръст на резервациите.',
    icon: Zap,
    badge: 'Най-изгоден'
  },
];

const PAYPAL_CURRENCY = "EUR";

export function PromotionsCta() {
  return (
    <section className="my-16 relative">
      <div className="text-center mb-10 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-3">
          <Gift className="w-3.5 h-3.5" />
          <span>Бизнес промотиране</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
          Промотирайте Вашия Бизнес
        </h2>
        <p className="text-base text-muted-foreground mt-2.5">
          Привлечете повече клиенти и увеличете видимостта на салона си в Glaura с гарантирано топ позициониране.
        </p>
      </div>

      <AnimeStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
        {promotionPackages.map((pkg) => {
          const Icon = pkg.icon;

          return (
            <div key={pkg.id} className="anime-grid-item h-full">
              <Card 
                className={`relative flex flex-col h-full rounded-3xl transition-all duration-300 hover:shadow-2xl hover:-translate-y-1.5 ${
                  pkg.highlight 
                    ? 'border-2 border-primary shadow-xl bg-card/95 shadow-primary/15' 
                    : 'border border-border/70 shadow-md bg-card/85 backdrop-blur-md'
                }`}
              >
                {pkg.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className={`px-3 py-1 rounded-full text-xs font-black shadow-md ${
                      pkg.highlight
                        ? 'bg-primary text-primary-foreground shadow-primary/30'
                        : 'bg-muted border border-border text-foreground'
                    }`}>
                      {pkg.badge}
                    </span>
                  </div>
                )}

                <CardHeader className="pt-8 pb-4">
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 bg-primary/10 text-primary border border-primary/20">
                    <Icon className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-xl font-bold">{pkg.name}</CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-1">{pkg.description}</CardDescription>
                </CardHeader>

                <CardContent className="flex-grow">
                  <div className="flex items-baseline gap-1 my-2">
                    <span className="text-3xl sm:text-4xl font-black text-foreground">{pkg.price}</span>
                    <span className="text-base font-bold text-muted-foreground">{PAYPAL_CURRENCY}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Продължителност: {pkg.durationDays} дни</p>
                </CardContent>

                <CardFooter className="pt-2 pb-6">
                  <Button 
                    asChild 
                    className={`w-full rounded-2xl font-bold text-sm py-3 transition-all ${
                      pkg.highlight
                        ? 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/30 hover:scale-[1.02]'
                        : 'hover:scale-[1.02]'
                    }`}
                  >
                    <Link href="/business/manage">
                      Промотирай <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            </div>
          );
        })}
      </AnimeStaggerGrid>
    </section>
  );
}

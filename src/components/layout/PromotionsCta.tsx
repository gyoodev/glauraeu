
'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Gift, ArrowRight } from 'lucide-react';

const promotionPackages = [
  { id: '7days', name: 'Сребърен план', durationDays: 7, price: 5, description: 'Вашият салон на челни позиции за 1 седмица.' },
  { id: '30days', name: 'Златен план', durationDays: 30, price: 15, description: 'Максимална видимост за цял месец.' },
  { id: '90days', name: 'Диамантен план', durationDays: 90, price: 35, description: 'Най-изгодният пакет за дългосрочен ефект.' },
];

const PAYPAL_CURRENCY = "EUR";

export function PromotionsCta() {
  return (
    <section className="my-12">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Промотирайте Вашия Бизнес</h2>
        <p className="text-lg text-muted-foreground mt-2">Привлечете повече клиенти и увеличете видимостта на салона си в Glaura.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {promotionPackages.map((pkg) => (
          <Card key={pkg.id} className="flex flex-col shadow-md hover:shadow-xl transition-shadow">
            <CardHeader>
              <CardTitle className="text-xl flex items-center"><Gift className="mr-2 h-5 w-5 text-primary" /> {pkg.name}</CardTitle>
              <CardDescription>{pkg.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex-grow">
              <p className="text-2xl font-bold text-primary mb-2">{pkg.price} {PAYPAL_CURRENCY.toUpperCase()}</p>
              <p className="text-sm text-muted-foreground">Продължителност: {pkg.durationDays} дни</p>
            </CardContent>
            <CardFooter>
                <Button asChild className="w-full">
                    <Link href="/business/manage">
                        Промотирай <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </section>
  );
}

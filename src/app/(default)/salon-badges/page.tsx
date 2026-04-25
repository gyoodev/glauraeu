
'use client';

import React from 'react';
import {
  Award, ShieldCheck, Crown, Sparkles, CalendarCheck, CalendarCheck2,
  Flame, PartyPopper, Gem, BadgePercent, HeartHandshake, BadgeCheck,
  Rabbit, Clock, Diamond, Leaf, Wand2, Zap
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import type { BadgeType } from '@/types';

// Matches the definitions in salon-card.tsx for consistency
const badgeInfo: Record<BadgeType, { icon: React.ElementType; label: string; className: string; description: string; type: 'Автоматична' | 'Ръчна' | 'Хибридна' }> = {
  // Automatically assigned badges (mostly)
  top_rated: { icon: Award, label: 'Топ Рейтинг', className: 'bg-amber-400/20 text-amber-600 border-amber-400/50', description: 'Присъжда се на салони със среден рейтинг над 4.5 от поне 10 отзива.', type: 'Автоматична' },
  newly_listed: { icon: Sparkles, label: 'Нов в Glaura', className: 'bg-teal-400/20 text-teal-600 border-teal-400/50', description: 'За всички салони, добавени в платформата през последните 7 дни.', type: 'Автоматична' },
  premium_partner: { icon: Crown, label: 'Промотиран', className: 'bg-purple-400/20 text-purple-600 border-purple-400/50', description: 'За салони с активен промоционален пакет, които получават по-голяма видимост.', type: 'Автоматична' },
  business_plus: { icon: Crown, label: 'Premium Salon', className: 'bg-gradient-to-r from-amber-200 to-yellow-400 text-yellow-900 border-yellow-500 shadow-md font-semibold', description: 'Салони с активен абонамент за Бизнес+, предлагащи разширени функции и премиум обслужване.', type: 'Автоматична' },
  
  // Manually assigned badges
  verified: { icon: ShieldCheck, label: 'Потвърден', className: 'bg-blue-400/20 text-blue-600 border-blue-400/50', description: 'Присъжда се ръчно от администратор след проверка на профила за достоверност.', type: 'Ръчна' },
  client_favorite: { icon: HeartHandshake, label: 'Любимец на клиентите', className: 'bg-rose-400/20 text-rose-600 border-rose-400/50', description: 'За салони с изключително позитивни отзиви и висок процент на завръщащи се клиенти.', type: 'Ръчна' },
  excellent_service: { icon: CalendarCheck, label: 'Отлично обслужване', className: 'bg-green-400/20 text-green-600 border-green-400/50', description: 'За салони, които редовно получават похвали за своето обслужване и професионализъм.', type: 'Ръчна' },
  
  // Activity Badges
  consistent_partner: { icon: CalendarCheck2, label: 'Последователен партньор', className: 'bg-indigo-400/20 text-indigo-600 border-indigo-400/50', description: 'За салони, които са активни и поддържат висок стандарт в платформата дългосрочно.', type: 'Ръчна' },
  most_booked_month: { icon: Flame, label: 'Най-резервиран този месец', className: 'bg-red-500/20 text-red-600 border-red-500/50', description: 'Присъжда се на салона с най-много резервации през текущия месец.', type: 'Ръчна' },
  reservations_100: { icon: PartyPopper, label: 'Над 100 резервации', className: 'bg-pink-400/20 text-pink-600 border-pink-400/50', description: 'За салони, достигнали важен етап от над 100 успешни резервации през платформата.', type: 'Ръчна' },
  
  // Quality Badges
  gold_rating: { icon: Gem, label: 'Златна оценка', className: 'bg-yellow-400/20 text-yellow-600 border-yellow-400/50', description: 'За салони с почти перфектен рейтинг, демонстриращи изключително качество.', type: 'Ръчна' },
  best_value: { icon: BadgePercent, label: 'Цена/Качество', className: 'bg-cyan-400/20 text-cyan-600 border-cyan-400/50', description: 'Салони, които предлагат висококачествени услуги на конкурентни и достъпни цени.', type: 'Ръчна' },
  customer_service_star: { icon: HeartHandshake, label: 'Топ обслужване', className: 'bg-orange-400/20 text-orange-600 border-orange-400/50', description: 'Салони, известни със своето изключително отношение към клиента и персонална грижа.', type: 'Ръчна' },
  
  // Trust Badges
  photos_verified: { icon: BadgeCheck, label: 'Проверени снимки', className: 'bg-gray-400/20 text-gray-600 border-gray-400/50', description: 'Снимките на този салон са прегледани и одобрени от администратор за автентичност.', type: 'Ръчна' },
  fast_response: { icon: Rabbit, label: 'Бърз отклик', className: 'bg-lime-400/20 text-lime-600 border-lime-400/50', description: 'Салони, които отговарят бързо на запитвания и комуникират активно с клиентите си.', type: 'Ръчна' },
  punctual_partner: { icon: Clock, label: 'Точност', className: 'bg-sky-400/20 text-sky-600 border-sky-400/50', description: 'За салони с нисък процент на отменени или променени резервации в последния момент.', type: 'Ръчна' },
  
  // Special Badges
  elite_partner: { icon: Diamond, label: 'Елитен партньор', className: 'bg-primary/10 text-primary border-primary/50 shadow-[0_0_8px_hsl(var(--primary))]', description: 'Най-високото отличие за салони, които комбинират премиум абонамент с изключителен рейтинг и доверие.', type: 'Ръчна' },
  eco_friendly: { icon: Leaf, label: 'Еко Салон', className: 'bg-green-500/20 text-green-700 border-green-500/50', description: 'Салони, които използват устойчиви, екологично чисти продукти и практики.', type: 'Ръчна' },
  trendsetter: { icon: Wand2, label: 'Моден лидер', className: 'bg-fuchsia-400/20 text-fuchsia-600 border-fuchsia-400/50', description: 'Салони, които са първи в предлагането на най-новите и иновативни услуги в бранша.', type: 'Ръчна' },
};


const badgeCategories = {
  "Основни Значки": ['top_rated', 'newly_listed', 'premium_partner', 'business_plus', 'verified'],
  "Значки за Активност и Качество": ['consistent_partner', 'most_booked_month', 'reservations_100', 'gold_rating', 'best_value', 'customer_service_star'],
  "Значки за Доверие и Специални Отличия": ['photos_verified', 'fast_response', 'punctual_partner', 'elite_partner', 'eco_friendly', 'trendsetter'],
};

export default function SalonBadgesPage() {
  return (
    <div className="container mx-auto py-12 px-6">
      <header className="text-center mb-12">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">
          Система за значки в Glaura
        </h1>
        <p className="mt-4 text-lg text-muted-foreground max-w-3xl mx-auto">
          Научете какво означава всяка значка и как помага на потребителите да изберат най-добрия салон.
        </p>
      </header>

      <div className="space-y-12">
        {Object.entries(badgeCategories).map(([category, badgeKeys]) => (
          <Card key={category} className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-2xl text-primary">{category}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(badgeKeys as BadgeType[]).map(key => {
                const badge = badgeInfo[key];
                if (!badge) return null;
                const Icon = badge.icon;
                return (
                  <div key={key} className="flex items-start gap-4">
                    <div className="mt-1">
                      <Icon className="w-8 h-8 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg text-foreground">{badge.label}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed mt-1">{badge.description}</p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

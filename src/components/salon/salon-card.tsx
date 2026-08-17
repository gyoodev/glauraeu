
'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { Salon, BadgeType } from '@/types';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, MapPin, Gift, HeartOff, Sparkles, Award, ShieldCheck, CalendarCheck, Crown, CalendarCheck2, Flame, PartyPopper, Gem, BadgePercent, HeartHandshake, BadgeCheck, Rabbit, Clock, Diamond, Leaf, Wand2 } from 'lucide-react';
import { isFuture } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface SalonCardProps {
  salon: Salon;
  isFavoriteMode?: boolean;
  onToggleFavorite?: (salonId: string, isCurrentlyFavorite: boolean) => void;
}

const badgeInfo: Record<BadgeType, { icon: React.ElementType; label: string; className: string }> = {
  // Original Badges
  top_rated: { icon: Award, label: 'Топ Рейтинг', className: 'bg-amber-400/20 text-amber-600 border-amber-400/50' },
  client_favorite: { icon: Star, label: 'Любимец на клиентите', className: 'bg-rose-400/20 text-rose-600 border-rose-400/50' },
  verified: { icon: ShieldCheck, label: 'Потвърден', className: 'bg-blue-400/20 text-blue-600 border-blue-400/50' },
  premium_partner: { icon: Crown, label: 'Промотиран', className: 'bg-purple-400/20 text-purple-600 border-purple-400/50' },
  newly_listed: { icon: Sparkles, label: 'Нов в Glaura', className: 'bg-teal-400/20 text-teal-600 border-teal-400/50' },
  excellent_service: { icon: CalendarCheck, label: 'Отлично обслужване', className: 'bg-green-400/20 text-green-600 border-green-400/50' },
  // Activity Badges
  consistent_partner: { icon: CalendarCheck2, label: 'Последователен партньор', className: 'bg-indigo-400/20 text-indigo-600 border-indigo-400/50' },
  most_booked_month: { icon: Flame, label: 'Най-резервиран този месец', className: 'bg-red-500/20 text-red-600 border-red-500/50' },
  reservations_100: { icon: PartyPopper, label: 'Над 100 резервации', className: 'bg-pink-400/20 text-pink-600 border-pink-400/50' },
  // Quality Badges
  gold_rating: { icon: Gem, label: 'Златна оценка', className: 'bg-yellow-400/20 text-yellow-600 border-yellow-400/50' },
  best_value: { icon: BadgePercent, label: 'Цена/Качество', className: 'bg-cyan-400/20 text-cyan-600 border-cyan-400/50' },
  customer_service_star: { icon: HeartHandshake, label: 'Топ обслужване', className: 'bg-orange-400/20 text-orange-600 border-orange-400/50' },
  // Trust Badges
  photos_verified: { icon: BadgeCheck, label: 'Проверени снимки', className: 'bg-gray-400/20 text-gray-600 border-gray-400/50' },
  fast_response: { icon: Rabbit, label: 'Бърз отклик', className: 'bg-lime-400/20 text-lime-600 border-lime-400/50' },
  punctual_partner: { icon: Clock, label: 'Точност', className: 'bg-sky-400/20 text-sky-600 border-sky-400/50' },
  // Special Badges
  elite_partner: { icon: Diamond, label: 'Елитен партньор', className: 'bg-primary/10 text-primary border-primary/50 shadow-[0_0_8px_hsl(var(--primary))]' },
  eco_friendly: { icon: Leaf, label: 'Еко Салон', className: 'bg-green-500/20 text-green-700 border-green-500/50' },
  trendsetter: { icon: Wand2, label: 'Моден лидер', className: 'bg-fuchsia-400/20 text-fuchsia-600 border-fuchsia-400/50' },
  business_plus: { icon: Crown, label: 'Premium Salon', className: 'bg-gradient-to-r from-amber-200 to-yellow-400 text-yellow-900 border-yellow-500 shadow-md font-semibold' },
};

function getDynamicBadges(salon: Salon): BadgeType[] {
  const dynamicBadges: BadgeType[] = [];

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const createdAtDate = salon.createdAt ? new Date(salon.createdAt) : null;
  const isNew = createdAtDate && createdAtDate > sevenDaysAgo;

  if (isNew) {
    dynamicBadges.push('newly_listed');
  }

  if (salon.rating && salon.reviewCount && salon.rating >= 4.5 && salon.reviewCount >= 10) {
    dynamicBadges.push('top_rated');
  }

  if (salon.isVerified) {
    dynamicBadges.push('verified');
  }
  
  const isPromoted = salon.promotion?.isActive && salon.promotion.expiresAt && isFuture(new Date(salon.promotion.expiresAt));
  if(isPromoted) {
      dynamicBadges.push('premium_partner');
  }

  if (salon.isBusinessPlus) {
      // Business+ gets the Premium Salon badge
      dynamicBadges.push('business_plus');
  }

  // Combine dynamic badges with manually assigned ones, ensuring no duplicates
  return [...new Set([...dynamicBadges, ...(salon.badges || [])])];
}


import React from 'react';

export const SalonCard = React.memo(function SalonCard({ salon, isFavoriteMode = false, onToggleFavorite }: SalonCardProps) {
  const handleUnfavoriteClick = () => {
    if (onToggleFavorite && salon.id) {
      onToggleFavorite(salon.id, true);
    }
  };

  const salonNameToSlug = (name?: string, id?: string) => {
    if (!name || !id) return 'unknown-salon';
    return `${name.replace(/\s+/g, '_')}_${id}`;
  };
  
  const displayImage = salon.heroImage || 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp';
  
  const allBadges = getDynamicBadges(salon);

  return (
    <Card className="card-hover-lift rounded-2xl border border-border/70 hover:border-primary/40 flex flex-col h-full relative overflow-hidden bg-card/80 backdrop-blur-sm group">
      <CardHeader className="p-0 overflow-hidden relative">
        <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`} aria-label={`Вижте детайли за ${salon.name}`}>
          <div className="relative h-52 w-full overflow-hidden bg-muted/40">
            <Image
              src={displayImage}
              alt={`Снимка на салон ${salon.name} в град ${salon.city}`}
              fill={true}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
              data-ai-hint="salon exterior modern"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />
            
            {/* Rating pill on image corner */}
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-semibold shadow-sm">
              <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
              <span>{(salon.rating || 0).toFixed(1)}</span>
              <span className="text-white/70 font-normal">({salon.reviewCount || 0})</span>
            </div>
          </div>
        </Link>
      </CardHeader>
      <CardContent className="p-5 flex-grow flex flex-col justify-between">
        <div>
          <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`} className="block">
            <CardTitle className="mb-2 text-xl font-bold tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-1">
              {salon.name}
            </CardTitle>
          </Link>

          {allBadges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              {allBadges.map((badgeKey) => {
                const badge = badgeInfo[badgeKey];
                if (!badge) return null;
                return (
                  <TooltipProvider key={badgeKey}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="outline" className={`py-0.5 px-2 text-xs font-medium cursor-pointer rounded-lg ${badge.className || ''}`}>
                          <badge.icon className="h-3 w-3 mr-1 inline-block" />
                          <span className="text-[11px]">{badge.label}</span>
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{badge.label}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )
              })}
            </div>
          )}

          <p className="mb-3 text-sm text-muted-foreground line-clamp-2 leading-relaxed">
            {salon.description || 'Няма въведено описание за този салон.'}
          </p>
        </div>

        <div className="flex items-center text-sm text-muted-foreground pt-2 border-t border-border/40 mt-auto">
          <MapPin className="mr-1.5 h-4 w-4 text-primary shrink-0" />
          <span className="truncate">{salon.city}{salon.neighborhood ? `, ${salon.neighborhood}` : ''}</span>
        </div>
      </CardContent>
      <CardFooter className="p-5 pt-0">
        {isFavoriteMode ? (
          <Button onClick={handleUnfavoriteClick} variant="outline" className="w-full rounded-xl hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors">
            <HeartOff className="mr-2 h-4 w-4" />
            Премахни от любими
          </Button>
        ) : (
          <Button asChild className="w-full rounded-xl font-semibold shadow-sm hover:shadow-md transition-all">
            <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`}>Виж Повече</Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
});

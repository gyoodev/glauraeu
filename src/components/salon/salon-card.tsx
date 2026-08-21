'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { Salon, BadgeType } from '@/types';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Star, 
  MapPin, 
  Gift, 
  Heart, 
  HeartOff, 
  Sparkles, 
  Award, 
  ShieldCheck, 
  CalendarCheck, 
  Crown, 
  CalendarCheck2, 
  Flame, 
  PartyPopper, 
  Gem, 
  BadgePercent, 
  HeartHandshake, 
  BadgeCheck, 
  Rabbit, 
  Clock, 
  Diamond, 
  Leaf, 
  Wand2,
  ArrowRight,
  Zap
} from 'lucide-react';
import { isFuture } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { AnimeHeartButton } from '@/components/ui/AnimeInteractive';

interface SalonCardProps {
  salon: Salon;
  isFavoriteMode?: boolean;
  onToggleFavorite?: (salonId: string, isCurrentlyFavorite: boolean) => void;
  isFavorite?: boolean;
}

const badgeInfo: Record<BadgeType, { icon: React.ElementType; label: string; className: string }> = {
  // Original Badges
  top_rated: { icon: Award, label: 'Топ Рейтинг', className: 'bg-amber-400/15 text-amber-600 dark:text-amber-400 border-amber-400/40' },
  client_favorite: { icon: Star, label: 'Любимец', className: 'bg-rose-400/15 text-rose-600 dark:text-rose-400 border-rose-400/40' },
  verified: { icon: ShieldCheck, label: 'Потвърден', className: 'bg-blue-400/15 text-blue-600 dark:text-blue-400 border-blue-400/40' },
  premium_partner: { icon: Crown, label: 'Промоция', className: 'bg-purple-400/15 text-purple-600 dark:text-purple-400 border-purple-400/40' },
  newly_listed: { icon: Sparkles, label: 'Нов', className: 'bg-teal-400/15 text-teal-600 dark:text-teal-400 border-teal-400/40' },
  excellent_service: { icon: CalendarCheck, label: 'Топ обслужване', className: 'bg-emerald-400/15 text-emerald-600 dark:text-emerald-400 border-emerald-400/40' },
  // Activity Badges
  consistent_partner: { icon: CalendarCheck2, label: 'Последователен', className: 'bg-indigo-400/15 text-indigo-600 dark:text-indigo-400 border-indigo-400/40' },
  most_booked_month: { icon: Flame, label: 'Най-резервиран', className: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40' },
  reservations_100: { icon: PartyPopper, label: '100+ Резервации', className: 'bg-pink-400/15 text-pink-600 dark:text-pink-400 border-pink-400/40' },
  // Quality Badges
  gold_rating: { icon: Gem, label: 'Златен рейтинг', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40' },
  best_value: { icon: BadgePercent, label: 'Цена/Качество', className: 'bg-cyan-400/15 text-cyan-600 dark:text-cyan-400 border-cyan-400/40' },
  customer_service_star: { icon: HeartHandshake, label: 'Любезно отношение', className: 'bg-orange-400/15 text-orange-600 dark:text-orange-400 border-orange-400/40' },
  // Trust Badges
  photos_verified: { icon: BadgeCheck, label: 'Реални снимки', className: 'bg-muted text-muted-foreground border-border/70' },
  fast_response: { icon: Rabbit, label: 'Бърз отговор', className: 'bg-lime-400/15 text-lime-600 dark:text-lime-400 border-lime-400/40' },
  punctual_partner: { icon: Clock, label: 'Точност', className: 'bg-sky-400/15 text-sky-600 dark:text-sky-400 border-sky-400/40' },
  // Special Badges
  elite_partner: { icon: Diamond, label: 'Елитен Партньор', className: 'bg-primary/15 text-primary border-primary/40 shadow-sm' },
  eco_friendly: { icon: Leaf, label: 'Еко Салон', className: 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/40' },
  trendsetter: { icon: Wand2, label: 'Моден лидер', className: 'bg-fuchsia-400/15 text-fuchsia-600 dark:text-fuchsia-400 border-fuchsia-400/40' },
  business_plus: { icon: Crown, label: 'Бизнес+ Премиум', className: 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-amber-600 dark:text-amber-400 border-amber-500/40 shadow-sm font-bold' },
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

  if (salon.rating && salon.reviewCount && salon.rating >= 4.5 && salon.reviewCount >= 5) {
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
      dynamicBadges.push('business_plus');
  }

  return [...new Set([...dynamicBadges, ...(salon.badges || [])])];
}

export const SalonCard = React.memo(function SalonCard({ 
  salon, 
  isFavoriteMode = false, 
  onToggleFavorite,
  isFavorite = false,
}: SalonCardProps) {
  const handleUnfavoriteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggleFavorite && salon.id) {
      onToggleFavorite(salon.id, true);
    }
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggleFavorite && salon.id) {
      onToggleFavorite(salon.id, isFavorite);
    }
  };

  const salonNameToSlug = (name?: string, id?: string) => {
    if (!name || !id) return 'unknown-salon';
    return `${name.replace(/\s+/g, '_')}_${id}`;
  };
  
  const displayImage = salon.heroImage || 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp';
  const allBadges = getDynamicBadges(salon);
  const hasLastMinute = salon.lastMinuteOffer?.isActive && salon.lastMinuteOffer.expiresAt && new Date(salon.lastMinuteOffer.expiresAt) > new Date();

  return (
    <Card className="rounded-3xl border border-border/70 hover:border-primary/40 flex flex-col h-full relative overflow-hidden bg-card/85 backdrop-blur-xl shadow-md hover:shadow-2xl transition-all duration-300 group hover:-translate-y-1">
      {/* Top Banner if Last Minute Offer */}
      {hasLastMinute && (
        <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[11px] font-extrabold py-1 px-3 flex items-center justify-center gap-1.5 shadow-sm tracking-wide z-10">
          <Zap className="h-3.5 w-3.5 fill-white animate-bounce" />
          <span>Last Minute: -{salon.lastMinuteOffer?.discountPercentage}%</span>
        </div>
      )}

      <CardHeader className="p-0 overflow-hidden relative">
        <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`} aria-label={`Вижте детайли за ${salon.name}`}>
          <div className="relative h-52 sm:h-56 w-full overflow-hidden bg-muted/40">
            <Image
              src={displayImage}
              alt={`Снимка на салон ${salon.name} в град ${salon.city}`}
              fill={true}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
              data-ai-hint="salon exterior modern"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
            
            {/* Rating Pill on bottom left */}
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md text-white text-xs font-bold shadow-md">
              <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
              <span>{(salon.rating || 0).toFixed(1)}</span>
              <span className="text-white/70 font-medium text-[11px]">({salon.reviewCount || 0})</span>
            </div>

            {/* Favorite toggle button on top right */}
            {onToggleFavorite && (
              <div className="absolute top-3 right-3 z-10">
                <AnimeHeartButton
                  isFavorite={isFavorite}
                  onToggle={(nextState) => {
                    if (salon.id) {
                      onToggleFavorite(salon.id, !nextState);
                    }
                  }}
                  className="bg-black/50 hover:bg-black/75 backdrop-blur-md shadow-md"
                  size={16}
                />
              </div>
            )}
          </div>
        </Link>
      </CardHeader>

      <CardContent className="p-5 sm:p-6 flex-grow flex flex-col justify-between space-y-4">
        <div className="space-y-2.5">
          <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`} className="block">
            <CardTitle className="text-lg sm:text-xl font-extrabold tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-1">
              {salon.name}
            </CardTitle>
          </Link>

          {/* Badges Carousel / Tags */}
          {allBadges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {allBadges.slice(0, 3).map((badgeKey) => {
                const badge = badgeInfo[badgeKey];
                if (!badge) return null;
                return (
                  <Badge key={badgeKey} variant="outline" className={`py-0.5 px-2.5 text-[10px] font-bold rounded-full border ${badge.className || ''}`}>
                    <badge.icon className="h-3 w-3 mr-1 inline-block" />
                    <span>{badge.label}</span>
                  </Badge>
                );
              })}
              {allBadges.length > 3 && (
                <span className="text-[10px] font-bold text-muted-foreground">+{allBadges.length - 3}</span>
              )}
            </div>
          )}

          <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-relaxed">
            {salon.description || 'Няма въведено описание за този салон.'}
          </p>
        </div>

        {/* Location & City footer info */}
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-border/40">
          <div className="flex items-center truncate">
            <MapPin className="mr-1.5 h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate font-medium">{salon.city}{salon.neighborhood ? `, ${salon.neighborhood}` : ''}</span>
          </div>
          {salon.workingMethod === 'appointment' && (
            <Badge variant="secondary" className="text-[10px] font-semibold rounded-md px-1.5 py-0.5 bg-muted/60">
              С час
            </Badge>
          )}
        </div>
      </CardContent>

      <CardFooter className="p-5 sm:p-6 pt-0">
        {isFavoriteMode ? (
          <Button 
            onClick={handleUnfavoriteClick} 
            variant="outline" 
            className="w-full rounded-2xl text-xs font-bold hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors py-2.5"
          >
            <HeartOff className="mr-2 h-4 w-4" />
            Премахни от любими
          </Button>
        ) : (
          <Button 
            asChild 
            className="w-full rounded-2xl font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all py-2.5"
          >
            <Link href={`/salons/${salonNameToSlug(salon.name, salon.id)}`}>
              Виж Салона <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
});

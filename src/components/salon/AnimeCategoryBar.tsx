'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Scissors, Sparkles, Heart, Flame, Smile, Crown, Eye } from 'lucide-react';
import { animatePop } from '@/lib/anime-utils';

interface AnimeCategoryBarProps {
  onSelectCategory?: (category: string) => void;
  selectedCategory?: string;
}

const CATEGORIES = [
  { id: 'all', name: 'Всички услуги', icon: Sparkles, color: 'from-purple-500 to-indigo-500' },
  { id: 'hair', name: 'Фризьорски услуги', icon: Scissors, color: 'from-pink-500 to-rose-500' },
  { id: 'nails', name: 'Маникюр & Педикюр', icon: Heart, color: 'from-fuchsia-500 to-pink-500' },
  { id: 'spa', name: 'Масажи & СПА', icon: Smile, color: 'from-teal-500 to-emerald-500' },
  { id: 'face', name: 'Козметични процедури', icon: Eye, color: 'from-violet-500 to-purple-500' },
  { id: 'barber', name: 'Бръснарски услуги', icon: Crown, color: 'from-amber-500 to-orange-500' },
  { id: 'promo', name: 'Last Minute Оферти', icon: Flame, color: 'from-red-500 to-pink-600', badge: 'ТОП' },
];

export function AnimeCategoryBar({
  onSelectCategory,
  selectedCategory = 'all',
}: AnimeCategoryBarProps) {
  const router = useRouter();

  const handlePillClick = (catId: string, e: React.MouseEvent<HTMLButtonElement>) => {
    animatePop(e.currentTarget);

    if (onSelectCategory) {
      onSelectCategory(catId);
      return;
    }

    // Default behavior (used on /salons and anywhere else): navigate to the
    // catalog. The catalog reads `category` from the URL and applies the
    // matching service filter.
    if (catId === 'all') {
      router.push('/salons');
    } else {
      router.push(`/salons?category=${encodeURIComponent(catId)}`);
    }
  };

  return (
    <div className="w-full my-6 overflow-x-auto no-scrollbar py-2">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-max px-1">
        {CATEGORIES.map((cat, index) => {
          const Icon = cat.icon;
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={(e) => handlePillClick(cat.id, e)}
              aria-pressed={isSelected}
              // The reveal is pure CSS (see globals.css) so the pills can never
              // be left stuck at opacity 0 / non-interactive if JS is slow or an
              // animation is cancelled by a StrictMode remount.
              style={{ animationDelay: `${150 + index * 40}ms` }}
              className={`category-pill category-pill-enter group relative flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all duration-300 border ${
                isSelected
                  ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/25 scale-[1.03]'
                  : 'bg-card/70 hover:bg-card text-foreground/80 hover:text-foreground border-border/60 hover:border-primary/40 hover:shadow-sm'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-lg flex items-center justify-center transition-transform group-hover:rotate-6 ${
                  isSelected ? 'text-primary-foreground' : 'text-primary'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span>{cat.name}</span>
              {cat.badge && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-500 text-white uppercase tracking-wider animate-pulse">
                  {cat.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

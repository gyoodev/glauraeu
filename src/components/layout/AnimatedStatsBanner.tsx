'use client';

import React, { useEffect, useRef, useState } from 'react';
import { animate, stagger, remove } from 'animejs';
import { Sparkles, CalendarCheck, ShieldCheck, HeartHandshake, Award } from 'lucide-react';
import { animatePop } from '@/lib/anime-utils';

interface StatItem {
  id: string;
  label: string;
  sublabel: string;
  targetValue: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bgColor: string;
}

const STATS_DATA: StatItem[] = [
  {
    id: 'salons',
    label: 'Проверени салона',
    sublabel: 'в цяла България',
    targetValue: 520,
    suffix: '+',
    icon: Award,
    color: 'text-purple-600 dark:text-purple-400',
    bgColor: 'bg-purple-500/10 border-purple-500/20',
  },
  {
    id: 'bookings',
    label: 'Успешни резервации',
    sublabel: 'през платформата',
    targetValue: 48500,
    suffix: '+',
    icon: CalendarCheck,
    color: 'text-pink-600 dark:text-pink-400',
    bgColor: 'bg-pink-500/10 border-pink-500/20',
  },
  {
    id: 'rating',
    label: 'Средна оценка',
    sublabel: 'от реални клиенти',
    targetValue: 4.9,
    decimals: 1,
    suffix: ' / 5.0',
    icon: Sparkles,
    color: 'text-amber-500 dark:text-amber-400',
    bgColor: 'bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'satisfaction',
    label: 'Доволни клиенти',
    sublabel: 'препоръчват Glaura',
    targetValue: 99.4,
    decimals: 1,
    suffix: '%',
    icon: HeartHandshake,
    color: 'text-emerald-600 dark:text-emerald-400',
    bgColor: 'bg-emerald-500/10 border-emerald-500/20',
  },
];

export function AnimatedStatsBanner() {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);
  const [displayValues, setDisplayValues] = useState<Record<string, number>>({
    salons: 0,
    bookings: 0,
    rating: 0,
    satisfaction: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          // Guard with a ref (not state) so the effect is never re-run and the
          // entrance animation is never cancelled while it is still playing.
          if (!entry.isIntersecting || hasAnimatedRef.current) return;
          hasAnimatedRef.current = true;

          // 1. Anime.js Staggered Entrance of the Stat Cards
          const cards = el.querySelectorAll('.stat-card');
          animate(cards, {
            opacity: [0, 1],
            translateY: [35, 0],
            scale: [0.92, 1],
            delay: stagger(120, { start: 100 }),
            duration: 800,
            ease: 'outBack',
          });

          // 2. Anime.js Number Counter Animation
          const countersObj = {
            salons: 0,
            bookings: 0,
            rating: 0,
            satisfaction: 0,
          };

          animate(countersObj, {
            salons: 520,
            bookings: 48500,
            rating: 4.9,
            satisfaction: 99.4,
            duration: 2200,
            ease: 'outExpo',
            onUpdate: () => {
              setDisplayValues({
                salons: Math.round(countersObj.salons),
                bookings: Math.round(countersObj.bookings),
                rating: Number(countersObj.rating.toFixed(1)),
                satisfaction: Number(countersObj.satisfaction.toFixed(1)),
              });
            },
          });
        });
      },
      { threshold: 0.2 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (el) {
        const cards = el.querySelectorAll('.stat-card');
        cards.forEach((c) => remove(c));
      }
    };
  }, []);

  const handleCardHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const icon = e.currentTarget.querySelector('.stat-icon');
    if (icon) {
      animatePop(icon);
    }
  };

  return (
    <section
      ref={containerRef}
      className="my-14 relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10 bg-gradient-to-b from-card/80 via-card/50 to-muted/20 backdrop-blur-xl border border-border/60 shadow-xl"
    >
      <div className="text-center max-w-2xl mx-auto mb-8">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-3">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Надеждна платформа за красота</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Защо хиляди потребители избират Glaura
        </h2>
        <p className="text-sm sm:text-base text-muted-foreground mt-2">
          Улесняваме откриването на първокласни бюти специалисти и бързото запазване на час.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {STATS_DATA.map((stat) => {
          const Icon = stat.icon;
          const currentVal = displayValues[stat.id] ?? 0;
          const formattedVal =
            stat.decimals !== undefined
              ? currentVal.toFixed(stat.decimals)
              : currentVal.toLocaleString('bg-BG');

          return (
            <div
              key={stat.id}
              onMouseEnter={handleCardHover}
              className={`stat-card opacity-0 group relative flex flex-col items-center text-center p-5 sm:p-6 rounded-2xl border transition-all duration-300 hover:shadow-lg hover:-translate-y-1 ${stat.bgColor}`}
            >
              <div
                className={`stat-icon w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 bg-background shadow-sm border border-border/50 transition-transform duration-300 group-hover:scale-110 ${stat.color}`}
              >
                <Icon className="w-6 h-6" />
              </div>

              <div className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground">
                {stat.prefix}
                {formattedVal}
                <span className="text-primary text-xl sm:text-2xl font-bold ml-0.5">
                  {stat.suffix}
                </span>
              </div>

              <div className="font-bold text-sm sm:text-base text-foreground mt-1.5">
                {stat.label}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {stat.sublabel}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

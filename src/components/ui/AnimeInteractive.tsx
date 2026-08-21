'use client';

import React, { useRef, useState } from 'react';
import { animate, set, remove, random, stagger } from 'animejs';
import { Heart } from 'lucide-react';
import { animatePop } from '@/lib/anime-utils';

interface AnimeHeartButtonProps {
  isFavorite?: boolean;
  onToggle?: (nextState: boolean) => void;
  className?: string;
  size?: number;
}

export function AnimeHeartButton({
  isFavorite = false,
  onToggle,
  className = '',
  size = 20,
}: AnimeHeartButtonProps) {
  const [favorite, setFavorite] = useState(isFavorite);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sparklesRef = useRef<HTMLSpanElement>(null);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const nextState = !favorite;
    setFavorite(nextState);
    if (onToggle) onToggle(nextState);

    // 1. Pop the heart button with Anime.js
    if (buttonRef.current) {
      animatePop(buttonRef.current);
    }

    // 2. Burst micro-particles if favorited
    if (nextState && sparklesRef.current) {
      const particles = sparklesRef.current.querySelectorAll('.heart-particle');
      set(particles, {
        opacity: 1,
        scale: 0.2,
        translateX: 0,
        translateY: 0,
      });

      particles.forEach((p) => {
        animate(p, {
          translateX: random(-28, 28),
          translateY: random(-28, 28),
          scale: [0.2, 1.2, 0],
          opacity: [1, 1, 0],
          ease: 'outExpo',
          duration: 450,
        });
      });
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      aria-label={favorite ? 'Премахни от любими' : 'Добави в любими'}
      className={`relative inline-flex items-center justify-center p-2 rounded-full transition-colors ${
        favorite
          ? 'text-pink-500 bg-pink-500/10 hover:bg-pink-500/20'
          : 'text-muted-foreground/80 hover:text-pink-500 hover:bg-pink-500/10'
      } ${className}`}
    >
      <Heart
        className={`transition-transform duration-200 ${
          favorite ? 'fill-pink-500 scale-110' : 'scale-100'
        }`}
        style={{ width: size, height: size }}
      />

      {/* Burst particles */}
      <span ref={sparklesRef} className="absolute inset-0 pointer-events-none flex items-center justify-center">
        <span className="heart-particle absolute w-1.5 h-1.5 rounded-full bg-pink-500 opacity-0" />
        <span className="heart-particle absolute w-1.5 h-1.5 rounded-full bg-rose-400 opacity-0" />
        <span className="heart-particle absolute w-1 h-1 rounded-full bg-purple-400 opacity-0" />
        <span className="heart-particle absolute w-1 h-1 rounded-full bg-amber-300 opacity-0" />
        <span className="heart-particle absolute w-1.5 h-1.5 rounded-full bg-pink-400 opacity-0" />
        <span className="heart-particle absolute w-1 h-1 rounded-full bg-fuchsia-400 opacity-0" />
      </span>
    </button>
  );
}

interface AnimeStaggerGridProps {
  children: React.ReactNode;
  className?: string;
  itemSelector?: string;
  delay?: number;
  triggerKey?: any;
}

export function AnimeStaggerGrid({
  children,
  className = '',
  itemSelector = '.anime-grid-item',
  delay = 50,
  triggerKey,
}: AnimeStaggerGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;

    const items = el.querySelectorAll(itemSelector);
    if (!items || items.length === 0) return;

    animate(items, {
      opacity: [0, 1],
      translateY: [20, 0],
      scale: [0.96, 1],
      delay: stagger(delay, { start: 60 }),
      duration: 650,
      ease: 'outCubic',
    });

    return () => {
      items.forEach((item) => remove(item));
    };
  }, [triggerKey, delay, itemSelector]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

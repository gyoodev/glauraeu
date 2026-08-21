'use client';

import { useEffect, useRef } from 'react';
import { animate, createTimeline, stagger, set, remove, random } from 'animejs';

export { animate, createTimeline, stagger, set, remove, random };

/**
 * Universal anime adapter for clean component usage
 */
export function anime(params: Record<string, any>) {
  if (typeof window === 'undefined') return null;
  const { targets, ...rest } = params;
  if (!targets) return null;
  return animate(targets, rest);
}

anime.stagger = stagger;
anime.set = set;
anime.remove = remove;
anime.random = random;
anime.timeline = createTimeline;

/**
 * Reusable Anime.js animation presets & helpers
 */

// Staggered fade in & slide up for list / grid elements
export function animateStagger(
  targets: any,
  options?: Record<string, any>
) {
  if (typeof window === 'undefined' || !targets) return;
  return animate(targets, {
    opacity: [0, 1],
    translateY: [24, 0],
    scale: [0.96, 1],
    delay: stagger(60, { start: 100 }),
    duration: 700,
    ease: 'outCubic',
    ...options,
  });
}

// Gentle continuous floating animation for decorative badges / orbs / icons
export function animateFloating(
  targets: any,
  options?: { translateY?: [number, number]; rotate?: [number, number]; duration?: number }
) {
  if (typeof window === 'undefined' || !targets) return;
  return animate(targets, {
    translateY: options?.translateY || [-6, 6],
    rotate: options?.rotate || [-2, 2],
    duration: options?.duration || 3000,
    alternate: true,
    loop: true,
    ease: 'inOutSine',
  });
}

// Ambient breathing glow pulse for buttons / bubbles
export function animateGlowPulse(
  targets: any,
  options?: Record<string, any>
) {
  if (typeof window === 'undefined' || !targets) return;
  return animate(targets, {
    scale: [1, 1.05, 1],
    duration: 2600,
    loop: true,
    ease: 'inOutQuad',
    ...options,
  });
}

// Spring pop / bounce micro-interaction for clicks / likes / badges
export function animatePop(
  targets: any,
  options?: Record<string, any>
) {
  if (typeof window === 'undefined' || !targets) return;
  return animate(targets, {
    scale: [0.85, 1.2, 1],
    duration: 450,
    ease: 'outBack',
    ...options,
  });
}

// Animated number counter
export function animateCounter(
  targetObj: { value: number },
  endValue: number,
  onUpdate: (val: number) => void,
  options?: { duration?: number }
) {
  if (typeof window === 'undefined') return;
  return animate(targetObj, {
    value: endValue,
    duration: options?.duration || 2000,
    ease: 'outExpo',
    onUpdate: () => {
      onUpdate(targetObj.value);
    },
  });
}

/**
 * Custom Hook: useInViewAnime
 * Triggers an Anime.js animation as soon as the target element enters the viewport
 */
export function useInViewAnime<T extends HTMLElement = HTMLDivElement>(
  animeOptions: (element: T) => Record<string, any> | void,
  observerOptions?: IntersectionObserverInit
) {
  const elementRef = useRef<T | null>(null);
  const animationRef = useRef<any>(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || typeof window === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasAnimatedRef.current) {
            hasAnimatedRef.current = true;
            const params = animeOptions(el);
            if (params) {
              animationRef.current = animate(el, params);
            }
          }
        });
      },
      {
        threshold: 0.15,
        ...observerOptions,
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (el) {
        remove(el);
      }
    };
  }, [animeOptions, observerOptions]);

  return elementRef;
}

/**
 * Custom Hook: useAnimeFloating
 * Adds a continuous floating / breathing animation to a ref
 */
export function useAnimeFloating<T extends HTMLElement = HTMLDivElement>(
  options?: { translateY?: [number, number]; rotate?: [number, number]; duration?: number }
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;

    const anim = animateFloating(el, options);

    return () => {
      if (el) {
        remove(el);
      }
    };
  }, [options]);

  return ref;
}

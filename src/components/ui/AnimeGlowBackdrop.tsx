'use client';

import React, { useEffect, useRef } from 'react';
import { animate, remove, random } from 'animejs';

interface AnimeGlowBackdropProps {
  className?: string;
}

export function AnimeGlowBackdrop({ className = '' }: AnimeGlowBackdropProps) {
  const orb1Ref = useRef<HTMLDivElement>(null);
  const orb2Ref = useRef<HTMLDivElement>(null);
  const orb3Ref = useRef<HTMLDivElement>(null);
  const sparklesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Orb 1: Lavender/Purple smooth floating aura
    if (orb1Ref.current) {
      animate(orb1Ref.current, {
        translateX: [-40, 40],
        translateY: [-30, 30],
        scale: [0.9, 1.15],
        duration: 5000,
        alternate: true,
        loop: true,
        ease: 'inOutSine',
      });
    }

    // Orb 2: Pink/Rose radiant aura
    if (orb2Ref.current) {
      animate(orb2Ref.current, {
        translateX: [50, -30],
        translateY: [40, -20],
        scale: [1.2, 0.85],
        duration: 5500,
        alternate: true,
        loop: true,
        ease: 'inOutSine',
      });
    }

    // Orb 3: Center soft violet halo
    if (orb3Ref.current) {
      animate(orb3Ref.current, {
        translateY: [-25, 25],
        opacity: [0.25, 0.5],
        duration: 4000,
        alternate: true,
        loop: true,
        ease: 'inOutQuad',
      });
    }

    // Subtle floating sparkles
    if (sparklesRef.current) {
      const sparkleElements = sparklesRef.current.querySelectorAll('.anime-sparkle');
      sparkleElements.forEach((el, index) => {
        animate(el, {
          translateY: [random(-15, -5), random(5, 15)],
          translateX: [random(-10, 0), random(0, 10)],
          scale: [0.6, 1.4],
          opacity: [0.2, 0.85],
          duration: 1800 + index * 300,
          alternate: true,
          loop: true,
          ease: 'inOutSine',
        });
      });
    }

    return () => {
      if (orb1Ref.current) remove(orb1Ref.current);
      if (orb2Ref.current) remove(orb2Ref.current);
      if (orb3Ref.current) remove(orb3Ref.current);
      if (sparklesRef.current) {
        const sparkleElements = sparklesRef.current.querySelectorAll('.anime-sparkle');
        sparkleElements.forEach((el) => remove(el));
      }
    };
  }, []);

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none -z-10 ${className}`}
      aria-hidden="true"
    >
      {/* Lavender / Purple Glow Orb */}
      <div
        ref={orb1Ref}
        className="absolute -top-20 -left-20 w-[380px] h-[380px] md:w-[540px] md:h-[540px] rounded-full bg-gradient-to-br from-purple-500/20 via-primary/15 to-transparent blur-3xl"
      />

      {/* Pink / Rose Radiant Orb */}
      <div
        ref={orb2Ref}
        className="absolute top-1/4 -right-24 w-[340px] h-[340px] md:w-[500px] md:h-[500px] rounded-full bg-gradient-to-bl from-pink-500/15 via-rose-400/10 to-transparent blur-3xl"
      />

      {/* Center Soft Violet Halo */}
      <div
        ref={orb3Ref}
        className="absolute bottom-10 left-1/3 w-[300px] h-[300px] md:w-[460px] md:h-[460px] rounded-full bg-gradient-to-tr from-violet-600/10 via-fuchsia-400/10 to-transparent blur-3xl"
      />

      {/* Micro Sparkle Accents */}
      <div ref={sparklesRef} className="absolute inset-0">
        <div className="anime-sparkle absolute top-12 left-1/4 w-2 h-2 rounded-full bg-primary/40 blur-[1px]" />
        <div className="anime-sparkle absolute top-28 right-1/3 w-2.5 h-2.5 rounded-full bg-pink-400/50 blur-[1px]" />
        <div className="anime-sparkle absolute top-1/2 left-12 w-1.5 h-1.5 rounded-full bg-purple-400/40 blur-[1px]" />
        <div className="anime-sparkle absolute bottom-24 right-1/4 w-2 h-2 rounded-full bg-primary/50 blur-[1px]" />
        <div className="anime-sparkle absolute bottom-1/3 left-2/3 w-3 h-3 rounded-full bg-pink-300/40 blur-[1px]" />
      </div>
    </div>
  );
}

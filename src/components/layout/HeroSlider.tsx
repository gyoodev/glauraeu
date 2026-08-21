"use client"

import * as React from "react"
import { useEffect, useRef } from "react"
import Image from "next/image"
import Link from "next/link"
import { animate, createTimeline, set } from "animejs"

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Sparkles } from "lucide-react"

export interface Slide {
  id: string;
  imageUrl: string;
  altText: string;
  title: string;
  subtitle?: string;
  buttonText: string;
  buttonLink: string;
  dataAiHint: string;
  priority?: boolean;
  titleColor?: string;
  subtitleColor?: string;
  buttonVariant?: "default" | "secondary" | "outline" | "ghost" | "link" | "destructive";
  textAlign?: "left" | "center" | "right";
}

interface HeroSliderProps {
  slides: Slide[];
}

export function HeroSlider({ slides }: HeroSliderProps) {
  const [api, setApi] = React.useState<CarouselApi>();
  const containerRef = useRef<HTMLDivElement>(null);

  // Animate active slide text elements using Anime.js
  const animateSlideContent = React.useCallback((slideIndex: number) => {
    if (typeof window === 'undefined' || !containerRef.current) return;

    const items = containerRef.current.querySelectorAll('.hero-slide-item');
    const activeItem = items[slideIndex];
    if (!activeItem) return;

    const badge = activeItem.querySelector('.hero-badge');
    const title = activeItem.querySelector('.hero-title');
    const subtitle = activeItem.querySelector('.hero-subtitle');
    const btn = activeItem.querySelector('.hero-btn');

    const validElements = [badge, title, subtitle, btn].filter(Boolean) as HTMLElement[];
    if (validElements.length === 0) return;

    // Reset initial state
    validElements.forEach((el) => {
      set(el, { opacity: 0, translateY: 25 });
    });

    // Staggered cinematic reveal with Anime.js v4 timeline
    const tl = createTimeline({
      defaults: { ease: 'outCubic' }
    });

    if (badge) {
      tl.add(badge, {
        opacity: [0, 1],
        translateY: [15, 0],
        scale: [0.85, 1],
        duration: 500,
      }, 50);
    }

    if (title) {
      tl.add(title, {
        opacity: [0, 1],
        translateY: [30, 0],
        duration: 700,
        ease: 'outExpo',
      }, 120);
    }

    if (subtitle) {
      tl.add(subtitle, {
        opacity: [0, 1],
        translateY: [20, 0],
        duration: 600,
      }, 240);
    }

    if (btn) {
      tl.add(btn, {
        opacity: [0, 1],
        translateY: [15, 0],
        scale: [0.92, 1],
        duration: 500,
        ease: 'outBack',
      }, 360);
    }
  }, []);

  useEffect(() => {
    if (!api) return;

    animateSlideContent(api.selectedScrollSnap());

    const onSelect = () => {
      animateSlideContent(api.selectedScrollSnap());
    };

    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api, animateSlideContent]);

  return (
    <div ref={containerRef} className="w-full relative">
      <Carousel
        setApi={setApi}
        opts={{
          align: "start",
          loop: true,
        }}
        className="w-full relative group"
        data-ai-hint="hero image slider"
      >
        <CarouselContent className="-ml-0">
          {slides.map((slide, index) => (
            <CarouselItem key={slide.id} className="pl-0 basis-full hero-slide-item">
              <div className="relative w-full h-[60vh] md:h-[72vh] lg:h-[520px] overflow-hidden rounded-3xl shadow-2xl border border-border/40">
                <Image
                  src={slide.imageUrl}
                  alt={slide.altText}
                  fill
                  priority={index === 0 || slide.priority}
                  sizes="100vw"
                  className="object-cover transition-transform duration-700 hover:scale-105"
                  data-ai-hint={slide.dataAiHint}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/30 backdrop-blur-[2px] flex items-center justify-center p-6 md:p-12">
                  <div
                    className={cn(
                      "max-w-2xl space-y-4 md:space-y-6 text-center flex flex-col items-center",
                      slide.textAlign === "left" && "text-left items-start md:mr-auto md:ml-0",
                      slide.textAlign === "right" && "text-right items-end md:ml-auto md:mr-0"
                    )}
                  >
                    <div className="hero-badge inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-md border border-white/30 shadow-sm">
                      <Sparkles className="w-3.5 h-3.5 text-pink-300 animate-spin-slow" />
                      <span>Премиум бюти платформа</span>
                    </div>

                    <h1
                      className={cn(
                        "hero-title text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black tracking-tight drop-shadow-lg leading-tight",
                        slide.titleColor || "text-white"
                      )}
                    >
                      {slide.title}
                    </h1>

                    {slide.subtitle && (
                      <p
                        className={cn(
                          "hero-subtitle text-base md:text-lg lg:text-xl max-w-xl font-medium leading-relaxed drop-shadow text-white/95",
                          slide.subtitleColor || "text-white/95"
                        )}
                      >
                        {slide.subtitle}
                      </p>
                    )}

                    <div className="hero-btn pt-2">
                      <Button
                        asChild
                        size="lg"
                        variant={slide.buttonVariant || "default"}
                        className="text-base md:text-lg py-3.5 px-9 rounded-2xl font-bold shadow-xl hover:shadow-primary/40 hover:scale-105 active:scale-95 transition-all duration-300 bg-primary hover:bg-primary/90 text-primary-foreground"
                      >
                        <Link href={slide.buttonLink}>{slide.buttonText}</Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex space-x-3 md:bottom-8 z-10">
          <CarouselPrevious className="static translate-x-0 translate-y-0 h-11 w-11 bg-white/90 hover:bg-white text-foreground shadow-lg backdrop-blur-md border border-border/50 hover:scale-110 active:scale-95 transition-all" />
          <CarouselNext className="static translate-x-0 translate-y-0 h-11 w-11 bg-white/90 hover:bg-white text-foreground shadow-lg backdrop-blur-md border border-border/50 hover:scale-110 active:scale-95 transition-all" />
        </div>
      </Carousel>
    </div>
  );
}

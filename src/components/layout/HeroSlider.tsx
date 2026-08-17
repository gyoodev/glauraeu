
"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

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
  return (
    <Carousel
      opts={{
        align: "start",
        loop: true,
      }}
      className="w-full relative group"
      data-ai-hint="hero image slider"
    >
      <CarouselContent className="-ml-0">
        {slides.map((slide, index) => (
          <CarouselItem key={slide.id} className="pl-0 basis-full">
            <div className="relative w-full h-[60vh] md:h-[72vh] lg:h-[520px] overflow-hidden rounded-2xl shadow-xl border border-border/40">
              <Image
                src={slide.imageUrl}
                alt={slide.altText}
                fill
                priority={index === 0 || slide.priority}
                sizes="100vw"
                className="object-cover"
                data-ai-hint={slide.dataAiHint}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/25 flex items-center justify-center p-6 md:p-12">
                <div
                  className={cn(
                    "max-w-2xl space-y-4 md:space-y-6 text-center flex flex-col items-center",
                    slide.textAlign === "left" && "text-left items-start md:mr-auto md:ml-0",
                    slide.textAlign === "right" && "text-right items-end md:ml-auto md:mr-0"
                  )}
                >
                  <h1
                    className={cn(
                      "text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight drop-shadow-md",
                      slide.titleColor || "text-white"
                    )}
                  >
                    {slide.title}
                  </h1>
                  {slide.subtitle && (
                    <p
                      className={cn(
                        "text-base md:text-lg lg:text-xl max-w-xl font-medium leading-relaxed drop-shadow",
                        slide.subtitleColor || "text-white/90"
                      )}
                    >
                      {slide.subtitle}
                    </p>
                  )}
                  <Button
                    asChild
                    size="lg"
                    variant={slide.buttonVariant || "default"}
                    className="text-base md:text-lg py-3 px-8 rounded-xl font-bold shadow-lg hover:shadow-primary/30 hover:scale-105 transition-all duration-300"
                  >
                    <Link href={slide.buttonLink}>{slide.buttonText}</Link>
                  </Button>
                </div>
              </div>
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex space-x-3 md:bottom-7 z-10">
        <CarouselPrevious className="static translate-x-0 translate-y-0 h-10 w-10 bg-white/90 hover:bg-white text-foreground shadow-md backdrop-blur-sm border border-border/50 hover:scale-105 transition-all" />
        <CarouselNext className="static translate-x-0 translate-y-0 h-10 w-10 bg-white/90 hover:bg-white text-foreground shadow-md backdrop-blur-sm border border-border/50 hover:scale-105 transition-all" />
      </div>
    </Carousel>
  );
}

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  Bot,
  SlidersHorizontal,
  ArrowRight,
  Loader2,
  Scissors,
  MapPin,
  Star,
  Clock,
  Tag,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Store,
  Compass
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import Image from 'next/image';
import { fetchApprovedSalons } from '@/lib/salonsCache';
import type { Salon, Service } from '@/types';

export interface MatchedSalonResult {
  salon: Salon;
  matchingServices: Service[];
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  matchedSalons?: MatchedSalonResult[];
  details?: {
    pastBookings?: string;
    trendingChoices?: string;
  };
}

interface PresetIdea {
  label: string;
  prompt: string;
  keywords: string[];
  city?: string;
  category?: string;
}

const PRESET_IDEAS: PresetIdea[] = [
  {
    label: "💇 Балеаж и терапия за коса в София",
    prompt: "Търся салон за модерен балеаж и възстановяваща терапия за коса в центъра на София.",
    keywords: ["балеаж", "боядисване", "терапия", "коса", "подстригване", "сешоар"],
    city: "София",
    category: "Фризьорски услуги"
  },
  {
    label: "💅 Дълготраен гел лак и елегантен маникюр",
    prompt: "Препоръчай ми високо оценен салон за маникюр, педикюр и дълготраен гел лак.",
    keywords: ["гел лак", "маникюр", "педикюр", "нокти", "ноктопластика"],
    category: "Маникюр и педикюр"
  },
  {
    label: "💆 Релаксиращ масаж и спа за лице",
    prompt: "Искам салон за релаксиращ цялостен масаж и хидратираща СПА процедура за лице.",
    keywords: ["масаж", "спа", "лице", "релакс", "терапия", "масажи"],
    category: "Масажи и СПА"
  },
  {
    label: "✂️ Мъжко подстригване и оформяне на брада",
    prompt: "Търся бръснарски салон за модерно мъжко подстригване, фейд и оформяне на брада.",
    keywords: ["мъжко", "подстригване", "брада", "бръснар", "fade", "бръснене"],
    category: "Бръснарски услуги"
  },
  {
    label: "👁️ Ламиниране на мигли и оформяне на вежди",
    prompt: "Препоръчай ми специалист за ламиниране на мигли, боядисване и оформяне на вежди.",
    keywords: ["мигли", "вежди", "ламиниране", "козметика", "миглопластика", "оформяне"],
    category: "Козметични услуги"
  },
  {
    label: "⭐ Най-високо оценени топ салони",
    prompt: "Покажи ми най-високо оценените салони с топ рейтинг и препоръчани услуги.",
    keywords: ["топ", "рейтинг", "салон", "красота", "качество"],
  }
];

const SESSION_STORAGE_KEY = 'glaura_assistant_messages_v2';
const DEFAULT_SALON_IMAGE = 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp';

function salonNameToSlug(name: string, id: string): string {
  return `${name.replace(/\s+/g, '_')}_${id}`;
}

function findMatchingSalons(
  salons: Salon[],
  queryText: string,
  presetKeywords?: string[],
  cityHint?: string
): MatchedSalonResult[] {
  if (!salons || salons.length === 0) return [];

  const lowerQuery = queryText.toLowerCase();

  // Extract Bulgarian cities
  const bulgarianCities = [
    'софия', 'пловдив', 'варна', 'бургас', 'русе',
    'стара загора', 'плевен', 'велико търново', 'благоевград', 'шумен', 'перник', 'сливен'
  ];

  let detectedCity = cityHint ? cityHint.toLowerCase() : '';
  if (!detectedCity) {
    for (const c of bulgarianCities) {
      if (lowerQuery.includes(c)) {
        detectedCity = c;
        break;
      }
    }
  }

  // Build search keyword set
  const keywords = new Set<string>();
  if (presetKeywords) {
    presetKeywords.forEach(k => keywords.add(k.toLowerCase()));
  }

  // Tokenize user query
  const stopWords = new Set([
    'търся', 'искам', 'добър', 'добра', 'добри', 'салон', 'салони', 'град', 'център',
    'центъра', 'моля', 'препоръчай', 'най', 'близо', 'във', 'със', 'като', 'които', 'който'
  ]);

  const queryTokens = lowerQuery
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !stopWords.has(w));

  queryTokens.forEach(t => keywords.add(t));

  const scoredSalons: { salon: Salon; matchingServices: Service[]; score: number }[] = [];

  for (const salon of salons) {
    let score = 0;
    const matchingServices: Service[] = [];
    const salonCity = (salon.city || '').toLowerCase();

    // City scoring
    if (detectedCity) {
      if (salonCity.includes(detectedCity)) {
        score += 20;
      } else {
        score -= 25; // Heavily penalize non-matching cities if a specific city was mentioned
      }
    }

    const salonName = salon.name.toLowerCase();
    const salonDesc = (salon.description || '').toLowerCase();

    for (const kw of keywords) {
      if (salonName.includes(kw)) score += 8;
      if (salonDesc.includes(kw)) score += 3;
    }

    // Match individual salon services
    if (salon.services && salon.services.length > 0) {
      for (const service of salon.services) {
        const sName = service.name.toLowerCase();
        const sCategory = (service.category || '').toLowerCase();
        const sDesc = (service.description || '').toLowerCase();

        let isMatch = false;
        for (const kw of keywords) {
          if (sName.includes(kw) || sCategory.includes(kw) || sDesc.includes(kw)) {
            isMatch = true;
            score += 12;
            break;
          }
        }

        if (isMatch) {
          matchingServices.push(service);
        }
      }
    }

    // Rating & Quality bonuses
    if (salon.rating) {
      score += (salon.rating * 2);
    }
    if (salon.isBusinessPlus) {
      score += 5;
    }
    if (salon.promotion?.isActive) {
      score += 6;
    }

    // Add candidate if matched
    if (matchingServices.length > 0 || (score > 12 && (!detectedCity || salonCity.includes(detectedCity)))) {
      const finalServices = matchingServices.length > 0
        ? matchingServices
        : (salon.services?.slice(0, 2) || []);

      scoredSalons.push({
        salon,
        matchingServices: finalServices.slice(0, 3),
        score
      });
    }
  }

  // Sort descending by score
  scoredSalons.sort((a, b) => b.score - a.score);

  // If matches were found, return top 3
  if (scoredSalons.length > 0) {
    return scoredSalons.slice(0, 3).map(item => ({
      salon: item.salon,
      matchingServices: item.matchingServices
    }));
  }

  // Fallback: Top rated salons (filtered by city if provided)
  const fallback = [...salons]
    .filter(s => !detectedCity || (s.city || '').toLowerCase().includes(detectedCity))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 3);

  return fallback.map(s => ({
    salon: s,
    matchingServices: (s.services || []).slice(0, 2)
  }));
}

function getClientFallbackAdvice(userPreferences: string): string {
  const p = (userPreferences || '').toLowerCase();

  if (p.includes('балеаж') || p.includes('боядисване') || p.includes('коса') || p.includes('подстригване') || p.includes('сешоар')) {
    return `### Персонализирани препоръки за коса и стил ✨
- **Препоръчана техника:** Балеажът и модерните техники за преливане на цветове придават естествен обем и сияние без рязка граница при израстване.
- **Грижа & Възстановяване:** Препоръчваме да комбинирате процедурата с дълбоко хидратираща или кератинова терапия за защита на косъма.
- **Поддръжка:** Използвайте безсулфатен шампоан и подхранваща маска веднъж седмично за дълготраен блясък.
- **Избор на салон:** Разгледайте проверените салони по-долу с опитни колористи и високи оценки от клиенти.`;
  }

  if (p.includes('маникюр') || p.includes('педикюр') || p.includes('гел лак') || p.includes('нокти')) {
    return `### Персонализирани препоръки за маникюр & педикюр 💅
- **Препоръчана услуга:** Дълготраен гел лак с укрепваща каучукова база за максимална здравина и елегантен завършек.
- **Актуални трендове:** Пастелните нюанси, финият микро-френски маникюр и минималистичните акценти са сред най-предпочитаните.
- **Грижа:** Ежедневното нанасяне на масло за кожички запазва маникюра свеж и хидратиран по-дълго.
- **Избор на салон:** Вижте препоръчаните салони по-долу с доказано качество и висок клас материали.`;
  }

  if (p.includes('масаж') || p.includes('спа') || p.includes('релакс') || p.includes('лице')) {
    return `### Персонализирани препоръки за масажи & СПА 💆
- **Препоръчана терапия:** Комбинация от релаксиращ цялостен масаж и хидратираща СПА грижа за лице за пълно отпускане и регенерация.
- **Ползи:** Намалява нивата на стрес, освобождава мускулното напрежение и подобрява еластичността на кожата.
- **Съвет:** Препоръчваме да пиете достатъчно вода след процедурата за подпомагане на детоксикацията.
- **Избор на салон:** Разгледайте най-високо оценените релакс и бюти центрове по-долу.`;
  }

  if (p.includes('мъжко') || p.includes('брада') || p.includes('бръснар') || p.includes('fade') || p.includes('бръснене')) {
    return `### Препоръки за мъжко подстригване и оформяне ✂️
- **Препоръчан стил:** Прецизен fade преход, съчетан с геометрично контуриране на брадата и терапия с гореща кърпа.
- **Поддръжка:** За запазване на перфектната форма препоръчваме посещение на всеки 2 до 3 седмици.
- **Избор на салон:** Избрахме за Вас водещи бръснарници и мъжки салони с отлични отзиви.`;
  }

  if (p.includes('мигли') || p.includes('вежди') || p.includes('ламиниране') || p.includes('миглопластика')) {
    return `### Препоръки за перфектен поглед & вежди 👁️
- **Препоръчана процедура:** Ламиниране на мигли и архитектура на вежди за подчертан, естествен поглед без нужда от ежедневен грим.
- **Трайност:** Резултатът се запазва между 6 и 8 седмици при правилна последваща грижа.
- **Съвет:** Избягвайте мокрене и пара през първите 24 часа след процедурата.
- **Избор на салон:** По-долу ще намерите сертифицирани бюти специалисти с висок рейтинг.`;
  }

  return `### Персонализирани препоръки от Glaura ✨
- **Анализ на търсенето:** Въз основа на Вашето запитване ("${userPreferences}"), подбрахме водещи професионалисти в платформата.
- **Препоръка:** Разгледайте отзивите, снимките от реални клиенти и пълния ценоразпис на препоръчаните салони по-долу.
- **Резервация:** Можете директно да изберете удобен ден и свободен час от календара на всеки салон.`;
}

export function GlauraAssistantBubble() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [pastBookings, setPastBookings] = useState('');
  const [trendingChoices, setTrendingChoices] = useState('');
  const [showTeaser, setShowTeaser] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [allSalons, setAllSalons] = useState<Salon[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { toast } = useToast();

  // Load salons data in background for instant matching
  useEffect(() => {
    fetchApprovedSalons()
      .then(salons => setAllSalons(salons))
      .catch(err => console.error("Error loading salons for assistant:", err));
  }, []);

  // Load chat from session storage if available
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed.map(m => ({ ...m, timestamp: new Date(m.timestamp) })));
          setHasInteracted(true);
        }
      }
    } catch {
      // Ignore storage read errors
    }

    // Teaser popup timer if not interacted
    const timer = setTimeout(() => {
      if (!hasInteracted && typeof window !== 'undefined' && !sessionStorage.getItem('glaura_teaser_dismissed')) {
        setShowTeaser(true);
      }
    }, 4000);

    return () => clearTimeout(timer);
  }, [hasInteracted]);

  // Save chat to session storage
  useEffect(() => {
    if (messages.length > 0) {
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(messages));
      } catch {
        // Ignore storage write errors
      }
    }
  }, [messages]);

  // Listen for custom global event to open the assistant with optional prompt
  useEffect(() => {
    const handleOpenEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ prompt?: string }>;
      setIsOpen(true);
      setShowTeaser(false);
      if (customEvent.detail?.prompt) {
        setInputValue(customEvent.detail.prompt);
        setTimeout(() => {
          inputRef.current?.focus();
        }, 300);
      }
    };

    window.addEventListener('open-glaura-assistant', handleOpenEvent);
    return () => window.removeEventListener('open-glaura-assistant', handleOpenEvent);
  }, []);

  // Auto scroll to bottom of messages
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  const handleSend = async (customPrompt?: string, presetKeywords?: string[], presetCity?: string) => {
    const textToSend = (customPrompt ?? inputValue).trim();
    if (!textToSend || isLoading) return;

    setShowTeaser(false);
    setHasInteracted(true);
    try {
      sessionStorage.setItem('glaura_teaser_dismissed', 'true');
    } catch {}

    const userMessage: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      timestamp: new Date(),
      details: {
        pastBookings: pastBookings.trim() || undefined,
        trendingChoices: trendingChoices.trim() || undefined,
      }
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Find matching registered salons & their specific services
    let salonsPool = allSalons;
    if (!salonsPool || salonsPool.length === 0) {
      salonsPool = await fetchApprovedSalons();
      setAllSalons(salonsPool);
    }
    const matched = findMatchingSalons(salonsPool, textToSend, presetKeywords, presetCity);

    try {
      const response = await fetch('/api/recommend-salons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userPreferences: textToSend,
          pastBookings: pastBookings.trim() || undefined,
          trendingChoices: trendingChoices.trim() || undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      const data = await response.json();

      if (data && data.recommendations) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: data.recommendations,
          timestamp: new Date(),
          matchedSalons: matched,
        };
        setMessages(prev => [...prev, assistantMessage]);
      } else {
        throw new Error('Fallback needed');
      }
    } catch (err: any) {
      console.warn('Using client consultation fallback:', err);
      const fallbackAdvice = getClientFallbackAdvice(textToSend);
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: fallbackAdvice,
        timestamp: new Date(),
        matchedSalons: matched,
      };
      setMessages(prev => [...prev, assistantMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePresetSelect = (preset: PresetIdea) => {
    handleSend(preset.prompt, preset.keywords, preset.city);
  };

  const handleReset = () => {
    setMessages([]);
    setInputValue('');
    setPastBookings('');
    setTrendingChoices('');
    setShowAdvanced(false);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
    toast({
      title: 'Разговорът е изчистен',
      description: 'Можете да започнете ново търсене с Glaura AI.',
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderFormattedText = (content: string) => {
    const lines = content.split('\n').filter(line => line.trim().length > 0);

    return (
      <div className="space-y-2.5 text-sm leading-relaxed">
        {lines.map((line, idx) => {
          const isHeading = line.startsWith('###') || line.startsWith('##') || (line.startsWith('**') && line.endsWith('**'));
          const isBullet = line.startsWith('- ') || line.startsWith('* ') || /^\d+\./.test(line);

          if (isHeading) {
            return (
              <h5 key={idx} className="font-extrabold text-foreground pt-1 flex items-center gap-1.5 text-[13px] sm:text-[14px]">
                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                {line.replace(/^[#*]+\s*|[#*]+$/g, '')}
              </h5>
            );
          }

          if (isBullet) {
            const cleanText = line.replace(/^[-*]|\d+\.\s*/, '');
            const parts = cleanText.split(/(\*\*.*?\*\*)/g);
            return (
              <div key={idx} className="flex items-start gap-2 p-2 rounded-xl bg-muted/40 border border-border/40 text-xs sm:text-sm">
                <div className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <div className="flex-1 text-foreground/90">
                  {parts.map((part, pIdx) => {
                    if (part.startsWith('**') && part.endsWith('**')) {
                      return <strong key={pIdx} className="font-bold text-foreground">{part.slice(2, -2)}</strong>;
                    }
                    return part;
                  })}
                </div>
              </div>
            );
          }

          return (
            <p key={idx} className="text-foreground/85 text-xs sm:text-sm">
              {line}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Floating Teaser Greeting */}
      <AnimatePresence>
        {showTeaser && !isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            transition={{ duration: 0.3 }}
            className="fixed bottom-24 right-6 z-[89] max-w-xs bg-card/95 backdrop-blur-xl border border-primary/30 shadow-2xl rounded-2xl p-3.5 text-xs text-foreground cursor-pointer flex items-center gap-3 hover:border-primary/60 transition-all group"
            onClick={() => {
              setIsOpen(true);
              setShowTeaser(false);
            }}
          >
            <div className="p-2 rounded-xl bg-primary/15 text-primary shrink-0 group-hover:scale-110 transition-transform">
              <Bot className="h-4 w-4" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-foreground flex items-center gap-1">
                Glaura AI Асистент
                <span className="inline-block h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              </p>
              <p className="text-muted-foreground text-[11px] mt-0.5">
                Имате нужда от препоръка за салон или услуга? Попитайте ме!
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowTeaser(false);
                try {
                  sessionStorage.setItem('glaura_teaser_dismissed', 'true');
                } catch {}
              }}
              className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted/50 transition-colors"
              aria-label="Затвори съобщението"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Assistant Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 25, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 25, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed bottom-24 right-4 sm:right-6 z-[90] w-[calc(100vw-2rem)] sm:w-[440px] h-[600px] max-h-[calc(100vh-8rem)] bg-card/95 backdrop-blur-2xl border border-border/80 shadow-2xl rounded-3xl overflow-hidden flex flex-col"
            role="dialog"
            aria-label="Glaura AI Beauty Assistant"
          >
            {/* Header */}
            <div className="p-4 border-b border-border/60 bg-gradient-to-r from-purple-600/15 via-primary/10 to-indigo-600/15 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-green-500 border-2 border-card ring-1 ring-green-400/50" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-sm sm:text-base text-foreground tracking-tight">
                      Glaura Асистент
                    </h3>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/40 bg-primary/10 text-primary font-semibold">
                      AI 2.0
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Личен гид за салони, цени & процедури
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleReset}
                    className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    title="Нов разговор"
                    aria-label="Изчисти разговора"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsOpen(false)}
                  className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  aria-label="Затвори асистента"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Chat Body */}
            <ScrollArea className="flex-1 p-4 overflow-y-auto">
              <div className="space-y-4">
                {/* Welcome Card */}
                {messages.length === 0 && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-gradient-to-b from-primary/10 to-transparent border border-primary/20 space-y-2 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/15 text-primary text-xs font-bold mb-1">
                        <Bot className="h-3.5 w-3.5" />
                        <span>Здравейте! ✨</span>
                      </div>
                      <h4 className="font-bold text-sm text-foreground">
                        Каква услуга или салон търсите?
                      </h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Изберете от готовите предложения по-долу или напишете какво търсите. Асистентът ще подбере подходящите салони и услуги за Вас в реално време!
                      </p>
                    </div>

                    {/* Preset Inspiration Pills */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Бърз избор на услуга:
                      </span>
                      <div className="grid grid-cols-1 gap-1.5">
                        {PRESET_IDEAS.map((preset, index) => (
                          <button
                            key={index}
                            onClick={() => handlePresetSelect(preset)}
                            className="text-xs p-2.5 rounded-xl bg-muted/40 hover:bg-primary/15 hover:text-primary border border-border/60 hover:border-primary/40 transition-all text-left font-medium flex items-center justify-between group shadow-sm hover:shadow"
                          >
                            <span className="line-clamp-1">{preset.label}</span>
                            <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary shrink-0 ml-2" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Message Stream */}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] p-3.5 rounded-2xl shadow-sm text-xs sm:text-sm ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-purple-600 to-primary text-white rounded-br-none'
                          : 'bg-muted/60 border border-border/60 text-foreground rounded-bl-none'
                      }`}
                    >
                      {msg.sender === 'assistant' ? (
                        <div className="space-y-3.5">
                          {/* AI Consultation Advice */}
                          {renderFormattedText(msg.text)}

                          {/* Matching Salons & Services List */}
                          {msg.matchedSalons && msg.matchedSalons.length > 0 && (
                            <div className="pt-2 border-t border-border/50 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                                  <Store className="h-3.5 w-3.5 text-primary" />
                                  Открити салони с тези услуги ({msg.matchedSalons.length}):
                                </span>
                              </div>

                              <div className="space-y-2">
                                {msg.matchedSalons.map(({ salon, matchingServices }) => {
                                  const slug = salonNameToSlug(salon.name, salon.id);
                                  const imageUrl = salon.heroImage || DEFAULT_SALON_IMAGE;

                                  return (
                                    <div
                                      key={salon.id}
                                      className="p-2.5 rounded-2xl bg-card border border-border/70 hover:border-primary/50 shadow-sm transition-all space-y-2"
                                    >
                                      {/* Salon Meta */}
                                      <div className="flex items-center gap-2.5">
                                        <div className="relative h-11 w-11 rounded-xl overflow-hidden bg-muted shrink-0 border border-border/40">
                                          <img
                                            src={imageUrl}
                                            alt={salon.name}
                                            className="h-full w-full object-cover"
                                          />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center justify-between gap-1">
                                            <h6 className="font-bold text-xs text-foreground truncate">
                                              {salon.name}
                                            </h6>
                                            {typeof salon.rating === 'number' && salon.rating > 0 && (
                                              <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded-md shrink-0">
                                                <Star className="h-2.5 w-2.5 fill-amber-500" />
                                                {salon.rating.toFixed(1)}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                                            <MapPin className="h-2.5 w-2.5 text-primary shrink-0" />
                                            <span>{salon.city}{salon.neighborhood ? `, ${salon.neighborhood}` : ''}</span>
                                          </p>
                                        </div>
                                      </div>

                                      {/* Matched Services List for this salon */}
                                      {matchingServices && matchingServices.length > 0 && (
                                        <div className="bg-muted/40 rounded-xl p-2 space-y-1.5 border border-border/40">
                                          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                                            Предлагани услуги:
                                          </span>
                                          <div className="space-y-1">
                                            {matchingServices.map(service => (
                                              <div
                                                key={service.id || service.name}
                                                className="flex items-center justify-between text-[11px] bg-background/80 px-2 py-1 rounded-lg border border-border/40"
                                              >
                                                <span className="font-medium text-foreground truncate mr-1">
                                                  ✨ {service.name}
                                                </span>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  {service.duration > 0 && (
                                                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                                                      <Clock className="h-2.5 w-2.5" />
                                                      {service.duration} мин.
                                                    </span>
                                                  )}
                                                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-bold text-primary bg-primary/10 border-0">
                                                    {service.price} лв.
                                                  </Badge>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}

                                      {/* Link to Salon */}
                                      <div className="pt-0.5 flex justify-end">
                                        <Button
                                          asChild
                                          size="sm"
                                          className="h-7 text-[11px] px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                                          onClick={() => setIsOpen(false)}
                                        >
                                          <Link href={`/salons/${slug}`}>
                                            Запази час в {salon.name}
                                            <ArrowRight className="ml-1 h-3 w-3" />
                                          </Link>
                                        </Button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Action footer link to full catalog */}
                          <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                            <Link
                              href="/salons"
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                              onClick={() => setIsOpen(false)}
                            >
                              <Scissors className="h-3.5 w-3.5" />
                              Към пълния каталог със салони
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground px-1 mt-1">
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}

                {/* Loading indicator */}
                {isLoading && (
                  <div className="flex items-start gap-2">
                    <div className="p-3 rounded-2xl bg-muted/60 border border-border/60 flex items-center gap-2.5 text-xs text-muted-foreground shadow-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                      <span>Glaura AI намира най-добрите салони и услуги...</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>

            {/* Optional Criteria Accordion */}
            <div className="px-4 py-1.5 bg-muted/20 border-t border-border/40">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between text-[11px] font-semibold text-muted-foreground hover:text-foreground py-1"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3 w-3" />
                  {showAdvanced ? 'Скрий допълнителни критерии' : 'Добави критерии (предишен опит, трендове)'}
                </span>
                {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>

              <AnimatePresence>
                {showAdvanced && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden space-y-2 pt-2 pb-1"
                  >
                    <input
                      type="text"
                      placeholder="Предишен опит/любими салони (по избор)"
                      value={pastBookings}
                      onChange={(e) => setPastBookings(e.target.value)}
                      className="w-full text-xs px-3 py-1.5 rounded-xl bg-background border border-border/60 focus:border-primary focus:ring-1 focus:ring-primary/20 text-foreground"
                    />
                    <input
                      type="text"
                      placeholder="Специфични трендове или изисквания (по избор)"
                      value={trendingChoices}
                      onChange={(e) => setTrendingChoices(e.target.value)}
                      className="w-full text-xs px-3 py-1.5 rounded-xl bg-background border border-border/60 focus:border-primary focus:ring-1 focus:ring-primary/20 text-foreground"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-card border-t border-border/60 shrink-0">
              <div className="relative flex items-center">
                <Textarea
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Опишете какво търсите..."
                  rows={1}
                  disabled={isLoading}
                  className="min-h-[44px] max-h-24 pr-12 text-xs sm:text-sm py-3 px-3.5 rounded-2xl bg-muted/40 border-border/70 focus:border-primary resize-none transition-all"
                />
                <Button
                  onClick={() => handleSend()}
                  disabled={!inputValue.trim() || isLoading}
                  size="icon"
                  className="absolute right-1.5 h-8 w-8 rounded-xl bg-gradient-to-r from-purple-600 to-primary text-white shadow-md disabled:opacity-40 hover:opacity-90 transition-all"
                  aria-label="Изпрати съобщение"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <div className="flex items-center justify-between mt-1 px-1 text-[10px] text-muted-foreground">
                <span>Натиснете Enter за изпращане</span>
                <span>Glaura Beauty Assistant</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Trigger Bubble */}
      <motion.div
        className="fixed bottom-6 right-6 z-[90]"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
      >
        <Button
          onClick={() => {
            setIsOpen(!isOpen);
            setShowTeaser(false);
          }}
          className={`relative h-14 w-14 rounded-full shadow-2xl p-0 transition-all duration-300 ${
            isOpen
              ? 'bg-muted text-foreground hover:bg-muted/80 border border-border shadow-lg'
              : 'bg-gradient-to-tr from-purple-600 via-primary to-indigo-600 text-white shadow-primary/35 hover:shadow-primary/50'
          }`}
          aria-label={isOpen ? 'Затвори Glaura Асистент' : 'Отвори Glaura Асистент'}
        >
          {/* Ambient Glow Aura */}
          {!isOpen && (
            <span className="absolute inset-0 rounded-full bg-primary/30 blur-md animate-pulse -z-10" />
          )}

          {isOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <>
              <Sparkles className="h-6 w-6 animate-pulse" />
              {/* Online Indicator Badge */}
              <span className="absolute top-0 right-0 h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-card ring-1 ring-green-400" />
            </>
          )}
        </Button>
      </motion.div>
    </>
  );
}

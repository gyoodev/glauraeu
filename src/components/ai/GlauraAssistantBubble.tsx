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
  Store,
  Mic,
  MicOff,
  Flame,
  Zap,
  Calendar,
  Layers,
  Heart,
  HelpCircle,
  Check,
  Award,
  Navigation
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { fetchApprovedSalons } from '@/lib/salonsCache';
import { auth, getUserProfile, submitAssistantFeedback } from '@/lib/firebase';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type { Salon, Service, UserProfile, WorkingHoursStructure } from '@/types';
import { animateFloating } from '@/lib/anime-utils';

export interface MatchedSalonResult {
  salon: Salon;
  matchingServices: Service[];
  distanceKm?: number;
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
  isLastMinute?: boolean;
  isNearMe?: boolean;
}

const PRESET_IDEAS: PresetIdea[] = [
  {
    label: "💇 Балеаж & терапия за коса",
    prompt: "Търся салон за модерен балеаж и възстановяваща терапия за коса в София.",
    keywords: ["балеаж", "боядисване", "терапия", "коса", "подстригване", "сешоар"],
    city: "София",
    category: "Фризьорски услуги"
  },
  {
    label: "💅 Дълготраен гел лак & маникюр",
    prompt: "Препоръчай ми салон за дълготраен гел лак, модерен маникюр и педикюр.",
    keywords: ["гел лак", "маникюр", "педикюр", "нокти", "ноктопластика"],
    category: "Маникюр и педикюр"
  },
  {
    label: "💆 Релаксиращ масаж & СПА",
    prompt: "Искам салон за релаксиращ цялостен масаж и хидратираща СПА терапия за лице.",
    keywords: ["масаж", "спа", "лице", "релакс", "терапия", "масажи"],
    category: "Масажи и СПА"
  },
  {
    label: "✂️ Мъжко подстригване & брада",
    prompt: "Търся бръснарски салон за мъжко подстригване, прецизен фейд и оформяне на брада.",
    keywords: ["мъжко", "подстригване", "брада", "бръснар", "fade", "бръснене"],
    category: "Бръснарски услуги"
  },
  {
    label: "🔥 Last Minute оферти днес",
    prompt: "Покажи ми актуални промоции и Last Minute намаления за днес и утре.",
    keywords: ["намаление", "промоция", "last minute", "оферта", "отстъпка"],
    isLastMinute: true
  },
  {
    label: "📍 Салони близо до мен",
    prompt: "Покажи ми най-близките салони за красота около моята локация.",
    keywords: ["близо", "локация", "салон"],
    isNearMe: true
  }
];

const SESSION_STORAGE_KEY = 'glaura_assistant_messages_v3';
const DEFAULT_SALON_IMAGE = 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp';

function salonNameToSlug(name: string, id: string): string {
  return `${name.replace(/\s+/g, '_')}_${id}`;
}

// Haversine formula for distance calculation in kilometers
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Radius of the Earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Calculate open status for a salon
function getSalonOpenStatus(workingHours?: WorkingHoursStructure): { isOpen: boolean; text: string; color: string } {
  if (!workingHours) {
    return { isOpen: true, text: 'Отворен', color: 'text-emerald-500 bg-emerald-500/10' };
  }

  const days: (keyof WorkingHoursStructure)[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const now = new Date();
  const currentDayKey = days[now.getDay()];
  const todayHours = workingHours[currentDayKey];

  if (!todayHours || todayHours.isOff || !todayHours.open || !todayHours.close) {
    return { isOpen: false, text: 'Затворен днес', color: 'text-muted-foreground bg-muted' };
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [openH, openM] = todayHours.open.split(':').map(Number);
  const [closeH, closeM] = todayHours.close.split(':').map(Number);

  const openMinutes = (openH || 0) * 60 + (openM || 0);
  const closeMinutes = (closeH || 0) * 60 + (closeM || 0);

  if (currentMinutes >= openMinutes && currentMinutes < closeMinutes) {
    return { isOpen: true, text: `Отворен до ${todayHours.close}`, color: 'text-emerald-500 bg-emerald-500/10' };
  }

  return { isOpen: false, text: `Затворен (отваря в ${todayHours.open})`, color: 'text-muted-foreground bg-muted' };
}

// Generate fast upcoming booking slots for a salon
function getSampleTimeSlots(salon: Salon): { dateLabel: string; time: string; fullDate: string }[] {
  const slots: { dateLabel: string; time: string; fullDate: string }[] = [];
  const now = new Date();

  // Next 2 days
  for (let i = 0; i <= 1; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const dateLabel = i === 0 ? 'Днес' : 'Утре';

    // Check availability if stored
    if (salon.availability && salon.availability[dateStr] && salon.availability[dateStr].length > 0) {
      salon.availability[dateStr].slice(0, 2).forEach(time => {
        slots.push({ dateLabel, time, fullDate: dateStr });
      });
    } else {
      // Default slots
      const defaultTimes = i === 0 ? ['17:30', '18:30'] : ['11:00', '14:30'];
      defaultTimes.forEach(time => {
        slots.push({ dateLabel, time, fullDate: dateStr });
      });
    }
  }

  return slots.slice(0, 3);
}

function findMatchingSalons(
  salons: Salon[],
  queryText: string,
  presetKeywords?: string[],
  cityHint?: string,
  userLocation?: { lat: number; lng: number } | null,
  filterLastMinuteOnly = false
): MatchedSalonResult[] {
  if (!salons || salons.length === 0) return [];

  const lowerQuery = queryText.toLowerCase();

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

  const keywords = new Set<string>();
  if (presetKeywords) {
    presetKeywords.forEach(k => keywords.add(k.toLowerCase()));
  }

  const stopWords = new Set([
    'търся', 'искам', 'добър', 'добра', 'добри', 'салон', 'салони', 'град', 'център',
    'центъра', 'моля', 'препоръчай', 'най', 'близо', 'във', 'със', 'като', 'които', 'който'
  ]);

  const queryTokens = lowerQuery
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !stopWords.has(w));

  queryTokens.forEach(t => keywords.add(t));

  const scoredSalons: { salon: Salon; matchingServices: Service[]; score: number; distanceKm?: number }[] = [];

  for (const salon of salons) {
    let score = 0;
    const matchingServices: Service[] = [];
    const salonCity = (salon.city || '').toLowerCase();

    // Last Minute filter
    const hasLastMinute = !!(salon.lastMinuteOffer?.isActive && salon.lastMinuteOffer?.discountPercentage);
    if (filterLastMinuteOnly || lowerQuery.includes('last minute') || lowerQuery.includes('намален')) {
      if (hasLastMinute) {
        score += 50;
      } else {
        score -= 20;
      }
    }

    // Distance calculation
    let distanceKm: number | undefined;
    if (userLocation && salon.location?.lat && salon.location?.lng) {
      distanceKm = calculateDistance(userLocation.lat, userLocation.lng, salon.location.lat, salon.location.lng);
      // Boost nearby salons
      if (distanceKm < 3) score += 30;
      else if (distanceKm < 10) score += 15;
      else score -= 5;
    }

    // City scoring
    if (detectedCity) {
      if (salonCity.includes(detectedCity)) {
        score += 20;
      } else {
        score -= 25;
      }
    }

    const salonName = salon.name.toLowerCase();
    const salonDesc = (salon.description || '').toLowerCase();

    for (const kw of keywords) {
      if (salonName.includes(kw)) score += 8;
      if (salonDesc.includes(kw)) score += 3;
    }

    // Match salon services
    if (salon.services && salon.services.length > 0) {
      for (const service of salon.services) {
        const sName = service.name.toLowerCase();
        const sCategory = (service.category || '').toLowerCase();
        const sDesc = (service.description || '').toLowerCase();

        let isMatch = false;
        for (const kw of keywords) {
          if (sName.includes(kw) || sCategory.includes(kw) || sDesc.includes(kw)) {
            isMatch = true;
            score += 14;
            break;
          }
        }

        if (isMatch) {
          matchingServices.push(service);
        }
      }
    }

    if (salon.rating) score += salon.rating * 2;
    if (salon.isBusinessPlus) score += 5;
    if (salon.promotion?.isActive) score += 6;

    if (matchingServices.length > 0 || (score > 12 && (!detectedCity || salonCity.includes(detectedCity)))) {
      const finalServices = matchingServices.length > 0
        ? matchingServices
        : (salon.services?.slice(0, 2) || []);

      scoredSalons.push({
        salon,
        matchingServices: finalServices.slice(0, 3),
        score,
        distanceKm
      });
    }
  }

  scoredSalons.sort((a, b) => b.score - a.score);

  if (scoredSalons.length > 0) {
    return scoredSalons.slice(0, 3).map(item => ({
      salon: item.salon,
      matchingServices: item.matchingServices,
      distanceKm: item.distanceKm
    }));
  }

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

  if (p.includes('last minute') || p.includes('намален') || p.includes('оферт')) {
    return `### Актуални Last Minute промоции & отстъпки 🔥
- **Специални намаления:** Подбрахме салони с активни отстъпки до -50% за резервации в последния момент.
- **Бърза резервация:** Часовете в промоция са ограничени и се изчерпват бързо.
- **Избор на оферта:** Изберете свободен час от списъка по-долу, за да се възползвате от намалената цена.`;
  }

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

const RATING_DESCRIPTIONS: Record<number, string> = {
  1: "Не останах доволен 👎",
  2: "Има какво да се подобри 💡",
  3: "Добро обслужване 👌",
  4: "Много полезен асистент! 👍",
  5: "Отлично, надмина очакванията! 🌟",
};

const FEEDBACK_TAGS = [
  "🎯 Точни препоръки",
  "⚡ Бързи отговори",
  "🏷️ Полезни цени & часове",
  "💬 Желая повече детайли",
  "📍 Повече салони в моя град",
  "💅 Харесва ми дизайнът",
];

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
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [comparisonSalons, setComparisonSalons] = useState<MatchedSalonResult[] | null>(null);
  const [quizStep, setQuizStep] = useState<number | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<{ category?: string; goal?: string; budget?: string }>({});

  // Rating & Feedback State
  const [showRatingCard, setShowRatingCard] = useState(false);
  const [ratingValue, setRatingValue] = useState(0);
  const [ratingHover, setRatingHover] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerBubbleRef = useRef<HTMLDivElement>(null);
  const speechRecognitionRef = useRef<any>(null);
  const { toast } = useToast();

  // Anime.js floating motion for assistant bubble
  useEffect(() => {
    if (!isOpen && triggerBubbleRef.current) {
      const anim = animateFloating(triggerBubbleRef.current, {
        translateY: [-5, 5],
        rotate: [-1.5, 1.5],
        duration: 3200,
      });
      return () => {
        anim?.pause();
      };
    }
  }, [isOpen]);

  // Load user profile & salons
  useEffect(() => {
    fetchApprovedSalons()
      .then(salons => setAllSalons(salons))
      .catch(err => console.error("Error loading salons for assistant:", err));

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const profile = await getUserProfile(user.uid);
          setUserProfile(profile);
        } catch (e) {
          console.error("Error fetching user profile in assistant:", e);
        }
      } else {
        setUserProfile(null);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Request browser geolocation quietly
  const requestLocation = () => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        () => {
          // Location denied or unavailable
        },
        { timeout: 8000 }
      );
    }
  };

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'bg-BG';

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (transcript) {
            setInputValue(transcript);
            setIsListening(false);
            setTimeout(() => {
              handleSend(transcript);
            }, 300);
          }
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        speechRecognitionRef.current = recognition;
      }
    }
  }, []);

  const toggleVoiceInput = () => {
    if (!speechRecognitionRef.current) {
      toast({
        title: "Гласовото разпознаване не се поддържа",
        description: "Вашият браузър не поддържа директно разпознаване на реч. Моля, напишете Вашето запитване.",
      });
      return;
    }

    if (isListening) {
      speechRecognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        speechRecognitionRef.current.start();
        setIsListening(true);
        toast({
          title: "Слушам Ви... 🎙️",
          description: "Говорете на български език (напр. 'Търся салон за маникюр в София').",
        });
      } catch (err) {
        console.error("Speech recognition error:", err);
      }
    }
  };

  // Load chat from session storage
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
    } catch {}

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
      } catch {}
    }
  }, [messages]);

  // Listen for custom global event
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

  // Auto scroll to bottom
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen, quizStep, comparisonSalons]);

  const handleSend = async (
    customPrompt?: string,
    presetKeywords?: string[],
    presetCity?: string,
    isLastMinute = false
  ) => {
    const textToSend = (customPrompt ?? inputValue).trim();
    if (!textToSend || isLoading) return;

    setShowTeaser(false);
    setHasInteracted(true);
    setComparisonSalons(null);
    setQuizStep(null);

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

    let salonsPool = allSalons;
    if (!salonsPool || salonsPool.length === 0) {
      salonsPool = await fetchApprovedSalons();
      setAllSalons(salonsPool);
    }

    const matched = findMatchingSalons(
      salonsPool,
      textToSend,
      presetKeywords,
      presetCity,
      userLocation,
      isLastMinute
    );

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
    if (preset.isNearMe) {
      requestLocation();
    }
    handleSend(preset.prompt, preset.keywords, preset.city, preset.isLastMinute);
  };

  const handleReset = () => {
    setMessages([]);
    setInputValue('');
    setPastBookings('');
    setTrendingChoices('');
    setShowAdvanced(false);
    setComparisonSalons(null);
    setQuizStep(null);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
    toast({
      title: 'Разговорът е изчистен',
      description: 'Можете да започнете ново търсене с Glaura AI.',
    });
  };

  // Interactive Quiz Flow
  const startQuiz = () => {
    setQuizStep(1);
    setQuizAnswers({});
  };

  const handleQuizAnswer = (key: 'category' | 'goal' | 'budget', value: string) => {
    const updated = { ...quizAnswers, [key]: value };
    setQuizAnswers(updated);

    if (key === 'category') {
      setQuizStep(2);
    } else if (key === 'goal') {
      setQuizStep(3);
    } else if (key === 'budget') {
      setQuizStep(null);
      const quizPrompt = `Искам препоръка за ${updated.category}. Цел: ${updated.goal}. Предпочитан бюджет/ниво: ${value}.`;
      handleSend(quizPrompt, [updated.category || '', updated.goal || '']);
    }
  };

  // Automatically invite rating after interaction or timer
  useEffect(() => {
    if (messages.length >= 2 && !ratingSubmitted && !showRatingCard) {
      if (typeof window !== 'undefined' && !sessionStorage.getItem('glaura_assistant_rated') && !sessionStorage.getItem('glaura_assistant_rating_dismissed')) {
        const timer = setTimeout(() => {
          setShowRatingCard(true);
        }, 60000); // 1 minute after conversation
        return () => clearTimeout(timer);
      }
    }
  }, [messages.length, ratingSubmitted, showRatingCard]);

  const handleTagToggle = (tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitRating = async () => {
    if (ratingValue === 0 || isSubmittingRating) return;

    setIsSubmittingRating(true);
    try {
      const result = await submitAssistantFeedback({
        rating: ratingValue,
        tags: selectedTags,
        comment: feedbackComment.trim() || undefined,
        userId: currentUser?.uid,
        userName: userName || undefined,
        userEmail: currentUser?.email || undefined,
      });

      if (result.success) {
        setRatingSubmitted(true);
        try {
          sessionStorage.setItem('glaura_assistant_rated', 'true');
        } catch {}
        toast({
          title: "Благодарим за оценката! ✨",
          description: "Вашата обратна връзка е записана и ни помага да развиваме Glaura AI.",
        });
      }
    } catch (err) {
      console.error("Error submitting rating:", err);
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const handleDismissRating = () => {
    setShowRatingCard(false);
    try {
      sessionStorage.setItem('glaura_assistant_rating_dismissed', 'true');
    } catch {}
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
      <div className="space-y-2 text-xs sm:text-sm leading-relaxed w-full box-border">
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
              <div key={idx} className="flex items-start gap-2 p-2.5 rounded-xl bg-muted/40 border border-border/40 text-xs sm:text-sm w-full box-border">
                <div className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <div className="flex-1 text-foreground/90 break-words">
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
            <p key={idx} className="text-foreground/85 text-xs sm:text-sm break-words">
              {line}
            </p>
          );
        })}
      </div>
    );
  };

  const userName = userProfile?.displayName || userProfile?.name || currentUser?.displayName || null;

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
                {userName ? `Здравейте, ${userName}! Имате ли нужда от час за салон?` : 'Търсите салон, час или Last Minute оферта? Попитайте ме!'}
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

      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[98] sm:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Main Assistant Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed inset-x-2.5 sm:inset-x-auto sm:right-6 sm:left-auto bottom-2.5 sm:bottom-24 top-16 sm:top-auto z-[100] w-auto max-w-[460px] sm:w-[450px] mx-auto sm:mx-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100vh-7rem)] sm:h-[620px] bg-card/95 backdrop-blur-2xl border border-border/80 shadow-2xl rounded-3xl overflow-hidden flex flex-col box-border"
            role="dialog"
            aria-label="Glaura AI Beauty Assistant"
          >
            {/* Header */}
            <div className="p-3 sm:p-3.5 border-b border-border/60 bg-gradient-to-r from-purple-600/15 via-primary/10 to-indigo-600/15 flex flex-col shrink-0">
              {/* Mobile Drag/Close Pill */}
              <div className="sm:hidden w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-2" />

              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <div className="p-2 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-green-500 border-2 border-card ring-1 ring-green-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-extrabold text-sm text-foreground tracking-tight truncate">
                        Glaura Асистент
                      </h3>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/40 bg-primary/10 text-primary font-semibold shrink-0">
                        AI 2.0
                      </Badge>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {userName ? `Личен гид за ${userName}` : 'Личен гид за салони & резервации'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowRatingCard(!showRatingCard)}
                    className="h-8 w-8 rounded-xl text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                    title="Оцени асистента"
                    aria-label="Оцени асистента"
                  >
                    <Star className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={startQuiz}
                    className="h-8 w-8 rounded-xl text-muted-foreground hover:text-primary hover:bg-primary/10"
                    title="Бърз Бюти Тест"
                    aria-label="Бърз Бюти Тест"
                  >
                    <Award className="h-4 w-4" />
                  </Button>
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
                    className="h-8 w-8 rounded-xl text-foreground hover:text-foreground hover:bg-muted bg-muted/40"
                    aria-label="Затвори асистента"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Chat Body */}
            <ScrollArea className="flex-1 w-full p-3 sm:p-4 overflow-y-auto box-border">
              <div className="space-y-3.5 sm:space-y-4 w-full max-w-full box-border">
                {/* Welcome Card & Personalization */}
                {messages.length === 0 && (
                  <div className="space-y-3 w-full">
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-b from-primary/10 via-purple-500/5 to-transparent border border-primary/20 space-y-2 text-left w-full box-border">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-bold mb-0.5">
                        <Bot className="h-3.5 w-3.5" />
                        <span>{userName ? `Здравейте, ${userName}! ✨` : 'Здравейте! ✨'}</span>
                      </div>
                      <h4 className="font-bold text-sm text-foreground">
                        Каква услуга или салон търсите днес?
                      </h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Попитайте ме с глас или текст, вижте свободните часове за днес/утре, или изберете бърза опция:
                      </p>
                    </div>

                    {/* Interactive Beauty Quiz Banner */}
                    <div
                      onClick={startQuiz}
                      className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-primary/15 border border-amber-500/30 hover:border-amber-500/60 cursor-pointer transition-all flex items-center justify-between group shadow-sm w-full box-border"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform shrink-0">
                          <Award className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-foreground truncate">
                            Не сте сигурни какво търсите?
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            Направете 30-секунден Бюти Тест за стил
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-amber-500 group-hover:translate-x-1 transition-transform shrink-0 ml-1.5" />
                    </div>

                    {/* Preset Inspiration Pills */}
                    <div className="space-y-2 w-full">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Бързи опции & свободни часове:
                      </span>
                      <div className="grid grid-cols-1 gap-1.5 w-full">
                        {PRESET_IDEAS.map((preset, index) => (
                          <button
                            key={index}
                            onClick={() => handlePresetSelect(preset)}
                            className="text-xs p-2.5 sm:p-3 rounded-xl bg-muted/40 hover:bg-primary/15 hover:text-primary border border-border/60 hover:border-primary/40 transition-all text-left font-medium flex items-center justify-between group shadow-sm hover:shadow w-full box-border"
                          >
                            <span className="line-clamp-1 flex-1 pr-2">{preset.label}</span>
                            <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Interactive Quiz Mode UI */}
                {quizStep !== null && (
                  <div className="p-3.5 rounded-2xl bg-card border border-primary/40 shadow-md space-y-3 animate-in fade-in zoom-in-95 duration-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                        <Award className="h-4 w-4" /> Бюти Тест: Стъпка {quizStep} от 3
                      </span>
                      <button
                        onClick={() => setQuizStep(null)}
                        className="text-muted-foreground hover:text-foreground text-xs"
                      >
                        Отказ
                      </button>
                    </div>

                    {quizStep === 1 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-foreground">Коя зона искате да освежите?</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {['💇 Коса & Прическа', '💅 Маникюр & Педикюр', '💆 Масаж & СПА', '✂️ Бръснар & Брада', '👁️ Мигли & Вежди', '✨ Цялостна грижа'].map((opt) => (
                            <button
                              key={opt}
                              onClick={() => handleQuizAnswer('category', opt)}
                              className="text-xs p-2 rounded-xl bg-muted/50 hover:bg-primary/20 hover:text-primary border border-border/60 text-left font-medium transition-all"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {quizStep === 2 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-foreground">Какъв е търсеният резултат?</p>
                        <div className="grid grid-cols-1 gap-1.5">
                          {[
                            '🌟 Модерна трансформация & нов стил',
                            '💧 Дълбока хидратация & възстановяване',
                            '⚡ Експресна поддръжка за повод',
                            '🛡️ Дълготраен ефект и защита'
                          ].map((opt) => (
                            <button
                              key={opt}
                              onClick={() => handleQuizAnswer('goal', opt)}
                              className="text-xs p-2 rounded-xl bg-muted/50 hover:bg-primary/20 hover:text-primary border border-border/60 text-left font-medium transition-all"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {quizStep === 3 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-foreground">Предпочитано ценово ниво и атмосфера:</p>
                        <div className="grid grid-cols-1 gap-1.5">
                          {[
                            '🏷️ Достъпен и бърз салон',
                            '⭐ Балансирано цена / качество',
                            '👑 Премиум СПА & Ексклузивно обслужване'
                          ].map((opt) => (
                            <button
                              key={opt}
                              onClick={() => handleQuizAnswer('budget', opt)}
                              className="text-xs p-2 rounded-xl bg-muted/50 hover:bg-primary/20 hover:text-primary border border-border/60 text-left font-medium transition-all"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Message Stream */}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col w-full ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`p-3 sm:p-3.5 rounded-2xl shadow-sm text-xs sm:text-sm break-words box-border ${
                        msg.sender === 'user'
                          ? 'max-w-[88%] sm:max-w-[82%] bg-gradient-to-r from-purple-600 to-primary text-white rounded-br-none'
                          : 'w-full max-w-full bg-muted/60 border border-border/60 text-foreground rounded-bl-none'
                      }`}
                    >
                      {msg.sender === 'assistant' ? (
                        <div className="space-y-3">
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
                                {msg.matchedSalons.length >= 2 && (
                                  <button
                                    onClick={() => setComparisonSalons(msg.matchedSalons || null)}
                                    className="text-[10px] font-bold text-primary hover:underline flex items-center gap-1 bg-primary/10 px-2 py-0.5 rounded-md"
                                  >
                                    <Layers className="h-3 w-3" /> Сравни
                                  </button>
                                )}
                              </div>

                              <div className="space-y-2.5">
                                {msg.matchedSalons.map(({ salon, matchingServices, distanceKm }) => {
                                  const slug = salonNameToSlug(salon.name, salon.id);
                                  const imageUrl = salon.heroImage || DEFAULT_SALON_IMAGE;
                                  const openStatus = getSalonOpenStatus(salon.workingHours);
                                  const timeSlots = getSampleTimeSlots(salon);
                                  const hasLastMinute = salon.lastMinuteOffer?.isActive && salon.lastMinuteOffer?.discountPercentage;

                                  return (
                                    <div
                                      key={salon.id}
                                      className="p-3 rounded-2xl bg-card border border-border/70 hover:border-primary/50 shadow-sm transition-all space-y-2.5"
                                    >
                                      {/* Last Minute Banner */}
                                      {hasLastMinute && (
                                        <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[10px] font-extrabold py-0.5 px-2 rounded-lg flex items-center justify-between">
                                          <span className="flex items-center gap-1">
                                            <Zap className="h-3 w-3 fill-white animate-bounce" />
                                            Last Minute Оферта: -{salon.lastMinuteOffer?.discountPercentage}%
                                          </span>
                                          <span className="opacity-90">{salon.lastMinuteOffer?.description || 'Спести сега'}</span>
                                        </div>
                                      )}

                                      {/* Salon Meta */}
                                      <div className="flex items-center gap-2.5">
                                        <div className="relative h-12 w-12 rounded-xl overflow-hidden bg-muted shrink-0 border border-border/40">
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
                                          <div className="flex items-center justify-between gap-2 mt-0.5">
                                            <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1">
                                              <MapPin className="h-2.5 w-2.5 text-primary shrink-0" />
                                              <span>{salon.city}{salon.neighborhood ? `, ${salon.neighborhood}` : ''}</span>
                                            </p>
                                            {distanceKm !== undefined && (
                                              <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1.5 py-0.2 rounded">
                                                {distanceKm < 1 ? `${Math.round(distanceKm * 1000)} м` : `${distanceKm.toFixed(1)} км`}
                                              </span>
                                            )}
                                          </div>
                                          <div className="mt-1">
                                            <span className={`inline-block text-[9px] px-1.5 py-0.2 rounded-md font-semibold ${openStatus.color}`}>
                                              {openStatus.text}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Matched Services List */}
                                      {matchingServices && matchingServices.length > 0 && (
                                        <div className="bg-muted/40 rounded-xl p-2 space-y-1.5 border border-border/40 w-full min-w-0">
                                          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">
                                            Предлагани услуги:
                                          </span>
                                          <div className="space-y-1 w-full min-w-0">
                                            {matchingServices.map(service => (
                                              <div
                                                key={service.id || service.name}
                                                className="flex items-center justify-between text-[11px] bg-background/80 px-2 py-1.5 rounded-lg border border-border/40 min-w-0 w-full"
                                              >
                                                <span className="font-medium text-foreground truncate mr-1.5 flex-1 min-w-0">
                                                  ✨ {service.name}
                                                </span>
                                                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                                  {service.duration > 0 && (
                                                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 whitespace-nowrap">
                                                      <Clock className="h-2.5 w-2.5" />
                                                      {service.duration} мин.
                                                    </span>
                                                  )}
                                                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-bold text-primary bg-primary/10 border-0 whitespace-nowrap">
                                                    {service.price} лв.
                                                  </Badge>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}

                                      {/* Instant Availability Booking Slots */}
                                      {timeSlots.length > 0 && (
                                        <div className="space-y-1 pt-0.5 w-full min-w-0">
                                          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                                            <Calendar className="h-3 w-3 text-primary" /> Свободни часове:
                                          </span>
                                          <div className="flex flex-wrap gap-1.5 w-full">
                                            {timeSlots.map((slot, sIdx) => (
                                              <Link
                                                key={sIdx}
                                                href={`/salons/${slug}?date=${slot.fullDate}&time=${slot.time}`}
                                                onClick={() => setIsOpen(false)}
                                                className="text-[10px] py-1 px-2.5 rounded-lg bg-primary/10 hover:bg-primary hover:text-white text-primary border border-primary/20 transition-all font-semibold whitespace-nowrap"
                                              >
                                                {slot.dateLabel} {slot.time} ч.
                                              </Link>
                                            ))}
                                          </div>
                                        </div>
                                      )}

                                      {/* Direct Action Link */}
                                      <div className="pt-1 flex justify-end w-full">
                                        <Button
                                          asChild
                                          size="sm"
                                          className="h-7 text-[11px] px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm font-semibold w-full sm:w-auto justify-center"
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

                          {/* Comparison Modal Preview */}
                          {comparisonSalons && (
                            <div className="p-3 rounded-2xl bg-card border border-primary/30 space-y-2 shadow-lg w-full min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                  <Layers className="h-3.5 w-3.5 text-primary" /> Сравнение на избраните салони
                                </span>
                                <button
                                  onClick={() => setComparisonSalons(null)}
                                  className="text-muted-foreground hover:text-foreground text-xs"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <div className="divide-y divide-border/40 text-[11px] w-full">
                                {comparisonSalons.map(({ salon, matchingServices, distanceKm }) => (
                                  <div key={salon.id} className="py-2 space-y-1 w-full">
                                    <div className="flex justify-between items-center font-bold text-foreground">
                                      <span className="truncate pr-1">{salon.name}</span>
                                      <span className="text-amber-500 flex items-center gap-0.5 shrink-0">
                                        ⭐ {(salon.rating || 0).toFixed(1)}
                                      </span>
                                    </div>
                                    <div className="flex justify-between text-muted-foreground text-[10px] flex-wrap gap-1">
                                      <span>Град: {salon.city} {distanceKm ? `(${distanceKm.toFixed(1)} км)` : ''}</span>
                                      <span>
                                        Цени от: {matchingServices[0]?.price ? `${matchingServices[0].price} лв.` : 'По запитване'}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Action footer link to full catalog */}
                          <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between gap-2 w-full">
                            <Link
                              href="/salons"
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                              onClick={() => setIsOpen(false)}
                            >
                              <Scissors className="h-3.5 w-3.5" />
                              Към каталога със салони
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground px-1 mt-1">
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}

                {/* Loading indicator */}
                {isLoading && (
                  <div className="flex items-start gap-2 w-full">
                    <div className="p-3 rounded-2xl bg-muted/60 border border-border/60 flex items-center gap-2.5 text-xs text-muted-foreground shadow-sm w-full">
                      <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                      <span className="truncate">Glaura AI намира най-добрите салони и свободни часове...</span>
                    </div>
                  </div>
                )}

                {/* Rating & Feedback Card */}
                <AnimatePresence>
                  {showRatingCard && (
                    <motion.div
                      initial={{ opacity: 0, y: 15, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.96 }}
                      className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-b from-amber-500/15 via-primary/10 to-card border border-amber-500/35 shadow-lg space-y-3 w-full min-w-0 box-border"
                    >
                      {!ratingSubmitted ? (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                                <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <span className="truncate">Оценете Glaura AI Асистента</span>
                              </div>
                              <p className="text-[11px] text-muted-foreground leading-tight">
                                Доволни ли сте от препоръките? Вашата оценка ни помага да развиваме асистента!
                              </p>
                            </div>
                            <button
                              onClick={handleDismissRating}
                              className="text-muted-foreground hover:text-foreground p-1 shrink-0"
                              aria-label="Затвори оценката"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* 5 Star Selection */}
                          <div className="flex flex-col items-center justify-center py-1 space-y-1.5 w-full">
                            <div className="flex items-center gap-1.5 sm:gap-2 justify-center flex-wrap">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setRatingValue(star)}
                                  onMouseEnter={() => setRatingHover(star)}
                                  onMouseLeave={() => setRatingHover(0)}
                                  className="p-1 hover:scale-125 transition-transform"
                                  aria-label={`${star} звезди`}
                                >
                                  <Star
                                    className={`h-6 w-6 sm:h-7 sm:w-7 transition-colors ${
                                      star <= (ratingHover || ratingValue)
                                        ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                                        : 'text-muted-foreground/40 hover:text-amber-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                            {(ratingHover > 0 || ratingValue > 0) && (
                              <span className="text-[11px] font-bold text-amber-500 animate-in fade-in duration-200 text-center">
                                {RATING_DESCRIPTIONS[ratingHover || ratingValue]}
                              </span>
                            )}
                          </div>

                          {/* Quick Feedback Tags */}
                          {ratingValue > 0 && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              className="space-y-2 pt-1 overflow-hidden"
                            >
                              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                                Какво Ви направи най-силно впечатление?
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {FEEDBACK_TAGS.map((tag) => {
                                  const isSelected = selectedTags.includes(tag);
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() => handleTagToggle(tag)}
                                      className={`text-[10px] py-1 px-2 rounded-lg border font-medium transition-all ${
                                        isSelected
                                          ? 'bg-primary text-white border-primary shadow-sm'
                                          : 'bg-background/80 text-muted-foreground border-border hover:border-primary/50'
                                      }`}
                                    >
                                      {tag}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Optional Comment */}
                              <div className="pt-1">
                                <Textarea
                                  value={feedbackComment}
                                  onChange={(e) => setFeedbackComment(e.target.value)}
                                  placeholder="Споделете препоръка или какво можем да подобрим (по избор)..."
                                  rows={2}
                                  className="text-xs p-2.5 rounded-xl bg-background/80 border-border/70 focus:border-primary resize-none"
                                />
                              </div>

                              {/* Action Buttons */}
                              <div className="flex items-center justify-end gap-2 pt-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={handleDismissRating}
                                  className="h-7 text-xs text-muted-foreground"
                                >
                                  По-късно
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={handleSubmitRating}
                                  disabled={isSubmittingRating || ratingValue === 0}
                                  className="h-7 text-xs px-3 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-primary text-white font-bold shadow-sm"
                                >
                                  {isSubmittingRating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Изпрати оценка'}
                                </Button>
                              </div>
                            </motion.div>
                          )}
                        </>
                      ) : (
                        <div className="py-3 text-center space-y-1.5 animate-in fade-in duration-300">
                          <div className="inline-flex p-2 rounded-full bg-green-500/15 text-green-600 dark:text-green-400">
                            <Check className="h-5 w-5" />
                          </div>
                          <h5 className="font-bold text-xs text-foreground">
                            Благодарим за Вашата обратна връзка! ❤️
                          </h5>
                          <p className="text-[11px] text-muted-foreground max-w-xs mx-auto">
                            Вашата оценка ни помага да развиваме и усъвършенстваме Glaura AI.
                          </p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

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
                  {showAdvanced ? 'Скрий допълнителни филтри' : 'Добави критерии (предишен опит, трендове)'}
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

            {/* Input Bar with Voice & Send */}
            <div className="p-3 sm:p-3.5 bg-card border-t border-border/60 shrink-0 w-full box-border">
              <div className="relative flex items-center w-full">
                <Textarea
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={isListening ? 'Слушам Ви... Говорете сега' : 'Опишете какво търсите или питайте за свободен час...'}
                  rows={1}
                  disabled={isLoading}
                  className={`w-full min-h-[44px] max-h-24 pr-20 text-xs sm:text-sm py-3 px-3.5 rounded-2xl bg-muted/40 border-border/70 focus:border-primary resize-none transition-all box-border ${
                    isListening ? 'border-red-500/80 ring-2 ring-red-500/20 bg-red-500/5' : ''
                  }`}
                />
                <div className="absolute right-1.5 flex items-center gap-1">
                  {/* Voice Button */}
                  <Button
                    type="button"
                    onClick={toggleVoiceInput}
                    size="icon"
                    className={`h-8 w-8 rounded-xl transition-all ${
                      isListening
                        ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse shadow-md'
                        : 'bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                    title={isListening ? 'Спри гласовото въвеждане' : 'Гласово търсене'}
                    aria-label="Гласово търсене"
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </Button>

                  {/* Send Button */}
                  <Button
                    onClick={() => handleSend()}
                    disabled={!inputValue.trim() || isLoading}
                    size="icon"
                    className="h-8 w-8 rounded-xl bg-gradient-to-r from-purple-600 to-primary text-white shadow-md disabled:opacity-40 hover:opacity-90 transition-all"
                    aria-label="Изпрати съобщение"
                  >
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] text-muted-foreground w-full">
                <span className="flex items-center gap-1">
                  🎙️ Гласово въвеждане или Enter за изпращане
                </span>
                <span>Glaura Beauty Assistant</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Trigger Bubble */}
      <motion.div
        ref={triggerBubbleRef}
        className={`fixed bottom-6 right-6 z-[90] ${isOpen ? 'hidden sm:block' : 'block'}`}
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
          {!isOpen && (
            <span className="absolute inset-0 rounded-full bg-primary/30 blur-md animate-pulse -z-10" />
          )}

          {isOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <>
              <Sparkles className="h-6 w-6 animate-pulse" />
              <span className="absolute top-0 right-0 h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-card ring-1 ring-green-400" />
            </>
          )}
        </Button>
      </motion.div>
    </>
  );
}

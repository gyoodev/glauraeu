'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  Send,
  RotateCcw,
  Bot,
  User,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  ArrowRight,
  Loader2,
  CheckCircle2,
  HelpCircle,
  Scissors,
  MapPin,
  ExternalLink,
  MessageSquare
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  details?: {
    pastBookings?: string;
    trendingChoices?: string;
  };
}

const PRESET_IDEAS = [
  "💇 Балеаж и терапия за коса в центъра на София",
  "💅 Дълготраен гел лак и елегантен маникюр",
  "💆 Релаксиращ масаж и спа за лице",
  "✂️ Мъжко подстригване и оформяне на брада",
  "👁️ Ламиниране на мигли и оформяне на вежди",
  "⭐ Най-високо оценени салони близо до мен"
];

const SESSION_STORAGE_KEY = 'glaura_assistant_messages_v1';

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

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { toast } = useToast();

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

  const handleSend = async (customPrompt?: string) => {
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

      if (data.success && data.recommendations) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: data.recommendations,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, assistantMessage]);
      } else {
        throw new Error(data.error || 'Неуспешно генериране на препоръки');
      }
    } catch (err: any) {
      console.error('Assistant error:', err);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: 'Съжалявам, възникна временна грешка при обработката на Вашата заявка. Моля, проверете връзката си и опитайте отново.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
      toast({
        title: 'Грешка в асистента',
        description: 'Неуспешно свързване с AI услугата. Моля, опитайте отново.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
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
              <h5 key={idx} className="font-extrabold text-foreground pt-1 flex items-center gap-1.5 text-[14px]">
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
            <p key={idx} className="text-foreground/80 text-xs sm:text-sm">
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
                Имате нужда от препоръка за салон или процедура? Попитайте ме!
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
            className="fixed bottom-24 right-4 sm:right-6 z-[90] w-[calc(100vw-2rem)] sm:w-[420px] h-[580px] max-h-[calc(100vh-8rem)] bg-card/95 backdrop-blur-2xl border border-border/80 shadow-2xl rounded-3xl overflow-hidden flex flex-col"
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
                      AI
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Личен гид за салони & процедури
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
                        Как мога да Ви помогна днес?
                      </h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Опишете каква услуга търсите, желания град, атмосфера или стил, и ще подбера идеалните предложения за Вас.
                      </p>
                    </div>

                    {/* Preset Inspiration Pills */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        Бързи предложения:
                      </span>
                      <div className="grid grid-cols-1 gap-1.5">
                        {PRESET_IDEAS.map((idea, index) => (
                          <button
                            key={index}
                            onClick={() => handleSend(idea)}
                            className="text-xs p-2.5 rounded-xl bg-muted/40 hover:bg-primary/15 hover:text-primary border border-border/60 hover:border-primary/40 transition-all text-left font-medium flex items-center justify-between group"
                          >
                            <span className="line-clamp-1">{idea}</span>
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
                      className={`max-w-[88%] p-3.5 rounded-2xl shadow-sm text-xs sm:text-sm ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-purple-600 to-primary text-white rounded-br-none'
                          : 'bg-muted/60 border border-border/60 text-foreground rounded-bl-none'
                      }`}
                    >
                      {msg.sender === 'assistant' ? (
                        <div>
                          {renderFormattedText(msg.text)}

                          {/* Action footer link to salons */}
                          <div className="mt-3 pt-3 border-t border-border/40 flex items-center justify-between gap-2">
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
                    <div className="p-2.5 rounded-2xl bg-muted/60 border border-border/60 flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span>Glaura AI подбира най-добрите предложения...</span>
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

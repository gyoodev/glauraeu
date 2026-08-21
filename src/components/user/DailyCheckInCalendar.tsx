'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { 
  Flame, 
  Star, 
  Gem, 
  Gift, 
  Sparkles, 
  CheckCircle2, 
  Trophy, 
  Coins, 
  Zap, 
  CalendarDays, 
  Award, 
  ShieldCheck, 
  ArrowRight,
  Loader2,
  Lock,
  PartyPopper
} from 'lucide-react';
import { format, isSameDay, parseISO, isYesterday, subDays, startOfWeek, addDays } from 'date-fns';
import { bg } from 'date-fns/locale';
import type { UserProfile } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';

interface DailyCheckInCalendarProps {
  checkIns: string[]; // 'YYYY-MM-DD' strings
  userRole?: UserProfile['role'];
  glowPoints?: number;
  maxStreak?: number;
  onCheckIn?: () => Promise<void>;
  isCheckingIn?: boolean;
}

export function DailyCheckInCalendar({ 
  checkIns, 
  userRole = 'customer',
  glowPoints = 0,
  maxStreak = 0,
  onCheckIn,
  isCheckingIn = false,
}: DailyCheckInCalendarProps) {
  const { toast } = useToast();
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');

  const checkedInDates = useMemo(() => {
    return checkIns.map(dateStr => {
      try {
        return parseISO(dateStr);
      } catch {
        return new Date(dateStr);
      }
    });
  }, [checkIns]);

  const isCheckedInToday = useMemo(() => {
    return checkIns.includes(todayStr);
  }, [checkIns, todayStr]);

  // Calculate current continuous streak
  const streak = useMemo(() => {
    if (checkedInDates.length === 0) return 0;
    const sortedDates = [...checkedInDates].sort((a, b) => b.getTime() - a.getTime());

    let count = 0;
    let checkDate = new Date();

    if (!sortedDates.some(d => isSameDay(d, checkDate))) {
      checkDate = subDays(checkDate, 1);
    }

    for (const date of sortedDates) {
      if (isSameDay(date, checkDate)) {
        count++;
        checkDate = subDays(checkDate, 1);
      } else if (date < checkDate) {
        break;
      }
    }

    return count;
  }, [checkedInDates]);

  const bestStreak = Math.max(maxStreak, streak, checkIns.length > 0 ? 1 : 0);

  // 7-Day Weekly Roadmap (current week Monday to Sunday)
  const weeklyTrack = useMemo(() => {
    const weekStart = startOfWeek(today, { weekStartsOn: 1 }); // Monday
    const days = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = addDays(weekStart, i);
      const dayStr = format(dayDate, 'yyyy-MM-dd');
      const isPast = dayDate < today && !isSameDay(dayDate, today);
      const isCurrentDay = isSameDay(dayDate, today);
      const isChecked = checkIns.includes(dayStr);
      const dayName = format(dayDate, 'EEE', { locale: bg });
      const dayNumber = format(dayDate, 'd');

      days.push({
        dayIndex: i,
        date: dayDate,
        dayStr,
        dayName,
        dayNumber,
        isPast,
        isCurrentDay,
        isChecked,
        points: i === 6 ? '+50 т.' : '+10 т.',
        isBonusDay: i === 6,
      });
    }
    return days;
  }, [checkIns, today]);

  // Milestone rewards definition
  const milestones = [
    { days: 3, tier: 'Бронзов Блясък', reward: 'Бадж в профила + 30 Точки', icon: Star, color: 'text-amber-600 bg-amber-500/10 border-amber-500/20', unlocked: bestStreak >= 3 },
    { days: 7, tier: 'Сребърен Блясък', reward: 'Седмичен бонус + 50 Точки', icon: ShieldCheck, color: 'text-slate-400 bg-slate-500/10 border-slate-500/20', unlocked: bestStreak >= 7 },
    { days: 14, tier: 'Златен Блясък', reward: '-5% отстъпка в партньорски салон', icon: Trophy, color: 'text-amber-400 bg-amber-400/10 border-amber-400/20', unlocked: bestStreak >= 14 },
    { days: 30, tier: 'Диамантен Блясък', reward: 'VIP Статус + Промоции с приоритет', icon: Gem, color: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20', unlocked: bestStreak >= 30 },
  ];

  // Calculate next target milestone
  const nextMilestone = useMemo(() => {
    for (const m of milestones) {
      if (streak < m.days) {
        return m;
      }
    }
    return milestones[milestones.length - 1];
  }, [streak]);

  const progressPercent = Math.min(100, Math.round((streak / nextMilestone.days) * 100));

  const handleClaim = async () => {
    if (isCheckedInToday) {
      toast({
        title: "Вече сте маркирали за днес!",
        description: "Вашият дневен бонус вече е получен.",
      });
      return;
    }
    if (onCheckIn) {
      await onCheckIn();
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Streak Banner */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden relative">
        <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/15 rounded-full blur-3xl pointer-events-none -z-10" />
        
        <CardHeader className="p-4 sm:p-6 md:p-8 bg-gradient-to-b from-orange-500/15 via-orange-500/5 to-transparent border-b border-border/40">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="p-2 sm:p-2.5 rounded-2xl bg-orange-500/20 text-orange-500 shadow-inner shrink-0">
                  <Flame className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <CardTitle className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-foreground flex items-center gap-2">
                    Daily Check-in Серия
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    Влизайте всеки ден, печелете Glow Точки и отключвайте ексклузивни награди!
                  </CardDescription>
                </div>
              </div>
            </div>

            {/* Claim Action Button */}
            <div className="w-full sm:w-auto">
              {isCheckedInToday ? (
                <Button 
                  size="default" 
                  disabled 
                  className="w-full sm:w-auto rounded-2xl font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-5 sm:px-6 py-5 sm:py-6 shadow-sm text-xs sm:text-sm"
                >
                  <CheckCircle2 className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-emerald-500 shrink-0" />
                  Маркиран за днес (+10 т.)
                </Button>
              ) : (
                <Button 
                  size="default" 
                  onClick={handleClaim} 
                  disabled={isCheckingIn}
                  className="w-full sm:w-auto rounded-2xl font-bold bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 transition-all hover:-translate-y-0.5 px-5 sm:px-6 py-5 sm:py-6 text-xs sm:text-sm"
                >
                  {isCheckingIn ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-spin" /> Маркиране...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-pulse" /> Маркирай Check-in (+10 т.)
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-orange-500/15 via-orange-500/5 to-transparent border border-orange-500/20 shadow-sm text-center sm:text-left">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Текуща серия</span>
                <Flame className="h-4 w-4 sm:h-5 sm:w-5 text-orange-500" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-orange-500 mt-1.5 sm:mt-2">
                {streak} <span className="text-xs sm:text-sm font-semibold text-foreground/80">{streak === 1 ? 'ден' : 'дни'}</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/20 shadow-sm text-center sm:text-left">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Най-дълга серия</span>
                <Trophy className="h-4 w-4 sm:h-5 sm:w-5 text-amber-500" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-foreground mt-1.5 sm:mt-2">
                {bestStreak} <span className="text-xs sm:text-sm font-semibold text-foreground/80">{bestStreak === 1 ? 'ден' : 'дни'}</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border border-primary/20 shadow-sm text-center sm:text-left">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Glow Точки</span>
                <Coins className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-primary mt-1.5 sm:mt-2">
                {glowPoints || (checkIns.length * 10)} <span className="text-xs sm:text-sm font-semibold text-foreground/80">т.</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-muted/40 border border-border/60 shadow-sm text-center sm:text-left">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Общо посещения</span>
                <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-foreground mt-1.5 sm:mt-2">
                {checkIns.length} <span className="text-xs sm:text-sm font-semibold text-foreground/80">пъти</span>
              </div>
            </div>
          </div>

          {/* 7-Day Weekly Streak Roadmap */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                Седмична писта (Седмица {format(today, 'w')})
              </h4>
              <span className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                Завършете 7-те дни за <span className="text-amber-500 font-bold">+50 бонус точки</span>!
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2.5 md:gap-3">
              {weeklyTrack.map((day) => (
                <div 
                  key={day.dayIndex}
                  className={`flex flex-col items-center justify-between p-1 sm:p-2.5 md:p-3.5 rounded-xl sm:rounded-2xl border transition-all text-center ${
                    day.isChecked 
                      ? 'bg-orange-500/15 border-orange-500/40 text-orange-600 dark:text-orange-400 shadow-sm'
                      : day.isCurrentDay
                        ? 'bg-primary/15 border-primary ring-2 ring-primary/30 text-primary'
                        : 'bg-muted/30 border-border/60 text-muted-foreground opacity-70'
                  }`}
                >
                  <span className="text-[8px] sm:text-[10px] md:text-xs font-bold uppercase truncate w-full">{day.dayName}</span>
                  <div className="my-1 sm:my-2">
                    {day.isChecked ? (
                      <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-md">
                        <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-5 md:w-5" />
                      </div>
                    ) : day.isBonusDay ? (
                      <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center border border-amber-500/40">
                        <Gift className="h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-5 md:w-5 animate-bounce" />
                      </div>
                    ) : (
                      <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-muted/60 flex items-center justify-center font-bold text-[10px] sm:text-xs">
                        {day.dayNumber}
                      </div>
                    )}
                  </div>
                  <span className="text-[8px] sm:text-[10px] font-extrabold">{day.points}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Progress to Next Milestone */}
          <div className="p-4 sm:p-6 rounded-2xl bg-muted/30 border border-border/60 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-1.5">
              <div className="space-y-0.5">
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Следваща голяма цел: <span className="text-foreground">{nextMilestone.tier} ({nextMilestone.days} дни)</span>
                </span>
                <p className="text-[11px] sm:text-xs text-muted-foreground">{nextMilestone.reward}</p>
              </div>
              <Badge variant="outline" className="self-start sm:self-center font-extrabold text-[10px] sm:text-xs px-2.5 sm:px-3 py-0.5 sm:py-1 bg-primary/10 text-primary border-primary/30">
                {streak} / {nextMilestone.days} дни ({progressPercent}%)
              </Badge>
            </div>
            <Progress value={progressPercent} className="h-2.5 sm:h-3 rounded-full bg-muted" />
          </div>

          {/* Milestone Tier Cards */}
          <div className="space-y-3 sm:space-y-4">
            <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
              <Award className="h-4 w-4 text-primary shrink-0" />
              Нива на Наградите
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {milestones.map((m) => (
                <div 
                  key={m.days}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-2.5 sm:space-y-3 ${
                    m.unlocked 
                      ? 'bg-card/90 border-emerald-500/40 shadow-sm ring-1 ring-emerald-500/20' 
                      : 'bg-muted/20 border-border/60 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className={`p-2 sm:p-2.5 rounded-xl border ${m.color}`}>
                      <m.icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    {m.unlocked ? (
                      <Badge className="bg-emerald-500 text-white text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full">
                        ОТКЛЮЧЕНО
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[9px] sm:text-[10px] font-bold text-muted-foreground px-2 py-0.5 rounded-full border-border/60 flex items-center gap-1">
                        <Lock className="h-3 w-3" /> {m.days} ДНИ
                      </Badge>
                    )}
                  </div>
                  <div>
                    <h5 className="font-extrabold text-xs sm:text-sm text-foreground">{m.tier}</h5>
                    <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 leading-relaxed">{m.reward}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Monthly Calendar History */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
        <CardHeader className="p-4 sm:p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
          <CardTitle className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary shrink-0" />
            Календар на Посещенията
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground">
            Преглед на всички дни през месеца, в които сте влизали и сте поддържали серията си.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 md:p-8 flex justify-center">
          <div className="p-2 sm:p-4 bg-muted/30 rounded-2xl border border-border/60 shadow-inner max-w-sm w-full">
            <Calendar
              mode="single"
              selected={today}
              month={today}
              modifiers={{ checkedIn: checkedInDates }}
              modifiersStyles={{
                checkedIn: { 
                  border: "2px solid hsl(var(--primary))",
                  backgroundColor: 'hsl(var(--primary) / 0.15)',
                  borderRadius: '0.75rem',
                  fontWeight: 'bold',
                  color: 'hsl(var(--primary))'
                },
                selected: {
                  backgroundColor: 'hsl(var(--primary))',
                  color: 'hsl(var(--primary-foreground))',
                  borderRadius: '0.75rem',
                }
              }}
              className="rounded-xl w-full"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

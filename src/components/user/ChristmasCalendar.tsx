'use client';

import React, { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Gift,
  CalendarDays,
  Snowflake,
  TreePine,
  Sparkles,
  CheckCircle2,
  Lock,
  Coins,
  Ticket,
  Crown,
  Trophy,
  PartyPopper,
  Loader2,
  Flame,
  Info,
} from 'lucide-react';
import { format, isSameDay } from 'date-fns';
import { bg } from 'date-fns/locale';
import {
  CHRISTMAS_CALENDAR_START,
  CHRISTMAS_CALENDAR_END,
  CHRISTMAS_MILESTONES,
  getChristmasCalendarDays,
  getChristmasDailyReward,
  getChristmasProgress,
  isChristmasCalendarActive,
  type ChristmasDailyReward,
  type ChristmasMilestone,
  type ChristmasVoucher,
} from '@/lib/christmas-calendar';

interface ChristmasCalendarProps {
  checkIns: string[];
  claimedRewards: string[];
  glowPoints?: number;
  badges?: string[];
  vouchers?: ChristmasVoucher[];
  vipUntil?: string;
  onCheckIn?: () => Promise<void>;
  isCheckingIn?: boolean;
}

function rewardText(reward: ChristmasDailyReward): string {
  if (reward.minPoints !== undefined && reward.maxPoints !== undefined) {
    return `${reward.minPoints}–${reward.maxPoints} т.`;
  }
  return `+${reward.points ?? 0} т.`;
}

function milestoneIcon(milestone: ChristmasMilestone) {
  switch (milestone.kind) {
    case 'points':
      return Coins;
    case 'badge':
      return Trophy;
    case 'vip':
      return Crown;
    case 'voucher':
      return Ticket;
    default:
      return Gift;
  }
}

export function ChristmasCalendar({
  checkIns,
  claimedRewards,
  glowPoints = 0,
  badges = [],
  vouchers = [],
  vipUntil,
  onCheckIn,
  isCheckingIn = false,
}: ChristmasCalendarProps) {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const todayReward = getChristmasDailyReward(today);
  const isCheckedInToday = checkIns.includes(todayStr);
  const isActive = isChristmasCalendarActive(today);

  const days = useMemo(() => getChristmasCalendarDays(), []);

  const monthGroups = useMemo(() => {
    const groups: Array<{ label: string; days: typeof days }> = [];

    days.forEach((day) => {
      const label = format(day.date, 'LLLL yyyy', { locale: bg });
      let group = groups.find((item) => item.label === label);
      if (!group) {
        group = { label, days: [] };
        groups.push(group);
      }
      group.days.push(day);
    });

    return groups;
  }, [days]);

  const milestoneGroups = useMemo(() => {
    return [
      { key: 'A', title: 'Glow точки', icon: Coins, items: CHRISTMAS_MILESTONES.filter((m) => m.group === 'A') },
      { key: 'B', title: 'Баджове и статуси', icon: Crown, items: CHRISTMAS_MILESTONES.filter((m) => m.group === 'B') },
      { key: 'C', title: 'Ваучери и награди', icon: Ticket, items: CHRISTMAS_MILESTONES.filter((m) => m.group === 'C') },
    ];
  }, []);

  const activeVouchers = vouchers.filter((voucher) => !voucher.used);
  const vipIsActive = !!vipUntil && new Date(vipUntil) > today;

  const handleCheckIn = async () => {
    if (isCheckedInToday || !onCheckIn || isCheckingIn) return;
    await onCheckIn();
  };

  return (
    <div className="space-y-6">
      {/* Hero / daily reward */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden relative">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-red-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

        <CardHeader className="p-4 sm:p-6 md:p-8 bg-gradient-to-b from-emerald-500/10 via-red-500/5 to-transparent border-b border-border/40">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 sm:p-2.5 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-red-500/20 text-emerald-600 dark:text-emerald-400 shadow-inner shrink-0">
                  <TreePine className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div>
                  <CardTitle className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-foreground flex flex-wrap items-center gap-2">
                    Коледен календар
                    <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30 text-[10px] font-black">
                      2026 / 2027
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    Отваряйте по един прозорец всеки ден и събирайте точки, баджове и ваучери.
                  </CardDescription>
                </div>
              </div>
              <p className="text-[11px] sm:text-xs font-semibold text-muted-foreground">
                Период: {format(new Date(`${CHRISTMAS_CALENDAR_START}T12:00:00`), 'dd.MM.yyyy')} –{' '}
                {format(new Date(`${CHRISTMAS_CALENDAR_END}T12:00:00`), 'dd.MM.yyyy')}
              </p>
            </div>

            <div className="w-full sm:w-auto">
              {isCheckedInToday ? (
                <Button
                  size="default"
                  disabled
                  className="w-full sm:w-auto rounded-2xl font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-5 sm:px-6 py-5 sm:py-6 shadow-sm text-xs sm:text-sm"
                >
                  <CheckCircle2 className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-emerald-500 shrink-0" />
                  Днес е маркирано
                </Button>
              ) : (
                <Button
                  size="default"
                  onClick={handleCheckIn}
                  disabled={isCheckingIn || !isActive}
                  className="w-full sm:w-auto rounded-2xl font-bold bg-gradient-to-r from-emerald-600 to-red-500 hover:from-emerald-700 hover:to-red-600 text-white shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 transition-all hover:-translate-y-0.5 px-5 sm:px-6 py-5 sm:py-6 text-xs sm:text-sm"
                >
                  {isCheckingIn ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-spin" /> Отваряне...
                    </>
                  ) : (
                    <>
                      {todayReward.type === 'mystery' ? (
                        <Gift className="mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-bounce" />
                      ) : (
                        <Sparkles className="mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
                      )}
                      {todayReward.type === 'mystery' ? 'Отвори мистериозна кутия' : 'Маркирай днес'} ({rewardText(todayReward)})
                    </>
                  )}
                </Button>
              )}
              {!isActive && (
                <p className="mt-2 text-[11px] sm:text-xs text-muted-foreground text-center sm:text-right">
                  Календарът е активен само в посочения период.
                </p>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent border border-emerald-500/20 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Отворени дни</span>
                <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 sm:mt-2">
                {checkIns.length}
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border border-primary/20 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Glow точки</span>
                <Coins className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-primary mt-1.5 sm:mt-2">
                {glowPoints}
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/20 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Баджове</span>
                <Trophy className="h-4 w-4 sm:h-5 sm:w-5 text-amber-500" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-amber-600 dark:text-amber-400 mt-1.5 sm:mt-2">
                {badges.length}
              </div>
            </div>

            <div className="p-3.5 sm:p-5 rounded-2xl bg-gradient-to-br from-red-500/15 via-red-500/5 to-transparent border border-red-500/20 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Активни ваучери</span>
                <Ticket className="h-4 w-4 sm:h-5 sm:w-5 text-red-500" />
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-black text-red-600 dark:text-red-400 mt-1.5 sm:mt-2">
                {activeVouchers.length}
              </div>
            </div>
          </div>

          {(badges.length > 0 || vipIsActive) && (
            <div className="flex flex-wrap gap-2">
              {vipIsActive && (
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold">
                  <Crown className="h-3.5 w-3.5 mr-1" /> VIP до {format(new Date(vipUntil as string), 'dd.MM.yyyy')}
                </Badge>
              )}
              {badges.map((badge) => (
                <Badge key={badge} variant="outline" className="font-bold">
                  <Trophy className="h-3.5 w-3.5 mr-1 text-amber-500" /> {badge}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calendar grid */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
        <CardHeader className="p-4 sm:p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent">
          <CardTitle className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
            <Snowflake className="h-5 w-5 text-primary shrink-0" />
            Прозорците на календара
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground">
            Всеки ден има различна награда. Мистериозните кутии могат да дадат между 10 и 100 точки.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 md:p-8 space-y-7">
          {monthGroups.map((group) => (
            <div key={group.label} className="space-y-3">
              <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary shrink-0" />
                {group.label}
              </h4>
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {group.days.map((day) => {
                  const isClaimed = checkIns.includes(day.dateStr);
                  const isToday = isSameDay(day.date, today);
                  const isPast = day.dateStr < todayStr;
                  const isFuture = day.dateStr > todayStr;
                  const isMystery = day.reward.type === 'mystery';

                  return (
                    <div
                      key={day.dateStr}
                      className={`flex flex-col items-center justify-between p-1 sm:p-2.5 rounded-xl sm:rounded-2xl border text-center transition-all ${
                        isClaimed
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shadow-sm'
                          : isToday
                            ? 'bg-primary/15 border-primary ring-2 ring-primary/30 text-primary'
                            : isPast
                              ? 'bg-muted/30 border-border/60 text-muted-foreground opacity-70'
                              : isFuture
                                ? 'bg-muted/20 border-border/50 text-muted-foreground opacity-60'
                                : 'bg-muted/30 border-border/60 text-muted-foreground'
                      }`}
                      title={`${format(day.date, 'dd.MM.yyyy')} — ${day.reward.label} (${rewardText(day.reward)})`}
                    >
                      <span className="text-[8px] sm:text-[10px] font-bold uppercase truncate w-full">
                        {format(day.date, 'EEE', { locale: bg })}
                      </span>
                      <div className="my-1 sm:my-2">
                        {isClaimed ? (
                          <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md">
                            <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-5 md:w-5" />
                          </div>
                        ) : isMystery ? (
                          <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-red-500/15 text-red-500 flex items-center justify-center border border-red-500/30">
                            <Gift className="h-3.5 w-3.5 sm:h-4 sm:w-4 md:h-5 md:w-5 animate-bounce" />
                          </div>
                        ) : isToday ? (
                          <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-black text-[10px] sm:text-xs shadow-md">
                            {format(day.date, 'd')}
                          </div>
                        ) : (
                          <div className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8 rounded-full bg-muted/60 flex items-center justify-center font-bold text-[10px] sm:text-xs">
                            {isFuture ? <Lock className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> : format(day.date, 'd')}
                          </div>
                        )}
                      </div>
                      <span className="text-[8px] sm:text-[10px] font-extrabold leading-none">
                        {isMystery ? '10–100' : rewardText(day.reward)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Milestones */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
        <CardHeader className="p-4 sm:p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-transparent">
          <CardTitle className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500 shrink-0" />
            Награди за активност
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground">
            Наградите се получават автоматично при достигане на съответния брой отворени дни. Пропуснатите дни не могат да бъдат отваряни по-късно.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 md:p-8 space-y-8">
          {milestoneGroups.map((group) => {
            const GroupIcon = group.icon;
            return (
              <div key={group.key} className="space-y-3">
                <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                  <GroupIcon className="h-4 w-4 text-primary shrink-0" />
                  {group.title}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                  {group.items.map((milestone) => {
                    const progress = getChristmasProgress(milestone, checkIns);
                    const claimed = claimedRewards.includes(milestone.id);
                    const unlocked = claimed || progress >= milestone.threshold;
                    const progressPercent = Math.min(100, Math.round((progress / milestone.threshold) * 100));
                    const Icon = milestoneIcon(milestone);

                    return (
                      <div
                        key={milestone.id}
                        className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                          unlocked
                            ? 'bg-card/90 border-emerald-500/40 shadow-sm ring-1 ring-emerald-500/20'
                            : 'bg-muted/20 border-border/60 opacity-90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className={`p-2 rounded-xl border ${unlocked ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border/60'}`}>
                            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                          </div>
                          {claimed ? (
                            <Badge className="bg-emerald-500 text-white text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full">
                              ПОЛУЧЕНО
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] sm:text-[10px] font-bold text-muted-foreground px-2 py-0.5 rounded-full border-border/60 flex items-center gap-1">
                              <Lock className="h-3 w-3" /> {milestone.threshold}{milestone.countMode === 'advent' ? ' дек.' : ' дни'}
                            </Badge>
                          )}
                        </div>
                        <div>
                          <h5 className="font-extrabold text-xs sm:text-sm text-foreground">{milestone.title}</h5>
                          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 leading-relaxed">{milestone.description}</p>
                        </div>
                        <div className="space-y-1.5">
                          <Progress value={progressPercent} className="h-2 rounded-full bg-muted" />
                          <p className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground">
                            {Math.min(progress, milestone.threshold)} / {milestone.threshold}
                            {milestone.countMode === 'advent' ? ' декемврийски дни' : ' дни'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Vouchers */}
      <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
        <CardHeader className="p-4 sm:p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-red-500/10 via-red-500/5 to-transparent">
          <CardTitle className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
            <Ticket className="h-5 w-5 text-red-500 shrink-0" />
            Моите ваучери
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm text-muted-foreground">
            Покажете кода на партньорския салон при резервация. Ваучерите са еднократни и с посочен срок на валидност.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 md:p-8">
          {vouchers.length === 0 ? (
            <div className="text-center p-6 rounded-2xl bg-muted/30 border border-border/60">
              <Ticket className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm font-semibold text-foreground">Все още нямате ваучери</p>
              <p className="text-xs text-muted-foreground mt-1">Продължете серията, за да отключите първата си отстъпка.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...vouchers]
                .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
                .map((voucher) => {
                  const expired = new Date(voucher.expiresAt) < today;
                  const inactive = voucher.used || expired;

                  return (
                    <div
                      key={`${voucher.id}-${voucher.code}`}
                      className={`p-4 rounded-2xl border ${
                        inactive
                          ? 'bg-muted/20 border-border/60 opacity-70'
                          : 'bg-gradient-to-br from-red-500/10 via-amber-500/5 to-transparent border-red-500/30 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h5 className="font-extrabold text-sm text-foreground">{voucher.title}</h5>
                          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">{voucher.description}</p>
                        </div>
                        <Badge
                          className={
                            inactive
                              ? 'bg-muted text-muted-foreground border border-border/60'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          }
                        >
                          {voucher.used ? 'Използван' : expired ? 'Изтекъл' : 'Активен'}
                        </Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <code className="px-2.5 py-1 rounded-lg bg-background border border-border/70 text-xs font-black tracking-wider text-foreground">
                          {voucher.code}
                        </code>
                        {voucher.discountPercent !== undefined && (
                          <Badge variant="outline" className="font-bold">
                            -{voucher.discountPercent}%
                          </Badge>
                        )}
                        <span className="text-[10px] sm:text-[11px] text-muted-foreground">
                          Валиден до {format(new Date(voucher.expiresAt), 'dd.MM.yyyy')}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
          <div className="mt-4 flex items-start gap-2 p-3 rounded-xl bg-muted/30 border border-border/60">
            <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-[11px] sm:text-xs text-muted-foreground">
              Ваучерите се проверяват ръчно от партньорския салон. Кодът е уникален за Вашия профил.
            </p>
          </div>
        </CardContent>
      </Card>

      {checkIns.length > 0 && (
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <PartyPopper className="h-4 w-4 text-amber-500" />
          Продължавайте да отваряте прозорците — най-голямата награда е в края на календара!
          <Flame className="h-4 w-4 text-orange-500" />
        </div>
      )}
    </div>
  );
}

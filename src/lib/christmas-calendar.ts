import { addDays, format, isWeekend } from 'date-fns';

/**
 * Glaura Christmas Calendar
 * Active period: 01.12.2026 – 31.01.2027
 */
export const CHRISTMAS_CALENDAR_START = '2026-12-01';
export const CHRISTMAS_CALENDAR_END = '2027-01-31';
export const CHRISTMAS_ADVENT_END = '2026-12-24';

const HOLIDAY_DATES = new Set([
  '2026-12-24',
  '2026-12-25',
  '2026-12-31',
  '2027-01-01',
  '2027-01-06',
]);

const MYSTERY_DATES = new Set([
  '2026-12-05',
  '2026-12-12',
  '2026-12-19',
  '2026-12-27',
  '2027-01-03',
  '2027-01-10',
  '2027-01-17',
  '2027-01-24',
]);

const DOUBLE_POINTS_DATES = new Set([
  '2026-12-20',
  '2026-12-21',
  '2027-01-17',
  '2027-01-18',
]);

export type ChristmasDailyRewardType = 'standard' | 'weekend' | 'holiday' | 'mystery' | 'double';

export interface ChristmasDailyReward {
  type: ChristmasDailyRewardType;
  label: string;
  points?: number;
  minPoints?: number;
  maxPoints?: number;
  isDouble?: boolean;
}

export interface ChristmasVoucherDefinition {
  title: string;
  description: string;
  discountPercent?: number;
  validityDays: number;
}

export type ChristmasMilestoneKind = 'points' | 'badge' | 'vip' | 'voucher';

export interface ChristmasMilestone {
  id: string;
  group: 'A' | 'B' | 'C';
  threshold: number;
  countMode?: 'total' | 'advent';
  title: string;
  description: string;
  kind: ChristmasMilestoneKind;
  points?: number;
  badge?: string;
  vipDays?: number;
  voucher?: ChristmasVoucherDefinition;
}

export interface ChristmasVoucher {
  id: string;
  code: string;
  title: string;
  description: string;
  issuedAt: string;
  expiresAt: string;
  discountPercent?: number;
  used: boolean;
}

export const CHRISTMAS_MILESTONES: ChristmasMilestone[] = [
  // Group A — Glow points
  { id: 'a5-7-days', group: 'A', threshold: 7, title: '7 отворени дни', description: '+50 Glow точки', kind: 'points', points: 50 },
  { id: 'a6-14-days', group: 'A', threshold: 14, title: '14 отворени дни', description: '+100 Glow точки', kind: 'points', points: 100 },
  { id: 'a7-24-days', group: 'A', threshold: 24, title: '24 отворени дни (Адвент)', description: '+150 Glow точки', kind: 'points', points: 150 },
  { id: 'a8-31-days', group: 'A', threshold: 31, title: '31 отворени дни', description: '+200 Glow точки', kind: 'points', points: 200 },
  { id: 'a9-62-days', group: 'A', threshold: 62, title: '62 отворени дни', description: '+500 Glow точки', kind: 'points', points: 500 },

  // Group B — Badges, frames and VIP status
  { id: 'b1-christmas-glow', group: 'B', threshold: 24, title: 'Коледен блясък', description: 'Бадж „Коледен блясък“ в профила', kind: 'badge', badge: 'Коледен блясък' },
  { id: 'b2-winter-legend', group: 'B', threshold: 62, title: 'Зимна легенда', description: 'Бадж „Зимна легенда“ в профила', kind: 'badge', badge: 'Зимна легенда' },
  { id: 'b3-advent-master', group: 'B', threshold: 24, countMode: 'advent', title: 'Адвент майстор', description: 'Бадж за 24/24 декемврийски дни', kind: 'badge', badge: 'Адвент майстор' },
  { id: 'b4-winter-frame', group: 'B', threshold: 31, title: 'Зимна рамка', description: 'Зимна профилна рамка', kind: 'badge', badge: 'Зимна рамка' },
  { id: 'b5-vip', group: 'B', threshold: 31, title: 'VIP статус', description: '30 дни VIP статус и приоритетни промоции', kind: 'vip', vipDays: 30 },

  // Group C — Vouchers (C6 is the highest tier — all 62 days)
  { id: 'c1-5-percent', group: 'C', threshold: 7, title: '5% отстъпка', description: '5% отстъпка, валидна 7 дни', kind: 'voucher', voucher: { title: '5% отстъпка', description: 'Отстъпка при резервация при партньорски салон.', discountPercent: 5, validityDays: 7 } },
  { id: 'c2-10-percent', group: 'C', threshold: 14, title: '10% отстъпка', description: '10% отстъпка, валидна 14 дни', kind: 'voucher', voucher: { title: '10% отстъпка', description: 'Отстъпка при резервация при партньорски салон.', discountPercent: 10, validityDays: 14 } },
  { id: 'c3-15-percent', group: 'C', threshold: 24, title: '15% отстъпка', description: '15% отстъпка, валидна 30 дни', kind: 'voucher', voucher: { title: '15% отстъпка', description: 'Отстъпка при резервация при партньорски салон.', discountPercent: 15, validityDays: 30 } },
  { id: 'c4-20-percent', group: 'C', threshold: 31, title: '20% отстъпка', description: '20% отстъпка, валидна 30 дни', kind: 'voucher', voucher: { title: '20% отстъпка', description: 'Отстъпка при резервация при партньорски салон.', discountPercent: 20, validityDays: 30 } },
  { id: 'c5-free-addon', group: 'C', threshold: 24, title: 'Безплатна доп. услуга', description: 'Безплатна допълнителна услуга при партньор', kind: 'voucher', voucher: { title: 'Безплатна допълнителна услуга', description: 'Маска, оформяне на вежди или друга допълнителна услуга при партньорски салон.', validityDays: 30 } },
  { id: 'c6-free-consultation', group: 'C', threshold: 62, title: 'Безплатна консултация', description: 'Безплатна консултация при партньор — най-високата награда', kind: 'voucher', voucher: { title: 'Безплатна консултация', description: 'Безплатна професионална консултация при партньорски салон. Най-високата награда в коледния календар.', validityDays: 60 } },
];

export function isChristmasCalendarActive(date: Date = new Date()): boolean {
  const dateStr = format(date, 'yyyy-MM-dd');
  return dateStr >= CHRISTMAS_CALENDAR_START && dateStr <= CHRISTMAS_CALENDAR_END;
}

export function isChristmasDay(dateStr: string): boolean {
  return dateStr >= CHRISTMAS_CALENDAR_START && dateStr <= CHRISTMAS_CALENDAR_END;
}

export function getChristmasDailyReward(date: Date): ChristmasDailyReward {
  const dateStr = format(date, 'yyyy-MM-dd');
  const isHoliday = HOLIDAY_DATES.has(dateStr);
  const isMystery = MYSTERY_DATES.has(dateStr);
  const isDouble = DOUBLE_POINTS_DATES.has(dateStr);
  const weekend = isWeekend(date);

  let reward: ChristmasDailyReward;

  if (isHoliday) {
    reward = { type: 'holiday', label: 'Празничен бонус', points: 50 };
  } else if (isMystery) {
    reward = { type: 'mystery', label: 'Мистериозна кутия', minPoints: 10, maxPoints: 100 };
  } else if (weekend) {
    reward = { type: 'weekend', label: 'Уикенд бонус', points: 20 };
  } else {
    reward = { type: 'standard', label: 'Дневен бонус', points: 10 };
  }

  if (isDouble) {
    reward = {
      ...reward,
      type: 'double',
      label: `x2 ${reward.label}`,
      isDouble: true,
      points: reward.points !== undefined ? reward.points * 2 : undefined,
      minPoints: reward.minPoints !== undefined ? reward.minPoints * 2 : undefined,
      maxPoints: reward.maxPoints !== undefined ? reward.maxPoints * 2 : undefined,
    };
  }

  return reward;
}

export function rollChristmasDailyPoints(date: Date): number {
  const reward = getChristmasDailyReward(date);
  if (reward.points !== undefined) return reward.points;
  const min = reward.minPoints ?? 10;
  const max = reward.maxPoints ?? 100;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function countAdventCheckIns(checkIns: string[]): number {
  return checkIns.filter((dateStr) => dateStr >= CHRISTMAS_CALENDAR_START && dateStr <= CHRISTMAS_ADVENT_END).length;
}

export function getChristmasProgress(milestone: ChristmasMilestone, checkIns: string[]): number {
  if (milestone.countMode === 'advent') {
    return countAdventCheckIns(checkIns);
  }
  return checkIns.length;
}

export function createChristmasVoucher(milestone: ChristmasMilestone, userId: string): ChristmasVoucher | null {
  if (milestone.kind !== 'voucher' || !milestone.voucher) return null;

  const issuedAt = new Date();
  const expiresAt = addDays(issuedAt, milestone.voucher.validityDays);
  const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
  const userPart = userId.slice(0, 4).toUpperCase();

  return {
    id: milestone.id,
    code: `XMAS-${userPart}-${randomPart}`,
    title: milestone.voucher.title,
    description: milestone.voucher.description,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    discountPercent: milestone.voucher.discountPercent,
    used: false,
  };
}

export function getChristmasCalendarDays(): Array<{ dateStr: string; date: Date; reward: ChristmasDailyReward }> {
  const days: Array<{ dateStr: string; date: Date; reward: ChristmasDailyReward }> = [];
  let cursor = new Date(`${CHRISTMAS_CALENDAR_START}T12:00:00`);
  const end = new Date(`${CHRISTMAS_CALENDAR_END}T12:00:00`);

  while (cursor <= end) {
    days.push({
      dateStr: format(cursor, 'yyyy-MM-dd'),
      date: new Date(cursor),
      reward: getChristmasDailyReward(cursor),
    });
    cursor = addDays(cursor, 1);
  }

  return days;
}

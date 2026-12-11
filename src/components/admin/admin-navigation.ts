import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  CalendarCheck,
  CreditCard,
  Crown,
  Gift,
  Home,
  Mail,
  Megaphone,
  MessageSquareText,
  Newspaper,
  Settings,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';

export interface AdminNavItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview',
    label: 'Преглед',
    items: [
      {
        href: '/admin',
        label: 'Табло',
        description: 'Обобщени показатели и активност',
        icon: Home,
        keywords: ['dashboard', 'табло', 'начало', 'статистика'],
      },
    ],
  },
  {
    id: 'operations',
    label: 'Управление',
    items: [
      {
        href: '/admin/business',
        label: 'Бизнеси',
        description: 'Салони, одобрение и управление',
        icon: Briefcase,
        keywords: ['салони', 'salons', 'бизнеси', 'business'],
      },
      {
        href: '/admin/bookings',
        label: 'Резервации',
        description: 'Часове, статуси и клиенти',
        icon: CalendarCheck,
        keywords: ['bookings', 'резервации', 'часове'],
      },
      {
        href: '/admin/reviews',
        label: 'Отзиви',
        description: 'Модерация на отзиви',
        icon: MessageSquareText,
        keywords: ['reviews', 'отзиви', 'коментари'],
      },
      {
        href: '/admin/promotions',
        label: 'Промоции',
        description: 'Кампании и Last Minute оферти',
        icon: Gift,
        keywords: ['promotions', 'промоции', 'оферти'],
      },
    ],
  },
  {
    id: 'people',
    label: 'Хора и приходи',
    items: [
      {
        href: '/admin/users',
        label: 'Потребители',
        description: 'Профили, роли и достъп',
        icon: Users,
        keywords: ['users', 'потребители', 'клиенти', 'акаунти'],
      },
      {
        href: '/admin/subscriptions',
        label: 'Абонаменти',
        description: 'Business+ планове и подновявания',
        icon: Crown,
        keywords: ['subscriptions', 'абонаменти', 'business+'],
      },
      {
        href: '/admin/payments',
        label: 'Плащания',
        description: 'Транзакции и приходи',
        icon: CreditCard,
        keywords: ['payments', 'плащания', 'приходи', 'фактури'],
      },
    ],
  },
  {
    id: 'communication',
    label: 'Комуникация',
    items: [
      {
        href: '/admin/contacts',
        label: 'Запитвания',
        description: 'Съобщения от контактната форма',
        icon: Mail,
        keywords: ['contacts', 'запитвания', 'съобщения', 'имейли'],
      },
      {
        href: '/admin/newsletter',
        label: 'Бюлетин',
        description: 'Абонати и кампании',
        icon: Newspaper,
        keywords: ['newsletter', 'бюлетин', 'абонати'],
      },
      {
        href: '/admin/site-alerts',
        label: 'Системни съобщения',
        description: 'Банери и известия в сайта',
        icon: Megaphone,
        keywords: ['alerts', 'съобщения', 'банери', 'известия'],
      },
    ],
  },
  {
    id: 'system',
    label: 'Система',
    items: [
      {
        href: '/admin/assistant',
        label: 'AI Асистент',
        description: 'Знания и поведение на асистента',
        icon: Sparkles,
        keywords: ['ai', 'assistant', 'асистент', 'изкуствен интелект'],
      },
      {
        href: '/admin/mobile',
        label: 'Мобилно приложение',
        description: 'Build-ове, версии и store настройки',
        icon: Smartphone,
        keywords: ['mobile', 'app', 'apk', 'ios', 'android', 'приложение'],
      },
      {
        href: '/admin/settings',
        label: 'Настройки',
        description: 'Глобални настройки на платформата',
        icon: Settings,
        keywords: ['settings', 'настройки', 'конфигурация'],
      },
    ],
  },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = ADMIN_NAV_GROUPS.flatMap((group) => group.items);

export function isAdminRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findAdminNavItem(pathname: string | null): AdminNavItem | undefined {
  if (!pathname) return undefined;
  return ADMIN_NAV_ITEMS.filter((item) => isAdminRouteActive(pathname, item.href)).sort(
    (a, b) => b.href.length - a.href.length
  )[0];
}

export function findAdminNavGroup(pathname: string | null): AdminNavGroup | undefined {
  if (!pathname) return undefined;
  return ADMIN_NAV_GROUPS.find((group) => group.items.some((item) => isAdminRouteActive(pathname, item.href)));
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCookie, setCookie } from '@/lib/cookies';
import { cn } from '@/lib/utils';

const THEME_COOKIE_KEY = 'glowy-theme';

export type ResolvedTheme = 'light' | 'dark';

function resolveTheme(stored: string | null): ResolvedTheme {
  if (stored === 'light' || stored === 'dark') return stored;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyTheme(theme: ResolvedTheme) {
  document.documentElement.classList.remove('light', 'dark');
  document.documentElement.classList.add(theme);
}

export function useAdminTheme() {
  const [theme, setTheme] = useState<ResolvedTheme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const resolved = resolveTheme(getCookie(THEME_COOKIE_KEY));
    setTheme(resolved);
    applyTheme(resolved);
    setMounted(true);

    if (getCookie(THEME_COOKIE_KEY)) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      const next = event.matches ? 'dark' : 'light';
      setTheme(next);
      applyTheme(next);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback(() => {
    const current = (document.documentElement.classList.contains('dark') ? 'dark' : 'light') as ResolvedTheme;
    const next: ResolvedTheme = current === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
    setCookie(THEME_COOKIE_KEY, next, 365);
  }, []);

  return { theme, mounted, toggle };
}

interface AdminThemeToggleProps {
  theme: ResolvedTheme;
  onToggle: () => void;
  mounted?: boolean;
  className?: string;
}

export function AdminThemeToggle({ theme, onToggle, mounted = true, className }: AdminThemeToggleProps) {
  const isDark = mounted && theme === 'dark';

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onToggle}
      aria-label={isDark ? 'Светла тема' : 'Тъмна тема'}
      title={isDark ? 'Светла тема' : 'Тъмна тема'}
      className={cn('h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground', className)}
    >
      {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </Button>
  );
}

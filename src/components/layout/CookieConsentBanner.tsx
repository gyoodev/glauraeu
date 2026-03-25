// src/components/layout/CookieConsentBanner.tsx
'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { getCookie, setCookie } from '@/lib/cookies';
import { cn } from '@/lib/utils';
import { Cookie, X } from 'lucide-react';
import Link from 'next/link';

const COOKIE_CONSENT_KEY = 'glowy-cookie-consent';

export function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = getCookie(COOKIE_CONSENT_KEY);
    if (consent !== 'true') {
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    setCookie(COOKIE_CONSENT_KEY, 'true', 365); // Consent for 1 year
    setIsVisible(false);
  };

  const handleDecline = () => {
    setIsVisible(false);
  };

  return (
    <div
      className={cn(
        "fixed bottom-4 left-1/2 -translate-x-1/2 z-[200] w-[calc(100%-2rem)] max-w-2xl rounded-lg bg-background/95 p-4 shadow-2xl backdrop-blur-sm supports-[backdrop-filter]:bg-background/80 border transition-all duration-500 ease-out",
        isVisible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0 pointer-events-none"
      )}
      role="dialog"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-description"
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Cookie className="h-6 w-6 text-primary shrink-0" />
          <p id="cookie-consent-description" className="text-sm text-muted-foreground">
            Ние използваме "бисквитки", за да подобрим вашето преживяване. Като продължавате, вие се съгласявате с нашата{' '}
            <Link href="/privacy" className="underline hover:text-primary">Политика за поверителност</Link>.
          </p>
        </div>
        <div className="flex gap-3 self-end sm:self-center shrink-0">
            <Button onClick={handleDecline} variant="outline" size="sm">Отказвам</Button>
            <Button onClick={handleAccept} size="sm">Приемам</Button>
        </div>
      </div>
    </div>
  );
}

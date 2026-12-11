
import '@/app/globals.css';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';

import { cn } from '@/lib/utils';
import { Toaster } from '@/components/ui/toaster';
import { CookieConsentBanner } from '@/components/layout/CookieConsentBanner';
import { PWAInstallBanner } from '@/components/layout/PWAInstallBanner';
import { Header } from '@/components/layout/header';
import { ClientFooter } from '@/components/layout/client-footer';
import { GlauraAssistantBubble } from '@/components/ai/GlauraAssistantBubble';
import { SiteChromeGate } from '@/components/layout/SiteChromeGate';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'cyrillic-ext', 'latin-ext'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: {
    default: 'Glaura - Открий своя блясък',
    template: '%s | Glaura',
  },
  description: 'Открийте най-добрите салони за красота и услуги във Вашия град. Запазете час лесно и бързо с Glaura. Фризьорски салони, маникюр, спа и други.',
  keywords: ['салон за красота', 'фризьор', 'маникюр', 'педикюр', 'козметик', 'спа', 'резервация на час', 'Glaura', 'салони в софия', 'салони в пловдив', 'салони в бургас'],
  authors: [{ name: 'GKDEV', url: 'https://gkdev.org' }],
  creator: 'GKDEV',
  publisher: 'Glaura',
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon/favicon.ico',
    apple: '/favicon/apple-touch-icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bg" className={plusJakartaSans.variable} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#E6E6FA" />
        <link rel="preconnect" href="https://i.ibb.co" />
        <link rel="dns-prefetch" href="https://i.ibb.co" />
        <link rel="preconnect" href="https://firestore.googleapis.com" />
      </head>
      <body 
        className={cn("min-h-screen bg-background font-sans antialiased text-foreground selection:bg-primary/20 selection:text-primary")}
        suppressHydrationWarning
      >
        <SiteChromeGate>
          <Header />
        </SiteChromeGate>
        <main className="flex-1 bg-background">
          {children}
        </main>
        <SiteChromeGate>
          <ClientFooter />
          <CookieConsentBanner />
          <PWAInstallBanner />
          <GlauraAssistantBubble />
        </SiteChromeGate>
        <Toaster />
      </body>
    </html>
  );
}


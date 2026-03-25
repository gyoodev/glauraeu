
import '@/app/globals.css';
import type { Metadata } from 'next';

import { cn } from '@/lib/utils';
import { Toaster } from '@/components/ui/toaster';
import { CookieConsentBanner } from '@/components/layout/CookieConsentBanner';
import FirebaseConfigErrorPage from '@/components/layout/FirebaseConfigErrorPage';
import { PWAInstallBanner } from '@/components/layout/PWAInstallBanner';
import { Header } from '@/components/layout/header';
import { ClientFooter } from '@/components/layout/client-footer';

// This is a simplified check. If the required env vars are missing during build, the app will show an error page.
const isFirebaseLikelyConfigured = !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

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
  if (!isFirebaseLikelyConfigured) {
    return (
      <html lang="bg">
        <body>
          <FirebaseConfigErrorPage />
        </body>
      </html>
    );
  }

  return (
    <html lang="bg" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#E6E6FA" />
      </head>
      <body className={cn(
          "min-h-screen bg-background font-sans antialiased"
        )}>
        <Header />
        <main className="flex-1 bg-background">
          {children}
        </main>
        <ClientFooter />
        <Toaster />
        <CookieConsentBanner />
        <PWAInstallBanner />
      </body>
    </html>
  );
}

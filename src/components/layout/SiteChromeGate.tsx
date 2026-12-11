'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Keeps the public site chrome (header, footer, chat bubble, install banners)
 * out of the admin panel. This avoids a duplicated header, double auth
 * listeners and unnecessary client JavaScript on admin routes.
 */
export function SiteChromeGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) return null;
  return <>{children}</>;
}

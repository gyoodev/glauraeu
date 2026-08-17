import { NextResponse } from 'next/server';
import { getPaypalSettings } from '@/lib/paypal';

export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = await getPaypalSettings();
  return NextResponse.json({
    clientId: settings.clientId,
    paypalEmail: settings.paypalEmail,
    environment: settings.environment,
  });
}



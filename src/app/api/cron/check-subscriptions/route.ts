import { NextRequest, NextResponse } from 'next/server';
import { runExpiryMaintenance } from '@/lib/expireSubscriptions';

export const dynamic = 'force-dynamic';

/**
 * Daily cron entry point for subscription / promotion expiry.
 *
 * Called by:
 *   - Vercel Cron (`vercel.json`, 03:00 UTC),
 *   - Netlify scheduled function (`netlify/functions/cleanup-expired.mts`).
 *
 * If `CRON_SECRET_TOKEN` (or Vercel's `CRON_SECRET`) is set, the caller must
 * provide it either as `?token=...` or `Authorization: Bearer ...`.
 */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET_TOKEN || process.env.CRON_SECRET;
  if (!secret) return true;

  const queryToken = req.nextUrl.searchParams.get('token');
  if (queryToken && queryToken === secret) return true;

  const authorization = req.headers.get('authorization');
  if (authorization === `Bearer ${secret}`) return true;

  return false;
}

async function handleCron(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runExpiryMaintenance();
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Cron check-subscriptions execution error:', error);
    return NextResponse.json(
      {
        success: false,
        message: error?.message || 'Error running check-subscriptions cron',
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/requireAdmin';
import { runExpiryMaintenance } from '@/lib/expireSubscriptions';

export const dynamic = 'force-dynamic';

/**
 * Manual trigger for the daily subscription / promotion maintenance.
 * Admin-only. The scheduled runs use `/api/cron/check-subscriptions`.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const result = await runExpiryMaintenance();
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Cleanup overall error:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Cleanup failed.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}

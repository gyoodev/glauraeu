import { NextRequest, NextResponse } from 'next/server';
import { executeCleanup } from '@/app/api/admin/cleanup-promotions/route';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const result = await executeCleanup();
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("Cron check-subscriptions execution error:", error);
    return NextResponse.json({ success: false, message: error?.message || 'Error running check-subscriptions cron' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const result = await executeCleanup();
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("Cron check-subscriptions execution error:", error);
    return NextResponse.json({ success: false, message: error?.message || 'Error running check-subscriptions cron' }, { status: 500 });
  }
}

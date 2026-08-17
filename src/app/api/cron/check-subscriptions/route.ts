import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const host = req.headers.get('host') || 'localhost:3000';
  const protocol = req.headers.get('x-forwarded-proto') || 'https';
  const url = `${protocol}://${host}/api/admin/cleanup-promotions`;

  try {
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Cron check-subscriptions forward error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const host = req.headers.get('host') || 'localhost:3000';
  const protocol = req.headers.get('x-forwarded-proto') || 'https';
  const url = `${protocol}://${host}/api/admin/cleanup-promotions`;

  try {
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Cron check-subscriptions forward error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

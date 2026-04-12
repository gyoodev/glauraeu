import { NextResponse } from 'next/server';

export async function GET() {
    return NextResponse.json({
        clientId: process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || process.env.PAYPAL_CLIENT_ID || null
    });
}

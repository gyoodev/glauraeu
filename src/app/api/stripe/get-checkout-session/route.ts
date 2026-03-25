
import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { adminDb } from '@/lib/firebaseAdmin';

// This function retrieves details about a Stripe checkout session.
// It's used on the success page to show payment confirmation details.
export async function POST(req: NextRequest) {
    if (!adminDb) {
        return NextResponse.json({ message: 'Server configuration error.' }, { status: 500 });
    }
    
    try {
        const { sessionId, userId } = await req.json();

        if (!sessionId) {
            return NextResponse.json({ message: 'Session ID is required.' }, { status: 400 });
        }
        if (!userId) {
            return NextResponse.json({ message: 'User ID is required.' }, { status: 400 });
        }

        // Retrieve the session from Stripe
        const session = await stripe.checkout.sessions.retrieve(sessionId, {
            expand: ['line_items.data.price.product'],
        });

        // Security check: Ensure the session belongs to the user asking for it
        if (session.metadata?.firebaseUID !== userId && session.customer_details?.email !== (await adminDb.collection('users').doc(userId).get()).data()?.email) {
            return NextResponse.json({ message: 'Unauthorized access to session.' }, { status: 403 });
        }
        
        // Extract line item details
        const lineItem = session.line_items?.data[0];
        const product = lineItem?.price?.product as any;

        const paymentDetails = {
            id: session.id,
            amount: session.amount_total ? (session.amount_total / 100).toFixed(2) : '0.00',
            currency: session.currency || 'eur',
            date: new Date(session.created * 1000).toISOString(),
            description: product?.name || 'Glaura План',
            paymentMethod: session.payment_method_types?.[0] || 'card',
        };

        return NextResponse.json(paymentDetails);

    } catch (e: any) {
        console.error('Stripe get session error:', e);
        return NextResponse.json({ message: e.message || 'An unknown error occurred.' }, { status: 500 });
    }
}

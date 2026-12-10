
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';
import type { Promotion, UserProfile } from '@/types';
import { addDays } from 'date-fns';

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

async function getSubscriptionPrices() {
    if (!adminDb) {
        console.error("Stripe Webhook: Firebase Admin SDK not initialized.");
        return { monthlyPrice: 15, yearlyPrice: 162 };
    }
    const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
    const settingsData = settingsDoc.data();

    if (settingsDoc.exists && settingsData?.businessPlusMonthlyPrice) {
        const monthlyPrice = settingsData.businessPlusMonthlyPrice;
        return {
            monthlyPrice: monthlyPrice,
            yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
        };
    }
    return { monthlyPrice: 15, yearlyPrice: 162 };
}

export async function POST(req: NextRequest) {
    const body = await req.text();
    const signature = req.headers.get('Stripe-Signature') as string;

    if (!webhookSecret) {
        console.error('Stripe Webhook Secret is not configured.');
        return NextResponse.json({ error: 'Webhook secret is not configured.' }, { status: 500 });
    }
    if (!adminDb) {
        console.error('Stripe Webhook: Firebase Admin DB is not initialized.');
        return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 });
    }

    let event: Stripe.Event;

    try {
        event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err: any) {
        console.error(`Webhook signature verification failed: ${err.message}`);
        return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
    }

    if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        
        try {
            const { firebaseUID: userId, packageId, businessId } = session.metadata || {};

            if (!userId || !packageId) {
                console.error('Webhook Error: Missing firebaseUID or packageId in session metadata.', session.metadata);
                return NextResponse.json({ error: 'Missing metadata in session.' }, { status: 400 });
            }

            const userRef = adminDb.collection('users').doc(userId);
            const userDoc = await userRef.get();
            const userData = userDoc.data() as UserProfile | undefined;

            const { monthlyPrice, yearlyPrice } = await getSubscriptionPrices();
            const promotionPackages = {
                '7days': { name: 'Сребърен план', durationDays: 7, price: 5, type: 'one_time' },
                '30days': { name: 'Златен план', durationDays: 30, price: 15, type: 'one_time' },
                '90days': { name: 'Диамантен план', durationDays: 90, price: 35, type: 'one_time' },
                'business_plus_monthly': { name: 'Glaura Бизнес+ (Месечен)', durationDays: 30, price: monthlyPrice, type: 'subscription' },
                'business_plus_yearly': { name: 'Glaura Бизнес+ (Годишен)', durationDays: 365, price: yearlyPrice, type: 'subscription' }
            };

            const chosenPackage = promotionPackages[packageId as keyof typeof promotionPackages];
            if (!chosenPackage) {
                console.error(`Webhook Error: Invalid packageId "${packageId}" received.`);
                return NextResponse.json({ error: 'Invalid package ID.' }, { status: 400 });
            }
            
            const now = new Date();
            const salonRef = businessId ? adminDb.collection('salons').doc(businessId) : null;
            
            // Handle one-time promotion payments for a specific business
            if (chosenPackage.type === 'one_time' && salonRef) {
                const expiryDate = addDays(now, chosenPackage.durationDays);
                const salonDoc = await salonRef.get();
                const salonName = salonDoc?.exists ? salonDoc.data()?.name : 'Неизвестен салон';
                const newPromotion: Promotion = {
                    isActive: true, packageId, packageName: chosenPackage.name,
                    purchasedAt: AdminTimestamp.fromDate(now),
                    expiresAt: expiryDate.toISOString(),
                    paymentMethod: 'stripe', transactionId: session.id, type: 'one_time',
                };
                await salonRef.set({ promotion: newPromotion }, { merge: true });

                await adminDb.collection('promotionsPayments').add({
                    businessId: businessId,
                    businessName: salonName,
                    promotionId: packageId,
                    promotionDetails: chosenPackage.name,
                    amount: (session.amount_total || 0) / 100,
                    currency: session.currency || 'eur',
                    status: 'completed',
                    paymentMethod: 'stripe',
                    transactionId: session.id,
                    createdAt: AdminTimestamp.fromMillis(event.created * 1000),
                    userId: userId,
                    ownerName: userData?.name,
                    ownerEmail: userData?.email,
                    type: 'one_time',
                    stripeCustomerId: session.customer as string,
                });
            } 
            // Handle subscription payments for the user (Business+)
            else if (chosenPackage.type === 'subscription' && session.subscription) {
                const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
                const expiryDate = new Date(subscription.current_period_end * 1000);

                const userSnap = await userRef.get();
                const currentRole = userSnap.data()?.role;
                const previousRole = (currentRole && currentRole !== 'business+') ? currentRole : (userSnap.data()?.previousRole || 'business');

                await userRef.set({
                    role: 'business+',
                    previousRole,
                    businessPlusExpiresAt: expiryDate.toISOString(),
                    businessPlusActivatedAt: new Date().toISOString(),
                    businessPlusPackageId: packageId,
                    businessplus: true,
                    lastUpdatedAt: new Date().toISOString(),
                }, { merge: true });

                await adminDb.collection('subscriptions').doc(subscription.id).set({
                    userId: userId,
                    stripeCustomerId: subscription.customer as string,
                    stripeSubscriptionId: subscription.id,
                    status: subscription.status,
                    planId: packageId,
                    planName: chosenPackage.name,
                    currentPeriodStart: AdminTimestamp.fromMillis(subscription.current_period_start * 1000),
                    currentPeriodEnd: AdminTimestamp.fromMillis(subscription.current_period_end * 1000),
                    createdAt: AdminTimestamp.fromMillis(subscription.created * 1000),
                    paymentProvider: 'stripe',
                }, { merge: true });

                // Also log this subscription activation as a payment
                await adminDb.collection('promotionsPayments').add({
                    businessId: null,
                    businessName: `Абонамент за ${userData?.name}`,
                    promotionId: packageId,
                    promotionDetails: chosenPackage.name,
                    amount: (session.amount_total || 0) / 100,
                    currency: session.currency || 'eur',
                    status: 'completed',
                    paymentMethod: 'stripe',
                    transactionId: session.id,
                    createdAt: AdminTimestamp.fromMillis(event.created * 1000),
                    userId: userId,
                    ownerName: userData?.name,
                    ownerEmail: userData?.email,
                    type: 'subscription',
                    stripeCustomerId: session.customer as string,
                });
            }

            console.log(`Successfully processed Stripe session ${session.id}.`);
        } catch (dbError) {
            console.error('Webhook database processing error:', dbError);
            return NextResponse.json({ error: 'Database update failed after payment.' }, { status: 500 });
        }
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
        const subscription = event.data.object as Stripe.Subscription;
        const subscriptionRef = adminDb.collection('subscriptions').doc(subscription.id);
        const subscriptionDoc = await subscriptionRef.get();

        // Only subscriptions created through the app have a local record to sync.
        if (!subscriptionDoc.exists) {
            return NextResponse.json({ received: true });
        }

        const existing = subscriptionDoc.data() || {};
        const nowIso = new Date().toISOString();

        const hasPeriodStart = typeof subscription.current_period_start === 'number' && subscription.current_period_start > 0;
        const hasPeriodEnd = typeof subscription.current_period_end === 'number' && subscription.current_period_end > 0;
        const periodStart = hasPeriodStart
            ? AdminTimestamp.fromMillis(subscription.current_period_start * 1000)
            : existing.currentPeriodStart;
        const periodEnd = hasPeriodEnd
            ? AdminTimestamp.fromMillis(subscription.current_period_end * 1000)
            : existing.currentPeriodEnd;
        const expiryIso = hasPeriodEnd
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : existing.businessPlusExpiresAt;

        await subscriptionRef.update({
            status: subscription.status,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            lastUpdatedAt: nowIso,
        });

        const userId = existing.userId;
        if (!userId) {
            return NextResponse.json({ received: true });
        }

        const userRef = adminDb.collection('users').doc(userId);
        const userDoc = await userRef.get();
        if (!userDoc.exists) {
            return NextResponse.json({ received: true });
        }

        const userData = userDoc.data() || {};
        const storedPreviousRole = userData.previousRole;
        const restoredRole = storedPreviousRole && storedPreviousRole !== 'business+' ? storedPreviousRole : 'business';
        const activeStatuses = ['active', 'trialing', 'past_due'];
        const deadStatuses = ['canceled', 'unpaid', 'incomplete_expired'];

        if (deadStatuses.includes(subscription.status)) {
            await userRef.update({
                role: restoredRole,
                businessPlusExpiresAt: null,
                businessplus: false,
                lastUpdatedAt: nowIso,
            });
        } else if (activeStatuses.includes(subscription.status) && expiryIso) {
            // Renewals extend access; keep the user on Business+ until the new period ends.
            const currentRole = userData.role;
            const previousRole = (currentRole && currentRole !== 'business+')
                ? currentRole
                : (userData.previousRole || 'business');

            await userRef.set({
                role: 'business+',
                previousRole,
                businessPlusExpiresAt: expiryIso,
                businessplus: true,
                lastUpdatedAt: nowIso,
            }, { merge: true });
        }
    }

    return NextResponse.json({ received: true });
}

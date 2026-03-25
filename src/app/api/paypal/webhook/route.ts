
import { NextRequest, NextResponse } from 'next/server';
import paypal from '@paypal/checkout-server-sdk';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';
import type { Promotion, UserProfile } from '@/types';
import { addDays } from 'date-fns';

const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
const webhookId = process.env.PAYPAL_WEBHOOK_ID;
const paypalMode = process.env.PAYPAL_ENVIRONMENT || 'sandbox';

const getPayPalClient = () => {
    if (!clientId || !clientSecret) {
        console.error("FATAL SERVER ERROR: PayPal credentials are not configured.");
        return null;
    }
    const environment = paypalMode === 'live'
        ? new paypal.core.LiveEnvironment(clientId, clientSecret)
        : new paypal.core.SandboxEnvironment(clientId, clientSecret);
    return new paypal.core.PayPalHttpClient(environment);
}

async function getSubscriptionPrices() {
    if (!adminDb) {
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
    if (!adminDb) {
        console.error("Webhook processing stopped: Firebase Admin SDK not initialized.");
        return NextResponse.json({ success: false, message: 'Firebase Admin SDK not initialized.' }, { status: 503 });
    }

    try {
        const event = await req.json();

        if (event.event_type === 'CHECKOUT.ORDER.APPROVED') {
            const orderDetails = event.resource;
            const purchaseUnit = orderDetails.purchase_units && orderDetails.purchase_units[0];
            
            if (!purchaseUnit) {
                console.error('Webhook Error: No purchase_units found in the event resource.');
                return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
            }

            const packageId = purchaseUnit.custom_id;
            const businessOrUserId = purchaseUnit.reference_id; 
            const transactionId = orderDetails.id;

            if (!packageId || !businessOrUserId) {
                console.error(`Webhook Error: Missing packageId or businessOrUserId in PayPal webhook.`);
                return NextResponse.json({ error: 'Missing required metadata.' }, { status: 400 });
            }

            const { monthlyPrice, yearlyPrice } = await getSubscriptionPrices();
            const promotionPackages = [
                { id: '7days', name: 'Сребърен план', durationDays: 7, price: 5, type: 'one_time' },
                { id: '30days', name: 'Златен план', durationDays: 30, price: 15, type: 'one_time' },
                { id: '90days', name: 'Диамантен план', durationDays: 90, price: 35, type: 'one_time' },
                { id: 'business_plus_monthly', name: 'Бизнес+ Абонамент', durationDays: 30, price: monthlyPrice, type: 'subscription' },
                { id: 'business_plus_yearly', name: 'Бизнес+ (Годишен)', durationDays: 365, price: yearlyPrice, type: 'subscription' },
            ];

            const chosenPackage = promotionPackages.find(p => p.id === packageId);
            if (!chosenPackage) {
                console.error(`Webhook Error: Invalid packageId "${packageId}" received.`);
                return NextResponse.json({ error: 'Invalid package ID.' }, { status: 400 });
            }
            
            const now = new Date();
            const expiryDate = addDays(now, chosenPackage.durationDays);
            
            if (chosenPackage.type === 'one_time') {
                const salonRef = adminDb.collection('salons').doc(businessOrUserId);
                const salonDoc = await salonRef.get();
                if (!salonDoc.exists) {
                    return NextResponse.json({ error: 'Salon not found.' }, { status: 404 });
                }
                const salonData = salonDoc.data();
                
                const newPromotion: Promotion = {
                    isActive: true, packageId, packageName: chosenPackage.name,
                    purchasedAt: AdminTimestamp.fromDate(now),
                    expiresAt: expiryDate.toISOString(),
                    paymentMethod: 'paypal', transactionId, type: 'one_time',
                };
                await salonRef.update({ promotion: newPromotion });

                await adminDb.collection('promotionsPayments').add({
                    businessId: businessOrUserId,
                    businessName: salonData?.name || 'Неизвестен салон',
                    promotionId: packageId,
                    promotionDetails: chosenPackage.name,
                    amount: chosenPackage.price,
                    currency: 'EUR',
                    status: 'completed',
                    paymentMethod: 'paypal',
                    transactionId,
                    createdAt: AdminTimestamp.fromDate(now),
                    userId: salonData?.ownerId || null,
                    ownerName: salonData?.ownerName, 
                    ownerEmail: salonData?.ownerEmail,
                    type: 'one_time',
                });

            } else if (chosenPackage.type === 'subscription') {
                const userRef = adminDb.collection('users').doc(businessOrUserId);
                const userDoc = await userRef.get();
                if (!userDoc.exists) {
                     return NextResponse.json({ error: 'User not found.' }, { status: 404 });
                }
                const userData = userDoc.data() as UserProfile;

                await userRef.update({
                    role: 'business+',
                    businessPlusExpiresAt: expiryDate.toISOString(),
                });

                await adminDb.collection('subscriptions').add({
                    userId: businessOrUserId,
                    paymentProvider: 'paypal',
                    paypalOrderId: transactionId,
                    status: 'active',
                    planId: packageId,
                    planName: chosenPackage.name,
                    currentPeriodStart: AdminTimestamp.fromDate(now),
                    currentPeriodEnd: AdminTimestamp.fromDate(expiryDate),
                    createdAt: AdminTimestamp.fromDate(now),
                });
                
                await adminDb.collection('promotionsPayments').add({
                    businessId: null,
                    businessName: `Абонамент за ${userData?.name}`,
                    promotionId: packageId,
                    promotionDetails: chosenPackage.name,
                    amount: chosenPackage.price,
                    currency: 'EUR',
                    status: 'completed',
                    paymentMethod: 'paypal',
                    transactionId: transactionId,
                    createdAt: AdminTimestamp.fromDate(now),
                    userId: businessOrUserId,
                    ownerName: userData?.name,
                    ownerEmail: userData?.email,
                    type: 'subscription',
                });
            }
            
            console.log(`Successfully processed PayPal webhook for order ${transactionId}.`);
        }

        return NextResponse.json({ success: true, message: 'Webhook received.' });

    } catch (e: unknown) {
        const errorMessage = e instanceof Error ? e.message : 'Unknown error.';
        console.error('PayPal Webhook Error:', errorMessage, e);
        return NextResponse.json({ success: false, message: errorMessage }, { status: 500 });
    }
}

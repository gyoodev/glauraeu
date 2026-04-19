
import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { adminDb } from '@/lib/firebaseAdmin';
import type { UserProfile } from '@/types';

async function getSubscriptionPrices() {
    // Ensure adminDb is initialized before using it
    if (!adminDb) {
        console.error("Stripe Checkout: Firebase Admin SDK not initialized.");
        // Fallback to default prices if DB is not available
        return { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
    }
    const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
    const settingsData = settingsDoc.data();

    if (settingsDoc.exists && settingsData?.businessPlusMonthlyPrice) {
        const monthlyPrice = settingsData.businessPlusMonthlyPrice;
        return {
            monthlyPrice: monthlyPrice,
            yearlyPrice: settingsData.businessPlusYearlyPrice || parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
            silverPrice: settingsData.silverPromotionPrice || 5,
            goldPrice: settingsData.goldPromotionPrice || 15,
            diamondPrice: settingsData.diamondPromotionPrice || 35,
        };
    }
    return { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
}

export async function POST(req: NextRequest) {
    if (!adminDb) {
        return NextResponse.json({ message: 'Server configuration error.' }, { status: 500 });
    }
    try {
        const { packageId, userId, businessId } = await req.json();

        if (!packageId || !userId) {
            return NextResponse.json({ message: 'Missing packageId or userId.' }, { status: 400 });
        }

        // Use the request's origin for reliable redirect URLs
        const appUrl = req.nextUrl.origin;
        
        let success_url = `${appUrl}/business/plus?session_id={CHECKOUT_SESSION_ID}`;
        let cancel_url = `${appUrl}/business/plus`;

        // Adjust URLs for one-time promotion payments
        if (packageId !== 'business_plus_monthly' && packageId !== 'business_plus_yearly') {
            success_url = `${appUrl}/business/manage`;
            cancel_url = businessId ? `${appUrl}/business/promote/${businessId}` : `${appUrl}/business/manage`;
        }


        const { monthlyPrice, yearlyPrice, silverPrice, goldPrice, diamondPrice } = await getSubscriptionPrices();

        const promotionPackages = {
            '7days': { name: 'Сребърен план', price: Math.round(silverPrice * 100), type: 'one_time' },
            '30days': { name: 'Златен план', price: Math.round(goldPrice * 100), type: 'one_time' },
            '90days': { name: 'Диамантен план', price: Math.round(diamondPrice * 100), type: 'one_time' },
            'business_plus_monthly': { name: 'Glaura Бизнес+ (Месечен)', price: Math.round(monthlyPrice * 100), type: 'subscription', interval: 'month' },
            'business_plus_yearly': { name: 'Glaura Бизнес+ (Годишен)', price: Math.round(yearlyPrice * 100), type: 'subscription', interval: 'year' }
        };

        const plan = promotionPackages[packageId as keyof typeof promotionPackages];

        if (!plan) {
            return NextResponse.json({ message: 'Invalid packageId provided.' }, { status: 400 });
        }

        const userDoc = await adminDb.collection('users').doc(userId).get();
        if (!userDoc.exists) {
            return NextResponse.json({ message: 'User not found.' }, { status: 404 });
        }
        
        const user = userDoc.data() as UserProfile;
        let stripeCustomerId = user.stripeCustomerId;

        if (!stripeCustomerId) {
            const customer = await stripe.customers.create({
                email: user.email,
                name: user.name,
                metadata: {
                    firebaseUID: userId,
                },
            });
            stripeCustomerId = customer.id;
            await adminDb.collection('users').doc(userId).update({ stripeCustomerId });
        }
        
        let session;

        if (plan.type === 'subscription' && 'interval' in plan) {
            session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                customer: stripeCustomerId,
                line_items: [
                    {
                        price_data: {
                            currency: 'eur',
                            product_data: {
                                name: plan.name,
                            },
                            unit_amount: plan.price,
                            recurring: {
                                interval: plan.interval as 'month' | 'year',
                            },
                        },
                        quantity: 1,
                    },
                ],
                mode: 'subscription',
                success_url: success_url,
                cancel_url: cancel_url,
                metadata: {
                    firebaseUID: userId,
                    packageId: packageId,
                }
            });
        } else { // One-time payment
            session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                customer: stripeCustomerId,
                line_items: [
                    {
                        price_data: {
                            currency: 'eur',
                            product_data: {
                                name: plan.name,
                                metadata: {
                                  businessId: businessId
                                }
                            },
                            unit_amount: plan.price,
                        },
                        quantity: 1,
                    },
                ],
                mode: 'payment',
                success_url: success_url,
                cancel_url: cancel_url,
                metadata: {
                    firebaseUID: userId,
                    packageId: packageId,
                    businessId: businessId,
                }
            });
        }


        if (session.id) {
            return NextResponse.json({ id: session.id });
        } else {
            return NextResponse.json({ message: 'Failed to create Stripe session.' }, { status: 500 });
        }

    } catch (e: any) {
        console.error('Stripe session creation error:', e);
        return NextResponse.json({ message: e.message || 'An unknown error occurred.' }, { status: 500 });
    }
}

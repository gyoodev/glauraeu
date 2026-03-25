import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import type { Promotion, UserProfile } from "@/types";
import { addDays } from "date-fns";

const webhookId = process.env.PAYPAL_WEBHOOK_ID;

// ===== Prices =====
async function getSubscriptionPrices() {
    if (!adminDb) {
        return { monthlyPrice: 15, yearlyPrice: 162 };
    }

    const settingsDoc = await adminDb
        .collection("settings")
        .doc("websiteSettings")
        .get();

    const settingsData = settingsDoc.data();

    if (settingsDoc.exists && settingsData?.businessPlusMonthlyPrice) {
        const monthlyPrice = settingsData.businessPlusMonthlyPrice;

        return {
            monthlyPrice,
            yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
        };
    }

    return { monthlyPrice: 15, yearlyPrice: 162 };
}

// ===== Webhook =====
export async function POST(req: NextRequest) {
    if (!adminDb) {
        console.error("Firebase Admin SDK not initialized.");
        return NextResponse.json(
            { success: false, message: "Firebase Admin SDK not initialized." },
            { status: 503 }
        );
    }

    try {
        const event = await req.json();

        if (!event?.event_type) {
            return NextResponse.json(
                { error: "Invalid webhook payload." },
                { status: 400 }
            );
        }

        // ===== Only process approved payments =====
        if (event.event_type !== "CHECKOUT.ORDER.APPROVED") {
            return NextResponse.json({
                success: true,
                message: "Event ignored",
            });
        }

        const orderDetails = event.resource;
        const purchaseUnit = orderDetails?.purchase_units?.[0];

        if (!purchaseUnit) {
            return NextResponse.json(
                { error: "Missing purchase unit." },
                { status: 400 }
            );
        }

        const packageId = purchaseUnit.custom_id;
        const businessOrUserId = purchaseUnit.reference_id;
        const transactionId = orderDetails.id;

        if (!packageId || !businessOrUserId) {
            return NextResponse.json(
                { error: "Missing metadata." },
                { status: 400 }
            );
        }

        const { monthlyPrice, yearlyPrice } =
            await getSubscriptionPrices();

        const promotionPackages = [
            {
                id: "7days",
                name: "Сребърен план",
                durationDays: 7,
                price: 5,
                type: "one_time",
            },
            {
                id: "30days",
                name: "Златен план",
                durationDays: 30,
                price: 15,
                type: "one_time",
            },
            {
                id: "90days",
                name: "Диамантен план",
                durationDays: 90,
                price: 35,
                type: "one_time",
            },
            {
                id: "business_plus_monthly",
                name: "Бизнес+ Абонамент",
                durationDays: 30,
                price: monthlyPrice,
                type: "subscription",
            },
            {
                id: "business_plus_yearly",
                name: "Бизнес+ (Годишен)",
                durationDays: 365,
                price: yearlyPrice,
                type: "subscription",
            },
        ];

        const chosenPackage = promotionPackages.find(
            (p) => p.id === packageId
        );

        if (!chosenPackage) {
            return NextResponse.json(
                { error: "Invalid package ID." },
                { status: 400 }
            );
        }

        const now = new Date();
        const expiryDate = addDays(now, chosenPackage.durationDays);

        // ===== ONE TIME PROMOTION =====
        if (chosenPackage.type === "one_time") {
            const salonRef = adminDb
                .collection("salons")
                .doc(businessOrUserId);

            const salonDoc = await salonRef.get();

            if (!salonDoc.exists) {
                return NextResponse.json(
                    { error: "Salon not found." },
                    { status: 404 }
                );
            }

            const salonData = salonDoc.data();

            const newPromotion: Promotion = {
                isActive: true,
                packageId,
                packageName: chosenPackage.name,
                purchasedAt: AdminTimestamp.fromDate(now),
                expiresAt: expiryDate.toISOString(),
                paymentMethod: "paypal",
                transactionId,
                type: "one_time",
            };

            await salonRef.update({
                promotion: newPromotion,
            });

            await adminDb.collection("promotionsPayments").add({
                businessId: businessOrUserId,
                businessName: salonData?.name || "Неизвестен салон",
                promotionId: packageId,
                promotionDetails: chosenPackage.name,
                amount: chosenPackage.price,
                currency: "EUR",
                status: "completed",
                paymentMethod: "paypal",
                transactionId,
                createdAt: AdminTimestamp.fromDate(now),
                userId: salonData?.ownerId || null,
                ownerName: salonData?.ownerName,
                ownerEmail: salonData?.ownerEmail,
                type: "one_time",
            });
        }

        // ===== SUBSCRIPTION =====
        if (chosenPackage.type === "subscription") {
            const userRef = adminDb
                .collection("users")
                .doc(businessOrUserId);

            const userDoc = await userRef.get();

            if (!userDoc.exists) {
                return NextResponse.json(
                    { error: "User not found." },
                    { status: 404 }
                );
            }

            const userData = userDoc.data() as UserProfile;

            await userRef.update({
                role: "business+",
                businessPlusExpiresAt: expiryDate.toISOString(),
            });

            await adminDb.collection("subscriptions").add({
                userId: businessOrUserId,
                paymentProvider: "paypal",
                paypalOrderId: transactionId,
                status: "active",
                planId: packageId,
                planName: chosenPackage.name,
                currentPeriodStart: AdminTimestamp.fromDate(now),
                currentPeriodEnd: AdminTimestamp.fromDate(expiryDate),
                createdAt: AdminTimestamp.fromDate(now),
            });

            await adminDb.collection("promotionsPayments").add({
                businessId: null,
                businessName: `Абонамент за ${userData?.name}`,
                promotionId: packageId,
                promotionDetails: chosenPackage.name,
                amount: chosenPackage.price,
                currency: "EUR",
                status: "completed",
                paymentMethod: "paypal",
                transactionId,
                createdAt: AdminTimestamp.fromDate(now),
                userId: businessOrUserId,
                ownerName: userData?.name,
                ownerEmail: userData?.email,
                type: "subscription",
            });
        }

        console.log(
            `PayPal webhook processed successfully: ${transactionId}`
        );

        return NextResponse.json({
            success: true,
            message: "Webhook processed",
        });
    } catch (e: any) {
        console.error("PayPal Webhook Error:", e);

        return NextResponse.json(
            {
                success: false,
                message: e?.message || "Webhook failed",
            },
            { status: 500 }
        );
    }
}
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { Timestamp as AdminTimestamp, QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { Promotion, UserProfile } from "@/types";
import { addDays } from "date-fns";
import { Client, Environment, OrdersController } from "@paypal/paypal-server-sdk";

const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
const clientId = (process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID)?.trim();
const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
const paypalMode = (process.env.PAYPAL_ENVIRONMENT || "sandbox").trim().toLowerCase();

const getClient = () => {
    if (!clientId || !clientSecret) throw new Error("PayPal credentials missing");
    return new Client({
        clientCredentialsAuthCredentials: {
            oAuthClientId: clientId,
            oAuthClientSecret: clientSecret,
        },
        timeout: 0,
        environment: paypalMode === "live" ? Environment.Production : Environment.Sandbox,
    });
};

async function getSubscriptionPrices() {
    if (!adminDb) return { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
    try {
        const settingsDoc = await adminDb.collection("settings").doc("websiteSettings").get();
        const data = settingsDoc.data();
        if (settingsDoc.exists && data?.businessPlusMonthlyPrice) {
            const monthlyPrice = data.businessPlusMonthlyPrice;
            const silverPrice = data.silverPromotionPrice || 5;
            const goldPrice = data.goldPromotionPrice || 15;
            const diamondPrice = data.diamondPromotionPrice || 35;
            return {
                monthlyPrice,
                yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
                silverPrice,
                goldPrice,
                diamondPrice,
            };
        }
    } catch (e) {
        console.error("Error fetching prices:", e);
    }
    return { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
}

export async function POST(req: NextRequest) {
    if (!adminDb) return NextResponse.json({ success: false, message: "Firebase Admin SDK not initialized." }, { status: 503 });

    try {
        const event = await req.json();

        if (!event?.event_type) return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });

        if (event.event_type !== "CHECKOUT.ORDER.APPROVED") {
            return NextResponse.json({ success: true, message: "Event ignored" });
        }

        const orderDetails = event.resource;
        const purchaseUnit = orderDetails?.purchase_units?.[0];

        if (!purchaseUnit) return NextResponse.json({ error: "Missing purchase unit." }, { status: 400 });

        const packageId = purchaseUnit.custom_id;
        const businessOrUserId = purchaseUnit.reference_id;
        const transactionId = orderDetails.id;

        if (!packageId || !businessOrUserId) return NextResponse.json({ error: "Missing metadata." }, { status: 400 });

        const { monthlyPrice, yearlyPrice, silverPrice, goldPrice, diamondPrice } = await getSubscriptionPrices();

        const promotionPackages = [
            { id: "7days", name: "Сребърен план", durationDays: 7, price: silverPrice, type: "one_time" },
            { id: "30days", name: "Златен план", durationDays: 30, price: goldPrice, type: "one_time" },
            { id: "90days", name: "Диамантен план", durationDays: 90, price: diamondPrice, type: "one_time" },
            { id: "business_plus_monthly", name: "Бизнес+ Абонамент", durationDays: 30, price: monthlyPrice, type: "subscription" },
            { id: "business_plus_yearly", name: "Бизнес+ (Годишен)", durationDays: 365, price: yearlyPrice ?? 162, type: "subscription" },
        ];

        const chosenPackage = promotionPackages.find((p) => p.id === packageId);
        if (!chosenPackage) return NextResponse.json({ error: "Invalid package ID." }, { status: 400 });

        let captureId = transactionId;
        try {
            const client = getClient();
            const ordersController = new OrdersController(client);
            const { result } = await ordersController.captureOrder({
                id: transactionId,
                prefer: "return=representation",
            });
            if (result.status === "COMPLETED") {
                captureId = result.purchaseUnits?.[0]?.payments?.captures?.[0]?.id || transactionId;
            } else {
                return NextResponse.json({ error: "Order capture failed." }, { status: 400 });
            }
        } catch (captureErr: any) {
            // ORDER_ALREADY_CAPTURED means the frontend route already captured it.
            // We can determine this if we get a 422 with issue: ORDER_ALREADY_CAPTURED
            if (captureErr?.statusCode !== 422) {
                console.error("Webhook Capture Error:", captureErr);
                return NextResponse.json({ error: "Webhook capture error" }, { status: 500 });
            }
            // Proceed to fulfill anyway with the transactionId, or if it's already fulfilled it will be idempotent.
        }

        const now = new Date();
        const expiryDate = addDays(now, chosenPackage.durationDays);
        const dbTransactionRef = adminDb.collection("promotionsPayments").doc(transactionId);

        const existingPayment = await dbTransactionRef.get();
        if (existingPayment.exists) {
            return NextResponse.json({ success: true, message: "Webhook: Payment already processed." });
        }

        if (chosenPackage.type === "one_time") {
            const salonRef = adminDb.collection("salons").doc(businessOrUserId);
            const salonDoc = await salonRef.get();
            const salonData = salonDoc.data();
            const salonName = salonDoc.exists ? salonData?.name : "Неизвестен салон";
            
            const newPromotion: Promotion = {
                isActive: true,
                packageId,
                packageName: chosenPackage.name,
                purchasedAt: AdminTimestamp.fromDate(now),
                expiresAt: expiryDate.toISOString(),
                paymentMethod: "paypal",
                transactionId: captureId,
                type: "one_time",
            };

            await salonRef.update({ promotion: newPromotion });
            await dbTransactionRef.set({
                businessId: businessOrUserId,
                businessName: salonName,
                promotionId: packageId,
                promotionDetails: chosenPackage.name,
                amount: chosenPackage.price,
                currency: "EUR",
                status: "completed",
                paymentMethod: "paypal",
                transactionId: captureId,
                createdAt: AdminTimestamp.fromDate(now),
                userId: salonData?.ownerId || null,
                ownerName: salonData?.ownerName || null,
                ownerEmail: salonData?.ownerEmail || null,
                type: "one_time",
            });
        } 
        
        if (chosenPackage.type === "subscription") {
            const userRef = adminDb.collection("users").doc(businessOrUserId);
            const userDoc = await userRef.get();
            const userData = userDoc.data() as UserProfile | undefined;

            await userRef.update({
                role: "business+",
                businessPlusExpiresAt: expiryDate.toISOString(),
                businessplus: true,
            });

            await dbTransactionRef.set({
                businessId: null,
                businessName: `Абонамент за ${userData?.name || 'Потребител'}`,
                promotionId: packageId,
                promotionDetails: chosenPackage.name,
                amount: chosenPackage.price,
                currency: "EUR",
                status: "completed",
                paymentMethod: "paypal",
                transactionId: captureId,
                createdAt: AdminTimestamp.fromDate(now),
                userId: businessOrUserId,
                ownerName: userData?.name || null,
                ownerEmail: userData?.email || null,
                type: "one_time", // Changed to one_time based on user request
            });
        }

        return NextResponse.json({ success: true, message: "Webhook processed" });
    } catch (e: any) {
        console.error("PayPal Webhook Error:", e);
        return NextResponse.json({ success: false, message: e?.message || "Webhook failed" }, { status: 500 });
    }
}
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { addDays } from 'date-fns';
import { Client, Environment, OrdersController } from "@paypal/paypal-server-sdk";
import type { Promotion, UserProfile } from "@/types";

const clientId = (process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID)?.trim();
const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
const paypalMode = (process.env.PAYPAL_ENVIRONMENT || "sandbox").trim().toLowerCase();

// ===== PayPal Environment =====
const getClient = () => {
  if (!clientId || !clientSecret) {
    throw new Error("PayPal credentials missing");
  }

  const environment =
    paypalMode === "live" ? Environment.Production : Environment.Sandbox;

  return new Client({
    clientCredentialsAuthCredentials: {
      oAuthClientId: clientId,
      oAuthClientSecret: clientSecret,
    },
    timeout: 0,
    environment: environment,
  });
};

import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";

// Initialize Client SDK as fallback for server-side use if Admin SDK is not available
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const getFallbackDb = () => {
  try {
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    return getFirestore(app);
  } catch (e) {
    console.error("Fallback Firebase init failed:", e);
    return null;
  }
};

// ===== Helpers =====
async function getSubscriptionPrices() {
  const defaults = { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };

  // 1. Try Admin SDK
  if (adminDb) {
    try {
      const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
      const data = settingsDoc.data();
      if (settingsDoc.exists && data) {
        const monthlyPrice = data.businessPlusMonthlyPrice || defaults.monthlyPrice;
        return {
          monthlyPrice,
          yearlyPrice: data.businessPlusYearlyPrice || parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
          silverPrice: data.silverPromotionPrice !== undefined ? data.silverPromotionPrice : defaults.silverPrice,
          goldPrice: data.goldPromotionPrice !== undefined ? data.goldPromotionPrice : defaults.goldPrice,
          diamondPrice: data.diamondPromotionPrice !== undefined ? data.diamondPromotionPrice : defaults.diamondPrice,
        };
      }
    } catch (e) {
      console.error('Admin SDK fetch failed:', e);
    }
  }

  // 2. Try Client SDK as fallback
  const fallbackDb = getFallbackDb();
  if (fallbackDb) {
    try {
      const docRef = doc(fallbackDb, "settings", "websiteSettings");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        const monthlyPrice = data.businessPlusMonthlyPrice || defaults.monthlyPrice;
        return {
          monthlyPrice,
          yearlyPrice: data.businessPlusYearlyPrice || parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
          silverPrice: data.silverPromotionPrice !== undefined ? data.silverPromotionPrice : defaults.silverPrice,
          goldPrice: data.goldPromotionPrice !== undefined ? data.goldPromotionPrice : defaults.goldPrice,
          diamondPrice: data.diamondPromotionPrice !== undefined ? data.diamondPromotionPrice : defaults.diamondPrice,
        };
      }
    } catch (e) {
      console.error('Fallback SDK fetch failed:', e);
    }
  }

  return defaults;
}

// ===== Handler =====
export async function POST(req: NextRequest) {
  if (!adminDb) {
    return NextResponse.json(
      { success: false, message: 'Firebase Admin SDK not initialized.' },
      { status: 503 }
    );
  }

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { success: false, message: 'PayPal API credentials not configured.' },
      { status: 500 }
    );
  }

  try {
    const { packageId, businessId, transactionId } = await req.json();

    if (!packageId || !businessId || !transactionId) {
      return NextResponse.json(
        { success: false, message: 'Missing required data.' },
        { status: 400 }
      );
    }

    // ===== Packages =====
    const { monthlyPrice, yearlyPrice, silverPrice, goldPrice, diamondPrice } = await getSubscriptionPrices();

    const promotionPackages = [
      { id: '7days', name: 'Сребърен план', durationDays: 7, price: silverPrice, type: 'one_time' },
      { id: '30days', name: 'Златен план', durationDays: 30, price: goldPrice, type: 'one_time' },
      { id: '90days', name: 'Диамантен план', durationDays: 90, price: diamondPrice, type: 'one_time' },
      {
        id: 'business_plus_monthly',
        name: 'Бизнес+ Абонамент',
        durationDays: 30,
        price: monthlyPrice,
        type: 'subscription',
      },
      {
        id: 'business_plus_yearly',
        name: 'Бизнес+ (Годишен)',
        durationDays: 365,
        price: yearlyPrice ?? 162,
        type: 'subscription',
      },
    ];

    const chosenPackage = promotionPackages.find((p) => p.id === packageId);

    if (!chosenPackage) {
      return NextResponse.json(
        { success: false, message: 'Invalid promotion package ID.' },
        { status: 400 }
      );
    }

    // ===== CAPTURE ORDER =====
    const client = getClient();
    const ordersController = new OrdersController(client);

    const { result } = await ordersController.captureOrder({
      id: transactionId,
      prefer: "return=representation",
    });

    if (result.status !== "COMPLETED") {
      return NextResponse.json(
        { success: false, message: 'Order was not completely paid.' },
        { status: 400 }
      );
    }

    // The transaction ID from PayPal's capture (actual payment ID) is in the purchase units:
    const captureId = result.purchaseUnits?.[0]?.payments?.captures?.[0]?.id || transactionId;

    // ===== FULFILLMENT =====
    const now = new Date();
    const expiryDate = addDays(now, chosenPackage.durationDays);
    const dbTransactionRef = adminDb.collection('promotionsPayments').doc(transactionId);
    
    // Check if we already fulfilled this (idempotency check by using the PayPal Order ID as document ID occasionally, or just check records)
    const existingPayment = await dbTransactionRef.get();
    if (existingPayment.exists) {
      return NextResponse.json({
        success: true,
        message: 'Payment already processed.',
      });
    }

    if (chosenPackage.type === 'one_time') {
      // PROMOTIONS for a SALON
      const salonRef = adminDb.collection('salons').doc(businessId);
      const salonDoc = await salonRef.get();
      const salonData = salonDoc.data();
      const salonName = salonDoc.exists ? salonData?.name : 'Неизвестен салон';
      const ownerId = salonDoc.exists ? salonData?.ownerId : null;

      const newPromotion: Promotion = {
        isActive: true,
        packageId: chosenPackage.id,
        packageName: chosenPackage.name,
        purchasedAt: AdminTimestamp.fromDate(now),
        expiresAt: expiryDate.toISOString(),
        paymentMethod: 'paypal',
        transactionId: captureId,
        type: 'one_time',
      };

      await salonRef.update({
        promotion: newPromotion,
      });

      await dbTransactionRef.set({
        businessId,
        businessName: salonName,
        promotionId: chosenPackage.id,
        promotionDetails: chosenPackage.name,
        amount: chosenPackage.price,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'paypal',
        transactionId: captureId,
        createdAt: AdminTimestamp.fromDate(now),
        userId: ownerId,
        type: 'one_time',
      });
    } else {
      // SUBSCRIPTIONS for a USER
      // Here `businessId` conceptually represents the `userId` initiating the Business+ purchase.
      const userId = businessId; 
      const userRef = adminDb.collection("users").doc(userId);
      const userDoc = await userRef.get();
      const userData = userDoc.data() as UserProfile | undefined;

      if (!userDoc.exists) {
          return NextResponse.json({ success: false, message: 'User not found.' }, { status: 404 });
      }

      await userRef.update({
          role: "business+",
          businessPlusExpiresAt: expiryDate.toISOString(),
      });

      await dbTransactionRef.set({
          businessId: null,
          businessName: `Абонамент за ${userData?.name || 'Потребител'}`,
          promotionId: chosenPackage.id,
          promotionDetails: chosenPackage.name,
          amount: chosenPackage.price,
          currency: "EUR",
          status: "completed",
          paymentMethod: "paypal",
          transactionId: captureId,
          createdAt: AdminTimestamp.fromDate(now),
          userId: userId,
          ownerName: userData?.name || null,
          ownerEmail: userData?.email || null,
          type: "one_time", // Changed to one_time based on user request
      });
    }

    // ===== Notify Admins =====
    const adminUsersSnapshot = await adminDb
      .collection('users')
      .where('role', '==', 'admin')
      .get();

    if (!adminUsersSnapshot.empty) {
      const notificationMessage =
        'Ново плащане за \'' +
        chosenPackage.name +
        '\' (' +
        chosenPackage.price +
        ' EUR) - PayPal ID:' + captureId;

      const adminNotificationsPromises = adminUsersSnapshot.docs.map(
        (adminDoc: QueryDocumentSnapshot) => {
          return adminDb.collection('notifications').add({
            userId: adminDoc.id,
            message: notificationMessage,
            createdAt: AdminTimestamp.fromDate(new Date()),
            read: false,
          });
        }
      );

      await Promise.all(adminNotificationsPromises);
    }

    return NextResponse.json({
      success: true,
      message: 'Плащането е успешно!',
    });
  } catch (e: any) {
    console.error('PayPal capture error:', e);

    return NextResponse.json(
      {
        success: false,
        message: e?.message || 'Failed to process promotion capture.',
      },
      { status: 500 }
    );
  }
}
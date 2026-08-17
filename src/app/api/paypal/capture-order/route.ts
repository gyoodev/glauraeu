import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { addDays } from 'date-fns';
import { getDynamicOrdersController } from '@/lib/paypal';
import type { Promotion, UserProfile } from "@/types";

export const dynamic = "force-dynamic";

import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import { 
  collection as clientCollection, 
  doc as clientDoc, 
  getDoc as clientGetDoc, 
  setDoc as clientSetDoc, 
  updateDoc as clientUpdateDoc, 
  addDoc as clientAddDoc, 
  query as clientQuery, 
  where as clientWhere, 
  getDocs as clientGetDocs, 
  Timestamp as ClientTimestamp 
} from "firebase/firestore";

// Initialize Client SDK as fallback for server-side use if Admin SDK is not available
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID,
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

function sanitizeObject<T extends Record<string, any>>(obj: T): T {
  const clean: any = {};
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean as T;
}

// ===== Prices Helper =====
async function getSubscriptionPrices() {
  const defaults = { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };

  // 1. Try Admin SDK
  if (adminDb) {
    try {
      const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
      if (settingsDoc.exists) {
        const data = settingsDoc.data();
        if (data) {
          const monthlyPrice = typeof data.businessPlusMonthlyPrice === 'number' ? data.businessPlusMonthlyPrice : defaults.monthlyPrice;
          return {
            monthlyPrice,
            yearlyPrice: typeof data.businessPlusYearlyPrice === 'number' ? data.businessPlusYearlyPrice : parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
            silverPrice: typeof data.silverPromotionPrice === 'number' ? data.silverPromotionPrice : defaults.silverPrice,
            goldPrice: typeof data.goldPromotionPrice === 'number' ? data.goldPromotionPrice : defaults.goldPrice,
            diamondPrice: typeof data.diamondPromotionPrice === 'number' ? data.diamondPromotionPrice : defaults.diamondPrice,
          };
        }
      }
    } catch (e) {
      console.error('Admin SDK fetch websiteSettings failed:', e);
    }
  }

  // 2. Try Client SDK fallback
  const fallbackDb = getFallbackDb();
  if (fallbackDb) {
    try {
      const docRef = doc(fallbackDb, "settings", "websiteSettings");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        const monthlyPrice = typeof data.businessPlusMonthlyPrice === 'number' ? data.businessPlusMonthlyPrice : defaults.monthlyPrice;
        return {
          monthlyPrice,
          yearlyPrice: typeof data.businessPlusYearlyPrice === 'number' ? data.businessPlusYearlyPrice : parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
          silverPrice: typeof data.silverPromotionPrice === 'number' ? data.silverPromotionPrice : defaults.silverPrice,
          goldPrice: typeof data.goldPromotionPrice === 'number' ? data.goldPromotionPrice : defaults.goldPrice,
          diamondPrice: typeof data.diamondPromotionPrice === 'number' ? data.diamondPromotionPrice : defaults.diamondPrice,
        };
      }
    } catch (e) {
      console.error('Fallback SDK fetch websiteSettings failed:', e);
    }
  }

  return defaults;
}

// ===== Handler =====
export async function POST(req: NextRequest) {
  const fallbackDb = getFallbackDb();
  
  if (!adminDb && !fallbackDb) {
    return NextResponse.json(
      { success: false, message: 'Firebase not initialized.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    let { packageId, businessId, transactionId } = body;

    if (!transactionId) {
      return NextResponse.json(
        { success: false, message: 'Missing transactionId.' },
        { status: 400 }
      );
    }

    // ===== Packages Definition =====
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

    // ===== CAPTURE ORDER WITH ROBUST ERROR HANDLING =====
    const { ordersController } = await getDynamicOrdersController();
    let captureId = transactionId;
    let orderResult: any = null;

    try {
      const { result } = await ordersController.captureOrder({
        id: transactionId,
        prefer: "return=representation",
      });
      orderResult = result;
      captureId = result.purchaseUnits?.[0]?.payments?.captures?.[0]?.id || transactionId;
    } catch (captureErr: any) {
      console.warn("captureOrder threw, checking if order already captured or completed:", captureErr?.message);
      
      // If already captured, fetch order representation directly
      try {
        const { result: orderDetails } = await ordersController.getOrder({
          id: transactionId,
        });
        if (orderDetails.status === "COMPLETED" || orderDetails.status === "APPROVED") {
          orderResult = orderDetails;
          captureId = orderDetails.purchaseUnits?.[0]?.payments?.captures?.[0]?.id || transactionId;
        } else {
          throw captureErr;
        }
      } catch (getErr) {
        console.error("Failed to recover order details:", getErr);
        throw captureErr;
      }
    }

    // Recover packageId / businessId from PayPal order if client sent empty values
    if (!packageId && orderResult?.purchaseUnits?.[0]?.customId) {
      packageId = orderResult.purchaseUnits[0].customId;
    }
    if (!businessId && orderResult?.purchaseUnits?.[0]?.referenceId) {
      businessId = orderResult.purchaseUnits[0].referenceId;
    }

    const chosenPackage = promotionPackages.find((p) => p.id === packageId) || {
      id: packageId || 'business_plus_monthly',
      name: packageId === 'business_plus_yearly' ? 'Бизнес+ (Годишен)' : 'Бизнес+ Абонамент',
      durationDays: packageId === 'business_plus_yearly' ? 365 : 30,
      price: packageId === 'business_plus_yearly' ? yearlyPrice : monthlyPrice,
      type: (packageId === '7days' || packageId === '30days' || packageId === '90days') ? 'one_time' : 'subscription',
    };

    // ===== FULFILLMENT =====
    const now = new Date();
    const expiryDate = addDays(now, chosenPackage.durationDays);
    let useAdmin = !!adminDb;

    // Check if already processed idempotently
    let paymentExists = false;
    if (useAdmin) {
      try {
        const existingPayment = await adminDb!.collection('promotionsPayments').doc(captureId).get();
        paymentExists = existingPayment.exists;
      } catch (e) {
        console.error("Admin SDK Idempotency check failed:", e);
      }
    }

    if (paymentExists) {
      return NextResponse.json({ 
        success: true, 
        message: 'Плащането вече е обработено и активно.',
        captureId,
        role: 'business+',
        expiresAt: expiryDate.toISOString()
      });
    }

    if (chosenPackage.type === 'one_time') {
      // ===== SALON PROMOTION =====
      let salonData: any = null;
      let salonName = 'Неизвестен салон';
      let ownerId: string | null = null;
      let ownerName: string | null = null;
      let ownerEmail: string | null = null;

      if (useAdmin) {
        try {
          const salonDoc = await adminDb!.collection('salons').doc(businessId).get();
          if (salonDoc.exists) {
            salonData = salonDoc.data();
            salonName = salonData?.name || salonName;
            ownerId = salonData?.ownerId || null;
            ownerName = salonData?.ownerName || null;
            ownerEmail = salonData?.ownerEmail || null;
          }
        } catch (e) {
          console.error("Admin SDK Salon fetch failed:", e);
        }
      }

      const newPromotion: Promotion = {
        isActive: true,
        packageId: chosenPackage.id,
        packageName: chosenPackage.name,
        purchasedAt: (useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now)) as any,
        expiresAt: expiryDate.toISOString(),
        paymentMethod: 'paypal',
        transactionId: captureId,
        type: 'one_time',
      };

      const paymentRecord = sanitizeObject({
        businessId,
        businessName: salonName,
        promotionId: chosenPackage.id,
        promotionDetails: chosenPackage.name,
        amount: chosenPackage.price,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'paypal',
        transactionId: captureId,
        createdAt: (useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now)) as any,
        userId: ownerId || businessId,
        ownerName,
        ownerEmail,
        type: 'one_time',
      });

      let fulfilled = false;
      if (useAdmin) {
        try {
          await adminDb!.collection('salons').doc(businessId).set({ promotion: newPromotion }, { merge: true });
          await adminDb!.collection('promotionsPayments').doc(captureId).set(paymentRecord, { merge: true });
          fulfilled = true;
        } catch (e) {
          console.error("Admin SDK Salon Fulfillment failed:", e);
        }
      }

      if (!fulfilled && fallbackDb) {
        try {
          await clientSetDoc(clientDoc(fallbackDb, 'salons', businessId), { promotion: newPromotion }, { merge: true });
          await clientSetDoc(clientDoc(fallbackDb, 'promotionsPayments', captureId), paymentRecord, { merge: true });
          fulfilled = true;
        } catch (fallbackErr) {
          console.error("Fallback SDK Salon Fulfillment failed:", fallbackErr);
        }
      }

      if (!fulfilled) {
        throw new Error("Плащането бе успешно в PayPal, но възникна грешка при запазване в базата данни. Моля, свържете се с нас с PayPal ID: " + captureId);
      }

    } else {
      // ===== BUSINESS+ SUBSCRIPTION =====
      const userId = businessId;
      let userData: any = null;

      if (useAdmin && userId) {
        try {
          const userDoc = await adminDb!.collection('users').doc(userId).get();
          if (userDoc.exists) {
            userData = userDoc.data();
          }
        } catch (e) {
          console.error("Admin SDK User fetch failed:", e);
        }
      }

      const previousRole = (userData?.role && userData.role !== 'business+') ? userData.role : (userData?.previousRole || 'business');

      const userUpdate = sanitizeObject({
        role: 'business+',
        previousRole,
        businessPlusExpiresAt: expiryDate.toISOString(),
        businessPlusActivatedAt: now.toISOString(),
        businessPlusPackageId: chosenPackage.id,
        businessplus: true,
        lastUpdatedAt: now.toISOString(),
      });

      const paymentRecord = sanitizeObject({
        businessId: null,
        businessName: userData?.name || userData?.displayName || 'Потребител',
        promotionId: chosenPackage.id,
        promotionDetails: chosenPackage.name,
        amount: chosenPackage.price,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'paypal',
        transactionId: captureId,
        createdAt: (useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now)) as any,
        userId: userId || 'unknown',
        ownerName: userData?.name || userData?.displayName || null,
        ownerEmail: userData?.email || null,
        type: 'subscription',
      });

      let fulfilled = false;
      if (useAdmin && userId) {
        try {
          await adminDb!.collection('users').doc(userId).set(userUpdate, { merge: true });
          await adminDb!.collection('promotionsPayments').doc(captureId).set(paymentRecord, { merge: true });
          fulfilled = true;

          // Also sync isBusinessPlus: true to all salons owned by this user
          try {
            const userSalonsSnap = await adminDb!.collection('salons').where('ownerId', '==', userId).get();
            for (const salonDoc of userSalonsSnap.docs) {
              await salonDoc.ref.set({ isBusinessPlus: true }, { merge: true });
            }
          } catch (syncErr) {
            console.debug("Salons isBusinessPlus sync error:", syncErr);
          }
        } catch (e) {
          console.error("Admin SDK Business+ Fulfillment failed:", e);
        }
      }

      if (!fulfilled && fallbackDb && userId) {
        try {
          await clientSetDoc(clientDoc(fallbackDb, 'users', userId), userUpdate as any, { merge: true });
          await clientSetDoc(clientDoc(fallbackDb, 'promotionsPayments', captureId), paymentRecord, { merge: true });
          fulfilled = true;
        } catch (fallbackErr) {
          console.error("Fallback SDK Business+ Fulfillment failed:", fallbackErr);
        }
      }

      if (!fulfilled) {
        throw new Error("Плащането бе успешно в PayPal, но възникна грешка при активиране на абонамента. Моля, свържете се с нас с PayPal ID: " + captureId);
      }
    }

    // ===== Notify Admins =====
    try {
      if (useAdmin) {
        const adminUsersSnapshot = await adminDb!.collection('users').where('role', '==', 'admin').get();
        const adminUids = adminUsersSnapshot.docs.map((doc: QueryDocumentSnapshot) => doc.id);
        if (adminUids.length > 0) {
          const notificationMessage = `Ново плащане за '${chosenPackage.name}' (${chosenPackage.price} EUR) - PayPal ID: ${captureId}`;
          const notification = {
            message: notificationMessage,
            createdAt: AdminTimestamp.fromDate(new Date()),
            read: false,
          };
          await Promise.all(adminUids.map((uid: string) => adminDb!.collection('notifications').add({ ...notification, userId: uid })));
        }
      }
    } catch (notifErr) {
      console.debug("Admin notification failed:", notifErr);
    }

    return NextResponse.json({
      success: true,
      captureId,
      role: 'business+',
      expiresAt: expiryDate.toISOString(),
      message: 'Плащането е успешно и абонаментът е активиран!',
    });

  } catch (err: any) {
    console.error("PayPal Capture Order Handler Error:", err);
    return NextResponse.json(
      {
        success: false,
        message: err?.message || 'Възникна грешка при потвърждаване на плащането.',
      },
      { status: 500 }
    );
  }
}
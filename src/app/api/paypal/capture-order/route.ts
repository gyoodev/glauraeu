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

import { collection as clientCollection, doc as clientDoc, getDoc as clientGetDoc, setDoc as clientSetDoc, updateDoc as clientUpdateDoc, addDoc as clientAddDoc, query as clientQuery, where as clientWhere, getDocs as clientGetDocs, Timestamp as ClientTimestamp } from "firebase/firestore";

// ===== Handler =====
export async function POST(req: NextRequest) {
  const fallbackDb = getFallbackDb();
  
  if (!adminDb && !fallbackDb) {
    return NextResponse.json(
      { success: false, message: 'Firebase not initialized.' },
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

    const captureId = result.purchaseUnits?.[0]?.payments?.captures?.[0]?.id || transactionId;

    // ===== FULFILLMENT =====
    const now = new Date();
    const expiryDate = addDays(now, chosenPackage.durationDays);
    
    // Idempotency check — use captureId so both paths are consistent
    let paymentExists = false;
    let useAdmin = !!adminDb;

    if (useAdmin) {
      try {
        const existingPayment = await adminDb!.collection('promotionsPayments').doc(captureId).get();
        paymentExists = existingPayment.exists;
      } catch (e) {
        console.error("Admin SDK Idempotency check failed, falling back:", e);
        useAdmin = false;
      }
    }

    if (!useAdmin && fallbackDb) {
      try {
        const docSnap = await clientGetDoc(clientDoc(fallbackDb, 'promotionsPayments', captureId));
        paymentExists = docSnap.exists();
      } catch (e) {
        console.error("Fallback Idempotency check failed:", e);
      }
    }

    if (paymentExists) {
      return NextResponse.json({ success: true, message: 'Payment already processed.' });
    }

    if (chosenPackage.type === 'one_time') {
      // ===== SALON PROMOTION =====
      let salonData: any = null;
      let salonName = 'Неизвестен салон';
      let ownerId: string | null = null;
      let ownerName: string | null = null;
      let ownerEmail: string | null = null;

      // Fetch salon
      if (useAdmin) {
        try {
          const salonDoc = await adminDb!.collection('salons').doc(businessId).get();
          if (salonDoc.exists) {
            salonData = salonDoc.data();
            salonName = salonData?.name || salonName;
            ownerId = salonData?.ownerId || null;
          }
        } catch (e) {
          console.error("Admin SDK Salon fetch failed:", e);
          useAdmin = false;
        }
      }
      if (!useAdmin && fallbackDb) {
        try {
          const docSnap = await clientGetDoc(clientDoc(fallbackDb, 'salons', businessId));
          if (docSnap.exists()) {
            salonData = docSnap.data();
            salonName = salonData?.name || salonName;
            ownerId = salonData?.ownerId || null;
          }
        } catch (e) {
          console.error("Fallback Salon fetch failed:", e);
        }
      }

      // Fetch owner info
      if (ownerId) {
        if (useAdmin) {
          try {
            const ownerDoc = await adminDb!.collection('users').doc(ownerId).get();
            if (ownerDoc.exists) {
              const d = ownerDoc.data();
              ownerName = d?.name || null;
              ownerEmail = d?.email || null;
            }
          } catch (e) {
            console.error("Admin SDK Owner fetch failed:", e);
            useAdmin = false;
          }
        }
        if (!useAdmin && fallbackDb) {
          try {
            const ownerSnap = await clientGetDoc(clientDoc(fallbackDb, 'users', ownerId));
            if (ownerSnap.exists()) {
              const d = ownerSnap.data();
              ownerName = d?.name || null;
              ownerEmail = d?.email || null;
            }
          } catch (e) {
            console.error("Fallback Owner fetch failed:", e);
          }
        }
      }

      const newPromotion: Promotion = {
        isActive: true,
        packageId: chosenPackage.id,
        packageName: chosenPackage.name,
        purchasedAt: useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now) as any,
        expiresAt: expiryDate.toISOString(),
        paymentMethod: 'paypal',
        transactionId: captureId,
        type: 'one_time',
      };

      const paymentRecord = {
        businessId,
        businessName: salonName,
        promotionId: chosenPackage.id,
        promotionDetails: chosenPackage.name,
        amount: chosenPackage.price,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'paypal',
        transactionId: captureId,
        createdAt: useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now) as any,
        userId: ownerId,
        ownerName,
        ownerEmail,
        type: 'one_time',
      };

      let fulfilled = false;
      if (useAdmin) {
        try {
          await adminDb!.collection('salons').doc(businessId).update({ promotion: newPromotion });
          await adminDb!.collection('promotionsPayments').doc(captureId).set(paymentRecord);
          fulfilled = true;
        } catch (e) {
          console.error("Admin SDK Salon Fulfillment failed, trying fallback:", e);
          useAdmin = false;
        }
      }
      if (!fulfilled && fallbackDb) {
        try {
          await clientUpdateDoc(clientDoc(fallbackDb, 'salons', businessId), { promotion: newPromotion });
          await clientSetDoc(clientDoc(fallbackDb, 'promotionsPayments', captureId), paymentRecord);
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

      if (useAdmin) {
        try {
          const userDoc = await adminDb!.collection('users').doc(userId).get();
          if (userDoc.exists) {
            userData = userDoc.data();
          }
        } catch (e) {
          console.error("Admin SDK User fetch failed:", e);
          useAdmin = false;
        }
      }
      if (!useAdmin && fallbackDb) {
        try {
          const docSnap = await clientGetDoc(clientDoc(fallbackDb, 'users', userId));
          if (docSnap.exists()) {
            userData = docSnap.data();
          }
        } catch (e) {
          console.error("Fallback User fetch failed:", e);
        }
      }

      const userUpdate = {
        role: 'business+',
        businessPlusExpiresAt: expiryDate.toISOString(),
        businessPlusActivatedAt: now.toISOString(),
        businessPlusPackageId: chosenPackage.id,
        businessplus: true,
      };

      const paymentRecord = {
        businessId: null,
        businessName: userData?.name || 'Потребител',
        promotionId: chosenPackage.id,
        promotionDetails: chosenPackage.name,
        amount: chosenPackage.price,
        currency: 'EUR',
        status: 'completed',
        paymentMethod: 'paypal',
        transactionId: captureId,
        createdAt: useAdmin ? AdminTimestamp.fromDate(now) : ClientTimestamp.fromDate(now) as any,
        userId,
        ownerName: userData?.name || null,
        ownerEmail: userData?.email || null,
        type: 'subscription',
      };

      let fulfilled = false;
      if (useAdmin) {
        try {
          await adminDb!.collection('users').doc(userId).update(userUpdate);
          await adminDb!.collection('promotionsPayments').doc(captureId).set(paymentRecord);
          fulfilled = true;
        } catch (e) {
          console.error("Admin SDK Business+ Fulfillment failed, trying fallback:", e);
          useAdmin = false;
        }
      }
      if (!fulfilled && fallbackDb) {
        try {
          await clientUpdateDoc(clientDoc(fallbackDb, 'users', userId), userUpdate as any);
          await clientSetDoc(clientDoc(fallbackDb, 'promotionsPayments', captureId), paymentRecord);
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
      let adminUids: string[] = [];
      if (useAdmin) {
        const adminUsersSnapshot = await adminDb!.collection('users').where('role', '==', 'admin').get();
        adminUids = adminUsersSnapshot.docs.map((doc: QueryDocumentSnapshot) => doc.id);
      } else if (fallbackDb) {
        const q = clientQuery(clientCollection(fallbackDb, 'users'), clientWhere('role', '==', 'admin'));
        const querySnapshot = await clientGetDocs(q);
        adminUids = querySnapshot.docs.map((doc: any) => doc.id);
      }

      if (adminUids.length > 0) {
        const notificationMessage = 'Ново плащане за \'' + chosenPackage.name + '\' (' + chosenPackage.price + ' EUR) - PayPal ID:' + captureId;
        const notification = {
          message: notificationMessage,
          createdAt: useAdmin ? AdminTimestamp.fromDate(new Date()) : ClientTimestamp.fromDate(new Date()) as any,
          read: false,
        };

        const promises = adminUids.map(uid => {
          if (useAdmin) {
            return adminDb!.collection('notifications').add({ ...notification, userId: uid });
          } else if (fallbackDb) {
            return clientAddDoc(clientCollection(fallbackDb, 'notifications'), { ...notification, userId: uid });
          }
        });
        await Promise.all(promises);
      }
    } catch (notifyErr) {
      console.error("Admin notification failed (payment was still successful):", notifyErr);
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
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { getFirestore, collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
import { initializeApp, getApps, getApp } from "firebase/app";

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
    console.error("Cleanup fallback Firebase init failed:", e);
    return null;
  }
};

export async function POST(req: NextRequest) {
  const fallbackDb = getFallbackDb();
  const now = new Date().toISOString();
  let salonsCleaned = 0;
  let usersCleaned = 0;
  let errors = [];

  try {
    // 1. Cleanup Salon Promotions
    if (adminDb) {
      const activePromotions = await adminDb.collection('salons')
        .where('promotion.isActive', '==', true)
        .get();
      
      for (const salonDoc of activePromotions.docs) {
        const data = salonDoc.data();
        if (data.promotion?.expiresAt && data.promotion.expiresAt < now) {
          await salonDoc.ref.update({ 'promotion.isActive': false });
          salonsCleaned++;
        }
      }
    } else if (fallbackDb) {
      const q = query(collection(fallbackDb, 'salons'), where('promotion.isActive', '==', true));
      const snapshot = await getDocs(q);
      for (const salonDoc of snapshot.docs) {
        const data = salonDoc.data();
        if (data.promotion?.expiresAt && data.promotion.expiresAt < now) {
          await updateDoc(doc(fallbackDb, 'salons', salonDoc.id), { 'promotion.isActive': false });
          salonsCleaned++;
        }
      }
    }

    // 2. Cleanup User Business+ Subscriptions
    if (adminDb) {
      const activeBusinessPlus = await adminDb.collection('users')
        .where('role', '==', 'business+')
        .get();
      
      for (const userDoc of activeBusinessPlus.docs) {
        const data = userDoc.data();
        if (data.businessPlusExpiresAt && data.businessPlusExpiresAt < now) {
          await userDoc.ref.update({ role: 'business', businessplus: false });
          usersCleaned++;
        }
      }
    } else if (fallbackDb) {
      const q = query(collection(fallbackDb, 'users'), where('role', '==', 'business+'));
      const snapshot = await getDocs(q);
      for (const userDoc of snapshot.docs) {
        const data = userDoc.data();
        if (data.businessPlusExpiresAt && data.businessPlusExpiresAt < now) {
          await updateDoc(doc(fallbackDb, 'users', userDoc.id), { role: 'business', businessplus: false });
          usersCleaned++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Почистването завърши успешно.`,
      stats: {
        salonsCleaned,
        usersCleaned
      }
    });

  } catch (e: any) {
    console.error("Cleanup error:", e);
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}

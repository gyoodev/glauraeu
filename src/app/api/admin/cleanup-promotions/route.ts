import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';
import { getFirestore, collection, query, where, getDocs, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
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

async function executeCleanup() {
  const fallbackDb = getFallbackDb();
  const now = new Date().toISOString();
  let salonsCleaned = 0;
  let usersCleaned = 0;
  let adminDbFailed = false;

  console.log('Starting scheduled subscription & promotion cleanup at:', now);

  // 1. Cleanup Salon Promotions
  let salonsSnapshot: any = null;
  
  if (adminDb) {
    try {
      salonsSnapshot = await adminDb.collection('salons')
        .where('promotion.isActive', '==', true)
        .get();
      console.log('Admin SDK: Found active salons to check:', salonsSnapshot.size);
    } catch (e) {
      console.error('Admin SDK salons query failed, will try fallback:', e);
      adminDbFailed = true;
    }
  }

  if (salonsSnapshot) {
    for (const salonDoc of salonsSnapshot.docs) {
      const data = salonDoc.data();
      if (data.promotion?.expiresAt && data.promotion.expiresAt < now) {
        await salonDoc.ref.update({ 
          'promotion.isActive': false,
          lastUpdatedAt: now,
        });
        salonsCleaned++;
      }
    }
  } else if (fallbackDb) {
    console.log('Using Fallback SDK for salons cleanup');
    const q = query(collection(fallbackDb, 'salons'), where('promotion.isActive', '==', true));
    const snapshot = await getDocs(q);
    for (const salonDoc of snapshot.docs) {
      const data = salonDoc.data();
      if (data.promotion?.expiresAt && data.promotion.expiresAt < now) {
        await updateDoc(doc(fallbackDb, 'salons', salonDoc.id), { 
          'promotion.isActive': false,
          lastUpdatedAt: now,
        });
        salonsCleaned++;
      }
    }
  }

  // 2. Cleanup User Business+ Subscriptions & Revert Roles
  let usersSnapshot: any = null;
  if (adminDb && !adminDbFailed) {
    try {
      usersSnapshot = await adminDb.collection('users')
        .where('role', '==', 'business+')
        .get();
      console.log('Admin SDK: Found business+ users to check:', usersSnapshot.size);
    } catch (e) {
      console.error('Admin SDK users query failed, will try fallback:', e);
    }
  }

  if (usersSnapshot) {
    for (const userDoc of usersSnapshot.docs) {
      const data = userDoc.data();
      if (data.businessPlusExpiresAt && data.businessPlusExpiresAt < now) {
        const targetRole = data.previousRole || 'business';
        await userDoc.ref.update({ 
          role: targetRole, 
          businessplus: false,
          lastUpdatedAt: now,
        });

        // Send In-App notification
        try {
          await adminDb!.collection('notifications').add({
            userId: userDoc.id,
            message: `Вашият абонамент Glaura Бизнес+ изтече. Ролята Ви беше върната на "${targetRole === 'business' ? 'Бизнес' : 'Потребител'}". Можете да подновите абонамента си по всяко време.`,
            type: 'warning',
            read: false,
            createdAt: AdminTimestamp.fromDate(new Date()),
            link: '/business/plus',
          });
        } catch (notifErr) {
          console.error("Failed to write expiration notification:", notifErr);
        }

        usersCleaned++;
      }
    }
  } else if (fallbackDb) {
    console.log('Using Fallback SDK for users cleanup');
    const q = query(collection(fallbackDb, 'users'), where('role', '==', 'business+'));
    const snapshot = await getDocs(q);
    for (const userDoc of snapshot.docs) {
      const data = userDoc.data();
      if (data.businessPlusExpiresAt && data.businessPlusExpiresAt < now) {
        const targetRole = data.previousRole || 'business';
        await updateDoc(doc(fallbackDb, 'users', userDoc.id), { 
          role: targetRole, 
          businessplus: false,
          lastUpdatedAt: now,
        });

        try {
          await addDoc(collection(fallbackDb, 'notifications'), {
            userId: userDoc.id,
            message: `Вашият абонамент Glaura Бизнес+ изтече. Ролята Ви беше върната на "${targetRole === 'business' ? 'Бизнес' : 'Потребител'}". Можете да подновите абонамента си по всяко време.`,
            type: 'warning',
            read: false,
            createdAt: serverTimestamp(),
            link: '/business/plus',
          });
        } catch (notifErr) {
          console.error("Failed to write fallback expiration notification:", notifErr);
        }

        usersCleaned++;
      }
    }
  }

  return {
    success: true,
    message: `Почистването и синхронизацията на изтекли абонаменти завърши успешно.`,
    stats: {
      salonsCleaned,
      usersCleaned,
      timestamp: now,
    }
  };
}

export async function POST(req: NextRequest) {
  try {
    const result = await executeCleanup();
    return NextResponse.json(result);
  } catch (e: any) {
    console.error("Cleanup overall error:", e);
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const result = await executeCleanup();
    return NextResponse.json(result);
  } catch (e: any) {
    console.error("Cleanup overall error:", e);
    return NextResponse.json({ success: false, message: e.message }, { status: 500 });
  }
}

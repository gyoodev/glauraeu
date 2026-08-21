import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';
import { getFirestore, collection, query, where, getDocs, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { initializeApp, getApps, getApp } from "firebase/app";

export const dynamic = "force-dynamic";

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

export async function executeCleanup() {
  const fallbackDb = getFallbackDb();
  const now = new Date().toISOString();
  let salonsCleaned = 0;
  let lastMinuteCleaned = 0;
  let usersCleaned = 0;
  let userSalonsCleaned = 0;
  let adminDbFailed = false;

  console.log('Starting daily scheduled subscription & promotion check at:', now);

  // ==========================================
  // 1. CLEANUP SALON PROMOTIONS
  // ==========================================
  let salonsSnapshot: any = null;
  
  if (adminDb) {
    try {
      salonsSnapshot = await adminDb.collection('salons')
        .where('promotion.isActive', '==', true)
        .get();
      console.log('Admin SDK: Found active promoted salons to check:', salonsSnapshot.size);
    } catch (e) {
      console.error('Admin SDK salons query failed, will try fallback:', e);
      adminDbFailed = true;
    }
  }

  if (salonsSnapshot && !adminDbFailed) {
    for (const salonDoc of salonsSnapshot.docs) {
      const data = salonDoc.data();
      if (data.promotion?.expiresAt && data.promotion.expiresAt < now) {
        await salonDoc.ref.update({ 
          'promotion.isActive': false,
          lastUpdatedAt: now,
        });
        salonsCleaned++;

        // Notify salon owner
        if (data.ownerId) {
          try {
            await adminDb!.collection('notifications').add({
              userId: data.ownerId,
              message: `Промоцията за салон "${data.name || 'Вашият салон'}" изтече. За да запазите челна позиция и значка за промоция, можете да я подновите по всяко време.`,
              type: 'info',
              read: false,
              createdAt: AdminTimestamp.fromDate(new Date()),
              link: `/business/promote/${salonDoc.id}`,
            });
          } catch (notifErr) {
            console.error("Failed to write salon promotion expiration notification:", notifErr);
          }
        }
      }
    }
  } else if (fallbackDb) {
    console.log('Using Fallback SDK for salons promotion cleanup');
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

        if (data.ownerId) {
          try {
            await addDoc(collection(fallbackDb, 'notifications'), {
              userId: data.ownerId,
              message: `Промоцията за салон "${data.name || 'Вашият салон'}" изтече. За да запазите челна позиция и значка за промоция, можете да я подновите по всяко време.`,
              type: 'info',
              read: false,
              createdAt: serverTimestamp(),
              link: `/business/promote/${salonDoc.id}`,
            });
          } catch (notifErr) {
            console.error("Failed to write fallback salon promotion notification:", notifErr);
          }
        }
      }
    }
  }

  // ==========================================
  // 2. CLEANUP LAST-MINUTE OFFERS
  // ==========================================
  let lastMinuteSnapshot: any = null;
  if (adminDb && !adminDbFailed) {
    try {
      lastMinuteSnapshot = await adminDb.collection('salons')
        .where('lastMinuteOffer.isActive', '==', true)
        .get();
      for (const salonDoc of lastMinuteSnapshot.docs) {
        const data = salonDoc.data();
        if (data.lastMinuteOffer?.expiresAt && data.lastMinuteOffer.expiresAt < now) {
          await salonDoc.ref.update({
            'lastMinuteOffer.isActive': false,
            lastUpdatedAt: now,
          });
          lastMinuteCleaned++;
        }
      }
    } catch (e) {
      console.error('Last minute offers cleanup error:', e);
    }
  } else if (fallbackDb) {
    try {
      const q = query(collection(fallbackDb, 'salons'), where('lastMinuteOffer.isActive', '==', true));
      const snapshot = await getDocs(q);
      for (const salonDoc of snapshot.docs) {
        const data = salonDoc.data();
        if (data.lastMinuteOffer?.expiresAt && data.lastMinuteOffer.expiresAt < now) {
          await updateDoc(doc(fallbackDb, 'salons', salonDoc.id), {
            'lastMinuteOffer.isActive': false,
            lastUpdatedAt: now,
          });
          lastMinuteCleaned++;
        }
      }
    } catch (e) {
      console.error('Fallback last minute offers cleanup error:', e);
    }
  }

  // ==========================================
  // 3. CLEANUP BUSINESS+ USER SUBSCRIPTIONS & SALON STATUS
  // ==========================================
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

  if (usersSnapshot && !adminDbFailed) {
    for (const userDoc of usersSnapshot.docs) {
      const data = userDoc.data();
      if (data.businessPlusExpiresAt && data.businessPlusExpiresAt < now) {
        const targetRole = data.previousRole || 'business';
        await userDoc.ref.update({ 
          role: targetRole, 
          businessplus: false,
          lastUpdatedAt: now,
        });
        usersCleaned++;

        // Update all salons owned by this user to remove isBusinessPlus flag
        try {
          const userSalonsSnap = await adminDb!.collection('salons')
            .where('ownerId', '==', userDoc.id)
            .get();
          for (const salonDoc of userSalonsSnap.docs) {
            if (salonDoc.data().isBusinessPlus) {
              await salonDoc.ref.update({
                isBusinessPlus: false,
                lastUpdatedAt: now,
              });
              userSalonsCleaned++;
            }
          }
        } catch (salonUpdateErr) {
          console.error("Error updating user's salons on subscription expiration:", salonUpdateErr);
        }

        // Send In-App notification
        try {
          await adminDb!.collection('notifications').add({
            userId: userDoc.id,
            message: `Вашият абонамент Glaura Бизнес+ изтече. Ролята Ви беше върната на "${targetRole === 'business' ? 'Бизнес' : 'Потребител'}". Можете да подновите абонамента си по всяко време за пълен достъп до премиум функциите.`,
            type: 'warning',
            read: false,
            createdAt: AdminTimestamp.fromDate(new Date()),
            link: '/business/plus',
          });
        } catch (notifErr) {
          console.error("Failed to write expiration notification:", notifErr);
        }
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
        usersCleaned++;

        try {
          const userSalonsQ = query(collection(fallbackDb, 'salons'), where('ownerId', '==', userDoc.id));
          const userSalonsSnap = await getDocs(userSalonsQ);
          for (const salonDoc of userSalonsSnap.docs) {
            if (salonDoc.data().isBusinessPlus) {
              await updateDoc(doc(fallbackDb, 'salons', salonDoc.id), {
                isBusinessPlus: false,
                lastUpdatedAt: now,
              });
              userSalonsCleaned++;
            }
          }
        } catch (salonUpdateErr) {
          console.error("Error updating user's salons on fallback subscription expiration:", salonUpdateErr);
        }

        try {
          await addDoc(collection(fallbackDb, 'notifications'), {
            userId: userDoc.id,
            message: `Вашият абонамент Glaura Бизнес+ изтече. Ролята Ви беше върната на "${targetRole === 'business' ? 'Бизнес' : 'Потребител'}". Можете да подновите абонамента си по всяко време за пълен достъп до премиум функциите.`,
            type: 'warning',
            read: false,
            createdAt: serverTimestamp(),
            link: '/business/plus',
          });
        } catch (notifErr) {
          console.error("Failed to write fallback expiration notification:", notifErr);
        }
      }
    }
  }

  return {
    success: true,
    message: `Почистването и синхронизацията на изтекли планове и промоции завърши успешно.`,
    stats: {
      salonsCleaned,
      lastMinuteCleaned,
      usersCleaned,
      userSalonsCleaned,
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

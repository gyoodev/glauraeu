import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { addDays } from 'date-fns';

// ===== Helpers =====
async function getSubscriptionPrices() {
  if (!adminDb) return { monthlyPrice: 15, yearlyPrice: 162 };

  try {
    const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
    const data = settingsDoc.data();

    if (settingsDoc.exists && data?.businessPlusMonthlyPrice) {
      const monthlyPrice = data.businessPlusMonthlyPrice;

      return {
        monthlyPrice,
        yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
      };
    }
  } catch (e) {
    console.error('Error fetching prices:', e);
  }

  return { monthlyPrice: 15, yearlyPrice: 162 };
}

// ===== Handler =====
export async function POST(req: NextRequest) {
  if (!adminDb) {
    return NextResponse.json(
      { success: false, message: 'Firebase Admin SDK not initialized.' },
      { status: 503 }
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
    const { monthlyPrice } = await getSubscriptionPrices();

    const promotionPackages = [
      { id: '7days', name: 'Сребърен план', durationDays: 7, price: 5, type: 'one_time' },
      { id: '30days', name: 'Златен план', durationDays: 30, price: 15, type: 'one_time' },
      { id: '90days', name: 'Диамантен план', durationDays: 90, price: 35, type: 'one_time' },
      {
        id: 'business_plus_monthly',
        name: 'Бизнес+ Абонамент',
        durationDays: 30,
        price: monthlyPrice,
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

    // ===== Create Promotion =====
    const now = new Date();
    const expiryDate = addDays(now, chosenPackage.durationDays);

    const newPromotion = {
      isActive: true,
      packageId: chosenPackage.id,
      packageName: chosenPackage.name,
      purchasedAt: AdminTimestamp.fromDate(now),
      expiresAt: expiryDate.toISOString(),
      paymentMethod: 'paypal',
      transactionId,
      type: chosenPackage.type,
    };

    // ===== Update Salon =====
    const salonRef = adminDb.collection('salons').doc(businessId);

    await salonRef.update({
      promotion: newPromotion,
    });

    const salonDoc = await salonRef.get();
    const salonData = salonDoc.data();

    const salonName = salonDoc.exists ? salonData?.name : 'Неизвестен салон';
    const ownerId = salonDoc.exists ? salonData?.ownerId : null;

    // ===== Save Payment =====
    await adminDb.collection('promotionsPayments').add({
      businessId,
      businessName: salonName,
      promotionId: chosenPackage.id,
      promotionDetails: chosenPackage.name,
      amount: chosenPackage.price,
      currency: 'EUR',
      status: 'completed',
      paymentMethod: 'paypal',
      transactionId,
      createdAt: AdminTimestamp.fromDate(now),
      userId: ownerId,
      type: chosenPackage.type,
    });

    // ===== Notify Admins =====
    const adminUsersSnapshot = await adminDb
      .collection('users')
      .where('role', '==', 'admin')
      .get();

    if (!adminUsersSnapshot.empty) {
      const notificationMessage =
        'Ново плащане за промоция \'' +
        chosenPackage.name +
        '\' (' +
        chosenPackage.price +
        ' EUR) за салон \'' +
        salonName +
        '\' (ID: ' +
        businessId +
        ').';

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
    console.error('Promotion creation error:', e);

    return NextResponse.json(
      {
        success: false,
        message: e?.message || 'Failed to process promotion.',
      },
      { status: 500 }
    );
  }
}
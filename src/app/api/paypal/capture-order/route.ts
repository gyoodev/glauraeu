import { NextRequest, NextResponse } from 'next/server';
import paypal from '@paypal/checkout-server-sdk';
import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';
import { addDays } from 'date-fns';
import { QueryDocumentSnapshot, DocumentData } from 'firebase-admin/firestore';

// ===== PayPal Config =====
const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
const paypalMode = process.env.PAYPAL_ENVIRONMENT || 'sandbox';

if (!clientId || !clientSecret) {
  console.error('FATAL SERVER ERROR: PayPal credentials are missing.');
}

const environment =
  paypalMode === 'live'
    ? new paypal.core.LiveEnvironment(clientId!, clientSecret!)
    : new paypal.core.SandboxEnvironment(clientId!, clientSecret!);

const client = new paypal.core.PayPalHttpClient(environment);

// ===== Helpers =====
async function getSubscriptionPrices() {
  if (!adminDb) {
    return { monthlyPrice: 15, yearlyPrice: 162 };
  }

  try {
    const settingsDoc = await adminDb
      .collection('settings')
      .doc('websiteSettings')
      .get();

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
    const { orderID } = await req.json();

    if (!orderID) {
      return NextResponse.json(
        { success: false, message: 'Missing orderID.' },
        { status: 400 }
      );
    }

    // ===== Capture Order =====
    const request = new paypal.orders.OrdersCaptureRequest(orderID);
    request.requestBody({});

    const capture = await client.execute(request);
    const captureResult = capture.result;

    if (captureResult.status !== 'COMPLETED') {
      return NextResponse.json(
        { success: false, message: 'PayPal плащането не е завършено.' },
        { status: 400 }
      );
    }

    // ===== Get Order Details =====
    const getOrderRequest = new paypal.orders.OrdersGetRequest(orderID);
    const orderDetailsResponse = await client.execute(getOrderRequest);
    const orderDetails = orderDetailsResponse.result;

    const purchaseUnit = orderDetails.purchase_units?.[0];
    const packageId = purchaseUnit?.custom_id;
    const businessId = purchaseUnit?.reference_id;
    const transactionId = captureResult.id;

    if (!businessId || !packageId) {
      return NextResponse.json(
        { success: false, message: 'Missing PayPal metadata.' },
        { status: 500 }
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
        { status: 500 }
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

    await salonRef.update({ promotion: newPromotion });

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
      const notificationMessage = `Ново плащане за '${chosenPackage.name}' (${chosenPackage.price} EUR) за салон '${salonName}'.`;

      const promises = adminUsersSnapshot.docs.map(
        (adminDoc: QueryDocumentSnapshot<DocumentData>) => {
          return adminDb.collection('notifications').add({
            userId: adminDoc.id,
            message: notificationMessage,
            link: '/admin/payments',
            read: false,
            createdAt: AdminTimestamp.fromDate(new Date()),
            type: 'new_payment_admin',
            relatedEntityId: businessId,
          });
        }
      );


      await Promise.all(promises);
    }

    return NextResponse.json({
      success: true,
      message: 'Плащането е успешно!',
    });
  } catch (e: any) {
    console.error('PayPal Capture Error:', e);

    return NextResponse.json(
      {
        success: false,
        message: e?.message || 'Failed to capture PayPal order.',
      },
      { status: 500 }
    );
  }
}
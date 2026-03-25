
import { NextRequest, NextResponse } from 'next/server';
import paypal from '@paypal/checkout-server-sdk';
import { adminDb } from '@/lib/firebaseAdmin';

const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
const paypalMode = process.env.PAYPAL_ENVIRONMENT || 'sandbox';

const getEnvironment = () => {
  if (paypalMode === 'live') {
    return new paypal.core.LiveEnvironment(clientId!, clientSecret!);
  }
  return new paypal.core.SandboxEnvironment(clientId!, clientSecret!);
};

const getClient = () => {
  const env = getEnvironment();
  return new paypal.core.PayPalHttpClient(env);
};

async function getSubscriptionPrices() {
  if (!adminDb) {
    return { monthlyPrice: 15, yearlyPrice: 162 };
  }
  try {
    const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
    if (settingsDoc.exists && settingsDoc.data()?.businessPlusMonthlyPrice) {
      const monthlyPrice = settingsDoc.data()?.businessPlusMonthlyPrice;
      return {
        monthlyPrice: monthlyPrice,
        yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
      };
    }
  } catch (e) {
    console.error("Error fetching prices:", e);
  }
  return { monthlyPrice: 15, yearlyPrice: 162 };
}

export async function POST(req: NextRequest) {
  if (!clientId || !clientSecret) {
    return NextResponse.json({ success: false, message: 'PayPal API credentials not configured.' }, { status: 500 });
  }

  try {
    const { currency, packageId, businessId } = await req.json();

    if (!packageId || !currency) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    const { monthlyPrice, yearlyPrice } = await getSubscriptionPrices();
    const promotionPackages = [
      { id: '7days', price: 5.00, description: 'Промоция: Сребърен план (7 дни)' },
      { id: '30days', price: 15.00, description: 'Промоция: Златен план (30 дни)' },
      { id: '90days', price: 35.00, description: 'Промоция: Диамантен план (90 дни)' },
      { id: 'business_plus_monthly', price: monthlyPrice, description: 'Абонамент: Бизнес+ (Месечен)' },
      { id: 'business_plus_yearly', price: yearlyPrice, description: 'Абонамент: Бизнес+ (Годишен)' },
    ];

    const selectedPackage = promotionPackages.find(p => p.id === packageId);
    if (!selectedPackage) {
      return NextResponse.json({ success: false, message: 'Invalid packageId.' }, { status: 400 });
    }

    const finalAmount = selectedPackage.price.toFixed(2);
    const finalDescription = selectedPackage.description + (businessId ? ` (ID: ${businessId})` : '');

    const client = getClient();
    const request = new paypal.orders.OrdersCreateRequest();
    request.prefer("return=representation");
    request.requestBody({
      intent: 'CAPTURE',
      purchase_units: [{
        amount: {
          currency_code: currency,
          value: finalAmount,
        },
        custom_id: packageId,
        reference_id: businessId,
        description: finalDescription,
      }],
    });

    const order = await client.execute(request);
    return NextResponse.json({ success: true, orderID: order.result.id });
  } catch (e: any) {
    console.error('PayPal Create Order Error:', e);
    return NextResponse.json({ success: false, message: e.message || 'Failed to create PayPal order.' }, { status: 500 });
  }
}


import { NextRequest, NextResponse } from 'next/server';
import paypal from '@paypal/checkout-server-sdk';
import { adminDb } from '@/lib/firebaseAdmin';

const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
const paypalMode = process.env.PAYPAL_ENVIRONMENT || 'sandbox'; // Default to 'sandbox'

if (!clientId || !clientSecret) {
  console.log("PayPal Client ID or Client Secret is not configured in environment variables (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET). PayPal API calls might fail.");
}

// Conditional environment setup
let environment;
if (paypalMode === 'live') {
  environment = new paypal.core.LiveEnvironment(clientId!, clientSecret!);
} else {
  environment = new paypal.core.SandboxEnvironment(clientId!, clientSecret!);
}
console.log(`PayPal API configured for ${paypalMode.toUpperCase()} environment.`);

const client = new paypal.core.PayPalHttpClient(environment);

async function getSubscriptionPrices() {
    if (!adminDb) {
        console.error("Firebase Admin SDK not initialized for price fetching.");
        return { monthlyPrice: 15, yearlyPrice: 162 };
    }
    const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
    if (settingsDoc.exists && settingsDoc.data()?.businessPlusMonthlyPrice) {
        const monthlyPrice = settingsDoc.data()?.businessPlusMonthlyPrice;
        return {
            monthlyPrice: monthlyPrice,
            yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
        };
    }
    return { monthlyPrice: 15, yearlyPrice: 162 };
}

export async function POST(req: NextRequest) {
  if (!clientId || !clientSecret) {
    console.log("PayPal API credentials not configured on the server for create-order. Check PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET.");
    return NextResponse.json({ success: false, message: 'PayPal API credentials not configured on the server. Please contact support or check server logs.' }, { status: 500 });
  }

  // businessId can be either the salonId for one-time payments, or the userId for subscriptions
  const { currency, packageId, businessId } = await req.json();

  if (!packageId || !currency) {
      return NextResponse.json({ success: false, message: 'Missing required fields (packageId, currency).' }, { status: 400 });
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
      return NextResponse.json({ success: false, message: 'Invalid packageId provided.' }, { status: 400 });
  }
  
  const finalAmount = selectedPackage.price.toFixed(2);
  const finalDescription = selectedPackage.description + (businessId ? ` (ID: ${businessId})` : '');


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
      reference_id: businessId, // For one-time, this is salonId. For subs, this is userId.
      description: finalDescription,
    }],
  });

  try {
    const order = await client.execute(request);
    console.log(`PayPal order ${order.result.id} created successfully for ${paypalMode} environment.`);
    return NextResponse.json({ success: true, orderID: order.result.id });
  } catch (e: unknown) {
    let errorMessage = 'Failed to create PayPal order.';
    let errorDetails = null;

    if (e instanceof Error) {
        errorMessage = e.message;
        const paypalError = e as any;
        if (paypalError.statusCode && paypalError.message && typeof paypalError.message === 'string') {
            try {
                const parsedMessage = JSON.parse(paypalError.message);
                errorMessage = parsedMessage.message || errorMessage;
                if (parsedMessage.name === 'AUTHENTICATION_FAILURE' || parsedMessage.name === 'INVALID_RESOURCE_ID' || (parsedMessage.details && parsedMessage.details.some((d: any) => d.issue === 'INVALID_CLIENT'))) {
                   errorMessage = `PayPal Authentication Failed: ${parsedMessage.message}. Please verify your PayPal API Client ID and Secret, and ensure they match the configured environment (${paypalMode.toUpperCase()}).`;
                }
                errorDetails = parsedMessage.details || errorDetails;
                console.error('Detailed PayPal Create Order Error:', JSON.stringify(parsedMessage, null, 2));
            } catch (jsonError) {
                console.error(`PayPal Create Order Error (Status ${paypalError.statusCode}): ${e.message}`);
            }
        } else {
           console.error('PayPal Create Order Error:', e.message, e.stack);
        }
    } else {
        console.error('PayPal Create Order Error (unknown type):', e);
    }
    return NextResponse.json({ success: false, message: errorMessage, details: errorDetails }, { status: 500 });
  }
}

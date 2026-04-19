import { NextRequest, NextResponse } from "next/server";
import {
  Client,
  Environment,
  OrdersController,
  CheckoutPaymentIntent,
} from "@paypal/paypal-server-sdk";
import { adminDb } from "@/lib/firebaseAdmin";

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

export const dynamic = "force-dynamic";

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

// ===== Prices =====
async function getSubscriptionPrices() {
  const defaults = { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
  
  // 1. Try Admin SDK
  if (adminDb) {
    try {
      const settingsDoc = await adminDb.collection("settings").doc("websiteSettings").get();
      if (settingsDoc.exists) {
        const data = settingsDoc.data()!;
        return {
          monthlyPrice: data.businessPlusMonthlyPrice || defaults.monthlyPrice,
          yearlyPrice: data.businessPlusYearlyPrice || parseFloat(((data.businessPlusMonthlyPrice || defaults.monthlyPrice) * 12 * 0.9).toFixed(2)),
          silverPrice: data.silverPromotionPrice !== undefined ? data.silverPromotionPrice : defaults.silverPrice,
          goldPrice: data.goldPromotionPrice !== undefined ? data.goldPromotionPrice : defaults.goldPrice,
          diamondPrice: data.diamondPromotionPrice !== undefined ? data.diamondPromotionPrice : defaults.diamondPrice,
        };
      }
    } catch (e) {
      console.error("Admin SDK fetch failed:", e);
    }
  }

  // 2. Try Client SDK as fallback (useful if Admin SDK env vars are missing)
  const fallbackDb = getFallbackDb();
  if (fallbackDb) {
    try {
      const docRef = doc(fallbackDb, "settings", "websiteSettings");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          monthlyPrice: data.businessPlusMonthlyPrice || defaults.monthlyPrice,
          yearlyPrice: data.businessPlusYearlyPrice || parseFloat(((data.businessPlusMonthlyPrice || defaults.monthlyPrice) * 12 * 0.9).toFixed(2)),
          silverPrice: data.silverPromotionPrice !== undefined ? data.silverPromotionPrice : defaults.silverPrice,
          goldPrice: data.goldPromotionPrice !== undefined ? data.goldPromotionPrice : defaults.goldPrice,
          diamondPrice: data.diamondPromotionPrice !== undefined ? data.diamondPromotionPrice : defaults.diamondPrice,
        };
      }
    } catch (e) {
      console.error("Fallback SDK fetch failed:", e);
    }
  }

  return defaults;
}

// ===== Handler =====
export async function POST(req: NextRequest) {
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { success: false, message: "PayPal API credentials not configured." },
      { status: 500 }
    );
  }

  try {
    const { currency, packageId, businessId } = await req.json();

    if (!packageId || !currency) {
      return NextResponse.json(
        { success: false, message: "Missing required fields." },
        { status: 400 }
      );
    }

    const { monthlyPrice, yearlyPrice, silverPrice, goldPrice, diamondPrice } = await getSubscriptionPrices();

    const promotionPackages = [
      { id: "7days", price: silverPrice, description: "Промоция: Сребърен план (7 дни)" },
      { id: "30days", price: goldPrice, description: "Промоция: Златен план (30 дни)" },
      { id: "90days", price: diamondPrice, description: "Промоция: Диамантен план (90 дни)" },
      {
        id: "business_plus_monthly",
        price: monthlyPrice,
        description: "Абонамент: Бизнес+ (Месечен)",
      },
      {
        id: "business_plus_yearly",
        price: yearlyPrice,
        description: "Абонамент: Бизнес+ (Годишен)",
      },
    ];

    const selectedPackage = promotionPackages.find(
      (p) => p.id === packageId
    );

    if (!selectedPackage) {
      return NextResponse.json(
        { success: false, message: "Invalid packageId." },
        { status: 400 }
      );
    }

    const finalAmount = selectedPackage.price.toFixed(2);
    const finalDescription =
      selectedPackage.description +
      (businessId ? ` (ID: ${businessId})` : "");

    // ===== PayPal Request =====
    const client = getClient();
    const ordersController = new OrdersController(client);

    const { result } = await ordersController.createOrder({
      body: {
        intent: CheckoutPaymentIntent.Capture,
        purchaseUnits: [
          {
            amount: {
              currencyCode: currency,
              value: finalAmount,
            },
            customId: packageId,
            referenceId: businessId,
            description: finalDescription,
          },
        ],
      },
      prefer: "return=representation",
    });

    return NextResponse.json({
      success: true,
      orderID: result.id,
    });
  } catch (e: any) {
    console.error("PayPal Create Order Error Detailed:", e);

    let errorDetail = e?.message || "Failed to create PayPal order.";
    if (e?.body) {
        errorDetail += " Detials: " + (typeof e.body === 'string' ? e.body : JSON.stringify(e.body));
    } else if (e?.response?.data) {
        errorDetail += " Details: " + JSON.stringify(e.response.data);
    } else if (e?.statusCode !== undefined) {
        errorDetail += " Status Code: " + e.statusCode;
    }

    // Try to safely stringify the entire error as a fallback
    if (errorDetail === "Failed to create PayPal order.") {
        try {
            errorDetail = JSON.stringify(e, Object.getOwnPropertyNames(e));
        } catch (_) {}
    }
    errorDetail += ` | DebugInfo: Mode=${paypalMode}, RawEnv=${process.env.PAYPAL_ENVIRONMENT}, Prefix=${clientId?.substring(0,5)}`;

    return NextResponse.json(
      {
        success: false,
        message: errorDetail,
      },
      { status: 500 }
    );
  }
}
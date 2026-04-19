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

// ===== Prices =====
async function getSubscriptionPrices() {
  const defaults = { monthlyPrice: 15, yearlyPrice: 162, silverPrice: 5, goldPrice: 15, diamondPrice: 35 };
  
  if (!adminDb) {
    return defaults;
  }

  try {
    const settingsDoc = await adminDb
      .collection("settings")
      .doc("websiteSettings")
      .get();

    if (settingsDoc.exists) {
      const data = settingsDoc.data()!;
      const monthlyPrice = data.businessPlusMonthlyPrice || defaults.monthlyPrice;
      const yearlyPrice = data.businessPlusYearlyPrice || parseFloat((monthlyPrice * 12 * 0.9).toFixed(2));
      
      return {
        monthlyPrice,
        yearlyPrice,
        silverPrice: data.silverPromotionPrice !== undefined ? data.silverPromotionPrice : defaults.silverPrice,
        goldPrice: data.goldPromotionPrice !== undefined ? data.goldPromotionPrice : defaults.goldPrice,
        diamondPrice: data.diamondPromotionPrice !== undefined ? data.diamondPromotionPrice : defaults.diamondPrice,
      };
    }
  } catch (e) {
    console.error("Error fetching prices:", e);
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
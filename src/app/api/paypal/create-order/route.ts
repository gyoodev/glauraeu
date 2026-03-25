import { NextRequest, NextResponse } from "next/server";
import {
  PayPalHttpClient,
  SandboxEnvironment,
  LiveEnvironment,
  OrdersCreateRequest,
} from "@paypal/paypal-server-sdk";
import { adminDb } from "@/lib/firebaseAdmin";

const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
const paypalMode = process.env.PAYPAL_ENVIRONMENT || "sandbox";

// ===== PayPal Environment =====
const getEnvironment = () => {
  if (!clientId || !clientSecret) {
    throw new Error("PayPal credentials missing");
  }

  if (paypalMode === "live") {
    return new LiveEnvironment(clientId, clientSecret);
  }

  return new SandboxEnvironment(clientId, clientSecret);
};

const getClient = () => {
  return new PayPalHttpClient(getEnvironment());
};

// ===== Prices =====
async function getSubscriptionPrices() {
  if (!adminDb) {
    return { monthlyPrice: 15, yearlyPrice: 162 };
  }

  try {
    const settingsDoc = await adminDb
      .collection("settings")
      .doc("websiteSettings")
      .get();

    if (settingsDoc.exists && settingsDoc.data()?.businessPlusMonthlyPrice) {
      const monthlyPrice = settingsDoc.data()?.businessPlusMonthlyPrice;

      return {
        monthlyPrice,
        yearlyPrice: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
      };
    }
  } catch (e) {
    console.error("Error fetching prices:", e);
  }

  return { monthlyPrice: 15, yearlyPrice: 162 };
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

    const { monthlyPrice, yearlyPrice } = await getSubscriptionPrices();

    const promotionPackages = [
      { id: "7days", price: 5.0, description: "Промоция: Сребърен план (7 дни)" },
      { id: "30days", price: 15.0, description: "Промоция: Златен план (30 дни)" },
      { id: "90days", price: 35.0, description: "Промоция: Диамантен план (90 дни)" },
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

    const request = new OrdersCreateRequest();

    request.prefer("return=representation");

    request.requestBody({
      intent: "CAPTURE",
      purchase_units: [
        {
          amount: {
            currency_code: currency,
            value: finalAmount,
          },
          custom_id: packageId,
          reference_id: businessId,
          description: finalDescription,
        },
      ],
    });

    const order = await client.execute(request);

    return NextResponse.json({
      success: true,
      orderID: order.result.id,
    });
  } catch (e: any) {
    console.error("PayPal Create Order Error:", e);

    return NextResponse.json(
      {
        success: false,
        message: e?.message || "Failed to create PayPal order.",
      },
      { status: 500 }
    );
  }
}
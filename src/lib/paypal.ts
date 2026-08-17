import { Client, Environment, OrdersController } from '@paypal/paypal-server-sdk';
import { adminDb } from '@/lib/firebaseAdmin';

export interface PaypalSettings {
  clientId: string | null;
  clientSecret: string | null;
  paypalEmail: string | null;
  environment: 'sandbox' | 'live';
}

const defaultClientId = (process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID)?.trim() || null;
const defaultClientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim() || null;
const defaultPaypalEmail = process.env.PAYPAL_EMAIL?.trim() || null;
const defaultPaypalMode = ((process.env.PAYPAL_ENVIRONMENT || 'sandbox').trim().toLowerCase() === 'live') ? 'live' : 'sandbox';

export async function getPaypalSettings(): Promise<PaypalSettings> {
  let clientId = defaultClientId;
  let clientSecret = defaultClientSecret;
  let paypalEmail = defaultPaypalEmail;
  let environment: 'sandbox' | 'live' = defaultPaypalMode;

  if (adminDb) {
    try {
      const settingsDoc = await adminDb.collection('settings').doc('websiteSettings').get();
      if (settingsDoc.exists) {
        const data = settingsDoc.data();
        if (data?.paypalClientId) clientId = data.paypalClientId.trim();
        if (data?.paypalClientSecret) clientSecret = data.paypalClientSecret.trim();
        if (data?.paypalEmail) paypalEmail = data.paypalEmail.trim();
        if (data?.paypalEnvironment) {
          environment = data.paypalEnvironment.trim().toLowerCase() === 'live' ? 'live' : 'sandbox';
        }
      }
    } catch (e) {
      console.error('Error reading PayPal settings from Firestore:', e);
    }
  }

  return { clientId, clientSecret, paypalEmail, environment };
}

export function createPaypalClient(config: { clientId: string; clientSecret: string; environment?: 'sandbox' | 'live' }): Client {
  const env = config.environment === 'live' ? Environment.Production : Environment.Sandbox;
  return new Client({
    clientCredentialsAuthCredentials: {
      oAuthClientId: config.clientId,
      oAuthClientSecret: config.clientSecret,
    },
    timeout: 0,
    environment: env,
  });
}

export const getPaypalClient = (): Client => {
  if (!defaultClientId || !defaultClientSecret) {
    throw new Error('PayPal credentials (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET) are not configured.');
  }

  const env = defaultPaypalMode === 'live' ? Environment.Production : Environment.Sandbox;

  return new Client({
    clientCredentialsAuthCredentials: {
      oAuthClientId: defaultClientId,
      oAuthClientSecret: defaultClientSecret,
    },
    timeout: 0,
    environment: env,
  });
};

export async function getDynamicOrdersController(): Promise<{ ordersController: OrdersController; settings: PaypalSettings }> {
  const settings = await getPaypalSettings();
  if (!settings.clientId || !settings.clientSecret) {
    throw new Error('PayPal Client ID and Client Secret are not configured in settings or environment variables.');
  }

  const client = createPaypalClient({
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    environment: settings.environment,
  });

  return {
    ordersController: new OrdersController(client),
    settings,
  };
}

export const getOrdersController = (): OrdersController => {
  return new OrdersController(getPaypalClient());
};

export const isPaypalConfigured = (): boolean => {
  return Boolean(defaultClientId && defaultClientSecret);
};

export const getPaypalClientId = (): string | null => {
  return defaultClientId;
};

export const PAYPAL_CURRENCY = 'EUR';

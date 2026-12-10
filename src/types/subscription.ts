
import type { Timestamp } from 'firebase/firestore';

export interface Subscription {
  id?: string; // Document ID from Firestore, which could be the Stripe/PayPal subscription ID
  userId: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'unpaid' | 'incomplete' | 'incomplete_expired' | 'expired';
  planId: string; // e.g., 'business_plus_monthly'
  planName: string;
  paymentProvider: 'stripe' | 'paypal';
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  paypalOrderId?: string;
  currentPeriodStart: Timestamp;
  currentPeriodEnd: Timestamp;
  createdAt: Timestamp;
}

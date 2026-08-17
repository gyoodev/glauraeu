
import type { Timestamp } from 'firebase/firestore';

export interface Payment {
  id: string;
  businessId?: string;
  businessName?: string;
  ownerName?: string;
  ownerEmail?: string;
  promotionId: string;
  promotionDetails: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: string; // ISO string date
  transactionId?: string;
  type?: 'one_time' | 'subscription';
  userId: string;
  paymentMethod: 'stripe' | 'paypal' | 'other' | 'admin_grant';
}


import type { ChristmasVoucher } from '@/lib/christmas-calendar';

export interface UserProfile {
  id: string;
  userId: string;
  name: string;
  displayName?: string; // Often used by Firebase Auth, good to have
  email: string;
  profilePhotoUrl?: string;
  role: 'admin' | 'business' | 'customer' | 'business+';
  preferences?: {
    favoriteServices?: string[];
    favoriteSalons?: string[];
    priceRange?: 'cheap' | 'moderate' | 'expensive' | ''; // Allow empty string for 'any'
    preferredLocations?: string[];
  };
  createdAt: string; // Changed from Timestamp
  phoneNumber?: string;
  numericId?: number;
  lastUpdatedAt?: string; // Changed from Date
  deactivationRequested?: boolean; // New field for deactivation request
  dailyCheckIns?: string[]; // Array of 'YYYY-MM-DD' date strings
  stripeCustomerId?: string; // To manage Stripe subscriptions
  businessPlusExpiresAt?: string; // ISO string date
  businessPlusActivatedAt?: string; // ISO string date
  businessPlusPackageId?: string; // Package ID or identifier
  businessplus?: boolean; // New field for Business+ status
  previousRole?: 'business' | 'customer' | 'admin'; // Role to restore when Business+ expires
  glowPoints?: number; // Gamified points earned from check-ins & bookings
  maxStreak?: number; // Longest check-in streak achieved
  badges?: string[]; // Unlocked profile badges
  vouchers?: ChristmasVoucher[]; // Christmas calendar vouchers
  christmasCheckIns?: string[]; // 'YYYY-MM-DD' dates for the Christmas calendar
  christmasClaimedRewards?: string[]; // IDs of already granted Christmas milestones
  vipUntil?: string; // ISO date until which the user has Christmas VIP status
}

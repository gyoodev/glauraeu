
import type { Service } from './service';
import type { Promotion } from './promotion'; 

export interface StaffMember {
  id: string;
  name: string;
  title: string; // e.g., "Фризьор", "Бръснар"
  photoUrl?: string;
  services: string[]; // array of service IDs they perform
  workingHours?: WorkingHoursStructure; // their individual schedule
}

export interface LastMinuteOffer {
  id: string;
  discountPercentage: number;
  description: string;
  expiresAt: string; // ISO string
  isActive: boolean;
}

export interface DepositSettings {
  isEnabled: boolean;
  type: 'percentage' | 'fixed';
  amount: number;
}

export interface DayWorkingHours {
  open: string;
  close: string;
  isOff: boolean;
}
export type WorkingHoursStructure = Record<string, DayWorkingHours>;

export type BadgeType = 
  | 'top_rated' 
  | 'client_favorite' 
  | 'verified' 
  | 'premium_partner' 
  | 'newly_listed'
  | 'excellent_service'
  // Activity Badges
  | 'consistent_partner'
  | 'most_booked_month'
  | 'reservations_100'
  // Quality Badges
  | 'gold_rating'
  | 'best_value'
  | 'customer_service_star'
  // Trust Badges
  | 'photos_verified'
  | 'fast_response'
  | 'punctual_partner'
  // Special Badges
  | 'elite_partner'
  | 'eco_friendly'
  | 'trendsetter'
  | 'business_plus';

export interface Salon {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  region?: string;
  address: string;
  city: string;
  neighborhood?: string;
  street?: string;
  streetNumber?: string;
  phoneNumber?: string;
  email?: string;
  website?: string;
  services?: Service[];
  workingMethod?: 'appointment' | 'walk_in' | 'both';
  photos?: string[];
  videos?: string[]; // Added videos field
  heroImage?: string;
  location?: { lat: number; lng: number; } | null;
  rating?: number;
  reviewCount?: number;
  createdAt?: string; 
  lastUpdatedAt?: string;
  priceRange?: 'cheap' | 'moderate' | 'expensive' | '';
  isBusinessPlus?: boolean;
  availability?: Record<string, string[]>; 
  workingHours?: WorkingHoursStructure;
  atmosphereForAi?: string;
  targetCustomerForAi?: string;
  isFavorite?: boolean;
  uniqueSellingPointsForAi?: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  isVerified?: boolean; // For manual admin verification
  badges?: BadgeType[]; // Array to store assigned badges
  monthlyViews?: Record<string, number>;
  totalViews?: number;
  promotion?: Promotion; // Re-added promotion field
  lastMinuteOffer?: LastMinuteOffer;
  depositSettings?: DepositSettings;
}

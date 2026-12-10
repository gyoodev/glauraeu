
import { Timestamp } from 'firebase/firestore';
import type {
  Booking,
  Review,
  Service,
  UserProfile,
  Salon,
  Notification,
  NewsletterSubscriber,
  DayWorkingHours,
  WorkingHoursStructure,
  Payment,
} from '@/types';

function timestampToISOString(value: any): string {
  if (!value) return new Date().toISOString(); 
  if (typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? value : d.toISOString();
  }
  if (value instanceof Date) return isNaN(value.getTime()) ? new Date().toISOString() : value.toISOString(); 
  if (typeof value.toDate === 'function') {
    try {
      const d = value.toDate();
      return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof value._seconds === 'number') return new Date(value._seconds * 1000).toISOString();
  if (typeof value.seconds === 'number') return new Date(value.seconds * 1000).toISOString();
  const d = new Date(value);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

// -------------------- Booking --------------------
export function mapBooking(raw: any): Booking {
  return {
    id: raw.id,
    userId: raw.userId,
    salonId: raw.salonId,
    serviceId: raw.serviceId,
    startTime: timestampToISOString(raw.startTime),
    endTime: timestampToISOString(raw.endTime),
    salonName: raw.salonName || 'N/A',
    serviceName: raw.serviceName || 'N/A',
    date: raw.date || new Date().toISOString().split('T')[0],
    time: raw.time || 'N/A',
    status: raw.status as Booking['status'] || 'pending',
    clientName: raw.clientName || 'N/A',
    clientEmail: raw.clientEmail || 'N/A',
    clientPhoneNumber: raw.clientPhoneNumber || 'N/A',
    createdAt: timestampToISOString(raw.createdAt),
    salonAddress: raw.salonAddress || 'N/A',
    salonPhoneNumber: raw.salonPhoneNumber || 'N/A',
    salonOwnerId: raw.salonOwnerId || 'N/A',
    service: raw.service as Service || { id: '', name: 'N/A', duration: 0, price: 0, description: '', category: 'Други' },
  };
}

// -------------------- Review --------------------
export function mapReview(raw: any, id?: string): Review {
  return {
    id: id || raw.id,
    userId: raw.userId || '',
    salonId: raw.salonId || '',
    rating: raw.rating ?? 0,
    comment: raw.comment || '',
    date: timestampToISOString(raw.date),
    userName: raw.userName || 'Анонимен потребител',
    userAvatar: raw.userAvatar || 'https://placehold.co/40x40.png',
    reply: raw.reply || '',
    reviewedBy: raw.reviewedBy || '',
  };
}

// -------------------- UserProfile --------------------
export function mapUserProfile(raw: any, idOverride?: string): UserProfile {
  return {
    id: idOverride || raw.id || raw.userId || '', 
    userId: raw.userId || idOverride || raw.id || '', 
    name: raw.name || raw.displayName || 'Потребител',
    displayName: raw.displayName || raw.name || 'Потребител',
    email: raw.email || '',
    profilePhotoUrl: raw.profilePhotoUrl || '',
    role: raw.role || 'customer',
    preferences: raw.preferences || {
      favoriteServices: [],
      priceRange: '',
      preferredLocations: [],
      favoriteSalons: [],
    },
    createdAt: timestampToISOString(raw.createdAt),
    phoneNumber: raw.phoneNumber || '',
    numericId: raw.numericId || undefined, 
    lastUpdatedAt: raw.lastUpdatedAt ? timestampToISOString(raw.lastUpdatedAt) : undefined,
    deactivationRequested: raw.deactivationRequested ?? false,
    dailyCheckIns: raw.dailyCheckIns || [],
    stripeCustomerId: raw.stripeCustomerId || undefined,
    businessPlusExpiresAt: raw.businessPlusExpiresAt ? timestampToISOString(raw.businessPlusExpiresAt) : undefined,
    businessPlusActivatedAt: raw.businessPlusActivatedAt ? timestampToISOString(raw.businessPlusActivatedAt) : undefined,
    businessPlusPackageId: raw.businessPlusPackageId || undefined,
    businessplus: raw.businessplus ?? (raw.role === 'business+' ? true : false),
    previousRole: raw.previousRole || undefined,
    glowPoints: typeof raw.glowPoints === 'number' ? raw.glowPoints : ((raw.dailyCheckIns?.length || 0) * 10),
    maxStreak: typeof raw.maxStreak === 'number' ? raw.maxStreak : (raw.dailyCheckIns?.length || 0),
    badges: Array.isArray(raw.badges) ? raw.badges : [],
    vouchers: Array.isArray(raw.vouchers) ? raw.vouchers : [],
    christmasCheckIns: Array.isArray(raw.christmasCheckIns) ? raw.christmasCheckIns : [],
    christmasClaimedRewards: Array.isArray(raw.christmasClaimedRewards) ? raw.christmasClaimedRewards : [],
    vipUntil: raw.vipUntil || undefined,
  };
}

// -------------------- Salon --------------------
const daysOrder: (keyof WorkingHoursStructure)[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

export function mapSalon(raw: any, id?: string): Salon {
  const services = Array.isArray(raw.services) ? raw.services.map((s: any) => ({
    id: s.id || '',
    name: s.name || 'Unnamed Service',
    description: s.description || '',
    price: typeof s.price === 'number' ? s.price : 0,
    duration: typeof s.duration === 'number' ? s.duration : 0,
    category: s.category || 'Други',
    categoryIcon: s.categoryIcon,
  })) : [];

  let workingHours: WorkingHoursStructure = {};
  if (typeof raw.workingHours === 'object' && raw.workingHours !== null) {
    daysOrder.forEach(dayKey => {
      workingHours[dayKey] = {
        open: raw.workingHours[dayKey]?.open || '',
        close: raw.workingHours[dayKey]?.close || '',
        isOff: raw.workingHours[dayKey]?.isOff ?? true, 
      };
    });
  }

  let mappedLocation: { lat: number; lng: number } | null = null;
  if (raw.location && typeof raw.location.lat === 'number' && typeof raw.location.lng === 'number') {
     mappedLocation = { lat: raw.location.lat, lng: raw.location.lng };
  }

  return {
    id: id || raw.id,
    name: raw.name || 'Неизвестен салон',
    description: raw.description || '',
    ownerId: raw.ownerId || '',
    address: raw.address || '',
    city: raw.city || '',
    region: raw.region || '',
    neighborhood: raw.neighborhood || '',
    street: raw.street || '',
    streetNumber: raw.streetNumber || '',
    priceRange: raw.priceRange || 'moderate',
    phoneNumber: raw.phoneNumber || raw.phone || '',
    email: raw.email || '',
    website: raw.website || '',
    services: services,
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    heroImage: raw.heroImage || '',
    location: mappedLocation,
    rating: typeof raw.rating === 'number' ? raw.rating : 0,
    reviewCount: typeof raw.reviewCount === 'number' ? raw.reviewCount : 0,
    createdAt: raw.createdAt ? timestampToISOString(raw.createdAt) : undefined,
    lastUpdatedAt: raw.lastUpdatedAt ? timestampToISOString(raw.lastUpdatedAt) : undefined,
    availability: raw.availability || {},
    workingHours: workingHours,
    promotion: raw.promotion ? {
        isActive: raw.promotion.isActive,
        packageId: raw.promotion.packageId,
        packageName: raw.promotion.packageName,
        purchasedAt: timestampToISOString(raw.promotion.purchasedAt),
        expiresAt: timestampToISOString(raw.promotion.expiresAt),
        paymentMethod: raw.promotion.paymentMethod,
        transactionId: raw.promotion.transactionId
    } : undefined,
    atmosphereForAi: raw.atmosphereForAi || '',
    targetCustomerForAi: raw.targetCustomerForAi || '',
    uniqueSellingPointsForAi: raw.uniqueSellingPointsForAi || '',
    status: raw.status || 'approved',
    workingMethod: raw.workingMethod || 'walk_in',
    isVerified: raw.isVerified ?? false,
    isBusinessPlus: raw.isBusinessPlus ?? false,
    badges: raw.badges || [],
    monthlyViews: raw.monthlyViews || {},
    lastMinuteOffer: raw.lastMinuteOffer || undefined,
    depositSettings: raw.depositSettings || undefined,
  };
}

// -------------------- Notification --------------------
export function mapNotification(raw: any, id?: string): Notification {
  return {
    id: id || raw.id,
    userId: raw.userId,
    message: raw.message || '',
    type: raw.type || 'info',
    read: raw.read ?? false,
    createdAt: timestampToISOString(raw.createdAt),
    link: raw.link,
    relatedEntityId: raw.relatedEntityId,
  };
}

// -------------------- NewsletterSubscriber --------------------
export function mapNewsletterSubscriber(raw: any, id?: string): NewsletterSubscriber {
  return {
    id: id || raw.id,
    email: raw.email || '',
    subscribedAt: timestampToISOString(raw.subscribedAt),
  };
}

// -------------------- Payment --------------------
export function mapPayment(raw: any, id?: string): Payment {
  return {
    id: id || raw.id || '',
    businessId: raw.businessId || undefined,
    businessName: raw.businessName || raw.ownerName || undefined,
    ownerName: raw.ownerName || undefined,
    ownerEmail: raw.ownerEmail || undefined,
    promotionId: raw.promotionId || '',
    promotionDetails: raw.promotionDetails || '',
    amount: typeof raw.amount === 'number' ? raw.amount : 0,
    currency: raw.currency || 'EUR',
    status: raw.status || 'completed',
    createdAt: timestampToISOString(raw.createdAt),
    transactionId: raw.transactionId || undefined,
    type: raw.type || 'subscription',
    userId: raw.userId || '',
    paymentMethod: raw.paymentMethod || 'other',
  };
}


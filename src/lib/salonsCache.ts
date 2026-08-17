import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { mapSalon } from '@/utils/mappers';
import type { Salon, BusinessStatus } from '@/types';

let cachedSalons: Salon[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

export async function fetchApprovedSalons(forceRefresh = false): Promise<Salon[]> {
  const now = Date.now();
  if (!forceRefresh && cachedSalons && (now - cacheTimestamp < CACHE_TTL_MS)) {
    return cachedSalons;
  }

  if (!firestore || !firestore.type) return cachedSalons || [];

  try {
    const salonsCollectionRef = collection(firestore, 'salons');
    const q = query(
      salonsCollectionRef,
      where('status', '==', 'approved' as BusinessStatus),
      orderBy('createdAt', 'desc')
    );
    const salonsSnapshot = await getDocs(q);
    const allSalons = salonsSnapshot.docs.map(doc => mapSalon(doc.data(), doc.id));
    cachedSalons = allSalons;
    cacheTimestamp = now;
    return allSalons;
  } catch (error) {
    console.error("Error fetching salons:", error);
    return cachedSalons || [];
  }
}

export function getCachedSalonsSync(): Salon[] | null {
  return cachedSalons;
}

export function invalidateSalonsCache(): void {
  cachedSalons = null;
  cacheTimestamp = 0;
}

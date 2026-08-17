
import { MetadataRoute } from 'next';
import { adminDb } from '@/lib/firebaseAdmin';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';

const baseUrl = 'https://glowy.bg'; 

function toSafeISOString(value: any): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? new Date().toISOString() : value.toISOString();
  }
  if (typeof value.toDate === 'function') {
    try {
      const d = value.toDate();
      return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof value._seconds === 'number') {
    return new Date(value._seconds * 1000).toISOString();
  }
  if (typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000).toISOString();
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Define static pages
  const staticRoutes = [
    '',
    '/salons',
    '/contact',
    '/about-glowy',
    '/faq',
    '/terms',
    '/privacy',
    '/recommendations',
    '/login',
    '/register'
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date().toISOString(),
    changeFrequency: 'monthly' as 'monthly',
    priority: route === '' ? 1 : 0.8,
  }));

  // Hybrid SDK logic
  let salons: any[] = [];
  try {
    if (adminDb) {
      const querySnapshot = await adminDb.collection('salons').where('status', '==', 'approved').get();
      salons = querySnapshot.docs.map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }));
    } else {
      throw new Error("Admin SDK not available");
    }
  } catch (error) {
    console.warn("Sitemap: Admin SDK failed, trying Client SDK fallback:", error);
    try {
      const { firestore, isFirebaseConfigured } = await import('@/lib/firebase');
      if (!isFirebaseConfigured || !firestore || typeof (firestore as any).type !== 'string') {
        throw new Error("Client Firestore not initialized");
      }
      const { collection, query, where, getDocs } = await import('firebase/firestore');
      
      const q = query(collection(firestore, 'salons'), where('status', '==', 'approved'));
      const snapshot = await getDocs(q);
      salons = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (fallbackError) {
      console.error("Sitemap: Both Admin and Client SDKs failed:", fallbackError);
      return staticRoutes;
    }
  }

  const salonUrls = salons.map((salonData: any) => {
    const salonName = salonData.name || '';
    const slug = `${salonName.replace(/\s+/g, '_')}_${salonData.id}`;
    
    return {
      url: `${baseUrl}/salons/${slug}`,
      lastModified: toSafeISOString(salonData.lastUpdatedAt || salonData.createdAt),
      changeFrequency: 'weekly' as 'weekly',
      priority: 0.9,
    };
  });

  return [...staticRoutes, ...salonUrls];
}

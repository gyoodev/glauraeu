
import { MetadataRoute } from 'next';
import { adminDb } from '@/lib/firebaseAdmin'; // Use adminDb for server-side fetching
import { mapSalon } from '@/utils/mappers';
import type { Salon } from '@/types';

const baseUrl = 'https://glowy.bg'; 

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
      salons = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } else {
      throw new Error("Admin SDK not available");
    }
  } catch (error) {
    console.warn("Sitemap: Admin SDK failed, trying Client SDK fallback:", error);
    try {
      const { firestore } = await import('@/lib/firebase');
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
      lastModified: new Date(salonData.lastUpdatedAt || salonData.createdAt || new Date()).toISOString(),
      changeFrequency: 'weekly' as 'weekly',
      priority: 0.9,
    };
  });

  return [...staticRoutes, ...salonUrls];
}

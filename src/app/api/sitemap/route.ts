import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { mapSalon } from '@/lib/mappers';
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

const generateSitemap = async (): Promise<string> => {
  let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  sitemap += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  const staticRoutes = [
    '', '/salons', '/contact', '/about-glowy', '/faq', 
    '/terms', '/privacy', '/recommendations', '/login', '/register'
  ];

  staticRoutes.forEach(route => {
    sitemap += `
      <url>
        <loc>${baseUrl}${route}</loc>
        <lastmod>${new Date().toISOString()}</lastmod>
        <changefreq>monthly</changefreq>
        <priority>${route === '' ? '1.0' : '0.8'}</priority>
      </url>
    `;
  });

  let salons: any[] = [];
  try {
    if (adminDb) {
      const querySnapshot = await adminDb.collection('salons').where('status', '==', 'approved').get();
      salons = querySnapshot.docs.map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }));
    } else {
      throw new Error("Admin SDK not available");
    }
  } catch (error) {
    console.warn("API Sitemap: Admin SDK failed, trying Client SDK fallback:", error);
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
      console.error("API Sitemap: Both Admin and Client SDKs failed:", fallbackError);
    }
  }

  salons.forEach((salon: any) => {
    const slug = `${(salon.name || '').replace(/\s+/g, '_')}_${salon.id}`;
    sitemap += `
      <url>
        <loc>${baseUrl}/salons/${slug}</loc>
        <lastmod>${toSafeISOString(salon.lastUpdatedAt || salon.createdAt)}</lastmod>
        <changefreq>weekly</changefreq>
        <priority>0.9</priority>
      </url>
    `;
  });

  sitemap += `</urlset>`;
  return sitemap;
};

export async function GET(req: NextRequest) {
    try {
        const sitemapXml = await generateSitemap();
        return new NextResponse(sitemapXml, {
            status: 200,
            headers: {
                'Content-Type': 'text/xml',
            },
        });
    } catch (e) {
        console.error("Sitemap generation failed:", e);
        return NextResponse.json({ error: "Failed to generate sitemap" }, { status: 500 });
    }
}
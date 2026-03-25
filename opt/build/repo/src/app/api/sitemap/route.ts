
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { mapSalon } from '@/lib/mappers';

const baseUrl = 'https://glowy.bg';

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

  if (adminDb) {
    try {
      const salonsSnapshot = await adminDb.collection('salons').where('status', '==', 'approved').get();
      salonsSnapshot.forEach(doc => {
        const salon = mapSalon(doc.data(), doc.id);
        const slug = `${salon.name.replace(/\s+/g, '_')}_${salon.id}`;
        sitemap += `
          <url>
            <loc>${baseUrl}/salons/${slug}</loc>
            <lastmod>${new Date(salon.lastUpdatedAt || salon.createdAt || Date.now()).toISOString()}</lastmod>
            <changefreq>weekly</changefreq>
            <priority>0.9</priority>
          </url>
        `;
      });
    } catch (error) {
      console.error("Error fetching dynamic routes for sitemap:", error);
    }
  } else {
    console.warn("Sitemap API: Firebase Admin SDK not initialized. Returning only static routes.");
  }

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

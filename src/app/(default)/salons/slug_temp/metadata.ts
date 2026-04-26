
import type { Metadata } from 'next';
import { adminDb } from '@/lib/firebaseAdmin';
import { mapSalon } from '@/lib/mappers';

// This function runs on the server to generate metadata
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  
  // Default metadata
  const defaultTitle = `Салон | Glaura`;
  const defaultDescription = `Намерете най-добрите услуги и резервирайте час.`;

  // Guard clause: If adminDb is not initialized or slug is missing, return defaults.
  // This prevents build errors if env vars are not set in the build environment.
  if (!adminDb || !slug) {
    console.warn(`sitemap.ts: Firebase Admin SDK not initialized or slug missing for metadata generation. Slug: ${slug}`);
    return { title: defaultTitle, description: defaultDescription };
  }
  
  try {
    // Extract ID from the slug (e.g., "Ime_na_Salon_aAbBcC123" -> "aAbBcC123")
    const salonId = slug.split('_').pop();
    if (!salonId) {
      return { title: defaultTitle, description: defaultDescription };
    }
    
    const salonDocRef = adminDb.collection('salons').doc(salonId);
    const salonDoc = await salonDocRef.get();

    if (salonDoc.exists) {
      const salon = mapSalon(salonDoc.data(), salonDoc.id);
      
      const description = salon.description 
        ? (salon.description.length > 155 ? salon.description.substring(0, 155) + '...' : salon.description)
        : defaultDescription;
      
      return {
        title: `${salon.name} - ${salon.city} | Glaura`,
        description: description,
        keywords: [salon.name, salon.city, 'салон за красота', 'резервация', ...(salon.services?.map(s => s.name) || [])],
        openGraph: {
          title: `${salon.name} | Glaura`,
          description: description,
          images: [
            {
              url: salon.heroImage || 'https://placehold.co/1200x630.png',
              width: 1200,
              height: 630,
              alt: `Снимка на ${salon.name}`,
            },
          ],
          type: 'website',
        },
      };
    }
  } catch (error) {
     console.error("Error fetching metadata for salon:", error);
  }
  
  return { title: defaultTitle, description: defaultDescription };
}

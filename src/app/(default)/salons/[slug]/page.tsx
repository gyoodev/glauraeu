
'use client';

import { getFirestore, doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { mapSalon } from '@/utils/mappers';
import SalonProfilePageClient from './SalonProfilePageClient';
import type { Salon } from '@/types';
import { Skeleton } from '@/components/ui/skeleton';
import { MapPin, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

// This is now a fully Client Component that fetches its own data

async function getSalonData(slug: string, db: any): Promise<Salon | null> {
  const salonId = slug.split('_').pop();
  if (!salonId) return null;

  try {
    const salonDocRef = doc(db, 'salons', salonId);
    const salonDocSnap = await getDoc(salonDocRef);
    if (salonDocSnap.exists()) {
      return mapSalon(salonDocSnap.data(), salonDocSnap.id);
    }
    // Fallback: If not found by ID, try searching by name (less reliable)
    const q = query(collection(db, 'salons'), where("name", "==", slug.replace(/_/g, ' ')));
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        return mapSalon(docSnap.data(), docSnap.id);
    }
  } catch (error) {
      console.error(`Error fetching salon data for slug "${slug}" on client:`, error);
  }
  
  return null;
}

export default function SalonProfilePage() {
  const [salon, setSalon] = useState<Salon | null>(null);
  const [loading, setLoading] = useState(true);
  const params = useParams();
  const slug = params?.slug as string;
  const firestore = getFirestore();

  useEffect(() => {
    if (slug) {
      const fetchData = async () => {
        setLoading(true);
        const salonData = await getSalonData(slug, firestore);
        setSalon(salonData);
        setLoading(false);
      };
      fetchData();
    }
  }, [slug, firestore]);

  if (loading) {
    return (
       <div className="container mx-auto py-10 px-6">
        <Skeleton className="h-64 md:h-96 w-full rounded-lg mb-8" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6"><Skeleton className="h-10 w-3/4" /><Skeleton className="h-6 w-1/2" /><Skeleton className="h-20 w-full" /><Skeleton className="h-40 w-full" /></div>
          <div className="space-y-6"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>
        </div>
      </div>
    );
  }

  if (!salon) {
    return (
        <div className="container mx-auto py-10 px-6 text-center flex flex-col items-center justify-center min-h-[calc(100vh-200px)]">
            <MapPin className="w-16 h-16 text-destructive mb-4" />
            <h1 className="text-3xl font-bold text-foreground mb-2">Салонът не е намерен</h1>
            <p className="text-lg text-muted-foreground mb-6">Изглежда, че страницата, която търсите, не съществува или е била преместена.</p>
            <Button asChild size="lg"><Link href="/">Обратно към всички салони</Link></Button>
        </div>
    );
  }

  // Pass the server-fetched data to the Client Component
  return <SalonProfilePageClient initialSalon={salon} />;
}

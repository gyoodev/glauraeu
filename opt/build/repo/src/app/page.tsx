
'use client';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import type { Salon, BusinessStatus } from '@/types';
import { firestore } from '@/lib/firebase';
import { mapSalon } from '@/utils/mappers';
import { HeroSlider } from '@/components/layout/HeroSlider';
import { slidesData } from '@/lib/hero-slides-data';
import { bulgarianRegionsAndCities, mockServices as allMockServices } from '@/lib/mock-data';
import type { CategorizedService } from '@/components/salon/filter-sidebar';
import { SiteAlertsDisplay } from '@/components/layout/SiteAlertsDisplay';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import { useState, useEffect } from 'react';
import { SalonDirectorySkeleton } from '@/components/salon/SalonDirectorySkeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Megaphone } from 'lucide-react';


function getCategorizedServices(): CategorizedService[] {
    const categoriesMap: Record<string, { id: string; name: string }[]> = {};
    allMockServices.forEach(service => {
      if (service.category) {
        if (!categoriesMap[service.category]) {
          categoriesMap[service.category] = [];
        }
        categoriesMap[service.category].push({ id: service.id, name: service.name });
      }
    });
    return Object.keys(categoriesMap).map(categoryName => ({
      category: categoryName,
      services: categoriesMap[categoryName],
    })).sort((a, b) => a.category.localeCompare(b.category, 'bg'));
}


export default function HomePage() {
  const [salonsData, setSalonsData] = useState<{
    allSalons: Salon[];
    promotedSalons: Salon[];
    regularSalons: Salon[];
  }>({ allSalons: [], promotedSalons: [], regularSalons: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getInitialSalons = async () => {
      setLoading(true);
      try {
        const salonsCollectionRef = collection(firestore, 'salons');
        const q = query(
          salonsCollectionRef,
          where('status', '==', 'approved' as BusinessStatus),
          orderBy('createdAt', 'desc')
        );
        const salonsSnapshot = await getDocs(q);
        const allSalons = salonsSnapshot.docs.map(doc => mapSalon(doc.data(), doc.id));
        
        setSalonsData({ allSalons, promotedSalons: [], regularSalons: allSalons });
      } catch (error) {
        console.error("Error fetching initial salons on client:", error);
        setSalonsData({ allSalons: [], promotedSalons: [], regularSalons: [] });
      } finally {
        setLoading(false);
      }
    };
    
    getInitialSalons();
  }, []);
  
  const categorizedServices = getCategorizedServices();

  return (
    <div className="container mx-auto py-10 px-6">
      <SiteAlertsDisplay />
      <header className="mb-10">
        <HeroSlider slides={slidesData} />
      </header>
      {loading ? (
        <SalonDirectorySkeleton />
      ) : (
        <SalonDirectory
          initialSalons={salonsData.allSalons}
          initialPromotedSalons={salonsData.promotedSalons}
          initialRegularSalons={salonsData.regularSalons}
          categorizedServices={categorizedServices}
          regionsAndCities={bulgarianRegionsAndCities}
        />
      )}
    </div>
  );
}

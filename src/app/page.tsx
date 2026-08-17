'use client';
import { useState, useEffect, useMemo } from 'react';
import type { Salon } from '@/types';
import { fetchApprovedSalons, getCachedSalonsSync } from '@/lib/salonsCache';
import { HeroSlider } from '@/components/layout/HeroSlider';
import { slidesData } from '@/lib/hero-slides-data';
import { bulgarianRegionsAndCities, mockServices as allMockServices } from '@/lib/mock-data';
import type { CategorizedService } from '@/components/salon/filter-sidebar';
import { SiteAlertsDisplay } from '@/components/layout/SiteAlertsDisplay';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import { SalonDirectorySkeleton } from '@/components/salon/SalonDirectorySkeleton';

export default function HomePage() {
  const initialSync = getCachedSalonsSync();
  const [salons, setSalons] = useState<Salon[]>(initialSync || []);
  const [loading, setLoading] = useState(!initialSync);

  useEffect(() => {
    let isMounted = true;
    fetchApprovedSalons().then((data) => {
      if (isMounted) {
        setSalons(data);
        setLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const categorizedServices = useMemo<CategorizedService[]>(() => {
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
  }, []);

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
          initialSalons={salons}
          initialPromotedSalons={[]}
          initialRegularSalons={salons}
          categorizedServices={categorizedServices}
          regionsAndCities={bulgarianRegionsAndCities}
        />
      )}
    </div>
  );
}


'use client';
import React, { useState, useEffect, useMemo } from 'react';
import type { Salon } from '@/types';
import { fetchApprovedSalons, getCachedSalonsSync } from '@/lib/salonsCache';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import { bulgarianRegionsAndCities, mockServices as allMockServices } from '@/lib/mock-data';
import type { CategorizedService } from '@/components/salon/filter-sidebar';
import { SalonDirectorySkeleton } from '@/components/salon/SalonDirectorySkeleton';

export default function SalonsPage() {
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
    
    // 1. Add standard services from mock data
    allMockServices.forEach(service => {
      if (service.category) {
        if (!categoriesMap[service.category]) {
          categoriesMap[service.category] = [];
        }
        categoriesMap[service.category].push({ id: service.id, name: service.name });
      }
    });

    // 2. Add services from actual salons to ensure custom services/categories are filtered
    salons.forEach(salon => {
      salon.services?.forEach(service => {
        if (service.category) {
          if (!categoriesMap[service.category]) {
            categoriesMap[service.category] = [];
          }
          const alreadyExists = categoriesMap[service.category].some(s => s.name === service.name);
          if (!alreadyExists) {
            categoriesMap[service.category].push({ id: service.id, name: service.name });
          }
        }
      });
    });

    return Object.keys(categoriesMap).map(categoryName => ({
      category: categoryName,
      services: categoriesMap[categoryName],
    })).sort((a, b) => a.category.localeCompare(b.category, 'bg'));
  }, [salons]);

  return (
     <div className="container mx-auto py-10 px-6">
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


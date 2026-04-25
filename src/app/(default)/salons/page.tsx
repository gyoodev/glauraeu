
'use client';
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import type { Salon, BusinessStatus } from '@/types';
import { firestore } from '@/lib/firebase';
import { mapSalon } from '@/utils/mappers';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import { bulgarianRegionsAndCities, mockServices as allMockServices } from '@/lib/mock-data';
import type { CategorizedService } from '@/components/salon/filter-sidebar';
import React, { useState, useEffect } from 'react';
import { SalonDirectorySkeleton } from '@/components/salon/SalonDirectorySkeleton';

// This is now a client component that fetches its own data.
export default function SalonsPage() {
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


  const getCategorizedServices = (salons: Salon[]): CategorizedService[] => {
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
            // Check if this specific service name is already in the category to avoid duplicates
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
  }

  const categorizedServices = getCategorizedServices(salonsData.allSalons);

  return (
     <div className="container mx-auto py-10 px-6">
        {loading ? (
            <SalonDirectorySkeleton />
        ) : (
            <SalonDirectory
                initialSalons={salonsData.allSalons}
                initialPromotedSalons={[]}
                initialRegularSalons={salonsData.regularSalons}
                categorizedServices={categorizedServices}
                regionsAndCities={bulgarianRegionsAndCities}
            />
        )}
     </div>
  );
}

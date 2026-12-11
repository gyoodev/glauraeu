'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { Salon } from '@/types';
import { fetchApprovedSalons, getCachedSalonsSync } from '@/lib/salonsCache';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import { bulgarianRegionsAndCities, mockServices as allMockServices } from '@/lib/mock-data';
import type { CategorizedService } from '@/components/salon/filter-sidebar';
import { SalonDirectorySkeleton } from '@/components/salon/SalonDirectorySkeleton';
import { Store } from 'lucide-react';
import { AnimeGlowBackdrop } from '@/components/ui/AnimeGlowBackdrop';
import { AnimeCategoryBar } from '@/components/salon/AnimeCategoryBar';
import { resolveServiceCategory } from '@/lib/service-categories';

export default function SalonsPage() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState('all');

  // Read the category from the URL after hydration so the page can still be
  // statically prerendered (using useSearchParams would force the whole page
  // into client-side rendering and remove its server-rendered content).
  useEffect(() => {
    const syncFromUrl = () => {
      const category = new URLSearchParams(window.location.search).get('category');
      setActiveCategory(category || 'all');
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const serviceCategory = resolveServiceCategory(activeCategory);
  const isPromo = activeCategory === 'promo';

  const handleSelectCategory = (category: string) => {
    setActiveCategory(category);
    router.push(
      category === 'all' ? '/salons' : `/salons?category=${encodeURIComponent(category)}`,
      { scroll: false }
    );
  };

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
    <div className="min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <AnimeGlowBackdrop />

      <div className="container mx-auto max-w-7xl space-y-8 relative">
        {/* Page Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold shadow-sm">
            <Store className="h-3.5 w-3.5" />
            <span>Каталог на салоните в България</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground">
            Открийте своя <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">перфектен салон</span>
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl">
            Сравнявайте цени, четете реални отзиви и запазвайте часове онлайн за секунди.
          </p>
        </div>

        <AnimeCategoryBar
          selectedCategory={activeCategory}
          onSelectCategory={handleSelectCategory}
        />

        {loading ? (
          <SalonDirectorySkeleton />
        ) : (
          <SalonDirectory
            initialSalons={salons}
            initialPromotedSalons={[]}
            initialRegularSalons={salons}
            categorizedServices={categorizedServices}
            regionsAndCities={bulgarianRegionsAndCities}
            initialCategory={serviceCategory}
            initialPromo={isPromo}
          />
        )}
      </div>
    </div>
  );
}

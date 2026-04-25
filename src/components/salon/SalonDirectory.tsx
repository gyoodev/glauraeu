
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Salon } from '@/types';
import { SalonCard } from '@/components/salon/salon-card';
import { FilterSidebar, type CategorizedService } from '@/components/salon/filter-sidebar';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Search, ListOrdered, ShoppingBag, Home, TrendingUp } from 'lucide-react';
import { PromotedSalons } from '@/components/salon/PromotedSalons';

const DEFAULT_MIN_RATING = 0;
const DEFAULT_MAX_PRICE = 500;
const DEFAULT_MIN_PRICE = 0;
const ALL_REGIONS_VALUE = "--all-regions--";
const ALL_CITIES_VALUE = "--all-cities--";
const ALL_CATEGORIES_VALUE = "--all-categories--";
const ALL_SERVICES_IN_CATEGORY_VALUE = "--all-services-in-category--";

interface SalonDirectoryProps {
    initialSalons: Salon[];
    initialPromotedSalons: Salon[]; // Keep for future use, but logic will be simplified
    initialRegularSalons: Salon[];
    categorizedServices: CategorizedService[];
    regionsAndCities: { region: string; cities: string[] }[];
}

export function SalonDirectory({
    initialSalons,
    initialPromotedSalons, // Keep prop
    initialRegularSalons,
    categorizedServices,
    regionsAndCities
}: SalonDirectoryProps) {
  const [filteredSalons, setFilteredSalons] = useState<Salon[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [mostViewedSalon, setMostViewedSalon] = useState<Salon | null>(null);
  const [mostViewedTitle, setMostViewedTitle] = useState('Най-разглеждан салон за месеца');

  const [filters, setFilters] = useState({
    region: ALL_REGIONS_VALUE,
    location: ALL_CITIES_VALUE,
    category: ALL_CATEGORIES_VALUE,
    serviceId: ALL_SERVICES_IN_CATEGORY_VALUE,
    minRating: DEFAULT_MIN_RATING,
    maxPrice: DEFAULT_MIN_PRICE,
  });
  const [sortOrder, setSortOrder] = useState<string>('createdAt_desc'); // Default to newest

  const hasActiveFilters = useMemo(() => {
    return searchTerm.trim() !== '' ||
           filters.region !== ALL_REGIONS_VALUE ||
           filters.location !== ALL_CITIES_VALUE ||
           filters.category !== ALL_CATEGORIES_VALUE ||
           filters.serviceId !== ALL_SERVICES_IN_CATEGORY_VALUE ||
           filters.minRating > DEFAULT_MIN_RATING ||
           filters.maxPrice > DEFAULT_MIN_PRICE;
  }, [searchTerm, filters]);
  
  const findMostViewedSalon = useCallback((salons: Salon[], monthKey: string) => {
    if (!salons || salons.length === 0) {
      return null;
    }
    let mostViewed: Salon | null = null;
    let maxViews = -1;

    salons.forEach(salon => {
      const viewsThisMonth = salon.monthlyViews?.[monthKey] || 0;
      if (viewsThisMonth > maxViews) {
        maxViews = viewsThisMonth;
        mostViewed = salon;
      }
    });
    
    // Only return a salon if it has at least one view this month
    return maxViews > 0 ? mostViewed : null;
  }, []);

  const applyFiltersAndSort = useCallback(() => {
    let tempSalons = [...initialSalons];

    // Apply text search
    if (searchTerm.trim()) {
      const lowercasedTerm = searchTerm.toLowerCase();
      tempSalons = tempSalons.filter(salon =>
        salon.name.toLowerCase().includes(lowercasedTerm) ||
        (salon.description && salon.description.toLowerCase().includes(lowercasedTerm))
      );
    }
    
    // Apply structured filters
    if (filters.region !== ALL_REGIONS_VALUE) {
      tempSalons = tempSalons.filter(salon => salon.region === filters.region);
    }
    if (filters.location !== ALL_CITIES_VALUE) {
      tempSalons = tempSalons.filter(salon => salon.city === filters.location);
    }
    if (filters.category && filters.category !== ALL_CATEGORIES_VALUE) {
      if (filters.serviceId && filters.serviceId !== ALL_SERVICES_IN_CATEGORY_VALUE) {
        tempSalons = tempSalons.filter(salon =>
          salon.services?.some(service => service.id === filters.serviceId)
        );
      } else {
        tempSalons = tempSalons.filter(salon =>
          salon.services?.some(service => service.category === filters.category)
        );
      }
    }
    if (filters.minRating > DEFAULT_MIN_RATING) {
      tempSalons = tempSalons.filter(salon => (salon.rating || 0) >= filters.minRating);
    }
    if (filters.maxPrice > DEFAULT_MIN_PRICE) {
      tempSalons = tempSalons.filter(salon =>
        salon.services?.some(service => service.price <= filters.maxPrice)
      );
    }

    // Apply sorting
    tempSalons.sort((a, b) => {
      // 1. Top Promotions
      const aIsPromoted = a.promotion?.isActive && a.promotion.expiresAt && new Date(a.promotion.expiresAt) > new Date() ? 1 : 0;
      const bIsPromoted = b.promotion?.isActive && b.promotion.expiresAt && new Date(b.promotion.expiresAt) > new Date() ? 1 : 0;
      if (aIsPromoted !== bIsPromoted) {
        return bIsPromoted - aIsPromoted;
      }

      // 2. Business+ Salons
      const aIsPlus = a.isBusinessPlus ? 1 : 0;
      const bIsPlus = b.isBusinessPlus ? 1 : 0;
      if (aIsPlus !== bIsPlus) {
        return bIsPlus - aIsPlus;
      }

      // 3. User Selected Sort
      switch (sortOrder) {
        case 'rating_desc':
          return (b.rating ?? 0) - (a.rating ?? 0);
        case 'rating_asc':
          return (a.rating ?? 0) - (b.rating ?? 0);
        case 'name_asc':
          return a.name.localeCompare(b.name, 'bg');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'bg');
        case 'createdAt_desc':
        default: {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        }
      }
    });
    
    setFilteredSalons(tempSalons);
  }, [initialSalons, searchTerm, filters, sortOrder]);


  useEffect(() => {
    const today = new Date();
    const dayOfMonth = today.getDate();
    let targetSalon: Salon | null = null;

    // If it's the first 5 days of the month, show last month's winner
    if (dayOfMonth <= 5) {
      const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastMonthKey = lastMonth.toISOString().slice(0, 7);
      targetSalon = findMostViewedSalon(initialSalons, lastMonthKey);
      if (targetSalon) {
        setMostViewedTitle("Най-разглеждан салон за миналия месец");
      }
    }
    
    // If we didn't find a winner for last month (or it's later in the month), try the current month
    if (!targetSalon) {
      const currentMonthKey = today.toISOString().slice(0, 7);
      targetSalon = findMostViewedSalon(initialSalons, currentMonthKey);
      setMostViewedTitle("Най-разглеждан салон за месеца");
    }

    setMostViewedSalon(targetSalon);

  }, [initialSalons, findMostViewedSalon]);

  useEffect(() => {
    // This effect handles filtering and sorting when dependencies change
    applyFiltersAndSort();
  }, [searchTerm, filters, sortOrder, applyFiltersAndSort]);

  const handleFilterChange = (newFilters: Record<string, any>) => {
    setFilters(prevFilters => ({ ...prevFilters, ...newFilters }));
  };
  
  return (
    <div className="flex flex-col md:flex-row gap-8">
      <aside className="w-full md:w-1/4 lg:w-1/5">
        <FilterSidebar 
          onFilterChange={handleFilterChange} 
          regionsAndCities={regionsAndCities} 
          categorizedServices={categorizedServices}
        />
      </aside>
      <main className="w-full md:w-3/4 lg:w-4/5">
        <div className="mb-8 flex flex-col sm:flex-row gap-4 items-center">
          <div className="relative flex-grow w-full sm:w-auto">
            <Input
              type="text"
              placeholder="Търсене на салон по име или описание..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 text-base py-6 rounded-lg shadow-sm border-border/80 focus:border-primary focus:ring-primary"
            />
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          </div>
          <div className="w-full sm:w-auto sm:min-w-[200px]">
            <Label htmlFor="sortOrder" className="sr-only">Подреди по</Label>
            <Select value={sortOrder} onValueChange={setSortOrder}>
              <SelectTrigger id="sortOrder" className="text-base py-3 rounded-lg shadow-sm border-border/80 focus:border-primary focus:ring-primary h-auto">
                 <ListOrdered className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Подреди по..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt_desc">Най-нови</SelectItem>
                <SelectItem value="rating_desc">Рейтинг (най-висок)</SelectItem>
                <SelectItem value="rating_asc">Рейтинг (най-нисък)</SelectItem>
                <SelectItem value="name_asc">Име (А-Я)</SelectItem>
                <SelectItem value="name_desc">Име (Я-А)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {hasActiveFilters ? (
            <div>
                 <h2 className="text-2xl font-bold flex items-center mb-4">
                    <Search className="mr-3 h-6 w-6 text-primary" />
                    Резултати от търсенето ({filteredSalons.length})
                  </h2>
                {filteredSalons.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {filteredSalons.map((salon) => (
                          <SalonCard key={salon.id} salon={salon} />
                      ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                      <Search className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
                      <h3 className="text-xl font-semibold text-foreground">Няма намерени салони.</h3>
                      <p className="text-muted-foreground mt-2">
                          Моля, променете критериите си за търсене.
                      </p>
                  </div>
                )}
            </div>
        ) : (
           <div className="space-y-12">
              {mostViewedSalon && (
                <div>
                   <h2 className="text-2xl font-bold flex items-center mb-4">
                      <TrendingUp className="mr-3 h-6 w-6 text-primary" />
                      {mostViewedTitle}
                  </h2>
                  <div className="grid grid-cols-1">
                      <SalonCard salon={mostViewedSalon} />
                  </div>
                </div>
              )}
              {filteredSalons.length > 0 ? (
                <div>
                  <h2 className="text-2xl font-bold flex items-center mb-4">
                    <Home className="mr-3 h-6 w-6 text-primary" />
                    Всички салони
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredSalons.map((salon) => (
                      <SalonCard key={salon.id} salon={salon} />
                    ))}
                  </div>
                </div>
              ) : (
                 <div className="text-center py-12">
                  <ShoppingBag className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
                  <h3 className="text-xl font-semibold text-foreground">Добре дошли в Glaura!</h3>
                  <p className="text-muted-foreground mt-2">
                      Използвайте търсачката или филтрите, за да намерите перфектния салон за Вас. Все още няма одобрени салони.
                  </p>
              </div>
              )}
          </div>
        )}
      </main>
    </div>
  );
}

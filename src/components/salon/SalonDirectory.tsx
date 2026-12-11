'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Salon } from '@/types';
import { SalonCard } from '@/components/salon/salon-card';
import { FilterSidebar, type CategorizedService } from '@/components/salon/filter-sidebar';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Search, ListOrdered, ShoppingBag, Home, TrendingUp, Sparkles, X, Flame } from 'lucide-react';
import { PromotedSalons } from '@/components/salon/PromotedSalons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimeStaggerGrid } from '@/components/ui/AnimeInteractive';
import { serviceMatchesCategory } from '@/lib/service-categories';

const DEFAULT_MIN_RATING = 0;
const DEFAULT_MAX_PRICE = 500;
const DEFAULT_MIN_PRICE = 0;
const ALL_REGIONS_VALUE = "--all-regions--";
const ALL_CITIES_VALUE = "--all-cities--";
const ALL_CATEGORIES_VALUE = "--all-categories--";
const ALL_SERVICES_IN_CATEGORY_VALUE = "--all-services-in-category--";

interface SalonDirectoryProps {
    initialSalons: Salon[];
    initialPromotedSalons: Salon[];
    initialRegularSalons: Salon[];
    categorizedServices: CategorizedService[];
    regionsAndCities: { region: string; cities: string[] }[];
    /** Service category selected from the animated category bar / URL. */
    initialCategory?: string;
    /** When true, only salons with a currently active promotion are shown. */
    initialPromo?: boolean;
}

export function SalonDirectory({
    initialSalons,
    initialPromotedSalons,
    initialRegularSalons,
    categorizedServices,
    regionsAndCities,
    initialCategory,
    initialPromo = false
}: SalonDirectoryProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const [filters, setFilters] = useState({
    region: ALL_REGIONS_VALUE,
    location: ALL_CITIES_VALUE,
    category: initialCategory ?? ALL_CATEGORIES_VALUE,
    serviceId: ALL_SERVICES_IN_CATEGORY_VALUE,
    minRating: DEFAULT_MIN_RATING,
    maxPrice: DEFAULT_MIN_PRICE,
  });
  const [showPromoOnly, setShowPromoOnly] = useState(initialPromo);
  const [sortOrder, setSortOrder] = useState<string>('createdAt_desc');

  // Keep the directory in sync when the user picks another category pill
  // (the URL query changes without remounting this component).
  useEffect(() => {
    setFilters(prev => ({
      ...prev,
      category: initialCategory ?? ALL_CATEGORIES_VALUE,
      serviceId: ALL_SERVICES_IN_CATEGORY_VALUE,
    }));
    setShowPromoOnly(initialPromo);
  }, [initialCategory, initialPromo]);

  const hasActiveFilters = useMemo(() => {
    return searchTerm.trim() !== '' ||
           showPromoOnly ||
           filters.region !== ALL_REGIONS_VALUE ||
           filters.location !== ALL_CITIES_VALUE ||
           filters.category !== ALL_CATEGORIES_VALUE ||
           filters.serviceId !== ALL_SERVICES_IN_CATEGORY_VALUE ||
           filters.minRating > DEFAULT_MIN_RATING ||
           filters.maxPrice > DEFAULT_MIN_PRICE;
  }, [searchTerm, filters, showPromoOnly]);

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
    
    return maxViews > 0 ? mostViewed : null;
  }, []);

  const { mostViewedSalon, mostViewedTitle } = useMemo(() => {
    const today = new Date();
    const dayOfMonth = today.getDate();
    let targetSalon: Salon | null = null;
    let title = 'Най-разглеждан салон на месеца';

    if (dayOfMonth <= 5) {
      const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastMonthKey = lastMonth.toISOString().slice(0, 7);
      targetSalon = findMostViewedSalon(initialSalons, lastMonthKey);
      if (targetSalon) {
        title = 'Най-разглеждан салон за миналия месец';
      }
    }
    
    if (!targetSalon) {
      const currentMonthKey = today.toISOString().slice(0, 7);
      targetSalon = findMostViewedSalon(initialSalons, currentMonthKey);
    }

    return { mostViewedSalon: targetSalon, mostViewedTitle: title };
  }, [initialSalons, findMostViewedSalon]);

  const filteredSalons = useMemo(() => {
    let tempSalons = [...initialSalons];

    // Apply text search
    if (searchTerm.trim()) {
      const lowercasedTerm = searchTerm.toLowerCase();
      tempSalons = tempSalons.filter(salon =>
        salon.name.toLowerCase().includes(lowercasedTerm) ||
        (salon.description && salon.description.toLowerCase().includes(lowercasedTerm)) ||
        (salon.city && salon.city.toLowerCase().includes(lowercasedTerm))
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
          salon.services?.some(service => serviceMatchesCategory(service, filters.category))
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
    if (showPromoOnly) {
      const now = Date.now();
      tempSalons = tempSalons.filter(salon => {
        const promotion = salon.promotion;
        if (!promotion?.isActive || !promotion.expiresAt) return false;
        const expiresAt = new Date(promotion.expiresAt).getTime();
        return Number.isFinite(expiresAt) && expiresAt > now;
      });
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
    
    return tempSalons;
  }, [initialSalons, searchTerm, filters, sortOrder, showPromoOnly]);

  const handleFilterChange = (newFilters: Record<string, any>) => {
    setFilters(prevFilters => ({
      ...prevFilters,
      ...newFilters,
      // The sidebar reports cleared filters as `undefined`; normalize them back
      // to the sentinel values so `hasActiveFilters` stays accurate.
      region: newFilters.region ?? ALL_REGIONS_VALUE,
      location: newFilters.location ?? ALL_CITIES_VALUE,
      category: newFilters.category ?? ALL_CATEGORIES_VALUE,
      serviceId: newFilters.serviceId ?? ALL_SERVICES_IN_CATEGORY_VALUE,
    }));
  };

  const handleClearSearch = () => {
    setSearchTerm('');
  };
  
  return (
    <div className="flex flex-col lg:flex-row gap-8 items-start">
      {/* Sidebar Filters */}
      <aside className="w-full lg:w-80 shrink-0">
        <FilterSidebar 
          onFilterChange={handleFilterChange} 
          regionsAndCities={regionsAndCities} 
          categorizedServices={categorizedServices}
          defaultCategory={initialCategory}
        />
      </aside>

      {/* Main Content */}
      <main className="w-full flex-1 space-y-8">
        {/* Search & Sort Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-grow w-full">
            <Input
              type="text"
              placeholder="Търсете салон по име, град или описание..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-11 pr-10 text-sm sm:text-base py-5 rounded-2xl shadow-md border-border/70 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all bg-card/85 backdrop-blur-xl"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
            {searchTerm && (
              <button 
                onClick={handleClearSearch}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Изчисти търсенето"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-auto sm:min-w-[210px]">
            <Label htmlFor="sortOrder" className="sr-only">Подреди по</Label>
            <Select value={sortOrder} onValueChange={setSortOrder}>
              <SelectTrigger id="sortOrder" className="text-sm py-5 rounded-2xl shadow-md border-border/70 focus:border-primary h-auto bg-card/85 backdrop-blur-xl">
                 <ListOrdered className="h-4 w-4 mr-2 text-primary" />
                <SelectValue placeholder="Подреди по..." />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-border/70 shadow-2xl bg-popover/95 backdrop-blur-xl">
                <SelectItem value="createdAt_desc" className="rounded-lg">Най-нови салони</SelectItem>
                <SelectItem value="rating_desc" className="rounded-lg">Рейтинг (най-висок)</SelectItem>
                <SelectItem value="rating_asc" className="rounded-lg">Рейтинг (най-нисък)</SelectItem>
                <SelectItem value="name_asc" className="rounded-lg">Име (А-Я)</SelectItem>
                <SelectItem value="name_desc" className="rounded-lg">Име (Я-А)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Dynamic Results vs Showcase */}
        {hasActiveFilters ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl sm:text-2xl font-black flex items-center tracking-tight text-foreground">
                  <Search className="mr-2.5 h-6 w-6 text-primary" />
                  Резултати от търсенето
                </h2>
                <Badge variant="outline" className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border-primary/30">
                  {filteredSalons.length} {filteredSalons.length === 1 ? 'салон' : 'салона'}
                </Badge>
              </div>

              {filteredSalons.length > 0 ? (
                <AnimeStaggerGrid
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6"
                  triggerKey={`${searchTerm}-${filters.region}-${filters.location}-${filters.category}-${filters.serviceId}-${showPromoOnly}-${sortOrder}-${filteredSalons.length}`}
                >
                  {filteredSalons.map((salon) => (
                    <div key={salon.id} className="anime-grid-item h-full">
                      <SalonCard salon={salon} />
                    </div>
                  ))}
                </AnimeStaggerGrid>
              ) : (
                <div className="text-center py-20 bg-card/60 backdrop-blur-md rounded-3xl border border-dashed border-border/80 p-8 space-y-4">
                    <div className="mx-auto w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <Search className="h-8 w-8" />
                    </div>
                    <div className="space-y-1 max-w-sm mx-auto">
                      <h3 className="text-lg font-bold text-foreground">Няма намерени салони</h3>
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        Опитайте с друго име, променете ценовия диапазон или изберете друг град от филтрите.
                      </p>
                    </div>
                </div>
              )}
            </div>
        ) : (
           <div className="space-y-10">
              {/* Featured / Most Viewed Spotlight Card */}
              {mostViewedSalon && (
                <div className="relative rounded-3xl p-6 md:p-8 border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-card/85 to-card/85 backdrop-blur-xl shadow-xl space-y-6">
                   <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                     <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500 shadow-inner">
                          <Flame className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-xl font-extrabold tracking-tight text-foreground">
                            {mostViewedTitle}
                          </h2>
                          <p className="text-xs text-muted-foreground">Най-популярното студио с най-голям интерес от клиенти</p>
                        </div>
                     </div>
                     <Badge className="self-start sm:self-center font-bold px-3 py-1 rounded-full bg-amber-500 text-white shadow-sm text-xs">
                       🔥 Топ Избор
                     </Badge>
                   </div>
                   
                   <div className="max-w-md">
                     <SalonCard salon={mostViewedSalon} />
                   </div>
                </div>
              )}

              {/* All Salons Grid */}
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
                    <Sparkles className="h-6 w-6 text-primary" />
                    Всички Салони
                  </h2>
                  <Badge variant="outline" className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border-primary/30">
                    {filteredSalons.length} салона
                  </Badge>
                </div>

                <AnimeStaggerGrid
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6"
                  triggerKey={`${sortOrder}-${showPromoOnly}-${filteredSalons.length}`}
                >
                  {filteredSalons.map((salon) => (
                    <div key={salon.id} className="anime-grid-item h-full">
                      <SalonCard salon={salon} />
                    </div>
                  ))}
                </AnimeStaggerGrid>
              </div>
           </div>
        )}
      </main>
    </div>
  );
}

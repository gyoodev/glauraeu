'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { IconFilter, IconX } from '@tabler/icons-react';
import { Sparkles, MapPin, Tag, Star, Euro, Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface CategorizedService {
  category: string;
  services: { id: string; name: string }[];
}

interface FilterSidebarProps {
  onFilterChange: (filters: Record<string, any>) => void;
  regionsAndCities: { region: string; cities: string[] }[];
  categorizedServices: CategorizedService[];
  /** Category preselected from the category bar / URL query. */
  defaultCategory?: string;
}

const ALL_REGIONS_VALUE = "--all-regions--";
const ALL_CITIES_VALUE = "--all-cities--";
const ALL_CATEGORIES_VALUE = "--all-categories--";
const ALL_SERVICES_IN_CATEGORY_VALUE = "--all-services-in-category--";
const DEFAULT_MIN_PRICE = 0;
const DEFAULT_MAX_PRICE = 500;

export function FilterSidebar({ onFilterChange, regionsAndCities, categorizedServices, defaultCategory }: FilterSidebarProps) {
  const [region, setRegion] = useState(ALL_REGIONS_VALUE);
  const [city, setCity] = useState(ALL_CITIES_VALUE);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(defaultCategory ?? ALL_CATEGORIES_VALUE);
  const [selectedServiceId, setSelectedServiceId] = useState(ALL_SERVICES_IN_CATEGORY_VALUE);
  const [rating, setRating] = useState([0]);
  const [maxPriceValue, setMaxPriceValue] = useState<[number]>([DEFAULT_MIN_PRICE]);

  useEffect(() => {
    if (region !== ALL_REGIONS_VALUE) {
      const regionData = regionsAndCities.find(r => r.region === region);
      setAvailableCities(regionData ? regionData.cities.sort((a,b) => a.localeCompare(b, 'bg')) : []);
      setCity(ALL_CITIES_VALUE);
    } else {
      setAvailableCities([]);
      setCity(ALL_CITIES_VALUE);
    }
  }, [region, regionsAndCities]);

  useEffect(() => {
    setSelectedServiceId(ALL_SERVICES_IN_CATEGORY_VALUE);
  }, [selectedCategory]);

  // Reflect category changes coming from the category bar / URL query.
  useEffect(() => {
    setSelectedCategory(defaultCategory ?? ALL_CATEGORIES_VALUE);
  }, [defaultCategory]);

  const servicesForSelectedCategory = selectedCategory === ALL_CATEGORIES_VALUE
    ? []
    : categorizedServices.find(cs => cs.category === selectedCategory)?.services || [];

  const handleApplyFilters = () => {
    onFilterChange({
      region: region === ALL_REGIONS_VALUE ? undefined : region,
      location: city === ALL_CITIES_VALUE ? undefined : city,
      category: selectedCategory === ALL_CATEGORIES_VALUE ? undefined : selectedCategory,
      serviceId: selectedServiceId === ALL_SERVICES_IN_CATEGORY_VALUE ? undefined : selectedServiceId,
      minRating: rating[0],
      maxPrice: maxPriceValue[0] === DEFAULT_MIN_PRICE ? DEFAULT_MAX_PRICE : maxPriceValue[0],
    });
  };

  const handleClearFilters = () => {
    setRegion(ALL_REGIONS_VALUE);
    setCity(ALL_CITIES_VALUE);
    setSelectedCategory(ALL_CATEGORIES_VALUE);
    setSelectedServiceId(ALL_SERVICES_IN_CATEGORY_VALUE);
    setRating([0]);
    setMaxPriceValue([DEFAULT_MIN_PRICE]);
    onFilterChange({
      region: undefined,
      location: undefined,
      category: undefined,
      serviceId: undefined,
      minRating: 0,
      maxPrice: DEFAULT_MAX_PRICE,
    });
  };

  const priceLabel = maxPriceValue[0] === DEFAULT_MIN_PRICE 
    ? "Всички цени" 
    : `До ${maxPriceValue[0]} лв. (~${(maxPriceValue[0] / 1.95583).toFixed(0)} €)`;

  return (
    <Card className="sticky top-20 rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-border/40 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent px-6 pt-6">
        <CardTitle className="text-base font-extrabold flex items-center tracking-tight text-foreground">
          <div className="p-2 rounded-xl bg-primary/15 text-primary mr-2.5 shadow-inner">
            <IconFilter className="h-4 w-4" />
          </div>
          Филтри
        </CardTitle>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={handleClearFilters} 
          className="text-xs h-8 px-2.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/50"
        >
          <IconX className="mr-1 h-3.5 w-3.5" /> Изчисти
        </Button>
      </CardHeader>

      <CardContent className="p-6 space-y-6">
        {/* Region Filter */}
        <div className="space-y-2">
          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center">
            <MapPin className="mr-1.5 h-3.5 w-3.5 text-primary" /> Област
          </Label>
          <Select value={region} onValueChange={setRegion}>
            <SelectTrigger className="rounded-xl h-10 text-xs sm:text-sm bg-muted/30 border-border/70">
              <SelectValue placeholder="Всички области" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-60">
              <SelectItem value={ALL_REGIONS_VALUE} className="rounded-lg">Всички области</SelectItem>
              {regionsAndCities.map(r => (
                <SelectItem key={r.region} value={r.region} className="rounded-lg">{r.region}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* City Filter */}
        {region !== ALL_REGIONS_VALUE && availableCities.length > 0 && (
          <div className="space-y-2 animate-in fade-in-50 duration-200">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Град / Населено място</Label>
            <Select value={city} onValueChange={setCity}>
              <SelectTrigger className="rounded-xl h-10 text-xs sm:text-sm bg-muted/30 border-border/70">
                <SelectValue placeholder="Всички градове" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-60">
                <SelectItem value={ALL_CITIES_VALUE} className="rounded-lg">Всички градове</SelectItem>
                {availableCities.map(c => (
                  <SelectItem key={c} value={c} className="rounded-lg">{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Category Filter */}
        <div className="space-y-2">
          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center">
            <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" /> Категория услуги
          </Label>
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="rounded-xl h-10 text-xs sm:text-sm bg-muted/30 border-border/70">
              <SelectValue placeholder="Всички категории" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-60">
              <SelectItem value={ALL_CATEGORIES_VALUE} className="rounded-lg">Всички категории</SelectItem>
              {categorizedServices.map(cs => (
                <SelectItem key={cs.category} value={cs.category} className="rounded-lg">{cs.category}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Specific Service within Category */}
        {selectedCategory !== ALL_CATEGORIES_VALUE && servicesForSelectedCategory.length > 0 && (
          <div className="space-y-2 animate-in fade-in-50 duration-200">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center">
              <Tag className="mr-1.5 h-3.5 w-3.5" /> Конкретна услуга
            </Label>
            <Select value={selectedServiceId} onValueChange={setSelectedServiceId}>
              <SelectTrigger className="rounded-xl h-10 text-xs sm:text-sm bg-muted/30 border-border/70">
                <SelectValue placeholder="Всички в категорията" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-border/70 bg-popover/95 backdrop-blur-xl max-h-60">
                <SelectItem value={ALL_SERVICES_IN_CATEGORY_VALUE} className="rounded-lg">Всички в категорията</SelectItem>
                {servicesForSelectedCategory.map(s => (
                  <SelectItem key={s.id} value={s.id} className="rounded-lg">{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Minimum Rating */}
        <div className="space-y-3 pt-1">
          <div className="flex justify-between items-center">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center">
              <Star className="mr-1.5 h-3.5 w-3.5 text-amber-500 fill-amber-500" /> Минимален рейтинг
            </Label>
            <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
              {rating[0] === 0 ? "Всички" : `${rating[0]}★ и нагоре`}
            </Badge>
          </div>
          <Slider
            min={0}
            max={5}
            step={0.5}
            value={rating}
            onValueChange={setRating}
            className="py-1 cursor-pointer"
          />
        </div>

        {/* Max Price Slider */}
        <div className="space-y-3 pt-1">
          <div className="flex justify-between items-center">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center">
              <Euro className="mr-1.5 h-3.5 w-3.5 text-primary" /> Максимална цена
            </Label>
            <Badge variant="outline" className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border-primary/30">
              {priceLabel}
            </Badge>
          </div>
          <Slider
            min={0}
            max={500}
            step={10}
            value={maxPriceValue}
            onValueChange={(val) => setMaxPriceValue([val[0]])}
            className="py-1 cursor-pointer"
          />
        </div>
      </CardContent>

      <CardFooter className="p-6 pt-0">
        <Button 
          onClick={handleApplyFilters} 
          className="w-full rounded-2xl font-bold py-5 shadow-md hover:shadow-lg transition-all"
        >
          <Check className="mr-2 h-4 w-4" /> Приложи филтрите
        </Button>
      </CardFooter>
    </Card>
  );
}

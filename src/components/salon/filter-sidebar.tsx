
'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { IconFilter, IconX } from '@tabler/icons-react';

export interface CategorizedService {
  category: string;
  services: { id: string; name: string }[];
}

interface FilterSidebarProps {
  onFilterChange: (filters: Record<string, any>) => void;
  regionsAndCities: { region: string; cities: string[] }[];
  categorizedServices: CategorizedService[];
}

const ALL_REGIONS_VALUE = "--all-regions--";
const ALL_CITIES_VALUE = "--all-cities--";
const ALL_CATEGORIES_VALUE = "--all-categories--";
const ALL_SERVICES_IN_CATEGORY_VALUE = "--all-services-in-category--";
const DEFAULT_MIN_PRICE = 0;
const DEFAULT_MAX_PRICE = 500;

export function FilterSidebar({ onFilterChange, regionsAndCities, categorizedServices }: FilterSidebarProps) {
  const [region, setRegion] = useState(ALL_REGIONS_VALUE);
  const [city, setCity] = useState(ALL_CITIES_VALUE);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES_VALUE);
  const [selectedServiceId, setSelectedServiceId] = useState(ALL_SERVICES_IN_CATEGORY_VALUE);
  const [rating, setRating] = useState([0]);
  const [maxPriceValue, setMaxPriceValue] = useState<[number]>([DEFAULT_MIN_PRICE]);

  useEffect(() => {
    if (region !== ALL_REGIONS_VALUE) {
      const regionData = regionsAndCities.find(r => r.region === region);
      setAvailableCities(regionData ? regionData.cities.sort((a,b) => a.localeCompare(b, 'bg')) : []);
      setCity(ALL_CITIES_VALUE); // Reset city when region changes
    } else {
      setAvailableCities([]);
      setCity(ALL_CITIES_VALUE);
    }
  }, [region, regionsAndCities]);

  useEffect(() => {
    setSelectedServiceId(ALL_SERVICES_IN_CATEGORY_VALUE);
  }, [selectedCategory]);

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
    ? "Всички" 
    : `До ${maxPriceValue[0]} лв.`;

  return (
    <Card className="sticky top-20 rounded-2xl border-border/70 bg-card/80 backdrop-blur-md shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-border/40 bg-muted/20 px-5 pt-5">
        <CardTitle className="text-base font-bold flex items-center tracking-tight text-foreground">
          <div className="p-1.5 rounded-lg bg-primary/10 text-primary mr-2">
            <IconFilter className="h-4 w-4" />
          </div>
          Филтри
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={handleClearFilters} className="text-xs h-8 px-2.5 rounded-lg text-muted-foreground hover:text-foreground">
          <IconX className="mr-1 h-3.5 w-3.5" /> Изчисти
        </Button>
      </CardHeader>
      <CardContent className="space-y-5 p-5">
        <div className="space-y-1.5">
          <Label htmlFor="region-filter" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Област</Label>
          <Select value={region} onValueChange={setRegion}>
            <SelectTrigger id="region-filter" className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 text-sm">
              <SelectValue placeholder="Всички области" />
            </SelectTrigger>
            <SelectContent className="rounded-xl max-h-56">
              <SelectItem value={ALL_REGIONS_VALUE}>Всички области</SelectItem>
              {regionsAndCities.map(r => (
                <SelectItem key={r.region} value={r.region}>{r.region}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="space-y-1.5">
          <Label htmlFor="location-filter" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Град</Label>
          <Select value={city} onValueChange={setCity} disabled={region === ALL_REGIONS_VALUE}>
            <SelectTrigger id="location-filter" className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 text-sm">
              <SelectValue placeholder={region === ALL_REGIONS_VALUE ? "Първо изберете област" : "Всички градове"} />
            </SelectTrigger>
            <SelectContent className="rounded-xl max-h-56">
              <SelectItem value={ALL_CITIES_VALUE}>Всички градове</SelectItem>
              {availableCities.map(c => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="category-filter" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Категория услуги</Label>
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger id="category-filter" className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 text-sm">
              <SelectValue placeholder="Изберете категория" />
            </SelectTrigger>
            <SelectContent className="rounded-xl max-h-56">
              <SelectItem value={ALL_CATEGORIES_VALUE}>Всички категории</SelectItem>
              {categorizedServices.map(cs => (
                <SelectItem key={cs.category} value={cs.category}>{cs.category}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedCategory !== ALL_CATEGORIES_VALUE && servicesForSelectedCategory.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="service-filter" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Конкретна услуга</Label>
            <Select value={selectedServiceId} onValueChange={setSelectedServiceId}>
              <SelectTrigger id="service-filter" className="rounded-xl border-border/80 bg-background/80 focus:ring-2 focus:ring-primary/20 text-sm">
                <SelectValue placeholder="Изберете услуга" />
              </SelectTrigger>
              <SelectContent className="rounded-xl max-h-56">
                <SelectItem value={ALL_SERVICES_IN_CATEGORY_VALUE}>Всички услуги в категорията</SelectItem>
                {servicesForSelectedCategory.map(service => (
                  <SelectItem key={service.id} value={service.id}>{service.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-2 pt-1 border-t border-border/40">
          <div className="flex justify-between items-center">
            <Label htmlFor="rating" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Рейтинг</Label>
            <span className="text-xs font-bold text-primary">{rating[0] === 0 ? 'Всички' : `${rating[0]}+ Звезди`}</span>
          </div>
          <Slider
            id="rating"
            min={0}
            max={5}
            step={0.5}
            value={rating}
            onValueChange={setRating}
            className="mt-2"
          />
        </div>

        <div className="space-y-2 pt-1 border-t border-border/40">
          <div className="flex justify-between items-center">
            <Label htmlFor="priceSlider" className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
              Цена
            </Label>
            <span className="text-xs font-bold text-primary">{priceLabel}</span>
          </div>
          <Slider
            id="priceSlider"
            min={DEFAULT_MIN_PRICE}
            max={DEFAULT_MAX_PRICE}
            step={10}
            value={maxPriceValue}
            onValueChange={(value) => setMaxPriceValue(value as [number])}
            className="mt-2"
          />
        </div>

        <Button onClick={handleApplyFilters} className="w-full rounded-xl font-bold shadow-md hover:shadow-lg transition-all py-5">
          Приложи филтри
        </Button>
      </CardContent>
    </Card>
  );
}

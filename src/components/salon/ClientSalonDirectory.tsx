
'use client';

import type { Salon } from '@/types';
import { SalonDirectory } from '@/components/salon/SalonDirectory';
import type { CategorizedService } from '@/components/salon/filter-sidebar';

interface ClientSalonDirectoryProps {
    initialSalons: Salon[];
    initialPromotedSalons: Salon[];
    initialRegularSalons: Salon[];
    categorizedServices: CategorizedService[];
    regionsAndCities: { region: string; cities: string[] }[];
}

// This component acts as a client boundary. It receives server-fetched data
// and passes it down to the interactive SalonDirectory component.
export default function ClientSalonDirectory(props: ClientSalonDirectoryProps) {
  return <SalonDirectory {...props} />;
}

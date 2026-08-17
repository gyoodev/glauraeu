'use client';

import type { Service } from '@/types';
import { Tag, Clock, Sparkles } from 'lucide-react'; 
import { formatPrice } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface ServiceListItemProps {
  service: Service;
}

export function ServiceListItem({ service }: ServiceListItemProps) {
  const IconComponent = service.categoryIcon || Tag;

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-5 rounded-2xl bg-muted/25 hover:bg-muted/50 border border-border/50 hover:border-primary/30 transition-all duration-200 gap-3">
      <div className="flex-grow space-y-1">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0">
            <IconComponent className="h-4 w-4" />
          </div>
          <h4 className="text-base sm:text-lg font-bold text-foreground">{service.name}</h4>
        </div>
        {service.description && (
          <p className="text-xs sm:text-sm text-muted-foreground pl-8 leading-relaxed">{service.description}</p>
        )}
      </div>

      <div className="flex items-center gap-3 self-end sm:self-center shrink-0 pl-8 sm:pl-0">
        {service.duration && (
          <Badge variant="outline" className="text-xs font-semibold rounded-full px-2.5 py-1 bg-muted/50 text-muted-foreground border-border/60 flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {service.duration} мин.
          </Badge>
        )}
        <span className="text-base sm:text-lg font-black text-primary">
          {formatPrice(service.price)}
        </span>
      </div>
    </div>
  );
}

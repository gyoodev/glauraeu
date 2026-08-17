'use client';

import type { Booking } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarDays, Clock, MapPin, Phone, Sparkles, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';

interface BookingHistoryItemProps {
  booking: Booking;
}

const statusConfig: Record<Booking['status'], { label: string; badgeClass: string; icon: any }> = {
  confirmed: { 
    label: 'Потвърдена', 
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    icon: CheckCircle2 
  },
  completed: { 
    label: 'Завършена', 
    badgeClass: 'bg-primary/15 text-primary border-primary/30',
    icon: CheckCircle2 
  },
  pending: { 
    label: 'Чакаща', 
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
    icon: Clock3 
  },
  cancelled: { 
    label: 'Отказана', 
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/30',
    icon: XCircle 
  },
};

export function BookingHistoryItem({ booking }: BookingHistoryItemProps) {
  const currentStatus = statusConfig[booking.status] || { 
    label: booking.status, 
    badgeClass: 'bg-muted text-muted-foreground',
    icon: Clock3 
  };
  const StatusIcon = currentStatus.icon;

  let formattedDate = 'N/A';
  try {
    formattedDate = format(new Date(booking.date), 'dd MMMM yyyy', { locale: bg });
  } catch {
    formattedDate = booking.date || 'N/A';
  }

  return (
    <Card className="rounded-2xl border border-border/70 bg-card/75 backdrop-blur-sm shadow-sm hover:shadow-md transition-all hover:border-primary/40 overflow-hidden">
      <CardHeader className="p-5 pb-3">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              {booking.serviceName}
            </CardTitle>
            <div className="flex items-center text-sm font-medium text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 mr-1 text-primary shrink-0" /> 
              <span>{booking.salonName}</span>
            </div>
          </div>
          <Badge variant="outline" className={`capitalize self-start sm:self-center px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${currentStatus.badgeClass}`}>
            <StatusIcon className="h-3.5 w-3.5" />
            {currentStatus.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-5 pt-1 space-y-2.5 text-xs sm:text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-2 border-t border-border/40">
          <div className="flex items-center text-foreground/80 bg-muted/40 p-2.5 rounded-xl">
            <CalendarDays className="h-4 w-4 mr-2 text-primary shrink-0" />
            <span className="font-medium">{formattedDate}</span>
          </div>
          <div className="flex items-center text-foreground/80 bg-muted/40 p-2.5 rounded-xl">
            <Clock className="h-4 w-4 mr-2 text-primary shrink-0" />
            <span className="font-medium">{booking.time} ч.</span>
          </div>
          {booking.salonPhoneNumber && (
            <div className="flex items-center text-foreground/80 bg-muted/40 p-2.5 rounded-xl sm:col-span-2 md:col-span-1">
              <Phone className="h-4 w-4 mr-2 text-primary shrink-0" />
              <span className="font-medium">{booking.salonPhoneNumber}</span>
            </div>
          )}
        </div>

        {booking.salonAddress && (
          <p className="text-xs text-muted-foreground pt-1 flex items-center gap-1">
            <span className="font-semibold text-foreground/70">Адрес:</span> {booking.salonAddress}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
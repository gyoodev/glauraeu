

'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Flame, Star, Gem, Gift } from 'lucide-react';
import { format, isSameDay, parseISO } from 'date-fns';
import type { UserProfile } from '@/types';

interface DailyCheckInCalendarProps {
  checkIns: string[]; // Expecting 'YYYY-MM-DD' strings
  userRole?: UserProfile['role'];
}

export function DailyCheckInCalendar({ checkIns, userRole = 'customer' }: DailyCheckInCalendarProps) {
  const today = new Date();
  
  const checkedInDates = React.useMemo(() => {
    return checkIns.map(dateStr => parseISO(dateStr));
  }, [checkIns]);

  const calculateStreak = (dates: Date[]): number => {
    if (dates.length === 0) return 0;
    
    // Sort dates descending
    const sortedDates = [...dates].sort((a, b) => b.getTime() - a.getTime());

    let streak = 0;
    let currentDate = new Date();

    // If today is not in check-ins, start check from yesterday
    if (!sortedDates.some(d => isSameDay(d, currentDate))) {
        currentDate.setDate(currentDate.getDate() - 1);
    }
    
    for (const date of sortedDates) {
        if (isSameDay(date, currentDate)) {
            streak++;
            currentDate.setDate(currentDate.getDate() - 1);
        } else if (date < currentDate) {
            // A day was missed
            break;
        }
    }
    
    return streak;
  };

  const streak = React.useMemo(() => calculateStreak(checkedInDates), [checkedInDates]);

  const customerRewards = [
    { days: 7, title: "Награда за 7 дни", description: "Специална значка 'Активен Потребител'.", icon: Star },
    { days: 30, title: "Награда за 30 дни", description: "VIP значка и ексклузивни оферти.", icon: Gem }
  ];

  const businessRewards = [
      { days: 7, title: "Награда за 7 дни", description: "1 безплатен ден към следваща промоция.", icon: Gift },
      { days: 30, title: "Награда за 30 дни", description: "3 безплатни дни промоция и значка 'Лоялен партньор'.", icon: Gem }
  ];

  const rewards = userRole === 'business' ? businessRewards : customerRewards;

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl flex items-center">
          <Flame className="mr-2 h-5 w-5 text-orange-500" />
          Daily Check-in
        </CardTitle>
        <CardDescription>
          Влизайте всеки ден, за да трупате точки и да печелите награди!
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col lg:flex-row gap-6 items-center lg:items-start">
        <Calendar
          mode="single"
          selected={today}
          month={today}
          modifiers={{ checkedIn: checkedInDates }}
          modifiersStyles={{
            checkedIn: { 
              border: "2px solid hsl(var(--primary))",
              backgroundColor: 'hsl(var(--primary) / 0.1)',
              borderRadius: 'var(--radius)',
            },
            selected: {
              backgroundColor: 'hsl(var(--accent))',
              color: 'hsl(var(--accent-foreground))',
            }
          }}
          className="rounded-md border p-0 mx-auto"
        />
        <div className="flex-1 space-y-4 text-center lg:text-left">
          <div className="p-4 bg-muted/50 rounded-lg">
            <p className="text-sm font-semibold text-muted-foreground">Текуща серия</p>
            <p className="text-4xl font-bold text-primary">{streak} {streak === 1 ? 'ден' : 'дни'}</p>
          </div>
          <div className="space-y-3">
             {rewards.map((reward) => (
                <div key={reward.days} className="flex items-center gap-3 p-2 rounded-md bg-secondary">
                    <div className="p-2 bg-primary/10 rounded-full">
                        <reward.icon className="h-5 w-5 text-primary"/>
                    </div>
                    <div>
                        <p className="font-semibold">{reward.title}</p>
                        <p className="text-xs text-muted-foreground">{reward.description}</p>
                    </div>
                </div>
             ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

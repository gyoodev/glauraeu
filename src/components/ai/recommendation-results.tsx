'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Award, Sparkles, ArrowRight, CheckCircle2, Scissors } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface RecommendationResultsProps {
  recommendations: string;
}

export function RecommendationResults({ recommendations }: RecommendationResultsProps) {
  // Split lines into structured clean paragraphs
  const paragraphs = recommendations
    .split('\n')
    .filter(line => line.trim().length > 0);

  return (
    <Card className="w-full max-w-3xl mx-auto shadow-2xl rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl overflow-hidden animate-in fade-in zoom-in-95 duration-500">
      <CardHeader className="p-6 md:p-8 border-b border-border/40 bg-gradient-to-b from-purple-500/15 via-primary/10 to-transparent">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-purple-500/20 text-purple-600 dark:text-purple-400 shadow-inner">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <CardTitle className="text-xl md:text-2xl font-black tracking-tight text-foreground">
              Вашите Персонализирани Препоръки
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Въз основа на Вашите изисквания, нашият асистент препоръчва следните възможности:
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8 space-y-4 text-foreground leading-relaxed text-sm sm:text-base">
        {paragraphs.map((line, index) => {
          const isHeading = line.startsWith('###') || line.startsWith('##') || line.startsWith('**') && line.endsWith('**');
          const isBullet = line.startsWith('- ') || line.startsWith('* ') || /^\d+\./.test(line);

          if (isHeading) {
            return (
              <h4 key={index} className="text-base font-extrabold text-foreground pt-3 first:pt-0 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                {line.replace(/^[#*]+\s*|[#*]+$/g, '')}
              </h4>
            );
          }

          if (isBullet) {
            return (
              <div key={index} className="flex items-start gap-2.5 p-3 rounded-xl bg-muted/30 border border-border/50">
                <div className="h-2 w-2 rounded-full bg-primary mt-2 shrink-0" />
                <p className="text-sm text-foreground/90 leading-relaxed">
                  {line.replace(/^[-*]|\d+\.\s*/, '')}
                </p>
              </div>
            );
          }

          return (
            <p key={index} className="text-muted-foreground text-sm leading-relaxed">
              {line}
            </p>
          );
        })}
      </CardContent>

      <CardFooter className="p-6 md:p-8 bg-muted/20 border-t border-border/40 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground text-center sm:text-left">
          Готови ли сте за следващото си посещение? Разгледайте салоните и запазете своя час.
        </p>
        <Button asChild size="lg" className="rounded-2xl font-bold w-full sm:w-auto shadow-md">
          <Link href="/salons">
            Към каталога със салони <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

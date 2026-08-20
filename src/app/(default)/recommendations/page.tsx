'use client';

import { useState } from 'react';
import { RecommendationForm } from '@/components/ai/recommendation-form';
import { RecommendationResults } from '@/components/ai/recommendation-results';
import { Wand2, Sparkles, Bot, Compass, ArrowRight, MessageSquare, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type RecommendSalonsOutput = {
  recommendations: string;
};

interface RecommendationFormData {
  userPreferences: string;
  pastBookings?: string;
  trendingChoices?: string;
}

export default function RecommendationsPage() {
  const [recommendationOutput, setRecommendationOutput] = useState<RecommendSalonsOutput | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleOpenFloatingAssistant = (preset?: string) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('open-glaura-assistant', {
          detail: { prompt: preset }
        })
      );
    }
  };

  const handleFormSubmit = async (data: RecommendationFormData) => {
    setIsLoading(true);
    setRecommendationOutput(null);
    try {
      const response = await fetch('/api/recommend-salons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...data,
          pastBookings: data.pastBookings || '',
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      const result = await response.json();
      setRecommendationOutput(result);
      toast({
        title: '✨ Препоръките са готови!',
        description: 'Разгледайте Вашите персонализирани предложения по-долу.',
      });
    } catch (error) {
      console.error('Грешка при получаване на препоръки:', error);
      toast({
        title: 'Грешка',
        description: 'Неуспешно получаване на препоръки. Моля, опитайте отново.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen py-10 md:py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glow orbs */}
      <div className="absolute top-12 left-1/3 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-48 right-1/4 w-80 h-80 bg-purple-500/15 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-4xl space-y-10">
        {/* Hero Header */}
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold shadow-sm">
            <Bot className="h-4 w-4 text-primary animate-pulse" />
            <span>Glaura AI Beauty & Wellness Асистент</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground">
            Персонализирани <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">AI Препоръки</span>
          </h1>
          
          <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Опишете какво търсите или какъв стил предпочитате, и нашият интелигентен модел ще подбере точните салони и процедури специално за Вас.
          </p>

          {/* Quick Floating Assistant Trigger Banner */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              onClick={() => handleOpenFloatingAssistant()}
              size="lg"
              className="rounded-2xl font-bold bg-gradient-to-r from-purple-600 via-primary to-indigo-600 shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all text-sm px-6"
            >
              <Sparkles className="mr-2 h-4 w-4 animate-pulse" />
              Отвори Плаващия Glaura AI Асистент
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            💡 Glaura AI Асистентът е на разположение на <strong>всяка страница</strong> в долния десен ъгъл!
          </p>
        </header>
        
        {/* Interactive Recommendation Form */}
        <RecommendationForm onSubmit={handleFormSubmit} isLoading={isLoading} />

        {/* Results Section */}
        {recommendationOutput && recommendationOutput.recommendations && (
          <div id="ai-results" className="pt-4">
            <RecommendationResults recommendations={recommendationOutput.recommendations} />
          </div>
        )}
      </div>
    </div>
  );
}

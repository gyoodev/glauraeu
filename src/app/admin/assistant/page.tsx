'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';
import {
  Sparkles,
  Star,
  Trash2,
  Loader2,
  Search,
  MessageSquare,
  TrendingUp,
  Award,
  Filter,
  RefreshCw,
  User,
  Mail,
  Tag
} from 'lucide-react';
import {
  getAssistantFeedbacks,
  deleteAssistantFeedback,
  type AssistantFeedbackItem
} from '@/lib/firebase';

export default function AdminAssistantPage() {
  const [feedbacks, setFeedbacks] = useState<AssistantFeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRatingFilter, setSelectedRatingFilter] = useState<number | 'all'>('all');
  const { toast } = useToast();

  const loadFeedbacks = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getAssistantFeedbacks();
      setFeedbacks(data);
    } catch (err) {
      console.error('Error loading assistant feedbacks:', err);
      toast({
        title: 'Грешка',
        description: 'Неуспешно зареждане на отзивите за асистента.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadFeedbacks();
  }, [loadFeedbacks]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Сигурни ли сте, че искате да изтриете този отзив за асистента?')) {
      return;
    }

    setDeletingId(id);
    try {
      const success = await deleteAssistantFeedback(id);
      if (success) {
        setFeedbacks(prev => prev.filter(f => f.id !== id));
        toast({
          title: 'Отзивът е изтрит',
          description: 'Записът беше успешно премахнат.',
        });
      } else {
        throw new Error('Delete failed');
      }
    } catch (err) {
      toast({
        title: 'Грешка',
        description: 'Неуспешно изтриване на отзива.',
        variant: 'destructive',
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Calculations for stats
  const stats = useMemo(() => {
    if (feedbacks.length === 0) {
      return {
        total: 0,
        avgRating: 0,
        satisfactionRate: 0,
        starCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<number, number>,
        topTags: [] as { tag: string; count: number }[],
      };
    }

    let totalStars = 0;
    let satisfiedCount = 0;
    const starCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const tagMap: Record<string, number> = {};

    feedbacks.forEach(f => {
      const r = Math.min(5, Math.max(1, f.rating || 5));
      totalStars += r;
      starCounts[r] = (starCounts[r] || 0) + 1;
      if (r >= 4) satisfiedCount++;

      if (Array.isArray(f.tags)) {
        f.tags.forEach(t => {
          tagMap[t] = (tagMap[t] || 0) + 1;
        });
      }
    });

    const avgRating = (totalStars / feedbacks.length).toFixed(1);
    const satisfactionRate = Math.round((satisfiedCount / feedbacks.length) * 100);

    const topTags = Object.entries(tagMap)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      total: feedbacks.length,
      avgRating: Number(avgRating),
      satisfactionRate,
      starCounts,
      topTags,
    };
  }, [feedbacks]);

  // Filtered feedbacks
  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter(f => {
      // Rating filter
      if (selectedRatingFilter !== 'all' && f.rating !== selectedRatingFilter) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (f.userName || '').toLowerCase().includes(q);
        const matchesEmail = (f.userEmail || '').toLowerCase().includes(q);
        const matchesComment = (f.comment || '').toLowerCase().includes(q);
        const matchesTags = (f.tags || []).some(t => t.toLowerCase().includes(q));

        return matchesName || matchesEmail || matchesComment || matchesTags;
      }

      return true;
    });
  }, [feedbacks, selectedRatingFilter, searchQuery]);

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md">
              <Sparkles className="h-6 w-6" />
            </div>
            AI Асистент & Оценки
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Преглед на отзивите, рейтингите и предложенията за подобрение от потребителите.
          </p>
        </div>

        <Button
          onClick={loadFeedbacks}
          variant="outline"
          disabled={isLoading}
          className="rounded-xl flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Обнови
        </Button>
      </div>

      {/* Analytics & Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">
              Общо оценки
            </CardTitle>
            <MessageSquare className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground">
              {isLoading ? <Skeleton className="h-8 w-16" /> : stats.total}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Обратна връзка от потребители
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">
              Среден рейтинг
            </CardTitle>
            <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground flex items-center gap-2">
              {isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <>
                  <span>{stats.avgRating || '5.0'}</span>
                  <div className="flex items-center text-amber-400">
                    {[1, 2, 3, 4, 5].map(star => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <= Math.round(stats.avgRating)
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-muted-foreground/30'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              От максимум 5.0 звезди
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">
              Удовлетвореност
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {isLoading ? <Skeleton className="h-8 w-16" /> : `${stats.satisfactionRate}%`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Оценки с 4 и 5 звезди
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/70 shadow-sm bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-bold uppercase text-muted-foreground">
              Топ акцент
            </CardTitle>
            <Award className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-sm font-bold text-foreground truncate">
              {isLoading ? (
                <Skeleton className="h-6 w-28" />
              ) : stats.topTags[0]?.tag ? (
                stats.topTags[0].tag
              ) : (
                'Няма данни'
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Най-често избиран отзив
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Star Distribution & Top Tags Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Star Breakdown */}
        <Card className="rounded-2xl border-border/70 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
              Разпределение на рейтингите
            </CardTitle>
            <CardDescription className="text-xs">
              Брой оценки по брой звезди
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {[5, 4, 3, 2, 1].map(stars => {
              const count = stats.starCounts[stars] || 0;
              const percent = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={stars} className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1 w-14 shrink-0 font-bold">
                    <span>{stars}</span>
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                  </div>
                  <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <div className="w-16 text-right text-muted-foreground font-semibold shrink-0">
                    {count} ({percent}%)
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Top Highlighted Tags */}
        <Card className="rounded-2xl border-border/70 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" />
              Най-често избрани маркери
            </CardTitle>
            <CardDescription className="text-xs">
              Какво харесват или търсят потребителите в Glaura AI
            </CardDescription>
          </CardHeader>
          <CardContent>
            {stats.topTags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {stats.topTags.map(({ tag, count }) => (
                  <Badge
                    key={tag}
                    variant="outline"
                    className="text-xs py-1.5 px-3 rounded-xl border-primary/30 bg-primary/10 text-foreground flex items-center gap-1.5"
                  >
                    <span>{tag}</span>
                    <span className="bg-primary text-primary-foreground rounded-full px-1.5 py-0.2 text-[10px] font-bold">
                      {count}
                    </span>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Все още няма събрани маркери.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filters & Search Bar */}
      <Card className="rounded-2xl border-border/70 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Търсене по потребител, имейл или коментар..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-xs rounded-xl bg-background"
              />
            </div>

            {/* Rating Filter Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap w-full md:w-auto">
              <Button
                size="sm"
                variant={selectedRatingFilter === 'all' ? 'default' : 'outline'}
                onClick={() => setSelectedRatingFilter('all')}
                className="h-8 text-xs rounded-xl"
              >
                Всички ({feedbacks.length})
              </Button>
              {[5, 4, 3, 2, 1].map(r => (
                <Button
                  key={r}
                  size="sm"
                  variant={selectedRatingFilter === r ? 'default' : 'outline'}
                  onClick={() => setSelectedRatingFilter(r)}
                  className="h-8 text-xs rounded-xl flex items-center gap-1"
                >
                  <span>{r}</span>
                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                  <span>({stats.starCounts[r] || 0})</span>
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reviews List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <Card key={i} className="rounded-2xl p-4">
                <Skeleton className="h-6 w-48 mb-2" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-4 w-3/4" />
              </Card>
            ))}
          </div>
        ) : filteredFeedbacks.length === 0 ? (
          <Card className="rounded-2xl p-12 text-center border-dashed">
            <MessageSquare className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" />
            <h3 className="font-bold text-base text-foreground">Няма намерени отзиви</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              {feedbacks.length === 0
                ? 'Все още няма получени оценки за Glaura AI Асистента.'
                : 'Няма отзиви, които да отговарят на избраните филтри.'}
            </p>
          </Card>
        ) : (
          filteredFeedbacks.map(item => {
            const dateObj = item.createdAt?.toDate ? item.createdAt.toDate() : item.createdAt ? new Date(item.createdAt) : null;
            const formattedDate = dateObj ? format(dateObj, 'dd.MM.yyyy HH:mm', { locale: bg }) : 'Преди малко';

            return (
              <Card
                key={item.id}
                className="rounded-2xl border-border/70 hover:border-primary/40 transition-all shadow-sm overflow-hidden"
              >
                <CardContent className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {/* User and Meta */}
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                        {item.userName ? item.userName[0].toUpperCase() : <User className="h-4 w-4" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-foreground">
                            {item.userName || 'Гост потребител'}
                          </h4>
                          {item.userId && (
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10">
                              Регистриран
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                          {item.userEmail && (
                            <span className="flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {item.userEmail}
                            </span>
                          )}
                          <span>• {formattedDate}</span>
                        </div>
                      </div>
                    </div>

                    {/* Star Rating & Delete Action */}
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      <div className="flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-xl">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`h-3.5 w-3.5 ${
                              star <= item.rating
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-muted-foreground/30'
                            }`}
                          />
                        ))}
                        <span className="font-bold text-xs text-amber-600 dark:text-amber-400 ml-1">
                          {item.rating}.0
                        </span>
                      </div>

                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(item.id)}
                        disabled={deletingId === item.id}
                        className="h-8 w-8 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Изтрий отзива"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Selected Tags */}
                  {Array.isArray(item.tags) && item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.tags.map((t, idx) => (
                        <Badge
                          key={idx}
                          variant="secondary"
                          className="text-[11px] font-medium py-0.5 px-2 rounded-lg bg-muted text-foreground"
                        >
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {/* Comment */}
                  {item.comment && (
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/50 text-xs sm:text-sm text-foreground leading-relaxed">
                      <p className="italic text-foreground/90">
                        "{item.comment}"
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

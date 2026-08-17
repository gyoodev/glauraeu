'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getFirestore, collection, query, where, getDocs, doc, getDoc, orderBy } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type { Review, Salon } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { auth } from '@/lib/firebase';
import { ReviewCard } from '@/components/salon/review-card';
import { AlertTriangle, MessageSquare, ArrowLeft, Star, Sparkles, MessageSquareText, ThumbsUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

export default function SalonReviewsPage() {
  const params = useParams();
  const router = useRouter();
  const businessId = typeof params?.businessId === 'string' ? params.businessId : null;
  const firestore = getFirestore();
  const { toast } = useToast();

  const [salon, setSalon] = useState<Salon | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starFilter, setStarFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        router.push('/login');
      }
    });
    return () => unsubscribe();
  }, [router]);

  useEffect(() => {
    if (!businessId) {
      setError('Невалиден ID на бизнес.');
      setIsLoading(false);
      return;
    }
    if (!currentUser) {
      return;
    }

    const fetchSalonAndReviews = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const salonRef = doc(firestore, 'salons', businessId);
        const salonSnap = await getDoc(salonRef);

        if (!salonSnap.exists()) {
          setError(`Салон с ID ${businessId} не е намерен.`);
          setSalon(null);
          setIsLoading(false);
          return;
        }

        const salonData = { id: salonSnap.id, ...salonSnap.data() } as Salon;
        setSalon(salonData);

        if (salonData.ownerId !== currentUser.uid) {
          setError('Нямате права за достъп до отзивите на този салон.');
          setIsOwner(false);
          setIsLoading(false);
          return;
        }
        setIsOwner(true);

        const reviewsQuery = query(
          collection(firestore, 'reviews'),
          where('salonId', '==', businessId),
          orderBy('date', 'desc')
        );
        const reviewsSnapshot = await getDocs(reviewsQuery);
        
        const fetchedReviews: Review[] = [];
        reviewsSnapshot.forEach((reviewDoc) => {
          fetchedReviews.push({ id: reviewDoc.id, ...reviewDoc.data() } as Review);
        });
        setReviews(fetchedReviews);

      } catch (err: any) {
        console.error("Error fetching salon reviews:", err);
        setError('Възникна грешка при зареждане на отзивите.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchSalonAndReviews();
  }, [currentUser, businessId, firestore]);

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return salon?.rating || 0;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews, salon]);

  const filteredReviews = useMemo(() => {
    if (starFilter === 'all') return reviews;
    return reviews.filter(r => Math.round(r.rating) === starFilter);
  }, [reviews, starFilter]);

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  if (error || !isOwner) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
        <Card className="rounded-3xl border border-destructive/30 bg-destructive/5 p-8 space-y-4">
          <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
          <h2 className="text-xl font-bold">{error || 'Нямате достъп'}</h2>
          <Button asChild className="rounded-xl font-bold">
            <Link href="/business/manage">Обратно към управление</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-60 right-10 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-5xl space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card/85 backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-border/70 shadow-xl">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="rounded-xl px-2 text-muted-foreground hover:text-foreground">
                <Link href="/business/manage">
                  <ArrowLeft className="h-4 w-4 mr-1" /> Бизнеси
                </Link>
              </Button>
              <span className="text-muted-foreground">/</span>
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20">
                Отзиви
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Отзиви & Оценки: <span className="bg-gradient-to-r from-purple-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon?.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Преглед на клиентските отзиви и обратна връзка за обслужването.
            </p>
          </div>

          <Badge variant="secondary" className="px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm">
            Общо: {reviews.length} {reviews.length === 1 ? 'отзив' : 'отзива'}
          </Badge>
        </header>

        {/* Rating Overview Card */}
        <Card className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl overflow-hidden">
          <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-20 h-20 rounded-3xl bg-amber-500/15 border border-amber-500/30 flex flex-col items-center justify-center text-amber-600 dark:text-amber-400 shadow-inner">
                <Star className="h-7 w-7 fill-amber-500 text-amber-500" />
                <span className="font-black text-xl leading-none mt-1">{averageRating}</span>
              </div>
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-extrabold text-foreground">Средна клиентска оценка</h3>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Базирано на {reviews.length} автентични {reviews.length === 1 ? 'отзив' : 'отзива'} от клиенти.
                </p>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 self-stretch sm:self-auto justify-start sm:justify-end">
              <Button
                variant={starFilter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStarFilter('all')}
                className="rounded-xl font-bold text-xs h-9"
              >
                Всички ({reviews.length})
              </Button>
              {[5, 4, 3, 2, 1].map(stars => {
                const count = reviews.filter(r => Math.round(r.rating) === stars).length;
                return (
                  <Button
                    key={stars}
                    variant={starFilter === stars ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setStarFilter(stars)}
                    className="rounded-xl font-bold text-xs h-9 flex items-center gap-1"
                  >
                    <span>{stars}★</span>
                    <span className="text-[10px] opacity-75">({count})</span>
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Reviews Feed */}
        {filteredReviews.length === 0 ? (
          <Card className="text-center py-16 rounded-3xl border border-dashed border-border/80 bg-card/85 backdrop-blur-xl shadow-xl">
            <CardHeader className="space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center mx-auto text-muted-foreground">
                <MessageSquare className="h-8 w-8" />
              </div>
              <CardTitle className="text-xl font-bold">Няма намерени отзиви</CardTitle>
              <CardDescription className="text-xs sm:text-sm max-w-sm mx-auto">
                {starFilter === 'all' 
                  ? 'Все още няма оставени отзиви за този салон.'
                  : `Няма отзиви с ${starFilter} звезди.`}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredReviews.map((review) => (
              <div key={review.id} className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-md hover:shadow-xl transition-all overflow-hidden p-6">
                <ReviewCard review={review} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

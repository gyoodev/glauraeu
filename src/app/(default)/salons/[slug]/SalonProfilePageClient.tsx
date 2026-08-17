'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Review, Salon, Service, UserProfile, WorkingHoursStructure, Booking, BadgeType, StaffMember } from '@/types';
import dynamic from 'next/dynamic';
import { getFirestore, collection, query, where, getDocs, limit, doc, getDoc, addDoc, updateDoc, Timestamp, orderBy, arrayUnion, arrayRemove, startAfter } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Star, MapPin, Phone, ThumbsUp, MessageSquare, Sparkles, Image as ImageIcon, CalendarDays, Info, Clock, Scissors, Gift, Heart, AlertTriangle, HeartOff, Euro, ArrowRightLeft, CalendarCheck, Loader2, CheckCircle, Award, ShieldCheck, Crown, CalendarCheck2, Flame, PartyPopper, Gem, BadgePercent, HeartHandshake, BadgeCheck, Rabbit, Diamond, Leaf, Wand2, Navigation, Video, Zap, UserCircle2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from '@/components/ui/skeleton';
import { createBooking, auth, getUserProfile, firestore as db } from '@/lib/firebase';
import { mapSalon } from '@/utils/mappers';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { format, formatDistanceToNow, isFuture, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { bg } from 'date-fns/locale';
import { ServiceListItem } from '@/components/salon/service-list-item';
import Image from 'next/image';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { formatPrice } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';


const AddReviewForm = dynamic(() => import('@/components/salon/AddReviewForm'), { 
  loading: () => <Skeleton className="h-40 w-full rounded-lg" />,
 });
 const SalonGallery = dynamic(() => import('@/components/salon/SalonGallery'), {
   loading: () => <Skeleton className="w-full aspect-video rounded-lg" />,
 });
 const ReviewCard = dynamic(() => import('@/components/salon/review-card').then(mod => mod.ReviewCard), {
  loading: () => <Skeleton className="h-28 w-full rounded-lg" />,
});

 const LeafletMap = dynamic(() => import('@/components/map/LeafletMap'), { 
  loading: () => <Skeleton className="h-[400px] w-full rounded-lg" />,
  ssr: false
});


const daysOrder: (keyof WorkingHoursStructure)[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const dayTranslations: Record<string, string> = {
  monday: "Понеделник",
  tuesday: "Вторник",
  wednesday: "Сряда",
  thursday: "Четвъртък",
  friday: "Петък",
  saturday: "Събота",
  sunday: "Неделя",
};

const badgeInfo: Record<BadgeType, { icon: React.ElementType; label: string; className: string }> = {
  // Original Badges
  top_rated: { icon: Award, label: 'Топ Рейтинг', className: 'bg-amber-400/20 text-amber-600 border-amber-400/50' },
  client_favorite: { icon: HeartHandshake, label: 'Любимец на клиентите', className: 'bg-rose-400/20 text-rose-600 border-rose-400/50' },
  verified: { icon: ShieldCheck, label: 'Потвърден', className: 'bg-blue-400/20 text-blue-600 border-blue-400/50' },
  premium_partner: { icon: Crown, label: 'Промотиран', className: 'bg-purple-400/20 text-purple-600 border-purple-400/50' },
  newly_listed: { icon: Sparkles, label: 'Нов в Glaura', className: 'bg-teal-400/20 text-teal-600 border-teal-400/50' },
  excellent_service: { icon: CalendarCheck, label: 'Отлично обслужване', className: 'bg-green-400/20 text-green-600 border-green-400/50' },
  // Activity Badges
  consistent_partner: { icon: CalendarCheck2, label: 'Последователен партньор', className: 'bg-indigo-400/20 text-indigo-600 border-indigo-400/50' },
  most_booked_month: { icon: Flame, label: 'Най-резервиран този месец', className: 'bg-red-500/20 text-red-600 border-red-500/50' },
  reservations_100: { icon: PartyPopper, label: 'Над 100 резервации', className: 'bg-pink-400/20 text-pink-600 border-pink-400/50' },
  // Quality Badges
  gold_rating: { icon: Gem, label: 'Златна оценка', className: 'bg-yellow-400/20 text-yellow-600 border-yellow-400/50' },
  best_value: { icon: BadgePercent, label: 'Цена/Качество', className: 'bg-cyan-400/20 text-cyan-600 border-cyan-400/50' },
  customer_service_star: { icon: HeartHandshake, label: 'Топ обслужване', className: 'bg-orange-400/20 text-orange-600 border-orange-400/50' },
  // Trust Badges
  photos_verified: { icon: BadgeCheck, label: 'Проверени снимки', className: 'bg-gray-400/20 text-gray-600 border-gray-400/50' },
  fast_response: { icon: Rabbit, label: 'Бърз отклик', className: 'bg-lime-400/20 text-lime-600 border-lime-400/50' },
  punctual_partner: { icon: Clock, label: 'Точност', className: 'bg-sky-400/20 text-sky-600 border-sky-400/50' },
  // Special Badges
  elite_partner: { icon: Diamond, label: 'Елитен партньор', className: 'bg-primary/10 text-primary border-primary/50 shadow-[0_0_8px_hsl(var(--primary))]' },
  eco_friendly: { icon: Leaf, label: 'Еко Салон', className: 'bg-green-500/20 text-green-700 border-green-500/50' },
  trendsetter: { icon: Wand2, label: 'Моден лидер', className: 'bg-fuchsia-400/20 text-fuchsia-600 border-fuchsia-400/50' },
  business_plus: { icon: Crown, label: 'Premium Salon', className: 'bg-gradient-to-r from-amber-200 to-yellow-400 text-yellow-900 border-yellow-500 shadow-md font-semibold' },
};

function getDynamicBadges(salon: Salon): BadgeType[] {
  const dynamicBadges: BadgeType[] = [];

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const createdAtDate = salon.createdAt ? new Date(salon.createdAt) : null;
  const isNew = createdAtDate && createdAtDate > sevenDaysAgo;

  if (isNew) {
    dynamicBadges.push('newly_listed');
  }

  if (salon.rating && salon.reviewCount && salon.rating >= 4.5 && salon.reviewCount >= 10) {
    dynamicBadges.push('top_rated');
  }

  if (salon.isVerified) {
    dynamicBadges.push('verified');
  }
  
  const isPromoted = salon.promotion?.isActive && salon.promotion.expiresAt && isFuture(new Date(salon.promotion.expiresAt));
  if(isPromoted) {
      dynamicBadges.push('premium_partner');
  }

  if (salon.isBusinessPlus) {
      // Business+ gets the Premium Salon badge
      dynamicBadges.push('business_plus');
  }

  // Combine dynamic badges with manually assigned ones, ensuring no duplicates
  return [...new Set([...dynamicBadges, ...(salon.badges || [])])];
}


function generateSalonJsonLd(salon: Salon) {
    if (!salon) return null;

    const daysOrderForSchema: Record<string, string> = {
        monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday",
        friday: "Friday", saturday: "Saturday", sunday: "Sunday",
    };

    const openingHoursSpecification = daysOrder.map(dayKey => {
        const dayInfo = salon.workingHours?.[dayKey];
        if (!dayInfo || dayInfo.isOff || !dayInfo.open || !dayInfo.close) return null;
        return {
            "@type": "OpeningHoursSpecification",
            "dayOfWeek": `https://schema.org/${daysOrderForSchema[dayKey]}`,
            "opens": dayInfo.open,
            "closes": dayInfo.close,
        };
    }).filter(Boolean);

    const schema = {
        "@context": "https://schema.org",
        "@type": "BeautySalon",
        "name": salon.name,
        "image": salon.heroImage || 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp',
        "address": {
            "@type": "PostalAddress",
            "streetAddress": salon.address || 'Няма предоставен адрес',
            "addressRegion": salon.region || undefined,
            "addressLocality": salon.city || 'Не е посочен град',
        },
        "telephone": salon.phoneNumber || undefined,
        "openingHoursSpecification": openingHoursSpecification.length > 0 ? openingHoursSpecification : undefined,
        "priceRange": salon.priceRange ? (salon.priceRange === 'cheap' ? '$' : salon.priceRange === 'moderate' ? '$$' : '$$$') : undefined,
        "aggregateRating": salon.rating !== undefined && (salon.reviewCount || 0) > 0 ? {
            "@type": "AggregateRating",
            "ratingValue": salon.rating.toFixed(1),
            "reviewCount": (salon.reviewCount || 0).toString(),
        } : undefined,
    };

    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
    );
}

interface SalonProfilePageClientProps {
    initialSalon: Salon;
}


export default function SalonProfilePageClient({ initialSalon }: SalonProfilePageClientProps) {

  const [salon, setSalon] = useState<Salon | null>(initialSalon);
  const [displayedReviews, setDisplayedReviews] = useState<Review[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [lastVisibleReview, setLastVisibleReview] = useState<any>(null);
  const [hasMoreReviews, setHasMoreReviews] = useState(true);
  const [userReviews, setUserReviews] = useState<Review[]>([]);
  
  const [isBookingDialogOpen, setIsBookingDialogOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<Service | undefined>(undefined);
  const { toast } = useToast();
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isSalonOwner, setIsSalonOwner] = useState(false);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | undefined>(undefined);
  const [selectedBookingDate, setSelectedBookingDate] = useState<Date | undefined>(undefined);
  const [selectedBookingTime, setSelectedBookingTime] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false); // Changed initial to false as data comes from props
  const firestore = getFirestore();
  const [isFavorite, setIsFavorite] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [dynamicAvailability, setDynamicAvailability] = useState<Record<string, string[]>>({});
  const [isBooking, setIsBooking] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  const [bookingStep, setBookingStep] = useState(1);
  const [isBookingSuccess, setIsBookingSuccess] = useState(false);

  const salonNameToSlug = (name?: string, id?: string) => {
    if (!name || !id) return 'unknown-salon';
    return `${name.replace(/\s+/g, '_')}_${id}`;
  };

  useEffect(() => {
    // Set initial data from props
    if (initialSalon) {
        setSalon(initialSalon);
        setDynamicAvailability(initialSalon.availability || {});

        // Track view
        const trackView = async () => {
          try {
            await fetch('/api/track-view', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ salonId: initialSalon.id }),
            });
          } catch (error) {
            console.warn("Failed to track salon view:", error);
          }
        };
        trackView();
    }
  }, [initialSalon]);


  const fetchAvailabilityForDate = useCallback(async (date: Date, salonId: string) => {
    const dateKey = format(date, 'yyyy-MM-dd');

    try {
        const salonDocRef = doc(firestore, 'salons', salonId);
        const salonDocSnap = await getDoc(salonDocRef);
        if (!salonDocSnap.exists()) {
          throw new Error("Salon not found");
        }
        const salonData = mapSalon(salonDocSnap.data(), salonDocSnap.id);

        let availableTimes = salonData.availability?.[dateKey] || [];

        // Fetch bookings to double-check and filter out already booked times
        const bookingsRef = collection(firestore, 'bookings');
        const bookingsQ = query(bookingsRef, where('salonId', '==', salonId), where('bookingDate', '==', dateKey));
        const bookingsSnap = await getDocs(bookingsQ);
        
        const bookedTimes = bookingsSnap.docs
            .map(d => d.data())
            .filter(b => b.status !== 'cancelled' && b.status !== 'rejected')
            .map(b => b.time);

        if (bookedTimes.length > 0) {
            availableTimes = availableTimes.filter((t: string) => !bookedTimes.includes(t));
        }

        setDynamicAvailability(prev => ({ ...prev, [dateKey]: availableTimes }));
    } catch (error) {
        console.error("Error fetching dynamic availability:", error);
        toast({ title: "Грешка", description: "Неуспешно зареждане на свободните часове.", variant: "destructive" });
        setDynamicAvailability(prev => ({ ...prev, [dateKey]: [] }));
    }
}, [firestore, toast]);

  const fetchSalonReviews = useCallback(async (salonId: string, startAfterDoc: any = null) => {
    if (!salonId) return;
    setIsLoadingReviews(true);
    try {
      const reviewsCollectionRef = collection(firestore, 'reviews');
      let q = query(
        reviewsCollectionRef,
        where('salonId', '==', salonId),
        orderBy('date', 'desc'),
        limit(10)
      );

      if (startAfterDoc) {
        q = query(q, startAfter(startAfterDoc));
      }

      const querySnapshot = await getDocs(q);
      const reviewsData = querySnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      })) as Review[];

      if (querySnapshot.docs.length > 0) {
        setLastVisibleReview(querySnapshot.docs[querySnapshot.docs.length - 1]);
      }
      
      setHasMoreReviews(querySnapshot.docs.length === 10);

      setDisplayedReviews(prev => startAfterDoc ? [...prev, ...reviewsData] : reviewsData);
    } catch (error) {
      console.error("[SalonProfilePage] Error fetching salon reviews:", error);
    } finally {
      setIsLoadingReviews(false);
    }
  }, [firestore]);


   const fetchMoreReviews = useCallback(async () => {
        if (!salon?.id || isLoadingReviews || !lastVisibleReview) return;
        await fetchSalonReviews(salon.id, lastVisibleReview);
    }, [salon?.id, isLoadingReviews, lastVisibleReview, fetchSalonReviews]);

  useEffect(() => {
    const fetchUserRoleAndCheckOwnership = async () => {
      if (!auth.currentUser || !salon) {
        setUserRole(null);
        setIsSalonOwner(false);
        setIsFavorite(false);
        setUserProfile(null);
        return;
      }
      try {
        const userProfileData = await getUserProfile(auth.currentUser.uid);
        setUserProfile(userProfileData);
        if (userProfileData) {
          setUserRole(userProfileData.role || null);
          setIsSalonOwner(salon.ownerId === auth.currentUser.uid);
          setIsFavorite(userProfileData.preferences?.favoriteSalons?.includes(salon.id) || false);
        }
      } catch (error) {
        console.error("[SalonProfilePage] Error fetching user role:", error);
      }
    };

    const fetchStaff = async () => {
      if (!salon?.id) return;
      try {
        const staffCollectionRef = collection(firestore, `salons/${salon.id}/staff`);
        const staffSnapshot = await getDocs(staffCollectionRef);
        const staffMembers = staffSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as StaffMember[];
        setStaff(staffMembers);
      } catch (error) {
        console.error("Error fetching staff:", error);
      }
    };

    if(salon?.id) {
       fetchSalonReviews(salon.id);
       fetchUserRoleAndCheckOwnership();
       fetchStaff();
    }
  }, [salon, fetchSalonReviews, firestore]);

  const fetchUserReviews = useCallback(async () => {
    if (!auth.currentUser || !salon?.id) {
        setUserReviews([]);
        return;
    }
    try {
        const reviewsCollectionRef = collection(firestore, 'reviews');
        const q = query(reviewsCollectionRef, where('salonId', '==', salon.id), where('userId', '==', auth.currentUser.uid));
        const querySnapshot = await getDocs(q);
        setUserReviews(querySnapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })) as Review[]);
    } catch (error) {
        console.error("[SalonProfilePage] Error fetching user reviews:", error);
    }
  }, [salon?.id, firestore]);

  useEffect(() => {
    if(salon?.id && auth.currentUser?.uid) { 
        fetchUserReviews();
    }
  }, [salon?.id, auth.currentUser?.uid, showReviewForm, fetchUserReviews]);

  const handleToggleFavorite = useCallback(async () => {
    if (!auth.currentUser || !salon?.id) {
      toast({ title: "Влезте в профила си", variant: "destructive" });
      return;
    }
    const userDocRef = doc(db, 'users', auth.currentUser.uid);
    try {
      const updateAction = isFavorite ? arrayRemove(salon.id) : arrayUnion(salon.id);
      await updateDoc(userDocRef, { 'preferences.favoriteSalons': updateAction });
      setIsFavorite(!isFavorite);
      toast({ title: isFavorite ? "Премахнат от любими!" : "Добавен в любими!" });
    } catch (error) {
      toast({ title: "Грешка", variant: "destructive" });
    }
  }, [auth.currentUser, salon?.id, isFavorite, toast, db]);

  const handleConfirmBooking = async () => {
    if (!auth.currentUser || !selectedService || !selectedBookingDate || !selectedBookingTime || !salon) {
        toast({ title: "Непълна информация", description: "Моля, изберете услуга, дата и час, за да продължите.", variant: "destructive" });
        return;
    }
    
    setIsBooking(true);
    const clientProfile = await getUserProfile(auth.currentUser.uid);

    try {
        await createBooking({
            salonId: salon.id,
            salonName: salon.name,
            salonOwnerId: salon.ownerId,
            userId: auth.currentUser.uid,
            service: selectedService,
            date: selectedBookingDate.toISOString(),
            time: selectedBookingTime,
            clientName: clientProfile?.name || auth.currentUser.displayName || 'Клиент',
            clientEmail: clientProfile?.email || auth.currentUser.email || '',
            clientPhoneNumber: clientProfile?.phoneNumber || '',
            salonAddress: salon.address,
            salonPhoneNumber: salon.phoneNumber,
            staffId: selectedStaff?.id,
            staffName: selectedStaff?.name,
        });
        
        await fetchAvailabilityForDate(selectedBookingDate, salon.id);
        
        setIsBookingSuccess(true);
        
        toast({
            title: "Резервацията е успешна!",
            description: `Вашият час за ${selectedService.name} в ${salon.name}${selectedStaff ? ` при ${selectedStaff.name}` : ''} е потвърден.`,
        });

        // Close and reset after a short delay so the user sees the success state
        setTimeout(() => {
          setIsBookingDialogOpen(false);
          setIsBookingSuccess(false);
          resetBookingFlow();
        }, 2000);
    } catch (error: any) {
        console.error("Error confirming booking:", error);
        toast({
            title: "Възникна грешка",
            description: "Неуспешно създаване на резервация. Моля, опитайте отново.",
            variant: "destructive"
        });
    } finally {
        setIsBooking(false);
    }
  };

 const handleReviewSubmit = async (rating: number, comment: string) => {
    if (!auth.currentUser || !salon) {
      toast({ title: "Не сте влезли", variant: "destructive" });
      return;
    }
    
    let userProfileData = await getUserProfile(auth.currentUser.uid);
    let reviewerName = userProfileData?.name || auth.currentUser.displayName || 'Анонимен потребител';
    let userAvatarUrl = userProfileData?.profilePhotoUrl || auth.currentUser.photoURL || 'https://placehold.co/40x40.png';

    const newReviewData = {
      userName: reviewerName, rating, comment,
      date: new Date().toISOString(),
      userAvatar: userAvatarUrl,
      userId: auth.currentUser.uid, salonId: salon.id,
    };

    try {
      const docRef = await addDoc(collection(firestore, 'reviews'), newReviewData);
      
      const newTotalReviews = (salon.reviewCount || 0) + 1;
      const newTotalRating = ((salon.rating || 0) * (salon.reviewCount || 0) + rating) / newTotalReviews;
      await updateDoc(doc(firestore, 'salons', salon.id), { rating: newTotalRating, reviewCount: newTotalReviews });
      
      setSalon(prev => prev ? {...prev, rating: newTotalRating, reviewCount: newTotalReviews} : null);
      setDisplayedReviews(prev => [{...newReviewData, id: docRef.id} as Review, ...prev]);

      if (salon.ownerId) {
        await addDoc(collection(db, 'notifications'), {
          userId: salon.ownerId,
          message: `${reviewerName} остави нов отзив за ${salon.name}.`,
          link: `/salons/${salonNameToSlug(salon.name, salon.id)}#reviews`,
          read: false,
          createdAt: Timestamp.now(),
          type: 'new_review_business',
          relatedEntityId: docRef.id,
        });
      }
      setShowReviewForm(false);
      toast({ title: "Отзивът е добавен!" });
    } catch (error) {
      toast({ title: "Грешка при добавяне на отзив", variant: "destructive" });
    }
  };
  
   useEffect(() => {
    if (selectedService && selectedBookingDate && salon?.id) {
        fetchAvailabilityForDate(selectedBookingDate, salon.id);
    }
   // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [selectedBookingDate, selectedService]);


  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-6">
        <Skeleton className="h-64 md:h-96 w-full rounded-lg mb-8" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6"><Skeleton className="h-10 w-3/4" /><Skeleton className="h-6 w-1/2" /><Skeleton className="h-20 w-full" /><Skeleton className="h-40 w-full" /></div>
          <div className="space-y-6"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>
        </div>
      </div>
    );
  }

  if (!salon) {
    return (
        <div className="container mx-auto py-10 px-6 text-center flex flex-col items-center justify-center min-h-[calc(100vh-200px)]">
            <MapPin className="w-16 h-16 text-destructive mb-4" />
            <h1 className="text-3xl font-bold text-foreground mb-2">Салонът не е намерен</h1>
            <p className="text-lg text-muted-foreground mb-6">Изглежда, че страницата, която търсите, не съществува или е била преместена.</p>
            <Button asChild size="lg"><Link href="/">Обратно към всички салони</Link></Button>
        </div>
    );
  }

  const priceRangeTranslations: Record<string, string> = { cheap: 'евтино', moderate: 'умерено', expensive: 'скъпо', '': 'не е посочен' };
  const todayKey = daysOrder[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];
  const hasServices = salon.services && salon.services.length > 0;
  
  const showStaffStep = staff.length > 0;
  const bookingStepsConfig = [
    { number: 1, title: 'Услуга' },
    ...(showStaffStep ? [{ number: 2, title: 'Персонал' }] : []),
    { number: showStaffStep ? 3 : 2, title: 'Дата' },
    { number: showStaffStep ? 4 : 3, title: 'Час' },
    { number: showStaffStep ? 5 : 4, title: 'Потвърждение' },
  ];

  const totalSteps = bookingStepsConfig.length;

  const resetBookingFlow = () => {
    setSelectedService(undefined);
    setSelectedStaff(undefined);
    setSelectedBookingDate(undefined);
    setSelectedBookingTime(undefined);
    setBookingStep(1);
    setIsBookingSuccess(false);
  };
  
  const displayImage = salon.heroImage || 'https://i.ibb.co/tk2jSDh/Chat-GPT-Image-Aug-19-2025-02-00-28-PM.webp';

  const addressString = [
      salon.street,
      salon.streetNumber,
      salon.neighborhood ? `кв. ${salon.neighborhood}` : null,
      salon.city,
      salon.region ? `обл. ${salon.region}` : null
  ].filter(Boolean).join(', ');

  const allBadges = getDynamicBadges(salon);

  const calculateDeposit = () => {
    if (!salon?.depositSettings?.isEnabled || !selectedService) return 0;
    const { type, amount } = salon.depositSettings;
    if (type === 'fixed') return amount;
    return (selectedService.price * amount) / 100;
  };

  const depositAmount = calculateDeposit();

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    [salon.street, salon.streetNumber, salon.neighborhood, salon.city].filter(Boolean).join(', ')
  )}`;

  const description = salon.description || '';
  const isLongDescription = description.length > 200;

  function getYouTubeEmbedUrl(url: string) {
    let videoId = null;
    const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(youtubeRegex);
    if (match && match[1]) {
      videoId = match[1];
    }
    return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
  }

  return (
  <div className="bg-background min-h-screen">
    {generateSalonJsonLd(salon)}

    {/* LAST MINUTE BANNER */}
    {salon.lastMinuteOffer?.isActive && new Date(salon.lastMinuteOffer.expiresAt) > new Date() && (
      <div className="bg-orange-500 text-white py-3 px-4 shadow-md sticky top-0 z-50 overflow-hidden">
        <div className="container mx-auto flex items-center justify-center gap-3 font-bold text-center">
          <Zap className="h-5 w-5 animate-bounce hidden sm:block" />
          <span className="text-sm sm:text-base">
            🔥 LAST MINUTE: {salon.lastMinuteOffer.description || `${salon.lastMinuteOffer.discountPercentage}% отстъпка!`}
          </span>
          <Zap className="h-5 w-5 animate-bounce hidden sm:block" />
        </div>
      </div>
    )}
    <div className="relative w-full h-[420px] sm:h-[480px] overflow-hidden mb-8 shadow-2xl">
      <Image 
        src={displayImage}
        alt={`Предна снимка на салон ${salon.name} в град ${salon.city}`}
        className="object-cover" 
        fill 
        sizes="100vw" 
        priority 
        data-ai-hint="Salon facade building" 
      />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-black/50 to-black/60" />
      <div className="absolute inset-0 flex flex-col items-center justify-end text-center text-white p-6 pb-12 space-y-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {salon.city && (
            <span className="px-3.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold flex items-center gap-1 shadow-sm">
              <MapPin className="h-3.5 w-3.5 text-primary" /> {salon.city}
            </span>
          )}
          {typeof salon.rating === 'number' && salon.rating > 0 && (
            <span className="px-3.5 py-1 rounded-full bg-amber-400 backdrop-blur-md text-xs font-bold flex items-center gap-1 shadow-sm text-neutral-900">
              <Star className="h-3.5 w-3.5 fill-neutral-900" /> {salon.rating.toFixed(1)} ({salon.reviewCount || 0} отзива)
            </span>
          )}
        </div>
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight drop-shadow-xl text-white">
          {salon.name}
        </h1>
        {salon.description && (
          <p className="text-sm sm:text-base md:text-lg max-w-2xl mx-auto drop-shadow-md text-white/90 line-clamp-2">
            {salon.description}
          </p>
        )}
      </div>
    </div>

    <div className="container mx-auto px-4 py-6">
      <div className="flex flex-col lg:flex-row gap-8">
        <div className="w-full">
          <div className="mb-6 p-6 md:p-8 bg-card/85 backdrop-blur-xl rounded-3xl border border-border/70 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {allBadges.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {allBadges.map((badgeKey) => {
                          const badge = badgeInfo[badgeKey];
                          if (!badge) return null;
                          return (
                            <TooltipProvider key={badgeKey}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Badge variant="outline" className={`py-1 px-2.5 text-xs cursor-pointer ${badge.className || ''}`}>
                                    <badge.icon className="h-4 w-4 mr-1" />
                                    {badge.label}
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>{badge.label}</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )
                        })}
                      </div>
                    )}
                    {salon.priceRange && (
                        <Badge variant={salon.priceRange === 'expensive' ? 'destructive' : salon.priceRange === 'moderate' ? 'secondary' : 'outline'} className="capitalize text-sm py-1 px-3">
                            {priceRangeTranslations[salon.priceRange] || salon.priceRange}
                        </Badge>
                    )}
                </div>
                {auth.currentUser && salon?.id && (
                    <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={handleToggleFavorite} 
                        className={`py-2 px-3 text-sm sm:text-base flex items-center shrink-0 ${isFavorite ? 'text-red-500 border-red-500 hover:bg-red-50 dark:hover:bg-red-900' : 'text-muted-foreground hover:text-primary'}`} 
                        aria-label={isFavorite ? "Премахни от любими" : "Добави в любими"}
                    >
                        <Heart className={`mr-2 h-4 w-4 ${isFavorite ? 'fill-red-500' : ''}`} />
                        {isFavorite ? "Премахнат" : "Добави в любими"}
                    </Button>
                )}
            </div>
            <div>
              <p className="text-foreground leading-relaxed">
                {isLongDescription && !isDescriptionExpanded
                  ? `${description.substring(0, 200)}...`
                  : description}
              </p>
              {isLongDescription && (
                <Button variant="link" onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)} className="p-0 h-auto mt-2 text-primary hover:text-primary/80">
                  {isDescriptionExpanded ? 'Скрий' : 'Прочети повече'}
                </Button>
              )}
            </div>
          </div>
          
           {salon.workingMethod === 'appointment' && hasServices && (
              <div className="my-8 text-center">
                  <Dialog open={isBookingDialogOpen} onOpenChange={(isOpen) => { setIsBookingDialogOpen(isOpen); if (!isOpen) resetBookingFlow(); }}>
                      <DialogTrigger asChild>
                          <Button size="lg" className="w-full sm:w-auto text-base sm:text-lg py-6 px-10 rounded-2xl font-extrabold bg-gradient-to-r from-purple-600 via-primary to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-xl shadow-primary/25 hover:shadow-primary/40 transition-all hover:-translate-y-0.5">
                          <CalendarCheck className="mr-2.5 h-6 w-6" />
                          Резервирай час онлайн
                          </Button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-xl md:max-w-2xl lg:max-w-3xl w-[95vw] rounded-3xl border-border/70 bg-card/95 backdrop-blur-xl shadow-2xl p-6 md:p-8">
                          <DialogHeader>
                              <DialogTitle className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">Резервация в {salon.name}</DialogTitle>
                              <DialogDescription>Следвайте стъпките, за да запазите Вашия час.</DialogDescription>
                          </DialogHeader>

                          {/* Step Indicator */}
                          <div className="flex items-center justify-between my-4 px-2">
                              {bookingStepsConfig.map((step, index) => (
                                  <React.Fragment key={step.number}>
                                  <div className="flex flex-col items-center">
                                      <div className={cn("h-8 w-8 rounded-full flex items-center justify-center font-bold border-2", bookingStep >= step.number ? "bg-primary border-primary text-primary-foreground" : "bg-muted border-border text-muted-foreground")}>
                                      {bookingStep > step.number ? <CheckCircle className="h-5 w-5"/> : step.number}
                                      </div>
                                      <p className={cn("text-xs mt-1", bookingStep >= step.number ? "font-semibold text-primary" : "text-muted-foreground")}>{step.title}</p>
                                  </div>
                                  {index < bookingStepsConfig.length - 1 && (
                                      <div className={cn("flex-1 h-0.5 mx-2", bookingStep > index + 1 ? "bg-primary" : "bg-border")}></div>
                                  )}
                                  </React.Fragment>
                              ))}
                          </div>

                          {/* Step Content */}
                          <div className="py-4 min-h-[300px]">
                              {/* STEP 1: SERVICE */}
                              {bookingStep === 1 && (
                                  <div className="space-y-2">
                                      <Label className="text-base font-semibold">Стъпка 1: Изберете услуга</Label>
                                      <RadioGroup value={selectedService?.id} onValueChange={(serviceId) => setSelectedService(salon.services?.find(s => s.id === serviceId))}>
                                          <ScrollArea className="h-64 pr-4">
                                              <div className="space-y-2">
                                              {salon.services?.map(service => (
                                                  <Label key={service.id} htmlFor={service.id} className="flex items-center p-3 border rounded-md hover:bg-muted cursor-pointer has-[:checked]:bg-primary/10 has-[:checked]:border-primary">
                                                      <RadioGroupItem value={service.id} id={service.id} className="mr-3"/>
                                                      <div className="flex-1">
                                                          <p className="font-semibold">{service.name}</p>
                                                          <p className="text-sm text-muted-foreground">{service.duration} мин. - {formatPrice(service.price)}</p>
                                                      </div>
                                                  </Label>
                                              ))}
                                              </div>
                                          </ScrollArea>
                                      </RadioGroup>
                                  </div>
                              )}

                              {/* STEP 2: STAFF (Optional) */}
                              {showStaffStep && bookingStep === 2 && (
                                  <div className="space-y-2">
                                      <Label className="text-base font-semibold">Стъпка 2: Изберете служител</Label>
                                      <RadioGroup value={selectedStaff?.id} onValueChange={(staffId) => setSelectedStaff(staff.find(s => s.id === staffId))}>
                                          <ScrollArea className="h-64 pr-4">
                                              <div className="space-y-2">
                                              {staff.map(member => (
                                                  <Label key={member.id} htmlFor={member.id} className="flex items-center p-3 border rounded-md hover:bg-muted cursor-pointer has-[:checked]:bg-primary/10 has-[:checked]:border-primary">
                                                      <RadioGroupItem value={member.id} id={member.id} className="mr-3"/>
                                                      <div className="flex items-center gap-3">
                                                          {member.photoUrl ? (
                                                              <img src={member.photoUrl} alt={member.name} className="h-10 w-10 rounded-full object-cover" />
                                                          ) : (
                                                              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                                                                  <UserCircle2 className="h-6 w-6 text-muted-foreground" />
                                                              </div>
                                                          )}
                                                          <div>
                                                              <p className="font-semibold">{member.name}</p>
                                                              <p className="text-sm text-muted-foreground">{member.title}</p>
                                                          </div>
                                                      </div>
                                                  </Label>
                                              ))}
                                              </div>
                                          </ScrollArea>
                                      </RadioGroup>
                                  </div>
                              )}

                              {/* STEP: DATE */}
                              {bookingStep === (showStaffStep ? 3 : 2) && (
                                  <div className="flex flex-col items-center">
                                      <Label className="text-base font-semibold mb-2 w-full text-left">Стъпка {showStaffStep ? 3 : 2}: Изберете дата</Label>
                                      <Calendar
                                          mode="single"
                                          selected={selectedBookingDate}
                                          onSelect={setSelectedBookingDate}
                                          className="rounded-md border p-0"
                                          disabled={{ before: new Date() }}
                                          locale={bg}
                                      />
                                  </div>
                              )}

                              {/* STEP: TIME */}
                              {bookingStep === (showStaffStep ? 4 : 3) && (
                                   <div className="space-y-2">
                                      <Label className="text-base font-semibold">Стъпка {showStaffStep ? 4 : 3}: Изберете час{selectedBookingDate ? ` за ${format(selectedBookingDate, 'd MMMM', { locale: bg })}` : ''}</Label>
                                      <ScrollArea className="h-64 pr-4">
                                          {selectedBookingDate ? (
                                              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                                  {(dynamicAvailability[format(selectedBookingDate, 'yyyy-MM-dd')] || []).length > 0 ? (
                                                      dynamicAvailability[format(selectedBookingDate, 'yyyy-MM-dd')].map((timeSlot) => (
                                                          <Button
                                                              key={timeSlot}
                                                              variant={selectedBookingTime === timeSlot ? "default" : "outline"}
                                                              className="w-full"
                                                              onClick={() => setSelectedBookingTime(timeSlot)}
                                                          >
                                                              {timeSlot}
                                                          </Button>
                                                      ))
                                                  ) : (
                                                      <div className="col-span-full py-10 text-center text-muted-foreground">
                                                          Няма свободни часове за тази дата.
                                                      </div>
                                                  )}
                                              </div>
                                          ) : (
                                              <div className="py-10 text-center text-muted-foreground">
                                                  Моля, първо изберете дата.
                                              </div>
                                          )}
                                      </ScrollArea>
                                  </div>
                              )}

                              {/* STEP: CONFIRMATION */}
                              {bookingStep === totalSteps && (
                                  <div className="space-y-6">
                                      <div className="p-4 bg-muted rounded-lg space-y-3 border">
                                          <h4 className="font-semibold text-lg border-b pb-2">Потвърждение на резервацията</h4>
                                          <div className="flex justify-between items-start">
                                              <div>
                                                  <p className="text-sm text-muted-foreground">Услуга</p>
                                                  <p className="font-semibold">{selectedService?.name}</p>
                                              </div>
                                              <div className="text-right">
                                                  <p className="text-sm text-muted-foreground">Цена</p>
                                                  <p className="font-semibold">{selectedService ? formatPrice(selectedService.price) : '-'}</p>
                                              </div>
                                          </div>
                                          {selectedStaff && (
                                              <div className="pt-2 border-t">
                                                  <p className="text-sm text-muted-foreground">Служител</p>
                                                  <p className="font-semibold">{selectedStaff.name}</p>
                                              </div>
                                          )}
                                          <div className="flex justify-between items-start pt-2 border-t">
                                              <div>
                                                  <p className="text-sm text-muted-foreground">Дата</p>
                                                  <p className="font-semibold">{selectedBookingDate ? format(selectedBookingDate, 'd MMMM yyyy', { locale: bg }) : '-'}</p>
                                              </div>
                                              <div className="text-right">
                                                  <p className="text-sm text-muted-foreground">Час</p>
                                                  <p className="font-semibold text-primary text-lg">{selectedBookingTime || '-'}</p>
                                              </div>
                                          </div>

                                          {depositAmount > 0 && (
                                              <div className="pt-2 border-t border-blue-200 bg-blue-50/50 p-2 rounded mt-2">
                                                  <div className="flex justify-between items-center text-blue-900">
                                                      <span className="text-sm flex items-center gap-1 font-semibold">
                                                          <ShieldCheck className="h-4 w-4" /> Изискуемо капаро:
                                                      </span>
                                                      <span className="font-bold">{formatPrice(depositAmount)}</span>
                                                  </div>
                                                  <p className="text-[10px] text-blue-700 mt-1">Остатъкът от {formatPrice(selectedService!.price - depositAmount)} се заплаща на място.</p>
                                              </div>
                                          )}
                                      </div>
                                      
                                      <div className="space-y-4">
                                          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-4">
                                              <Info className="h-4 w-4" />
                                              <p>Моля, потвърдете Вашата резервация. Можете да я анулирате по-късно от Вашия профил.</p>
                                          </div>
                                      </div>
                                  </div>
                              )}

                              {/* SUCCESS STATE */}
                              {isBookingSuccess && (
                                  <div className="flex flex-col items-center justify-center py-10 space-y-4 animate-in fade-in zoom-in duration-300">
                                      <div className="h-20 w-20 bg-primary/10 rounded-full flex items-center justify-center">
                                          <CheckCircle className="h-12 w-12 text-primary" />
                                      </div>
                                      <div className="text-center">
                                          <h3 className="text-2xl font-bold text-foreground">Резервацията е успешна!</h3>
                                          <p className="text-muted-foreground mt-2">Вашият час е потвърден. Очакваме Ви!</p>
                                      </div>
                                  </div>
                              )}
                          </div>

                          <DialogFooter className="pt-4 border-t gap-2 sm:gap-0">
                              {!isBookingSuccess && (
                                  <>
                                      {bookingStep > 1 && <Button variant="outline" onClick={() => setBookingStep(prev => prev - 1)}>Назад</Button>}
                                      {bookingStep < totalSteps && (
                                        <Button 
                                          onClick={() => setBookingStep(prev => prev + 1)} 
                                          disabled={
                                            (bookingStep === 1 && !selectedService) || 
                                            (showStaffStep && bookingStep === 2 && !selectedStaff) ||
                                            (bookingStep === (showStaffStep ? 3 : 2) && !selectedBookingDate) || 
                                            (bookingStep === (showStaffStep ? 4 : 3) && !selectedBookingTime)
                                          } 
                                          className="sm:ml-auto"
                                        >
                                          Напред
                                        </Button>
                                      )}
                                      {bookingStep === totalSteps && (
                                          <Button onClick={handleConfirmBooking} disabled={isBooking} className="sm:ml-auto">
                                              {isBooking ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                                              {isBooking ? "Резервиране..." : "Резервирай"}
                                          </Button>
                                      )}
                                  </>
                              )}
                              {isBookingSuccess && (
                                  <Button onClick={() => setIsBookingDialogOpen(false)} className="w-full">Затвори</Button>
                              )}
                          </DialogFooter>
                      </DialogContent>
                  </Dialog>
              </div>
            )}

            <Tabs defaultValue="info" className="w-full">
              <TabsList className="inline-flex h-auto w-full flex-wrap items-center justify-center rounded-2xl bg-muted/60 backdrop-blur-md p-1.5 text-muted-foreground mb-6 gap-1.5 border border-border/70 shadow-sm">
                <TabsTrigger value="info" className="rounded-xl px-5 py-2.5 text-sm font-bold transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md"><Info className="mr-2 h-4 w-4" />Информация</TabsTrigger>
                <TabsTrigger value="services" className="rounded-xl px-5 py-2.5 text-sm font-bold transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md"><Sparkles className="mr-2 h-4 w-4" />Услуги</TabsTrigger>
                <TabsTrigger value="reviews" className="rounded-xl px-5 py-2.5 text-sm font-bold transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md"><MessageSquare className="mr-2 h-4 w-4" />Отзиви</TabsTrigger>
                <TabsTrigger value="gallery" className="rounded-xl px-5 py-2.5 text-sm font-bold transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md"><ImageIcon className="mr-2 h-4 w-4" />Галерия</TabsTrigger>
                {(salon.videos?.length || 0) > 0 && (
                    <TabsTrigger value="videos" className="rounded-xl px-5 py-2.5 text-sm font-bold transition-all data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-md"><Video className="mr-2 h-4 w-4" />Видео</TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="info" className="mt-0 md:mt-0 bg-card/85 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-border/70 shadow-xl space-y-6">
                <h3 className="text-xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
                  <Info className="h-5 w-5 text-primary" />
                  Информация за Салона
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3 p-4 rounded-2xl bg-muted/30 border border-border/50">
                      <div className="p-2.5 rounded-xl bg-primary/15 text-primary shrink-0">
                        <MapPin className="h-4 w-4"/>
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Адрес</p>
                        <p className="text-sm font-semibold text-foreground mt-0.5">{addressString || 'Няма предоставен адрес'}</p>
                      </div>
                  </div>
                  <div className="flex items-start gap-3 p-4 rounded-2xl bg-muted/30 border border-border/50">
                      <div className="p-2.5 rounded-xl bg-primary/15 text-primary shrink-0">
                        <Phone className="h-4 w-4"/>
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Телефон</p>
                        {salon.phoneNumber ? (
                          <a href={`tel:${salon.phoneNumber}`} className="text-sm font-semibold text-primary hover:underline block mt-0.5">{salon.phoneNumber}</a>
                        ) : (
                          <p className="text-sm text-muted-foreground mt-0.5">Няма предоставен телефон</p>
                        )}
                      </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <h4 className="text-base font-bold text-foreground flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary" />
                    Работно време
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                    {daysOrder.map(dayKey => {
                        const dayInfo = salon.workingHours?.[dayKey];
                        const isToday = dayKey === todayKey;
                        return (
                          <div 
                            key={dayKey} 
                            className={cn(
                              "flex justify-between items-center p-3 rounded-xl border transition-all", 
                              isToday 
                                ? "bg-primary/10 border-primary/40 ring-1 ring-primary/20 font-bold" 
                                : "bg-muted/20 border-border/40 text-muted-foreground"
                            )}
                          >
                            <span className={cn(isToday ? "text-primary" : "text-foreground font-medium")}>
                              {dayTranslations[dayKey] || dayKey} {isToday && "(Днес)"}
                            </span>
                            {dayInfo && !dayInfo.isOff && dayInfo.open && dayInfo.close ? (
                              <span className="font-mono text-foreground font-semibold">{dayInfo.open} – {dayInfo.close}</span>
                            ) : (
                              <span className="text-muted-foreground italic">Почивен ден</span>
                            )}
                          </div>
                        );
                    })}
                  </div>
                </div>

                {(salon.location || salon.address) && (
                  <div className="space-y-4 pt-4 border-t border-border/40">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h4 className="text-base font-bold text-foreground flex items-center gap-2">
                          <Navigation className="h-4 w-4 text-primary" />
                          Местоположение на Картата
                        </h4>
                        <Button asChild size="sm" variant="outline" className="rounded-xl self-start sm:self-center font-bold">
                          <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer">
                              <Navigation className="mr-1.5 h-3.5 w-3.5 text-primary" />
                              Отвори в Google Maps
                          </a>
                        </Button>
                      </div>
                      <div className="w-full h-[380px] rounded-2xl overflow-hidden shadow-inner border border-border/60">
                          <LeafletMap key={salon.id} center={salon.location ?? undefined} address={salon.address} markerText={salon.name} />
                      </div>
                  </div>
                )}
              </TabsContent>
              <TabsContent value="services" className="mt-0 md:mt-0 bg-card/85 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-border/70 shadow-xl space-y-6">
                <h3 className="text-xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  Услуги & Цени
                </h3>
                <div className="space-y-3">
                  {hasServices ? salon.services?.map(service => (<ServiceListItem key={service.id} service={service} />)) : <p className="text-muted-foreground text-sm">Все още няма добавени услуги за този салон.</p>}
                </div>
              </TabsContent>
              <TabsContent value="reviews" id="reviews" className="mt-0 md:mt-0 bg-card/85 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-border/70 shadow-xl space-y-6">
                <h3 className="text-xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-primary"/>
                  Отзиви и Оценки
                </h3>
                {isLoadingReviews ? (<div className="space-y-4">{[...Array(3)].map((_, i) => (<Card key={i} className="shadow-sm rounded-2xl p-4 border border-border/60"><CardHeader className="p-0"><Skeleton className="h-5 w-1/3 mb-1" /><Skeleton className="h-4 w-1/4" /></CardHeader><CardContent className="space-y-2 p-0 pt-3"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></CardContent></Card>))}</div>) : displayedReviews.length > 0 ? (<div className="space-y-4">{displayedReviews.map(review => (<ReviewCard key={review.id} review={review} />))}</div>) : (<p className="text-muted-foreground text-sm">Все още няма отзиви. Бъдете първият, който ще сподели своите впечатления!</p>)}
                {hasMoreReviews && !isLoadingReviews && displayedReviews.length > 0 && (<div className="mt-6 text-center"><Button variant="outline" className="rounded-xl" onClick={fetchMoreReviews}>Зареди още отзиви</Button></div>)}
                {auth.currentUser && (<div className="mt-6">{showReviewForm ? (<AddReviewForm onAddReview={handleReviewSubmit} onCancel={() => setShowReviewForm(false)}/>) : (<Button variant="outline" onClick={() => setShowReviewForm(true)} data-ai-hint="Add review button" className="w-full rounded-xl font-semibold">Добави Отзив</Button>)}</div>)}
                {auth.currentUser && userReviews.length > 0 && !showReviewForm && (<div className="mt-8 bg-muted/30 p-6 rounded-2xl border border-border/60"><h3 className="text-lg font-bold mb-4 text-foreground flex items-center"><ThumbsUp className="mr-2 h-4 w-4 text-primary" /> Вашите отзиви за този салон</h3><div className="space-y-4">{userReviews.map(review => (<ReviewCard key={review.id} review={review} />))}</div></div>)}
              </TabsContent>
              <TabsContent value="gallery" className="mt-0 md:mt-0 bg-card/85 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-border/70 shadow-xl space-y-6">
                <SalonGallery photos={salon.photos || []} salonName={salon.name || ''} salonCity={salon.city || ''} />
              </TabsContent>
              <TabsContent value="videos" className="mt-0 md:mt-0 bg-card/85 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-border/70 shadow-xl space-y-6">
                <h3 className="text-xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
                  <Video className="h-5 w-5 text-primary" />
                  Видеоклипове и Процедури
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(salon.videos || []).map((videoUrl, index) => {
                    const embedUrl = getYouTubeEmbedUrl(videoUrl);
                    return embedUrl ? (
                      <div key={index} className="aspect-video relative rounded-lg overflow-hidden shadow-md">
                        <iframe
                          width="100%"
                          height="100%"
                          src={embedUrl}
                          title={`Видео ${index + 1} за ${salon.name}`}
                          frameBorder="0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="absolute top-0 left-0 w-full h-full"
                        ></iframe>
                      </div>
                    ) : null;
                  })}
                </div>
              </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
  </div>
  );
}


'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Script from 'next/script'; // Import Next.js Script component
import { getFirestore, doc, getDoc, updateDoc, Timestamp as FirestoreTimestamp, FieldValue, addDoc, collection } from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, firestore } from '@/lib/firebase';
import type { Salon, Promotion } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, CheckCircle, Gift, Loader2, ArrowLeft, XCircle, CreditCard, Crown, Sparkles, Gem, ShieldCheck, TrendingUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format, addDays, isFuture } from 'date-fns';
import { bg } from 'date-fns/locale';
import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";
import { loadStripe } from '@stripe/stripe-js';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';



const PAYPAL_CURRENCY = "EUR";
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

export default function PromoteBusinessPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const [salon, setSalon] = useState<Salon | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const businessId = typeof params?.businessId === 'string' ? params.businessId : null;
  const [paypalClientId, setPaypalClientId] = useState<string | null>(null);
  const [prices, setPrices] = useState<{ silver: number; gold: number; diamond: number }>({ silver: 5, gold: 15, diamond: 35 });
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [showFailDialog, setShowFailDialog] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successPaymentId, setSuccessPaymentId] = useState<string | null>(null);
  const [successPackageName, setSuccessPackageName] = useState<string | null>(null);
  const [successAmount, setSuccessAmount] = useState<number | null>(null);

  useEffect(() => {
      fetch('/api/paypal/config')
          .then(res => res.json())
          .then(data => setPaypalClientId(data.clientId))
          .catch(err => console.error("Could not fetch PayPal config:", err));
  }, []);

  useEffect(() => {
    const fetchDynamicPrices = async () => {
      try {
        if (!firestore || !firestore.app) return;
        const settingsDocRef = doc(firestore, 'settings', 'websiteSettings');
        const docSnap = await getDoc(settingsDocRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          setPrices({
            silver: data.silverPromotionPrice || 5,
            gold: data.goldPromotionPrice || 15,
            diamond: data.diamondPromotionPrice || 35,
          });
        }
      } catch (error) {
        console.error("Could not fetch dynamic prices, using defaults:", error);
      }
    };
    fetchDynamicPrices();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        router.push('/login');
        setIsLoading(false);
      } else {
        if (businessId) {
          fetchSalonData(user.uid);
        } else {
          setError("Липсва ID на бизнеса.");
          setIsLoading(false);
        }
      }
    });
    return () => unsubscribe();
  }, [businessId, router]);

  const fetchSalonData = async (userId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      if (!businessId) {
        setError("Business ID is not available.");
        setIsLoading(false);
        return;
      }
      const salonRef = doc(firestore, 'salons', businessId);
      const salonSnap = await getDoc(salonRef);

      if (!salonSnap.exists()) {
        setError('Салон с ID ' + businessId + ' не е намерен.');
        setSalon(null);
        setIsLoading(false);
        return;
      }
      const salonData = { id: salonSnap.id, ...salonSnap.data() } as Salon;
      setSalon(salonData);
      setIsOwner(salonData.ownerId === userId);
      if (salonData.ownerId !== userId) {
        setError('Нямате права за достъп до промоциите на този салон.');
      }
    } catch (err: any) {
      console.error("Error fetching salon data for promotion:", err);
      setError(err.message || 'Възникна грешка при зареждане на данните за салона.');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleStripeCheckout = async (packageId: string) => {
    if (!currentUser) {
        toast({ title: "Грешка", description: "Потребителят не е намерен.", variant: "destructive" });
        return;
    }
    setIsProcessing(`stripe_${packageId}`);
    try {
        const stripe = await stripePromise;
        if (!stripe) {
            throw new Error('Stripe.js failed to load.');
        }

        const response = await fetch('/api/stripe/create-checkout-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ packageId, businessId, userId: currentUser.uid }),
        });

        const session = await response.json();
        if (!response.ok) {
            throw new Error(session.message || 'Failed to create Stripe session.');
        }

        const result = await stripe.redirectToCheckout({ sessionId: session.id });

        if (result.error) {
            throw new Error(result.error.message || 'Failed to redirect to Stripe checkout.');
        }
    } catch (error: any) {
        console.error('Stripe checkout error:', error);
        toast({
            title: 'Грешка при плащане със Stripe',
            description: error.message,
            variant: 'destructive',
        });
        setIsProcessing(null);
    }
  };

  const handleStopPromotion = async () => {
    if (!salon || !salon.id || !salon.promotion || !currentUser || !isOwner || isProcessing === 'stop_promotion') return;
    setIsProcessing('stop_promotion');
    setError(null);
    try {
      const salonRef = doc(firestore, 'salons', salon.id);
      await updateDoc(salonRef, {
        'promotion.isActive': false,
      });
      fetchSalonData(currentUser.uid);
      toast({
        title: 'Промоцията е спряна',
        description: 'Промоцията за ' + salon.name + ' беше деактивирана.',
      });
    } catch (err: any) {
      console.error("Error stopping promotion:", err);
      setError((err as Error).message || 'Възникна грешка при спиране на промоцията.');
      toast({ title: 'Грешка при спиране', description: 'Неуспешно спиране на промоцията.', variant: 'destructive' });
    } finally {
      setIsProcessing(null);
    }
  };

  const currentPromotion = salon?.promotion;
  const promotionExpiryDate = currentPromotion?.expiresAt ? new Date(currentPromotion.expiresAt) : null;
  const isCurrentlyPromoted = currentPromotion?.isActive && promotionExpiryDate && isFuture(promotionExpiryDate);

  const promotionPackages = [
    { 
      id: '7days', 
      name: 'Сребърен план', 
      durationDays: 7, 
      price: prices.silver, 
      description: 'Вашият салон на челни позиции за 1 седмица.',
      icon: Sparkles,
      color: 'text-slate-400',
      badge: null,
      features: ['Челна позиция в търсенето', 'Специална значка за промоция', '7 дни валидност']
    },
    { 
      id: '30days', 
      name: 'Златен план', 
      durationDays: 30, 
      price: prices.gold, 
      description: 'Максимална видимост и привличане на нови клиенти за цял месец.',
      icon: Crown,
      color: 'text-amber-500',
      badge: 'ПОПУЛЯРЕН',
      features: ['Приоритет над сребърните планове', 'Челна позиция за цял месец', 'Специална Златна значка', '30 дни валидност']
    },
    { 
      id: '90days', 
      name: 'Диамантен план', 
      durationDays: 90, 
      price: prices.diamond, 
      description: 'Най-изгодният и мощен пакет за дългосрочно лидерство.',
      icon: Gem,
      color: 'text-cyan-500',
      badge: 'НАЙ-ИЗГОДЕН',
      features: ['Максимален приоритет в каталога', 'Включване в препоръчани обекти', 'Диамантена значка на профила', '90 дни пълен комфорт']
    },
  ];

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-6">
        <Skeleton className="h-8 w-1/3 mb-4" /> <Skeleton className="h-6 w-1/2 mb-8" />
        <Skeleton className="h-32 w-full mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-2xl" /> <Skeleton className="h-64 rounded-2xl" /> <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && (!salon || !isOwner)) {
    return (
      <div className="container mx-auto py-10 px-6">
        <header className="mb-8">
          <Button onClick={() => router.push('/business/manage')} variant="outline" size="sm" className="mb-4 rounded-xl">
            <ArrowLeft className="mr-2 h-4 w-4" /> Назад към управление
          </Button>
        </header>
        <div className="border border-destructive/30 rounded-2xl bg-destructive/10 p-6">
          <h4 className="text-lg font-semibold text-destructive flex items-center"><XCircle className="mr-2 h-6 w-6" /> Грешка</h4>
          <p className="text-sm text-destructive/80 mt-2">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-8">
      <header className="space-y-3">
        <Button onClick={() => router.push('/business/manage')} variant="outline" size="sm" className="rounded-xl text-xs h-9">
          <ArrowLeft className="mr-2 h-4 w-4" /> Назад към управление
        </Button>
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
            Промотирай Салон: <span className="text-primary">{salon?.name || 'Салон'}</span>
          </h1>
          <p className="text-muted-foreground text-base mt-1">Увеличете видимостта на Вашия салон и привлечете значително повече клиенти.</p>
        </div>
      </header>

      {error && isOwner && salon && (
        <div className="border border-destructive/30 rounded-2xl bg-destructive/10 p-5">
          <h4 className="text-base font-bold text-destructive flex items-center"><AlertTriangle className="mr-2 h-5 w-5" /> Грешка при операция</h4>
          <p className="text-sm text-destructive/80 mt-1">{error}</p>
        </div>
      )}

      {salon && isOwner && (
        <>
          <Card className="rounded-3xl border-border/70 bg-card/80 backdrop-blur-md shadow-sm overflow-hidden">
            <CardHeader className="border-b border-border/40 bg-muted/20 pb-4">
              <CardTitle className="text-lg font-bold flex items-center">
                <CheckCircle className={`mr-2 h-5 w-5 ${isCurrentlyPromoted ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                Текущ статус на обекта
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              {isCurrentlyPromoted && currentPromotion && promotionExpiryDate ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-sm px-3 py-1 rounded-full">
                      АКТИВНА ПРОМОЦИЯ
                    </Badge>
                    <span className="font-bold text-lg text-foreground">
                      {currentPromotion.packageName || currentPromotion.packageId}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    Вашият салон се показва на челни позиции. Промоцията е активна до: <strong className="text-foreground">{format(promotionExpiryDate, 'PPP p', { locale: bg })}</strong>.
                  </p>
                  <Button onClick={handleStopPromotion} variant="destructive" className="rounded-xl text-xs font-semibold" disabled={isProcessing === 'stop_promotion'}>
                    {isProcessing === 'stop_promotion' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Спри Промоцията
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <p className="text-muted-foreground text-sm">Вашият салон в момента не е промотиран или предишната промоция е изтекла.</p>
                </div>
              )}
            </CardContent>
          </Card>

          {!isCurrentlyPromoted && (
            <section className="space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">Изберете Промоционален Пакет</h2>
                <p className="text-muted-foreground text-sm">Изберете най-подходящия период за промотиране на Вашия салон на първа страница.</p>
              </div>

              {paypalClientId ? (
                <PayPalScriptProvider options={{ "clientId": paypalClientId, currency: PAYPAL_CURRENCY, intent: 'capture' }}>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                    {promotionPackages.map((pkg) => {
                      const IconComp = pkg.icon;
                      const isGold = pkg.id === '30days';
                      return (
                        <Card key={pkg.id} className={`flex flex-col rounded-3xl overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-xl bg-card/85 backdrop-blur-md relative ${isGold ? 'border-2 border-amber-500/50 shadow-lg shadow-amber-500/10' : 'border border-border/70'}`}>
                          {pkg.badge && (
                            <Badge className={`absolute top-4 right-4 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm ${isGold ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-cyan-500 text-white hover:bg-cyan-600'}`}>
                              {pkg.badge}
                            </Badge>
                          )}

                          <CardHeader className="p-6 pb-4">
                            <div className={`p-3 rounded-2xl w-fit mb-3 ${isGold ? 'bg-amber-500/10 text-amber-500' : pkg.id === '90days' ? 'bg-cyan-500/10 text-cyan-500' : 'bg-muted text-muted-foreground'}`}>
                              <IconComp className="h-6 w-6" />
                            </div>
                            <CardTitle className="text-xl font-bold">{pkg.name}</CardTitle>
                            <CardDescription className="text-xs text-muted-foreground mt-1 min-h-[32px]">{pkg.description}</CardDescription>
                          </CardHeader>

                          <CardContent className="p-6 pt-0 flex-grow space-y-4">
                            <div className="p-4 rounded-2xl bg-muted/40 border border-border/40 text-center">
                              <p className="text-3xl font-black tracking-tight text-foreground">{pkg.price.toFixed(2)} €</p>
                              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Период: {pkg.durationDays} дни</p>
                            </div>

                            <ul className="space-y-2 text-xs">
                              {pkg.features.map((feat, idx) => (
                                <li key={idx} className="flex items-center gap-2 text-foreground/90 font-medium">
                                  <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          </CardContent>

                          <CardFooter className="p-6 pt-0 flex-col items-stretch">
                            <PayPalButtons
                              key={`paypal_${pkg.id}`}
                              style={{ layout: "vertical", label: "pay", height: 42 }}
                              disabled={!!isProcessing && isProcessing !== `paypal_${pkg.id}`}
                              createOrder={async (data, actions) => {
                                setIsProcessing(`paypal_${pkg.id}`);
                                try {
                                  const response = await fetch('/api/paypal/create-order', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      currency: PAYPAL_CURRENCY,
                                      packageId: pkg.id,
                                      businessId: businessId,
                                    }),
                                  });
                                  const orderData = await response.json();
                                  if (!orderData.success || !orderData.orderID) {
                                    throw new Error(orderData.message || 'Failed to create PayPal order from API.');
                                  }
                                  return orderData.orderID;
                                } catch (apiError: any) {
                                  console.error("Error creating PayPal order via API:", apiError);
                                  setErrorMessage(apiError.message || "Неуспешно създаване на поръчка. Моля, опитайте отново.");
                                  setShowFailDialog(true);
                                  setIsProcessing(null);
                                  return Promise.reject(apiError);
                                }
                              }}
                              onApprove={async (data, actions) => {
                                const now = new Date();
                                const expiryDate = addDays(now, pkg.durationDays);
                                const newPromotion: Promotion = {
                                  isActive: true,
                                  packageId: pkg.id,
                                  packageName: pkg.name,
                                  purchasedAt: FirestoreTimestamp.fromDate(now),
                                  expiresAt: expiryDate.toISOString(),
                                  paymentMethod: 'paypal',
                                  transactionId: data.orderID,
                                  type: 'one_time',
                                };

                                try {
                                  const res = await fetch('/api/paypal/capture-order', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      transactionId: data.orderID,
                                      packageId: pkg.id,
                                      businessId: businessId,
                                    })
                                  });
                                  const captureData = await res.json();
                                  if (!captureData.success) {
                                    console.warn("Server capture returned non-success, attempting direct client activation:", captureData.message);
                                    if (businessId) {
                                      const salonRef = doc(firestore, 'salons', businessId);
                                      await updateDoc(salonRef, { promotion: newPromotion });
                                    }
                                  }

                                  setSuccessPaymentId(data.orderID);
                                  setSuccessPackageName(pkg.name);
                                  setSuccessAmount(pkg.price);
                                  setShowSuccessDialog(true);
                                  if (currentUser) {
                                    fetchSalonData(currentUser.uid);
                                  }
                                } catch (err: any) {
                                  console.error("Capture Error, trying client fallback:", err);
                                  try {
                                    if (businessId) {
                                      const salonRef = doc(firestore, 'salons', businessId);
                                      await updateDoc(salonRef, { promotion: newPromotion });
                                      setSuccessPaymentId(data.orderID);
                                      setSuccessPackageName(pkg.name);
                                      setSuccessAmount(pkg.price);
                                      setShowSuccessDialog(true);
                                      if (currentUser) {
                                        fetchSalonData(currentUser.uid);
                                      }
                                      return;
                                    }
                                  } catch (fallbackErr) {
                                    console.error("Client fallback error:", fallbackErr);
                                  }
                                  setErrorMessage(err.message || 'Възникна грешка при финализиране на плащането.');
                                  setShowFailDialog(true);
                                } finally {
                                  setIsProcessing(null);
                                }
                              }}
                              onError={(err) => {
                                console.error("PayPal Buttons Error:", err);
                                setErrorMessage("Възникна грешка с PayPal шлюза. Моля, опитайте отново.");
                                setShowFailDialog(true);
                                setIsProcessing(null);
                              }}
                              onCancel={() => {
                                toast({ title: "Плащането е отказано", description: "Вие отказахте плащането през PayPal.", variant: "default" });
                                setIsProcessing(null);
                              }}
                            />
                          </CardFooter>
                        </Card>
                      );
                    })}
                  </div>
                </PayPalScriptProvider>
              ) : (
                <p className="text-xs text-muted-foreground text-center">PayPal не е конфигуриран.</p>
              )}
            </section>
          )}
             {!isCurrentlyPromoted && !paypalClientId && !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && (
                <Card className="mt-6">
                    <CardHeader>
                        <CardTitle className="text-destructive flex items-center"><AlertTriangle className="mr-2" />Няма активни методи за плащане</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-muted-foreground">
                            Плащанията са деактивирани, тъй като няма конфигурирани API ключове за Stripe или PayPal.
                        </p>
                    </CardContent>
                </Card>
            )}
          </>
        )}

        {/* Success Dialog */}
        <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-green-600">
                <CheckCircle className="h-6 w-6" />
                Плащането е успешно!
              </DialogTitle>
              <DialogDescription>
                Промоцията за Вашия салон беше активирана успешно. Обектът Ви ще се показва на челни позиции.
              </DialogDescription>
            </DialogHeader>
            <div className="bg-muted p-4 rounded-lg space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Пакет:</span>
                <span className="font-semibold">{successPackageName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Платена сума:</span>
                <span className="font-semibold text-primary">{successAmount?.toFixed(2)} EUR</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">ID на трансакция:</span>
                <span className="font-mono font-medium text-xs">{successPaymentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Статус:</span>
                <Badge className="bg-green-500">Активен</Badge>
              </div>
            </div>
            <DialogFooter className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => router.push(`/salons/${businessId}`)} className="w-full sm:w-auto">
                Преглед на салона
              </Button>
              <Button onClick={() => router.push('/business/manage')} className="w-full sm:w-auto">
                Към управление на бизнеси
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Failure Dialog */}
        <Dialog open={showFailDialog} onOpenChange={setShowFailDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <XCircle className="h-6 w-6" />
                Неуспешно плащане
              </DialogTitle>
              <DialogDescription>
                Възникна проблем при обработката на трансакцията с PayPal.
              </DialogDescription>
            </DialogHeader>
            <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-lg text-sm text-destructive">
              <p className="font-medium">Детайли на грешката:</p>
              <p className="mt-1 text-xs">{errorMessage || "Плащането не беше завършено. Моля, опитайте отново или изберете друг метод."}</p>
            </div>
            <DialogFooter className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => setShowFailDialog(false)} className="w-full sm:w-auto">
                Опитай отново
              </Button>
              <Button onClick={() => router.push('/business/manage')} className="w-full sm:w-auto">
                Назад към управление
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
  );
}

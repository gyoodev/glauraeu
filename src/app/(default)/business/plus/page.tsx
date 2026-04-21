
'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle, BarChart2, Star, Zap, ShoppingBag, CreditCard, Loader2, Settings, CalendarClock, AlertTriangle, Info, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { loadStripe } from '@stripe/stripe-js';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { getDoc, doc } from 'firebase/firestore';
import type { UserProfile, Payment } from '@/types';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from '@/lib/utils';
import { format, isFuture } from 'date-fns';
import { bg } from 'date-fns/locale';
import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";

// Disable SSG for this page to prevent build-time Firebase errors and ensure user context is available
export const dynamic = "force-dynamic";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);
const PAYPAL_CURRENCY = "EUR";

const features = [
  { text: 'Разширена статистика и анализи', icon: <BarChart2 className="h-5 w-5 text-primary" /> },
  { text: 'Инструменти за маркетинг и промо кодове', icon: <ShoppingBag className="h-5 w-5 text-primary" /> },
  { text: 'Инструменти за лоялност на клиенти', icon: <Star className="h-5 w-5 text-primary" /> },
  { text: 'Приоритетна поддръжка', icon: <CheckCircle className="h-5 w-5 text-primary" /> },
  { text: 'Специална "Бизнес+" значка за профила', icon: <Zap className="h-5 w-5 text-primary" /> },
  { text: 'Възможност за качване на повече снимки и видео', icon: <CheckCircle className="h-5 w-5 text-primary" /> },
];

interface PaymentDetails {
    id: string;
    amount: string;
    currency: string;
    date: string;
    description: string;
    paymentMethod: string;
}


function BusinessPlusContent() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [paypalClientId, setPaypalClientId] = useState<string | null>(null);

  useEffect(() => {
      fetch('/api/paypal/config')
          .then(res => res.json())
          .then(data => setPaypalClientId(data.clientId))
          .catch(err => console.error("Could not fetch PayPal config:", err));
  }, []);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [prices, setPrices] = useState({ monthly: 15, yearly: 162, originalYearly: 180 });
  const [paymentStatus, setPaymentStatus] = useState<'success' | 'error' | 'pending' | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetails | null>(null);

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    const userId = currentUser?.uid;

    if (sessionId && userId && !paymentDetails) {
        setPaymentStatus('pending');
        
        const fetchSessionDetails = async () => {
            try {
                const response = await fetch('/api/stripe/get-checkout-session', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId, userId }),
                });
                
                if (!response.ok) {
                    throw new Error('Failed to fetch payment details.');
                }
                
                const data = await response.json();
                setPaymentDetails(data);
                setPaymentStatus('success');

                // Re-fetch user profile to check if the role has been updated by the webhook
                getUserProfile(userId).then(setUserProfile);

            } catch (error) {
                console.error("Error fetching session details:", error);
                setPaymentStatus('error');
            }
        };
        
        fetchSessionDetails();
    }
  }, [searchParams, currentUser, paymentDetails]);

  useEffect(() => {
    const fetchDynamicPrices = async () => {
      try {
        if (!firestore || !firestore.app) return;
        const settingsDocRef = doc(firestore, 'settings', 'websiteSettings');
        const docSnap = await getDoc(settingsDocRef);
        if (docSnap.exists() && docSnap.data().businessPlusMonthlyPrice) {
          const monthlyPrice = docSnap.data().businessPlusMonthlyPrice;
          setPrices({
            monthly: monthlyPrice,
            yearly: parseFloat((monthlyPrice * 12 * 0.9).toFixed(2)),
            originalYearly: monthlyPrice * 12,
          });
        }
      } catch (error) {
        console.error("Could not fetch dynamic prices, using defaults:", error);
      }
    };
    fetchDynamicPrices();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setIsLoadingUser(true);
      setCurrentUser(user);
      if (user) {
        const profile = await getUserProfile(user.uid);
        setUserProfile(profile);
      } else {
        setUserProfile(null);
      }
      setIsLoadingUser(false);
    });
    return () => unsubscribe();
  }, []);

  const selectedPlanDetails = billingInterval === 'monthly'
    ? { id: 'business_plus_monthly', price: prices.monthly, interval: 'на месец' }
    : { id: 'business_plus_yearly', price: prices.yearly, originalPrice: prices.originalYearly, interval: 'на година', discount: 'Спести 10%' };

  const packageId = selectedPlanDetails.id;

  const handleStripePayment = async () => {
    if (!currentUser) {
      toast({ title: "Грешка", description: "Трябва да сте влезли, за да се абонирате.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
        const stripe = await stripePromise;
        if (!stripe) throw new Error('Stripe.js failed to load.');

        const response = await fetch('/api/stripe/create-checkout-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ packageId, userId: currentUser.uid }),
        });

        const session = await response.json();
        if (!response.ok) throw new Error(session.message || 'Failed to create Stripe session.');

        const result = await stripe.redirectToCheckout({ sessionId: session.id });
        if (result.error) throw new Error(result.error.message || 'Failed to redirect to Stripe checkout.');

    } catch (error: any) {
        console.error('Stripe checkout error:', error);
        toast({ title: 'Грешка при плащане', description: error.message, variant: 'destructive' });
        setIsProcessing(false);
    }
  };
  
  const isBusinessPlusUser = userProfile?.role === 'business+';
  const planExpiryDate = userProfile?.businessPlusExpiresAt ? new Date(userProfile.businessPlusExpiresAt) : null;
  const isPlanActive = isBusinessPlusUser && planExpiryDate && isFuture(planExpiryDate);


  if (isLoadingUser) {
      return (
          <div className="min-h-screen bg-gradient-to-b from-background to-secondary py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
          </div>
      );
  }

  // Display payment status if session_id is present
  if (paymentStatus) {
    return (
        <div className="space-y-6">
        <Card className="shadow-2xl rounded-xl overflow-hidden bg-card/80 backdrop-blur-sm border-primary/20 max-w-2xl mx-auto">
            <CardHeader className="text-center p-8">
                {paymentStatus === 'pending' && <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary mb-4" />}
                {paymentStatus === 'success' && <CheckCircle className="mx-auto h-12 w-12 text-green-500 mb-4" />}
                {paymentStatus === 'error' && <AlertTriangle className="mx-auto h-12 w-12 text-destructive mb-4" />}
                <CardTitle className="text-2xl font-bold">
                    {paymentStatus === 'pending' && 'Обработка на плащането...'}
                    {paymentStatus === 'success' && 'Плащането е успешно!'}
                    {paymentStatus === 'error' && 'Възникна грешка'}
                </CardTitle>
            </CardHeader>
            <CardContent className="text-center px-8">
                {paymentStatus === 'pending' && <p className="text-muted-foreground">Моля, изчакайте, докато финализираме абонамента Ви.</p>}
                {paymentStatus === 'success' && (
                    <div className="space-y-3">
                      <p className="text-muted-foreground">Благодарим Ви! Вашият абонамент за <span className="font-semibold text-primary">Glaura Бизнес+</span> е вече активен. Можете да започнете да се възползвате от всички премиум функции.</p>
                    </div>
                )}
                {paymentStatus === 'error' && <p className="text-muted-foreground">Възникна проблем при обработката на Вашето плащане. Моля, опитайте отново или се свържете с нас.</p>}
            </CardContent>
            <CardFooter className="p-6 flex justify-center">
                <Button asChild>
                    <Link href="/business/manage">Към управление на бизнеси</Link>
                </Button>
            </CardFooter>
        </Card>

        {paymentDetails && (
          <Card className="shadow-lg rounded-xl bg-card/80 backdrop-blur-sm border-border/20 max-w-2xl mx-auto">
            <CardHeader>
                <CardTitle className="flex items-center text-lg"><Ticket className="mr-2 h-5 w-5 text-primary"/>Детайли на плащането</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between items-center"><span className="text-muted-foreground">ID на трансакция:</span> <span className="font-mono text-xs">{paymentDetails.id}</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Дата и час:</span> <span className="font-medium">{format(new Date(paymentDetails.date), 'dd.MM.yyyy HH:mm', { locale: bg })}</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Описание:</span> <span className="font-medium">{paymentDetails.description}</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground">Метод:</span> <span className="font-medium capitalize">{paymentDetails.paymentMethod}</span></div>
                <div className="flex justify-between items-center pt-2 border-t mt-2"><span className="text-lg font-semibold">Общо:</span> <span className="text-lg font-bold text-primary">{paymentDetails.amount} {paymentDetails.currency.toUpperCase()}</span></div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }


  return (
      <Card className="shadow-2xl rounded-xl overflow-hidden bg-card/80 backdrop-blur-sm border-primary/20 relative">
        
        {isPlanActive ? (
           <Badge variant="default" className="absolute top-4 right-4 text-sm bg-green-500 hover:bg-green-600">АКТИВЕН</Badge>
        ) : (
          <Badge variant="default" className="absolute top-4 right-4 text-sm">НОВО</Badge>
        )}

        <CardHeader className="bg-gradient-to-r from-primary/10 to-primary/5 p-8 text-center">
          <div className="mx-auto bg-primary text-primary-foreground rounded-full p-3 w-fit mb-4 shadow-lg">
              <Zap className="h-8 w-8" />
          </div>
          <CardTitle className="text-4xl font-extrabold text-foreground flex items-center justify-center gap-3">
            {isPlanActive ? 'Вашият План: Glaura Бизнес+' : 'Glaura Бизнес+'}
          </CardTitle>
          <CardDescription className="text-lg text-muted-foreground mt-2">
            {isPlanActive ? 'Вие се възползвате от всички премиум предимства.' : 'Супер инструменти за растеж на Вашия салон.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-8 space-y-8">
          <div>
            <h3 className="text-xl font-semibold text-foreground mb-4">
                {isPlanActive ? 'Предимства, които ползвате:' : 'Какво получавате с Бизнес+?'}
            </h3>
            <ul className="space-y-3">
              {features.map((feature, index) => (
                <li key={index} className="flex items-center gap-3">
                  {feature.icon}
                  <span className="text-foreground text-base">{feature.text}</span>
                </li>
              ))}
            </ul>
          </div>
          
          {!isPlanActive && (
               <div className="flex justify-center">
                  <ToggleGroup 
                      type="single" 
                      defaultValue="monthly" 
                      value={billingInterval}
                      onValueChange={(value: 'monthly' | 'yearly') => { if (value) setBillingInterval(value); }}
                      aria-label="Избор на период за плащане"
                      className="border bg-muted/50 p-1 rounded-lg"
                  >
                      <ToggleGroupItem value="monthly" aria-label="Месечно" className="px-6 data-[state=on]:bg-background data-[state=on]:shadow-sm">Месечно</ToggleGroupItem>
                      <ToggleGroupItem value="yearly" aria-label="Годишно" className="px-6 data-[state=on]:bg-background data-[state=on]:shadow-sm relative">
                          Годишно
                          {selectedPlanDetails.discount && <Badge variant="destructive" className="absolute -top-2 -right-3 text-xs px-1.5 py-0.5">{selectedPlanDetails.discount}</Badge>}
                      </ToggleGroupItem>
                  </ToggleGroup>
               </div>
          )}
          
          <div className="text-center p-6 bg-primary/5 rounded-lg border border-primary/10">
            {isPlanActive && planExpiryDate ? (
              <div className="flex flex-col items-center justify-center gap-2">
                  <CalendarClock className="h-8 w-8 text-primary mb-2" />
                  <p className="text-md font-semibold text-foreground">Вашият Бизнес+ план е активен до:</p>
                  <p className="text-2xl font-bold text-primary">{format(planExpiryDate, 'dd MMMM yyyy', { locale: bg })}</p>
              </div>
            ) : (
              <div className="flex items-baseline justify-center gap-2">
                  <p className="text-4xl font-bold text-foreground">{selectedPlanDetails.price.toFixed(2)}€</p>
                  {billingInterval === 'yearly' && selectedPlanDetails.originalPrice && (
                      <p className="text-xl font-medium text-muted-foreground line-through">{selectedPlanDetails.originalPrice.toFixed(2)}€</p>
                  )}
              </div>
            )}
             <p className="text-md text-muted-foreground mt-1">{!isPlanActive ? selectedPlanDetails.interval : ''}</p>
          </div>
          
           <p className="text-sm text-muted-foreground text-center">
              Плащанията се обработват сигурно чрез Stripe.
          </p>
        </CardContent>

        <CardFooter className="p-8 bg-muted/30 flex-col gap-4">
          {isPlanActive ? (
             <Button size="lg" className="w-full text-lg py-7 shadow-lg" disabled>
                Абонаментът е активен
             </Button>
          ) : (
            <>
              <Button onClick={handleStripePayment} size="lg" className="w-full text-lg py-7 shadow-lg" disabled={isProcessing || !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || !currentUser}>
                {isProcessing ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <CreditCard className="mr-2 h-5 w-5" />}
                {isProcessing ? 'Обработка...' : 'Плащане със Stripe'}
              </Button>
              {paypalClientId && (
                <div className="w-full mt-2 relative z-0">
                  <PayPalScriptProvider options={{ "clientId": paypalClientId, currency: PAYPAL_CURRENCY, intent: 'capture' }}>
                        <PayPalButtons
                            style={{ layout: "vertical", label: "pay", height: 40 }}
                            disabled={isProcessing}
                            createOrder={async (data, actions) => {
                                setIsProcessing(true);
                                try {
                                    const response = await fetch('/api/paypal/create-order', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            currency: PAYPAL_CURRENCY,
                                            packageId: packageId,
                                            businessId: currentUser?.uid,
                                        }),
                                    });
                                    const orderData = await response.json();
                                    if (!orderData.success || !orderData.orderID) {
                                        throw new Error(orderData.message || 'Failed to create PayPal order from API.');
                                    }
                                    return orderData.orderID;
                                } catch (apiError: any) {
                                    console.error("Error creating PayPal order via API:", apiError);
                                    toast({ title: "Грешка при PayPal", description: apiError.message || "Неуспешно създаване на поръчка. Моля, опитайте отново.", variant: "destructive" });
                                    setIsProcessing(false);
                                    return Promise.reject(apiError);
                                }
                            }}
                            onApprove={async (data, actions) => {
                                try {
                                    const res = await fetch('/api/paypal/capture-order', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            transactionId: data.orderID,
                                            packageId: packageId,
                                            businessId: currentUser?.uid,
                                        })
                                    });
                                    const captureData = await res.json();
                                    if (!captureData.success) {
                                        throw new Error(captureData.message || 'Възникна грешка при потвърждаване.');
                                    }
                                    toast({
                                        title: "Успешено плащане",
                                        description: "Вашият Бизнес+ план е активиран успешно!",
                                    });
                                    
                                    setPaymentDetails({
                                        id: data.orderID,
                                        amount: selectedPlanDetails.price.toString(),
                                        currency: PAYPAL_CURRENCY,
                                        date: new Date().toISOString(),
                                        description: `Абонамент за ${selectedPlanDetails.id}`,
                                        paymentMethod: 'paypal'
                                    });
                                    setPaymentStatus('success');

                                    if (currentUser) {
                                        const profile = await getUserProfile(currentUser.uid);
                                        setUserProfile(profile);
                                    }
                                } catch (err: any) {
                                    console.error("Capture Error:", err);
                                    toast({ title: "Грешка", description: err.message, variant: "destructive" });
                                } finally {
                                    setIsProcessing(false);
                                }
                            }}
                            onError={(err) => {
                                console.error("PayPal Buttons Error:", err);
                                toast({ title: "Грешка при PayPal", description: "Възникна грешка с PayPal. Моля, опитайте отново.", variant: "destructive" });
                                setIsProcessing(false);
                            }}
                            onCancel={() => {
                                toast({ title: "Плащането е отказано", description: "Вие отказахте плащането през PayPal.", variant: "default" });
                                setIsProcessing(false);
                            }}
                        />
                  </PayPalScriptProvider>
                </div>
              )}
            </>
          )}
        </CardFooter>
      </Card>
  );
}

export default function BusinessPlusPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <Suspense fallback={<Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />}>
           <BusinessPlusContent />
        </Suspense>
      </div>
       <div className="text-center mt-8">
            <Button variant="link" asChild>
                <Link href="/business/manage">Назад към бизнес панела</Link>
            </Button>
        </div>
    </div>
  );
}

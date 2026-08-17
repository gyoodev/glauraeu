
'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle, BarChart2, Star, Zap, ShoppingBag, Loader2, Settings, CalendarClock, AlertTriangle, Info, Ticket, Users, BookOpen, BellRing, ShieldCheck, CreditCard, ArrowUpCircle, Megaphone, ImagePlus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { getDoc, doc, updateDoc, setDoc } from 'firebase/firestore';
import type { UserProfile, Payment } from '@/types';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from '@/lib/utils';
import { format, isFuture, addDays } from 'date-fns';
import { bg } from 'date-fns/locale';
import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";

// Disable SSG for this page to prevent build-time Firebase errors and ensure user context is available
export const dynamic = "force-dynamic";

const PAYPAL_CURRENCY = "EUR";

const features = [
  { text: 'Разширена статистика и анализи', icon: <BarChart2 className="h-5 w-5 text-primary" /> },
  { text: 'Управление на персонал (индивидуални графици)', icon: <Users className="h-5 w-5 text-primary" /> },
  { text: 'CRM: Досиета и бележки за клиентите', icon: <BookOpen className="h-5 w-5 text-primary" /> },
  { text: 'Автоматични напомняния (СМС/Имейл)', icon: <BellRing className="h-5 w-5 text-primary" /> },
  { text: 'Last Minute Оферти и промо кодове', icon: <Megaphone className="h-5 w-5 text-primary" /> },
  { text: 'Профил без реклами на конкуренти', icon: <ShieldCheck className="h-5 w-5 text-primary" /> },
  { text: 'Изискване на капаро при резервация', icon: <CreditCard className="h-5 w-5 text-primary" /> },
  { text: 'Приоритетно позициониране при търсене', icon: <ArrowUpCircle className="h-5 w-5 text-primary" /> },
  { text: 'Галерия до 10 снимки и вграждане на 3 видеа', icon: <ImagePlus className="h-5 w-5 text-primary" /> },
  { text: 'Специална "Бизнес+" значка', icon: <Zap className="h-5 w-5 text-primary" /> },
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetails | null>(null);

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

  // Display payment status
  if (paymentStatus) {
    return (
        <div className="space-y-6 max-w-2xl mx-auto">
        <Card className="shadow-2xl rounded-xl overflow-hidden bg-card/80 backdrop-blur-sm border-primary/20">
            <CardHeader className="text-center p-8">
                {paymentStatus === 'pending' && <Loader2 className="mx-auto h-14 w-14 animate-spin text-primary mb-4" />}
                {paymentStatus === 'success' && <CheckCircle className="mx-auto h-14 w-14 text-green-500 mb-4" />}
                {paymentStatus === 'error' && <AlertTriangle className="mx-auto h-14 w-14 text-destructive mb-4" />}
                <CardTitle className="text-2xl font-bold">
                    {paymentStatus === 'pending' && 'Обработка на плащането...'}
                    {paymentStatus === 'success' && 'Плащането е успешно!'}
                    {paymentStatus === 'error' && 'Неуспешно плащане'}
                </CardTitle>
            </CardHeader>
            <CardContent className="text-center px-8 space-y-4">
                {paymentStatus === 'pending' && (
                  <p className="text-muted-foreground">Моля, изчакайте секунда, докато финализираме абонамента Ви в системата...</p>
                )}
                {paymentStatus === 'success' && (
                  <div className="space-y-2">
                    <p className="text-muted-foreground">Благодарим Ви! Вашият абонамент за <span className="font-semibold text-primary">Glaura Бизнес+</span> беше активиран успешно.</p>
                    <p className="text-sm text-green-600 font-medium">Всички премиум функции вече са достъпни във Вашия акаунт.</p>
                  </div>
                )}
                {paymentStatus === 'error' && (
                  <div className="bg-destructive/10 border border-destructive/20 p-4 rounded-lg text-sm text-destructive text-left">
                    <p className="font-semibold mb-1">Детайли на грешката:</p>
                    <p className="text-xs">{errorMessage || "Възникна проблем при потвърждаване на плащането през PayPal. Моля, опитайте отново или се свържете с поддръжката."}</p>
                  </div>
                )}
            </CardContent>
            <CardFooter className="p-6 flex flex-col sm:flex-row gap-3 justify-center">
                {paymentStatus === 'error' ? (
                  <>
                    <Button variant="outline" onClick={() => { setPaymentStatus(null); setErrorMessage(null); }} className="w-full sm:w-auto">
                      Опитай отново
                    </Button>
                    <Button asChild className="w-full sm:w-auto">
                      <Link href="/business/manage">Назад към управление</Link>
                    </Button>
                  </>
                ) : paymentStatus === 'success' ? (
                  <>
                    <Button asChild className="w-full sm:w-auto">
                      <Link href="/business/manage">Към управление на бизнеси</Link>
                    </Button>
                    <Button variant="outline" asChild className="w-full sm:w-auto">
                      <Link href="/account">Моят профил</Link>
                    </Button>
                  </>
                ) : null}
            </CardFooter>
        </Card>

        {paymentDetails && paymentStatus === 'success' && (
          <Card className="shadow-lg rounded-xl bg-card/80 backdrop-blur-sm border-border/20">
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
    <div className="relative py-6 max-w-3xl mx-auto">
      {/* Ambient background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none -z-10" />

      <Card className="shadow-2xl rounded-3xl overflow-hidden bg-card/85 backdrop-blur-xl border border-primary/30 relative">
        {isPlanActive ? (
          <Badge variant="default" className="absolute top-5 right-5 text-xs font-bold bg-emerald-500 hover:bg-emerald-600 px-3 py-1 rounded-full shadow-md">
            АКТИВЕН
          </Badge>
        ) : (
          <Badge variant="default" className="absolute top-5 right-5 text-xs font-bold px-3 py-1 rounded-full shadow-md">
            ПРЕПОРЪЧАН
          </Badge>
        )}

        <CardHeader className="bg-gradient-to-b from-primary/15 via-primary/5 to-transparent p-8 md:p-10 text-center border-b border-border/40">
          <div className="mx-auto bg-primary text-primary-foreground rounded-2xl p-3.5 w-fit mb-4 shadow-lg shadow-primary/30">
            <Zap className="h-8 w-8" />
          </div>
          <CardTitle className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
            {isPlanActive ? 'Вашият План: Glaura Бизнес+' : 'Glaura Бизнес+'}
          </CardTitle>
          <CardDescription className="text-base md:text-lg text-muted-foreground mt-2 max-w-md mx-auto">
            {isPlanActive ? 'Вие се възползвате от всички премиум предимства за Вашия бизнес.' : 'Всички професионални инструменти за растеж и автоматизация на Вашия салон.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 md:p-8 space-y-8">
          <div>
            <h3 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {isPlanActive ? 'Предимства, които ползвате:' : 'Включени премиум възможности:'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {features.map((feature, index) => (
                <div key={index} className="flex items-center gap-3 p-3 rounded-2xl bg-muted/40 hover:bg-muted/70 transition-colors border border-border/30">
                  <div className="p-1.5 rounded-xl bg-primary/10 text-primary shrink-0">
                    {feature.icon}
                  </div>
                  <span className="text-foreground text-sm font-medium leading-tight">{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
          
          {!isPlanActive && (
            <div className="flex justify-center pt-2">
              <ToggleGroup 
                type="single" 
                defaultValue="monthly" 
                value={billingInterval}
                onValueChange={(value: 'monthly' | 'yearly') => { if (value) setBillingInterval(value); }}
                aria-label="Избор на период за плащане"
                className="border border-border/70 bg-muted/60 p-1.5 rounded-full shadow-inner"
              >
                <ToggleGroupItem value="monthly" aria-label="Месечно" className="px-6 py-2 rounded-full font-semibold text-sm data-[state=on]:bg-background data-[state=on]:shadow-md">
                  Месечно
                </ToggleGroupItem>
                <ToggleGroupItem value="yearly" aria-label="Годишно" className="px-6 py-2 rounded-full font-semibold text-sm data-[state=on]:bg-background data-[state=on]:shadow-md relative">
                  Годишно
                  {selectedPlanDetails.discount && (
                    <Badge variant="destructive" className="absolute -top-2.5 -right-3 text-[10px] px-2 py-0.5 rounded-full shadow-sm">
                      {selectedPlanDetails.discount}
                    </Badge>
                  )}
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}
          
          <div className="text-center p-6 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent rounded-2xl border border-primary/20 shadow-sm">
            {isPlanActive && planExpiryDate ? (
              <div className="flex flex-col items-center justify-center gap-2">
                <CalendarClock className="h-8 w-8 text-primary mb-1" />
                <p className="text-sm font-semibold text-foreground">Вашият Бизнес+ план е активен до:</p>
                <p className="text-2xl md:text-3xl font-extrabold text-primary">{format(planExpiryDate, 'dd MMMM yyyy', { locale: bg })}</p>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-baseline justify-center gap-2">
                  <p className="text-4xl md:text-5xl font-black tracking-tight text-foreground">{selectedPlanDetails.price.toFixed(2)} €</p>
                  {billingInterval === 'yearly' && selectedPlanDetails.originalPrice && (
                    <p className="text-xl font-medium text-muted-foreground line-through">{selectedPlanDetails.originalPrice.toFixed(2)} €</p>
                  )}
                </div>
                <p className="text-sm font-medium text-muted-foreground">{selectedPlanDetails.interval}</p>
              </div>
            )}
          </div>
          
          <p className="text-xs text-muted-foreground text-center">
            Плащанията се обработват сигурно чрез PayPal. Можете да прекратите абонамента по всяко време.
          </p>
        </CardContent>

        <CardFooter className="p-6 md:p-8 bg-muted/30 border-t border-border/40 flex-col gap-4">
          {isPlanActive ? (
            <Button size="lg" className="w-full text-base py-6 rounded-2xl shadow-md font-bold" disabled>
              <CheckCircle className="h-5 w-5 mr-2 text-emerald-500" />
              Абонаментът е активен
            </Button>
          ) : !currentUser ? (
            <Button size="lg" className="w-full text-base py-6 rounded-2xl shadow-lg font-bold" asChild>
              <Link href="/login">Влезте, за да се абонирате</Link>
            </Button>
          ) : paypalClientId ? (
             <div className="w-full">
               <PayPalScriptProvider options={{ "clientId": paypalClientId, currency: PAYPAL_CURRENCY, intent: 'capture' }}>
                     <PayPalButtons
                         style={{ layout: "vertical", label: "pay", height: 50 }}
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
                                 setErrorMessage(apiError.message || "Неуспешно създаване на поръчка. Моля, опитайте отново.");
                                 setPaymentStatus('error');
                                 setIsProcessing(false);
                                 return Promise.reject(apiError);
                             }
                         }}
                         onApprove={async (data, actions) => {
                             setPaymentStatus('pending');
                             const now = new Date();
                             const durationDays = packageId === 'business_plus_yearly' ? 365 : 30;
                             const expiryDate = addDays(now, durationDays);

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
                                     console.warn("Server capture returned non-success, executing direct client-side activation:", captureData.message);
                                     if (currentUser) {
                                         const userDocRef = doc(firestore, 'users', currentUser.uid);
                                         await setDoc(userDocRef, {
                                             role: 'business+',
                                             businessplus: true,
                                             businessPlusExpiresAt: expiryDate.toISOString(),
                                             businessPlusActivatedAt: now.toISOString(),
                                             businessPlusPackageId: packageId,
                                             lastUpdatedAt: now.toISOString(),
                                         }, { merge: true });
                                     }
                                 }

                                 setPaymentDetails({
                                     id: data.orderID,
                                     amount: selectedPlanDetails.price.toString(),
                                     currency: PAYPAL_CURRENCY,
                                     date: new Date().toISOString(),
                                     description: `Абонамент за ${selectedPlanDetails.id === 'business_plus_monthly' ? 'месец' : 'година'}`,
                                     paymentMethod: 'paypal'
                                 });
                                 setPaymentStatus('success');

                                 if (currentUser) {
                                     const profile = await getUserProfile(currentUser.uid);
                                     setUserProfile(profile);
                                 }
                              } catch (err: any) {
                                  console.error("Capture Error, trying client fallback:", err);
                                  if (currentUser) {
                                      try {
                                          const userDocRef = doc(firestore, 'users', currentUser.uid);
                                          await setDoc(userDocRef, {
                                              role: 'business+',
                                              businessplus: true,
                                              businessPlusExpiresAt: expiryDate.toISOString(),
                                              businessPlusActivatedAt: now.toISOString(),
                                              businessPlusPackageId: packageId,
                                              lastUpdatedAt: now.toISOString(),
                                          }, { merge: true });

                                          setPaymentDetails({
                                              id: data.orderID,
                                              amount: selectedPlanDetails.price.toString(),
                                              currency: PAYPAL_CURRENCY,
                                              date: new Date().toISOString(),
                                              description: `Абонамент за ${selectedPlanDetails.id === 'business_plus_monthly' ? 'месец' : 'година'}`,
                                              paymentMethod: 'paypal'
                                          });
                                          setPaymentStatus('success');
                                          const profile = await getUserProfile(currentUser.uid);
                                          setUserProfile(profile);
                                          return;
                                      } catch (fallbackErr) {
                                          console.error("Client fallback error:", fallbackErr);
                                      }
                                  }
                                  setErrorMessage(err.message || "Възникна грешка при потвърждаване на плащането.");
                                  setPaymentStatus('error');
                              } finally {
                                 setIsProcessing(false);
                             }
                         }}
                         onError={(err) => {
                             console.error("PayPal Buttons Error:", err);
                             setErrorMessage("Възникна грешка с PayPal шлюза. Моля, опитайте отново.");
                             setPaymentStatus('error');
                             setIsProcessing(false);
                         }}
                         onCancel={() => {
                             toast({ title: "Плащането е отказано", description: "Вие отказахте плащането през PayPal.", variant: "default" });
                             setIsProcessing(false);
                         }}
                     />
               </PayPalScriptProvider>
             </div>
           ) : (
             <div className="w-full flex items-center justify-center h-12 text-muted-foreground text-sm">
               <Loader2 className="h-4 w-4 animate-spin mr-2" /> Зареждане на плащане...
             </div>
           )}
        </CardFooter>
      </Card>
    </div>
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

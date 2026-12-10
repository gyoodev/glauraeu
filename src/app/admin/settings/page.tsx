'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, firestore } from '@/lib/firebase';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { SystemStatusValue } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

export const dynamic = "force-dynamic";

export default function AdminSettingsPage() {
  const [siteName, setSiteName] = useState('');
  const [siteKeywords, setSiteKeywords] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [siteDescription, setSiteDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [siteAuthor, setSiteAuthor] = useState('');
  const [systemStatus, setSystemStatus] = useState<SystemStatusValue>('operational');
  const [dailyCheckInEnabled, setDailyCheckInEnabled] = useState(true);
  const [christmasCalendarEnabled, setChristmasCalendarEnabled] = useState(true);
  const [businessPlusMonthlyPrice, setBusinessPlusMonthlyPrice] = useState<number>(15);
  const [businessPlusYearlyPrice, setBusinessPlusYearlyPrice] = useState<number>(162);
  const [silverPromotionPrice, setSilverPromotionPrice] = useState<number>(5);
  const [goldPromotionPrice, setGoldPromotionPrice] = useState<number>(15);
  const [diamondPromotionPrice, setDiamondPromotionPrice] = useState<number>(35);
  const [paypalEmail, setPaypalEmail] = useState('');
  const [paypalClientId, setPaypalClientId] = useState('');
  const [paypalClientSecret, setPaypalClientSecret] = useState('');
  const [paypalEnvironment, setPaypalEnvironment] = useState<'sandbox' | 'live'>('sandbox');
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const fetchSettings = async () => {
      if (!firestore) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const settingsDocRef = doc(firestore, 'settings', 'websiteSettings');
        const docSnap = await getDoc(settingsDocRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          setSiteName(data.siteName || '');
          setSiteKeywords(data.siteKeywords || '');
          setSiteDescription(data.siteDescription || '');
          setCanonicalUrl(data.canonicalUrl || '');
          setSiteAuthor(data.siteAuthor || '');
          setAdminEmail(data.adminEmail || '');
          setSystemStatus(data.systemStatus?.status || 'operational');
          setDailyCheckInEnabled(data.dailyCheckInEnabled !== false);
          setChristmasCalendarEnabled(data.christmasCalendarEnabled !== false);
          setBusinessPlusMonthlyPrice(data.businessPlusMonthlyPrice || 15);
          setBusinessPlusYearlyPrice(data.businessPlusYearlyPrice || 162);
          setSilverPromotionPrice(data.silverPromotionPrice || 5);
          setGoldPromotionPrice(data.goldPromotionPrice || 15);
          setDiamondPromotionPrice(data.diamondPromotionPrice || 35);
          setPaypalEmail(data.paypalEmail || '');
          setPaypalClientId(data.paypalClientId || '');
          setPaypalClientSecret(data.paypalClientSecret || '');
          setPaypalEnvironment(data.paypalEnvironment || 'sandbox');
        }
      } catch (error) {
        console.error('Error fetching settings:', error);
        toast({ title: "Грешка", description: "Неуспешно зареждане на настройките.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, [toast]);


  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault(); 
    if (!firestore) return;
    setIsSaving(true);
    const settingsToSave = {
      siteName,
      siteDescription,
      siteKeywords,
      siteAuthor,
      canonicalUrl,
      adminEmail,
      systemStatus: {
        status: systemStatus,
        updatedAt: new Date().toISOString(),
      },
      dailyCheckInEnabled,
      christmasCalendarEnabled,
      businessPlusMonthlyPrice: Number(businessPlusMonthlyPrice) || 15,
      businessPlusYearlyPrice: Number(businessPlusYearlyPrice) || 162,
      silverPromotionPrice: Number(silverPromotionPrice) || 5,
      goldPromotionPrice: Number(goldPromotionPrice) || 15,
      diamondPromotionPrice: Number(diamondPromotionPrice) || 35,
      paypalEmail: paypalEmail.trim(),
      paypalClientId: paypalClientId.trim(),
      paypalClientSecret: paypalClientSecret.trim(),
      paypalEnvironment,
    };

    try {
      const settingsDocRef = doc(firestore, 'settings', 'websiteSettings');
      await setDoc(settingsDocRef, settingsToSave, { merge: true });
      toast({ title: "Успех", description: "Настройките са запазени успешно." });
    } catch (error) {
      console.error('Error saving settings:', error);
      toast({ title: "Грешка", description: "Неуспешно запазване на настройките.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center p-10"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;

  return (
    <div className="space-y-8">
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Настройки на сайта</CardTitle>
          <CardDescription>Управлявайте глобалните конфигурации и платежни интеграции оттук.</CardDescription>
        </CardHeader>
        <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-6">
              <div className="space-y-2 p-4 border rounded-lg">
                 <Label htmlFor="systemStatus">Текущ статус на системата</Label>
                <Select value={systemStatus} onValueChange={(value: SystemStatusValue) => setSystemStatus(value)}>
                  <SelectTrigger id="systemStatus"><SelectValue placeholder="Избери статус" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="operational">Нормален</SelectItem>
                    <SelectItem value="degraded">Натовареност</SelectItem>
                    <SelectItem value="maintenance">Поддръжка</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-3 p-4 border rounded-lg sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <Label htmlFor="dailyCheckInEnabled" className="text-base font-semibold">Daily Check-in</Label>
                  <p className="text-xs text-muted-foreground">
                    Включва или изключва дневния Check-in и награждаването с Glow точки в профила на потребителите.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Switch
                    id="dailyCheckInEnabled"
                    checked={dailyCheckInEnabled}
                    onCheckedChange={setDailyCheckInEnabled}
                  />
                  <span className={`text-sm font-semibold ${dailyCheckInEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                    {dailyCheckInEnabled ? 'Включен' : 'Изключен'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-3 p-4 border rounded-lg sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <Label htmlFor="christmasCalendarEnabled" className="text-base font-semibold">🎄 Коледен календар</Label>
                  <p className="text-xs text-muted-foreground">
                    Включва коледния календар с награди за периода <strong>01.12.2026 – 31.01.2027</strong>. Извън периода календарът не се показва, дори когато е включен.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Switch
                    id="christmasCalendarEnabled"
                    checked={christmasCalendarEnabled}
                    onCheckedChange={setChristmasCalendarEnabled}
                  />
                  <span className={`text-sm font-semibold ${christmasCalendarEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                    {christmasCalendarEnabled ? 'Включен' : 'Изключен'}
                  </span>
                </div>
              </div>

              {/* PayPal Settings Section */}
              <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
                 <div className="flex items-center justify-between">
                   <h3 className="font-semibold text-lg flex items-center gap-2">
                     <span className="text-primary">💳</span> PayPal Настройки за Плащане
                   </h3>
                   <span className="text-xs bg-primary/10 text-primary font-medium px-2 py-1 rounded">
                     {paypalEnvironment === 'live' ? '🟢 Live Режим' : '🟡 Sandbox Режим'}
                   </span>
                 </div>
                 <p className="text-xs text-muted-foreground">
                   Въведете Вашия PayPal Client ID и имейл адрес, за да приемате плащания за промоции и абонаменти директно през платформата.
                 </p>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="space-y-2">
                         <Label htmlFor="paypalEmail">PayPal Имейл Адрес</Label>
                         <Input 
                           id="paypalEmail" 
                           type="email" 
                           placeholder="your-paypal-business@example.com" 
                           value={paypalEmail} 
                           onChange={(e) => setPaypalEmail(e.target.value)} 
                         />
                         <p className="text-xs text-muted-foreground">Имейл адресът, свързан с Вашия PayPal Business акаунт.</p>
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="paypalEnvironment">PayPal Режим (Environment)</Label>
                         <Select value={paypalEnvironment} onValueChange={(val: 'sandbox' | 'live') => setPaypalEnvironment(val)}>
                           <SelectTrigger id="paypalEnvironment"><SelectValue /></SelectTrigger>
                           <SelectContent>
                             <SelectItem value="sandbox">Sandbox (Тестов режим)</SelectItem>
                             <SelectItem value="live">Live (Реални плащания)</SelectItem>
                           </SelectContent>
                         </Select>
                         <p className="text-xs text-muted-foreground">Превключвайте между тестова и реална среда.</p>
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="paypalClientId">PayPal Client ID</Label>
                         <Input 
                           id="paypalClientId" 
                           placeholder="AX... (Копирайте от PayPal Developer Dashboard)" 
                           value={paypalClientId} 
                           onChange={(e) => setPaypalClientId(e.target.value)} 
                         />
                         <p className="text-xs text-muted-foreground">Публичният идентификатор на Вашето PayPal приложение.</p>
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="paypalClientSecret">PayPal Client Secret</Label>
                         <Input 
                           id="paypalClientSecret" 
                           type="password"
                           placeholder="EK... (Таен ключ на приложението)" 
                           value={paypalClientSecret} 
                           onChange={(e) => setPaypalClientSecret(e.target.value)} 
                         />
                         <p className="text-xs text-muted-foreground">Тайният ключ, използван за валидация на плащанията от сървъра.</p>
                     </div>
                 </div>
              </div>

              <div className="space-y-2 p-4 border rounded-lg">
                 <h3 className="font-semibold mb-2">Цени на Абонаменти и Пакети</h3>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div className="space-y-2">
                         <Label htmlFor="businessPlusMonthlyPrice">Business+ Абонамент на месец (EUR)</Label>
                         <Input id="businessPlusMonthlyPrice" type="number" value={businessPlusMonthlyPrice} onChange={(e) => setBusinessPlusMonthlyPrice(Number(e.target.value))} step="0.01" />
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="businessPlusYearlyPrice">Business+ Абонамент на година (EUR)</Label>
                         <Input id="businessPlusYearlyPrice" type="number" value={businessPlusYearlyPrice} onChange={(e) => setBusinessPlusYearlyPrice(Number(e.target.value))} step="0.01" />
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="silverPromotionPrice">Сребърен план за промоция (7 дни) (EUR)</Label>
                         <Input id="silverPromotionPrice" type="number" value={silverPromotionPrice} onChange={(e) => setSilverPromotionPrice(Number(e.target.value))} step="0.01" />
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="goldPromotionPrice">Златен план за промоция (30 дни) (EUR)</Label>
                         <Input id="goldPromotionPrice" type="number" value={goldPromotionPrice} onChange={(e) => setGoldPromotionPrice(Number(e.target.value))} step="0.01" />
                     </div>
                     <div className="space-y-2">
                         <Label htmlFor="diamondPromotionPrice">Диамантен план за промоция (90 дни) (EUR)</Label>
                         <Input id="diamondPromotionPrice" type="number" value={diamondPromotionPrice} onChange={(e) => setDiamondPromotionPrice(Number(e.target.value))} step="0.01" />
                     </div>
                 </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor="siteName">Име на сайта</Label><Input id="siteName" value={siteName} onChange={e => setSiteName(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="adminEmail">Имейл на администратора</Label><Input id="adminEmail" type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} /></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor="siteDescription">Описание</Label><Input id="siteDescription" value={siteDescription} onChange={e => setSiteDescription(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="siteAuthor">Автор</Label><Input id="siteAuthor" value={siteAuthor} onChange={e => setSiteAuthor(e.target.value)} /></div>
              </div>
              <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Запази промените
              </Button>
            </form>
        </CardContent>
      </Card>
    </div>
  );
}

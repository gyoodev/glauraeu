'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { collection, query, getDocs, doc, getDoc, setDoc, where } from 'firebase/firestore';
import type { Salon, Booking } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Activity, User, Phone, Mail, FileText, Save, Clock, Search, Sparkles, Calendar, HeartHandshake } from 'lucide-react';
import Link from 'next/link';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';

interface ClientProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  totalBookings: number;
  lastVisit: string;
  notes: string;
}

export default function CRMPage() {
  const [salon, setSalon] = useState<Salon | null>(null);
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [selectedClient, setSelectedClient] = useState<ClientProfile | null>(null);
  const [clientNotes, setClientNotes] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const router = useRouter();
  const params = useParams();
  const businessId = params?.businessId as string;
  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push('/login');
        return;
      }

      const profile = await getUserProfile(user.uid);
      if (!profile || (profile.role !== 'business+' && !profile.businessplus)) {
        router.push('/business/manage');
        return;
      }

      if (businessId) {
        await fetchSalonAndClients(businessId, user.uid);
      }
    });

    return () => unsubscribe();
  }, [router, businessId]);

  const fetchSalonAndClients = async (id: string, userId: string) => {
    setIsLoading(true);
    try {
      const salonDocRef = doc(firestore, 'salons', id);
      const salonDocSnap = await getDoc(salonDocRef);

      if (salonDocSnap.exists()) {
        const salonData = salonDocSnap.data() as Salon;
        if (salonData.ownerId !== userId) {
          router.push('/business/manage');
          return;
        }
        setSalon({ ...salonData, id: salonDocSnap.id });

        // 1. Fetch all bookings for this salon
        const bookingsCollection = collection(firestore, 'bookings');
        const q = query(bookingsCollection, where('salonId', '==', id));
        const bookingsSnapshot = await getDocs(q);
        
        const bookings = bookingsSnapshot.docs.map(d => d.data() as Booking);
        
        // 2. Aggregate clients
        const clientMap = new Map<string, ClientProfile>();
        
        bookings.forEach(booking => {
          const clientId = booking.userId || booking.clientEmail || booking.clientPhoneNumber || 'unknown';
          if (clientId === 'unknown') return;

          const existing = clientMap.get(clientId);
          if (existing) {
            existing.totalBookings += 1;
            if (new Date(booking.date) > new Date(existing.lastVisit)) {
              existing.lastVisit = booking.date;
            }
          } else {
            clientMap.set(clientId, {
              id: clientId,
              name: booking.clientName || 'Неизвестен',
              email: booking.clientEmail || '',
              phone: booking.clientPhoneNumber || '',
              totalBookings: 1,
              lastVisit: booking.date,
              notes: ''
            });
          }
        });

        // 3. Fetch saved notes from subcollection
        const notesCollection = collection(firestore, `salons/${id}/clients`);
        const notesSnapshot = await getDocs(notesCollection);
        
        notesSnapshot.docs.forEach(docSnap => {
          const cId = docSnap.id;
          const existing = clientMap.get(cId);
          if (existing) {
            existing.notes = docSnap.data().notes || '';
          }
        });

        setClients(Array.from(clientMap.values()).sort((a, b) => b.totalBookings - a.totalBookings));
      } else {
        router.push('/business/manage');
      }
    } catch (error) {
      console.error("Error fetching CRM data:", error);
      toast({ title: 'Грешка', description: 'Възникна грешка при зареждане', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenClient = (client: ClientProfile) => {
    setSelectedClient(client);
    setClientNotes(client.notes);
  };

  const handleSaveNotes = async () => {
    if (!selectedClient) return;
    setIsSaving(true);
    try {
      const clientDocRef = doc(firestore, `salons/${businessId}/clients`, selectedClient.id);
      await setDoc(clientDocRef, { notes: clientNotes }, { merge: true });
      
      setClients(clients.map(c => c.id === selectedClient.id ? { ...c, notes: clientNotes } : c));
      setSelectedClient({ ...selectedClient, notes: clientNotes });
      toast({ title: 'Успешно', description: 'Бележките са запазени.' });
    } catch (error) {
      console.error("Error saving notes:", error);
      toast({ title: 'Грешка', description: 'Неуспешно запазване', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredClients = useMemo(() => {
    if (!searchTerm.trim()) return clients;
    const term = searchTerm.toLowerCase();
    return clients.filter(c => 
      c.name.toLowerCase().includes(term) ||
      c.email.toLowerCase().includes(term) ||
      c.phone.includes(term) ||
      c.notes.toLowerCase().includes(term)
    );
  }, [clients, searchTerm]);

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!salon) return null;

  return (
    <div className="min-h-screen py-8 md:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-10 left-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-60 right-10 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="container mx-auto max-w-7xl space-y-8">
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
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20">
                CRM Картотека
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Картон на клиента: <span className="bg-gradient-to-r from-teal-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Пълна история на посещенията и персонални бележки за всеки Ваш клиент.
            </p>
          </div>

          <Badge variant="secondary" className="px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm">
            Клиентска база: {clients.length}
          </Badge>
        </header>

        {/* Search Bar */}
        <div className="relative max-w-md">
          <Input
            type="text"
            placeholder="Търсене по име, телефон или бележка..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 pr-4 h-12 rounded-2xl bg-card/85 backdrop-blur-xl border-border/70 shadow-sm text-sm"
          />
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        </div>

        {/* Clients Grid */}
        {filteredClients.length === 0 ? (
          <Card className="text-center py-16 rounded-3xl border border-dashed border-border/80 bg-card/85 backdrop-blur-xl max-w-xl mx-auto shadow-xl">
            <CardContent className="space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-teal-500/10 flex items-center justify-center text-teal-500 mx-auto">
                <User className="h-10 w-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold">Няма намерени клиенти</h3>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-sm mx-auto">
                  {searchTerm ? 'Няма клиент, отговарящ на критериите за търсене.' : 'Когато клиенти направят резервация във Вашия салон, те автоматично ще се появят тук.'}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredClients.map((client) => (
              <Card 
                key={client.id} 
                className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-lg hover:shadow-2xl hover:border-teal-500/50 transition-all cursor-pointer overflow-hidden flex flex-col justify-between group hover:-translate-y-1"
                onClick={() => handleOpenClient(client)}
              >
                <CardHeader className="p-6 pb-3 space-y-2 border-b border-border/40">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 rounded-2xl bg-teal-500/10 text-teal-600 font-black text-sm flex items-center justify-center border border-teal-500/20 shrink-0">
                        {client.name.slice(0, 2).toUpperCase()}
                      </div>
                      <CardTitle className="text-base font-extrabold tracking-tight text-foreground truncate group-hover:text-teal-600 transition-colors">
                        {client.name}
                      </CardTitle>
                    </div>
                    {client.notes && (
                      <Badge variant="outline" className="text-[10px] font-bold rounded-full bg-teal-500/10 text-teal-600 border-teal-500/30 px-2 py-0.5 shrink-0 flex items-center gap-1">
                        <FileText className="h-3 w-3" /> Бележка
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground pt-1">
                    {client.phone && (
                      <p className="flex items-center gap-1.5 font-medium">
                        <Phone className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> {client.phone}
                      </p>
                    )}
                    {client.email && (
                      <p className="flex items-center gap-1.5 font-medium truncate">
                        <Mail className="h-3.5 w-3.5 text-primary shrink-0" /> {client.email}
                      </p>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-6 pt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-muted/30 border border-border/40">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Посещения</span>
                      <span className="font-extrabold text-teal-600 dark:text-teal-400 text-sm">{client.totalBookings}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-muted/30 border border-border/40">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Последно</span>
                      <span className="font-semibold text-foreground text-xs">{new Date(client.lastVisit).toLocaleDateString('bg-BG')}</span>
                    </div>
                  </div>

                  {client.notes && (
                    <p className="text-xs text-muted-foreground italic line-clamp-2 bg-muted/20 p-2.5 rounded-xl border border-border/40">
                      "{client.notes}"
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Client Profile & Notes Modal */}
        <Dialog open={!!selectedClient} onOpenChange={(open) => !open && setSelectedClient(null)}>
          <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-lg bg-card/95 backdrop-blur-xl border-border/70 shadow-2xl">
            {selectedClient && (
              <>
                <DialogHeader className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-teal-500/15 text-teal-600 font-black text-sm flex items-center justify-center">
                      {selectedClient.name.slice(0, 2).toUpperCase()}
                    </div>
                    <DialogTitle className="text-xl font-black tracking-tight text-foreground">
                      {selectedClient.name}
                    </DialogTitle>
                  </div>
                  <DialogDescription className="text-xs">
                    Персонално досие и бележки на клиента.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                  <div className="p-4 rounded-2xl bg-muted/30 border border-border/60 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">Телефон</span>
                      <p className="font-semibold text-foreground mt-0.5">{selectedClient.phone || 'Няма'}</p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">Имейл</span>
                      <p className="font-semibold text-foreground mt-0.5 truncate">{selectedClient.email || 'Няма'}</p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">Общо резервации</span>
                      <p className="font-black text-teal-600 dark:text-teal-400 text-sm mt-0.5">{selectedClient.totalBookings}</p>
                    </div>
                    <div>
                      <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">Последно посещение</span>
                      <p className="font-semibold text-foreground mt-0.5">{new Date(selectedClient.lastVisit).toLocaleDateString('bg-BG')}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes" className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-teal-600" /> Персонални бележки и предпочитания
                    </Label>
                    <Textarea 
                      id="notes" 
                      value={clientNotes} 
                      onChange={(e) => setClientNotes(e.target.value)} 
                      placeholder="Напр. Предпочита кафе без захар, чувствителен скалп, цвят на боя номер 7.1..." 
                      className="min-h-[120px] rounded-2xl bg-muted/30 border-border/70 text-xs sm:text-sm resize-none"
                    />
                    <p className="text-[11px] text-muted-foreground">Бележките са поверителни и са видими само за Вашия екип.</p>
                  </div>
                </div>

                <DialogFooter className="pt-2 flex gap-2">
                  <Button variant="ghost" onClick={() => setSelectedClient(null)} className="rounded-xl font-bold">Отказ</Button>
                  <Button onClick={handleSaveNotes} disabled={isSaving} className="rounded-xl font-bold bg-teal-600 hover:bg-teal-700 shadow-md">
                    <Save className="mr-2 h-4 w-4" /> {isSaving ? 'Запазване...' : 'Запази бележки'}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

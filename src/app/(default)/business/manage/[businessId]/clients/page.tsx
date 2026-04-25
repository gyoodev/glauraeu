'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { collection, query, getDocs, doc, getDoc, setDoc, where } from 'firebase/firestore';
import type { Salon, Booking } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Activity, User, Phone, Mail, FileText, Save, Clock } from 'lucide-react';
import Link from 'next/link';
import { Textarea } from '@/components/ui/textarea';

interface ClientProfile {
  id: string; // email or phone as ID, or userId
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
      if (!profile || profile.role !== 'business+') {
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
          // Use userId if available, otherwise fallback to email or phone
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
              notes: '' // will be loaded later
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

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 px-6">
        <Skeleton className="h-10 w-1/4 mb-6" />
        <Skeleton className="h-40 w-full mb-6" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!salon) return null;

  return (
    <div className="container mx-auto py-10 px-6 max-w-5xl">
      <div className="flex items-center mb-8">
        <Button variant="ghost" asChild className="mr-4">
          <Link href="/business/manage"><ArrowLeft className="mr-2 h-4 w-4" /> Назад</Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Картон на клиента (CRM)</h1>
          <p className="text-muted-foreground">{salon.name}</p>
        </div>
      </div>

      <div className="mb-6">
        <h2 className="text-xl font-semibold flex items-center">
          <Activity className="mr-2 h-5 w-5 text-teal-600" /> Клиентска база ({clients.length})
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Това са всички клиенти, които са имали поне една резервация при вас.</p>
      </div>

      {clients.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <User className="mx-auto h-16 w-16 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-medium mb-2">Нямате клиенти все още</h3>
            <p className="text-muted-foreground">Когато клиенти направят резервация във вашия салон, те автоматично ще се появят тук.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {clients.map((client) => (
            <Card key={client.id} className="flex flex-col cursor-pointer hover:border-teal-500 transition-colors" onClick={() => handleOpenClient(client)}>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex justify-between items-center">
                  <span className="truncate">{client.name}</span>
                  {client.notes && <span title="Има бележки"><FileText className="h-4 w-4 text-teal-500 flex-shrink-0" /></span>}
                </CardTitle>
                <CardDescription className="flex flex-col gap-1 mt-2">
                  {client.phone && <span className="flex items-center text-xs"><Phone className="h-3 w-3 mr-1" /> {client.phone}</span>}
                  {client.email && <span className="flex items-center text-xs"><Mail className="h-3 w-3 mr-1 truncate" /> {client.email}</span>}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-grow pt-0 text-sm">
                <div className="flex justify-between border-t pt-3 mt-1">
                  <span className="text-muted-foreground">Посещения:</span>
                  <span className="font-semibold text-teal-600">{client.totalBookings}</span>
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-muted-foreground">Последно:</span>
                  <span>{new Date(client.lastVisit).toLocaleDateString('bg-BG')}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* CLIENT DIALOG */}
      <Dialog open={!!selectedClient} onOpenChange={(open) => !open && setSelectedClient(null)}>
        <DialogContent className="sm:max-w-[500px]">
          {selectedClient && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <User className="h-5 w-5 text-teal-600" /> {selectedClient.name}
                </DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="bg-muted p-4 rounded-lg text-sm grid grid-cols-2 gap-2">
                  <div><span className="text-muted-foreground">Телефон:</span><br/>{selectedClient.phone || 'Няма'}</div>
                  <div><span className="text-muted-foreground">Имейл:</span><br/>{selectedClient.email || 'Няма'}</div>
                  <div><span className="text-muted-foreground">Общо резервации:</span><br/><span className="font-bold text-teal-600">{selectedClient.totalBookings}</span></div>
                  <div><span className="text-muted-foreground">Последно посещение:</span><br/>{new Date(selectedClient.lastVisit).toLocaleDateString('bg-BG')}</div>
                </div>
                
                <div className="grid gap-2 mt-2">
                  <Label htmlFor="notes" className="flex items-center"><FileText className="h-4 w-4 mr-1 text-teal-600" /> Персонални Бележки</Label>
                  <Textarea 
                    id="notes" 
                    value={clientNotes} 
                    onChange={(e) => setClientNotes(e.target.value)} 
                    placeholder="Напр. Алергична към боя Х, предпочита кафе без захар..." 
                    className="min-h-[150px] resize-none"
                  />
                  <p className="text-xs text-muted-foreground">Тези бележки са видими само за вас.</p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSelectedClient(null)}>Отказ</Button>
                <Button onClick={handleSaveNotes} disabled={isSaving} className="bg-teal-600 hover:bg-teal-700">
                  <Save className="mr-2 h-4 w-4" /> {isSaving ? 'Запазване...' : 'Запази бележки'}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

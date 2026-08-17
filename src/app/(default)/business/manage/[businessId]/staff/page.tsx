'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import { collection, query, getDocs, doc, getDoc, addDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import type { Salon, StaffMember, Service } from '@/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Trash2, Edit, Users, UserCircle2, Sparkles, Check, Scissors, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';

export default function StaffManagementPage() {
  const [salon, setSalon] = useState<Salon | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);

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
        await fetchSalonAndStaff(businessId, user.uid);
      }
    });

    return () => unsubscribe();
  }, [router, businessId]);

  const fetchSalonAndStaff = async (id: string, userId: string) => {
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

        const staffCollectionRef = collection(firestore, `salons/${id}/staff`);
        const staffSnapshot = await getDocs(staffCollectionRef);
        const staffMembers = staffSnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as StaffMember[];
        
        setStaff(staffMembers);
      } else {
        toast({ title: 'Грешка', description: 'Салонът не е намерен', variant: 'destructive' });
        router.push('/business/manage');
      }
    } catch (error) {
      console.error("Error fetching salon/staff:", error);
      toast({ title: 'Грешка', description: 'Възникна грешка при зареждане', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setName('');
    setTitle('');
    setPhotoUrl('');
    setSelectedServices([]);
    setEditingStaffId(null);
  };

  const handleOpenDialog = (staffMember?: StaffMember) => {
    if (staffMember) {
      setEditingStaffId(staffMember.id);
      setName(staffMember.name);
      setTitle(staffMember.title);
      setPhotoUrl(staffMember.photoUrl || '');
      setSelectedServices(staffMember.services || []);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSaveStaff = async () => {
    if (!name.trim() || !title.trim()) {
      toast({ title: 'Внимание', description: 'Моля, попълнете име и позиция.', variant: 'destructive' });
      return;
    }

    try {
      const staffData = {
        name: name.trim(),
        title: title.trim(),
        photoUrl: photoUrl.trim(),
        services: selectedServices,
      };

      if (editingStaffId) {
        const staffDocRef = doc(firestore, `salons/${businessId}/staff`, editingStaffId);
        await updateDoc(staffDocRef, staffData);
        setStaff(staff.map(s => s.id === editingStaffId ? { ...s, ...staffData } : s));
        toast({ title: 'Успешно', description: 'Данните на служителя са обновени.' });
      } else {
        const staffCollectionRef = collection(firestore, `salons/${businessId}/staff`);
        const newDocRef = await addDoc(staffCollectionRef, staffData);
        setStaff([...staff, { id: newDocRef.id, ...staffData } as StaffMember]);
        toast({ title: 'Успешно', description: 'Добавен е нов служител.' });
      }
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      console.error("Error saving staff:", error);
      toast({ title: 'Грешка', description: 'Неуспешно запазване', variant: 'destructive' });
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    if (!window.confirm("Сигурни ли сте, че искате да изтриете този служител?")) return;
    try {
      const staffDocRef = doc(firestore, `salons/${businessId}/staff`, staffId);
      await deleteDoc(staffDocRef);
      setStaff(staff.filter(s => s.id !== staffId));
      toast({ title: 'Успешно', description: 'Служителят е изтрит.' });
    } catch (error) {
      console.error("Error deleting staff:", error);
      toast({ title: 'Грешка', description: 'Неуспешно изтриване', variant: 'destructive' });
    }
  };

  const toggleService = (serviceId: string) => {
    setSelectedServices(prev => 
      prev.includes(serviceId) 
        ? prev.filter(id => id !== serviceId)
        : [...prev, serviceId]
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen py-10 px-4 sm:px-6 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-6 w-1/2 rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-3xl" />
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
      <div className="absolute top-60 right-10 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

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
              <Badge variant="outline" className="text-xs font-bold rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
                Персонал
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Управление на Персонал: <span className="bg-gradient-to-r from-blue-600 via-primary to-indigo-600 bg-clip-text text-transparent">{salon.name}</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Добавяйте членове на екипа, задавайте им специализации и избирайте кои услуги да извършват.
            </p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => handleOpenDialog()} className="rounded-2xl font-bold py-6 px-6 shadow-xl shadow-primary/20 hover:shadow-primary/35 transition-all bg-gradient-to-r from-primary to-blue-600">
                <PlusCircle className="mr-2 h-5 w-5" /> Добави служител
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-3xl p-6 sm:p-8 max-w-lg bg-card/95 backdrop-blur-xl border-border/70 shadow-2xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black tracking-tight text-foreground">
                  {editingStaffId ? 'Редактиране на служител' : 'Добавяне на нов служител'}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Попълнете профила и изберете кои услуги да се асоциират с този специалист.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Име и Фамилия</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Напр. Мария Иванова" className="rounded-xl h-11 bg-muted/30 border-border/70" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Позиция / Специалност</Label>
                  <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Напр. Топ Фризьор / Колорист" className="rounded-xl h-11 bg-muted/30 border-border/70" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="photoUrl" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Снимка (URL)</Label>
                  <Input id="photoUrl" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://..." className="rounded-xl h-11 bg-muted/30 border-border/70" />
                </div>
                
                {salon.services && salon.services.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Извършвани услуги ({selectedServices.length} избрани)
                    </Label>
                    <div className="space-y-1.5 border border-border/60 rounded-2xl p-3 max-h-44 overflow-y-auto bg-muted/20">
                      {salon.services.map((service: Service) => {
                        const isChecked = selectedServices.includes(service.id);
                        return (
                          <div key={service.id} className={`flex items-center space-x-2.5 p-2 rounded-xl transition-colors ${isChecked ? 'bg-primary/10 text-primary font-bold' : 'hover:bg-muted/40'}`}>
                            <Checkbox 
                              id={`service-${service.id}`} 
                              checked={isChecked}
                              onCheckedChange={() => toggleService(service.id)}
                              className="rounded-md"
                            />
                            <label htmlFor={`service-${service.id}`} className="text-xs cursor-pointer flex-grow">
                              {service.name}
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="pt-4 flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)} className="rounded-xl font-bold">Отказ</Button>
                <Button onClick={handleSaveStaff} className="rounded-xl font-bold shadow-md">
                  {editingStaffId ? 'Запази промените' : 'Добави специалист'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </header>

        {/* Staff Grid */}
        {staff.length === 0 ? (
          <Card className="text-center py-16 rounded-3xl border border-dashed border-border/80 bg-card/85 backdrop-blur-xl max-w-xl mx-auto shadow-xl">
            <CardContent className="space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-blue-500/10 flex items-center justify-center text-blue-500 mx-auto">
                <Users className="h-10 w-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold">Нямате добавени служители</h3>
                <p className="text-xs sm:text-sm text-muted-foreground max-w-sm mx-auto">
                  Ако имате екип, добавете ги тук, за да могат клиентите да избират при кого точно да запазят своя час.
                </p>
              </div>
              <Button onClick={() => handleOpenDialog()} className="rounded-2xl font-bold px-6 py-5 shadow-lg">
                <PlusCircle className="mr-2 h-4 w-4" /> Добавете първия специалист
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {staff.map((member) => (
              <Card key={member.id} className="rounded-3xl border border-border/70 bg-card/85 backdrop-blur-xl shadow-xl hover:shadow-2xl transition-all overflow-hidden flex flex-col justify-between">
                <CardHeader className="p-6 pb-4 flex flex-row items-center gap-4 border-b border-border/40">
                  {member.photoUrl ? (
                    <img src={member.photoUrl} alt={member.name} className="h-16 w-16 rounded-2xl object-cover border border-border/60 shadow-sm shrink-0" />
                  ) : (
                    <div className="h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-black text-xl border border-primary/20 shrink-0">
                      {member.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="overflow-hidden">
                    <CardTitle className="text-lg font-black tracking-tight text-foreground truncate">{member.name}</CardTitle>
                    <CardDescription className="text-xs font-semibold text-primary truncate mt-0.5">{member.title}</CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="p-6 flex-grow space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Scissors className="h-3.5 w-3.5 text-primary" /> Извършвани услуги
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {member.services && member.services.length > 0 
                      ? member.services.map(sid => {
                          const service = salon.services?.find(s => s.id === sid);
                          return (
                            <Badge key={sid} variant="secondary" className="text-[10px] font-semibold rounded-lg px-2 py-0.5 bg-muted/60">
                              {service ? service.name : 'Услуга'}
                            </Badge>
                          );
                        })
                      : <span className="text-xs text-muted-foreground italic">Всички услуги</span>
                    }
                  </div>
                </CardContent>

                <CardFooter className="p-6 pt-0 flex justify-end gap-2 border-t border-border/30 pt-4">
                  <Button variant="outline" size="sm" onClick={() => handleOpenDialog(member)} className="rounded-xl font-bold text-xs h-9">
                    <Edit className="h-3.5 w-3.5 mr-1.5" /> Редакция
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteStaff(member.id)} className="rounded-xl h-9 w-9 text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

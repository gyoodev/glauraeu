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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, PlusCircle, Trash2, Edit, Users, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';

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
      if (!profile || profile.role !== 'business+') {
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

        // Fetch staff subcollection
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
          <h1 className="text-3xl font-bold">Управление на Персонал</h1>
          <p className="text-muted-foreground">{salon.name}</p>
        </div>
      </div>

      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold flex items-center">
          <Users className="mr-2 h-5 w-5 text-primary" /> Вашият екип ({staff.length})
        </h2>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()}><PlusCircle className="mr-2 h-4 w-4" /> Добави служител</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>{editingStaffId ? 'Редактиране на служител' : 'Добавяне на нов служител'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Име и Фамилия</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Напр. Мария Иванова" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="title">Позиция / Специалност</Label>
                <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Напр. Топ Фризьор" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="photoUrl">Снимка (URL)</Label>
                <Input id="photoUrl" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://..." />
                <p className="text-xs text-muted-foreground">Можете да добавите линк към снимка на служителя.</p>
              </div>
              
              {salon.services && salon.services.length > 0 && (
                <div className="grid gap-2 mt-2">
                  <Label>Извършвани услуги (които клиентите могат да запазват при този служител)</Label>
                  <div className="space-y-2 border rounded-md p-3 max-h-40 overflow-y-auto">
                    {salon.services.map((service: Service) => (
                      <div key={service.id} className="flex items-center space-x-2">
                        <Checkbox 
                          id={`service-${service.id}`} 
                          checked={selectedServices.includes(service.id)}
                          onCheckedChange={() => toggleService(service.id)}
                        />
                        <label htmlFor={`service-${service.id}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                          {service.name}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button onClick={handleSaveStaff}>{editingStaffId ? 'Запази промените' : 'Добави служител'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {staff.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <UserCircle2 className="mx-auto h-16 w-16 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-medium mb-2">Нямате добавени служители</h3>
            <p className="text-muted-foreground mb-4">
              Ако работите сами, можете да използвате общия график. Ако имате екип, добавете ги тук, за да могат клиентите да избират при кого да запазят час.
            </p>
            <Button onClick={() => handleOpenDialog()} variant="outline">
              <PlusCircle className="mr-2 h-4 w-4" /> Добавете първия служител
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {staff.map((member) => (
            <Card key={member.id} className="flex flex-col">
              <CardHeader className="flex flex-row items-center gap-4">
                {member.photoUrl ? (
                  <img src={member.photoUrl} alt={member.name} className="h-16 w-16 rounded-full object-cover" />
                ) : (
                  <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                    <UserCircle2 className="h-10 w-10 text-muted-foreground" />
                  </div>
                )}
                <div>
                  <CardTitle className="text-lg">{member.name}</CardTitle>
                  <CardDescription>{member.title}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="flex-grow">
                <p className="text-sm font-medium mb-2">Извършва:</p>
                <ul className="text-sm text-muted-foreground list-disc pl-4 space-y-1">
                  {member.services && member.services.length > 0 
                    ? member.services.map(sid => {
                        const service = salon.services?.find(s => s.id === sid);
                        return <li key={sid}>{service ? service.name : 'Неизвестна услуга'}</li>;
                      })
                    : <li>Всички услуги</li>
                  }
                </ul>
              </CardContent>
              <CardFooter className="flex justify-end gap-2 border-t pt-4">
                <Button variant="outline" size="sm" onClick={() => handleOpenDialog(member)}>
                  <Edit className="h-4 w-4 mr-2" /> Редакция
                </Button>
                <Button variant="destructive" size="sm" onClick={() => handleDeleteStaff(member.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

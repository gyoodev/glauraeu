
'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { collection, getDocs, where, query as firestoreQuery, doc, deleteDoc, getFirestore } from 'firebase/firestore';
import { auth, getUserProfile, firestore } from '@/lib/firebase';
import type { UserProfile } from '@/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Trash2, UserPlus, Loader2, Copy, UserX, Mail, Search, ArrowUpDown, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { mapUserProfile } from '@/lib/mappers';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip'; 
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { TiptapEditor } from '@/components/admin/TiptapEditor';

export const dynamic = "force-dynamic";

interface NewUserFormState {
  email: string;
  password?: string;
  displayName: string;
  phoneNumber: string;
  role: UserProfile['role'];
}

interface DirectEmailState {
  to: string;
  subject: string;
  message: string; 
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'deactivationRequested'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof UserProfile | 'numericId'; direction: 'ascending' | 'descending' } | null>({ key: 'numericId', direction: 'ascending' });
  
  const { toast } = useToast();
  const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [currentEmailTarget, setCurrentEmailTarget] = useState<DirectEmailState>({ to: '', subject: '', message: '' });

  const [newUser, setNewUser] = useState<NewUserFormState>({
    email: '',
    password: '',
    displayName: '',
    phoneNumber: '',
    role: 'customer',
  });

  const fetchUsers = useCallback(async () => {
    if (!firestore) return;
    setIsLoading(true);
    setError(null);
    try {
      const usersCollection = collection(firestore, 'users');
      let q;
      if (filter === 'deactivationRequested') {
        q = firestoreQuery(usersCollection, where('deactivationRequested', '==', true));
      } else {
        q = firestoreQuery(usersCollection);
      }
      const userSnapshot = await getDocs(q);
      const usersList = userSnapshot.docs.map(docSnap => mapUserProfile(docSnap.data(), docSnap.id));
      setUsers(usersList);
    } catch (err: any) {
      console.error("Error fetching users:", err);
      setError("Failed to load users.");
      toast({ title: "Грешка", description: "Неуспешно зареждане на потребителите.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  }, [filter, toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);
  
  const sortedAndFilteredUsers = useMemo(() => {
    let sortableUsers = [...users];
    if (searchTerm) {
        sortableUsers = sortableUsers.filter(user => {
            const term = searchTerm.toLowerCase();
            return (
                user.displayName?.toLowerCase().includes(term) ||
                user.name?.toLowerCase().includes(term) ||
                user.email?.toLowerCase().includes(term) ||
                user.id?.toLowerCase().includes(term) ||
                user.numericId?.toString().includes(term)
            );
        });
    }
    if (sortConfig !== null) {
        sortableUsers.sort((a, b) => {
            const aValue = a[sortConfig.key as keyof UserProfile] ?? (sortConfig.key === 'numericId' ? a.numericId : undefined);
            const bValue = b[sortConfig.key as keyof UserProfile] ?? (sortConfig.key === 'numericId' ? b.numericId : undefined);
            if (aValue === undefined || aValue === null) return 1;
            if (bValue === undefined || bValue === null) return -1;
            if (aValue < bValue) return sortConfig.direction === 'ascending' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'ascending' ? 1 : -1;
            return 0;
        });
    }
    return sortableUsers;
  }, [users, searchTerm, sortConfig]);

  const requestSort = (key: keyof UserProfile | 'numericId') => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
        direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const handleCopy = (text: string) => {
    try {
      if (typeof window !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
          toast({ title: 'Копирано!', description: `UID е копиран.` });
        }).catch((err) => {
          console.error('Failed to copy: ', err);
          toast({ title: 'Грешка', description: 'Неуспешно копиране. Моля, копирайте ръчно.', variant: 'destructive' });
        });
      }
    } catch (e) {
      console.warn("Clipboard access denied");
    }
  };
  
  const handleDeleteUser = useCallback(async (userId: string, userEmail?: string) => {
    if (!firestore) return;
    if (!window.confirm(`Сигурни ли сте, че искате да изтриете потребителя ${userEmail || userId}?`)) return;
    setIsSubmitting(true);
    try {
        await deleteDoc(doc(firestore, 'users', userId));
        toast({ title: "Успех", description: `Потребител ${userEmail || userId} беше изтрит.` });
        await fetchUsers(); 
    } catch (err: any) {
        toast({ title: "Грешка при изтриване", description: err.message, variant: "destructive" });
    } finally {
        setIsSubmitting(false);
    }
  }, [fetchUsers, toast]);

  const handleUpdateUserRole = useCallback(async (userId: string, newRole: UserProfile['role']) => {
    setIsSubmitting(true);
    if (!auth.currentUser) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch('/api/admin/update-user-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
        body: JSON.stringify({ uid: userId, role: newRole }),
      });
      if (!response.ok) throw new Error('Грешка при актуализиране на роля.');
      toast({ title: "Успех", description: `Ролята е актуализирана.` });
      await fetchUsers();
    } catch (err: any) {
      toast({ title: 'Грешка', description: err.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  }, [fetchUsers, toast]);

  const handleCreateUser = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    if (!auth.currentUser) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
        body: JSON.stringify(newUser),
      });
      if (!response.ok) throw new Error('Грешка при създаване на потребител.');
      toast({ title: "Потребителят е създаден" });
      setNewUser({ email: '', password: '', displayName: '', phoneNumber: '', role: 'customer' });
      await fetchUsers();
    } catch (err: any) {
      toast({ title: 'Грешка', description: err.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  }, [newUser, fetchUsers, toast]);

  const handleSendDirectEmail = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSendingEmail(true);
    try {
      const response = await fetch('/api/send-email/direct-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentEmailTarget),
      });
      if (!response.ok) throw new Error('Неуспешно изпращане.');
      toast({ title: "Имейлът е изпратен успешно!" });
      setIsEmailDialogOpen(false);
    } catch (err: any) {
      toast({ title: "Грешка", description: err.message, variant: "destructive" });
    } finally {
      setIsSendingEmail(false);
    }
  };

  if (isLoading && users.length === 0) {
    return <div className="container mx-auto py-10 px-4"><Skeleton className="h-10 w-full mb-4" /><Skeleton className="h-64 w-full" /></div>;
  }

  return (
    <TooltipProvider>
    <div className="container mx-auto py-10 px-4 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold mb-6">Управление на потребители</h1>

      <Card className="mb-8 shadow-md">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold flex items-center"><UserPlus className="mr-2 h-6 w-6 text-primary"/>Създаване на нов потребител</CardTitle>
        </CardHeader>
        <form onSubmit={handleCreateUser}>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><Label htmlFor="email">Имейл</Label><Input id="email" type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required /></div>
            <div><Label htmlFor="displayName">Име</Label><Input id="displayName" value={newUser.displayName} onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })} required /></div>
            <div><Label htmlFor="role">Роля</Label>
              <Select value={newUser.role} onValueChange={(value) => setNewUser({ ...newUser, role: value as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="customer">Клиент</SelectItem><SelectItem value="business">Бизнес</SelectItem><SelectItem value="admin">Админ</SelectItem></SelectContent>
              </Select>
            </div>
          </CardContent>
          <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Създай</Button></CardFooter>
        </form>
      </Card>

      <Card className="shadow-md">
         <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-grow">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/>
                    <Input placeholder="Търсене..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
                </div>
            </div>
         </CardHeader>
         <CardContent>
            <div className="overflow-x-auto">
                <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead><Button variant="ghost" onClick={() => requestSort('numericId')}>ID <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                        <TableHead><Button variant="ghost" onClick={() => requestSort('email')}>Имейл <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                        <TableHead><Button variant="ghost" onClick={() => requestSort('name')}>Име <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                        <TableHead>Действия</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {sortedAndFilteredUsers.map(user => (
                    <TableRow key={user.id} className={user.deactivationRequested ? 'bg-destructive/10' : ''}>
                        <TableCell><div className="flex items-center gap-2"><span>{user.numericId || 'N/A'}</span><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleCopy(user.id)}><Copy className="h-4 w-4" /></Button></div></TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.name}</TableCell>
                        <TableCell className="space-x-2">
                          <Button variant="secondary" size="sm" onClick={() => user.email && (setCurrentEmailTarget({to: user.email, subject: '', message: ''}), setIsEmailDialogOpen(true))}><Mail className="h-4 w-4" /></Button>
                          <Button variant="destructive" size="sm" onClick={() => handleDeleteUser(user.id, user.email)}><Trash2 className="h-4 w-4" /></Button>
                        </TableCell>
                    </TableRow>
                    ))}
                </TableBody>
                </Table>
            </div>
        </CardContent>
      </Card>
    </div>

    <Dialog open={isEmailDialogOpen} onOpenChange={setIsEmailDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
            <DialogHeader><DialogTitle>Имейл до {currentEmailTarget.to}</DialogTitle></DialogHeader>
            <form onSubmit={handleSendDirectEmail} className="space-y-4 py-4">
                <Input placeholder="Тема" value={currentEmailTarget.subject} onChange={(e) => setCurrentEmailTarget({...currentEmailTarget, subject: e.target.value})} required />
                <TiptapEditor content={currentEmailTarget.message} onChange={(newContent) => setCurrentEmailTarget({ ...currentEmailTarget, message: newContent })} disabled={isSendingEmail} />
                <DialogFooter><Button type="submit" disabled={isSendingEmail}>{isSendingEmail && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Изпрати</Button></DialogFooter>
            </form>
        </DialogContent>
    </Dialog>
    </TooltipProvider>
  );
}

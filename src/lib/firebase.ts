
import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  collection,
  addDoc,
  setDoc,
  query,
  where,
  getDocs,
  orderBy,
  updateDoc,
  limit,
  serverTimestamp,
  doc,
  getDoc,
  deleteDoc,
  type FieldValue,
  arrayRemove,
  arrayUnion,
  type Firestore,
} from 'firebase/firestore';
import type { UserProfile, Service, Booking, Notification, NotificationType, NewsletterSubscriber, Payment } from '@/types';
import { mapUserProfile, mapBooking, mapNotification, mapNewsletterSubscriber, mapPayment } from '@/lib/mappers';
import { format } from 'date-fns';

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const isFirebaseConfigured =
  !!firebaseConfig.apiKey &&
  !!firebaseConfig.authDomain &&
  !!firebaseConfig.projectId;

let app: FirebaseApp | undefined;
let authInstance: Auth;
let firestoreInstance: Firestore;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    authInstance = typeof window !== 'undefined' ? getAuth(app) : ({} as Auth);
    firestoreInstance = getFirestore(app);
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    authInstance = {} as Auth;
    firestoreInstance = {} as Firestore;
  }
} else {
  authInstance = {} as Auth;
  firestoreInstance = {} as Firestore;
}

export const createBooking = async (bookingDetails: {
  salonId: string;
  salonName: string;
  salonOwnerId?: string;
  userId: string;
  service: Service;
  date: string;
  time: string;
  clientName: string; 
  clientEmail: string; 
  clientPhoneNumber: string; 
  salonAddress?: string;
  salonPhoneNumber?: string;
  staffId?: string;
  staffName?: string;
}) => {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') throw new Error("Firebase not initialized.");
  try {
    const userProfile = await getUserProfile(bookingDetails.userId);
    const clientName = userProfile?.name || bookingDetails.clientName;
    const clientEmail = userProfile?.email || bookingDetails.clientEmail;
    const clientPhoneNumber = userProfile?.phoneNumber || bookingDetails.clientPhoneNumber;

    const { categoryIcon, ...serviceToStore } = bookingDetails.service;

    const dateKey = format(new Date(bookingDetails.date), 'yyyy-MM-dd');

    const bookingDataForFirestore = {
      salonId: bookingDetails.salonId,
      salonName: bookingDetails.salonName,
      salonOwnerId: bookingDetails.salonOwnerId,
      userId: bookingDetails.userId,
      serviceId: bookingDetails.service.id,
      serviceName: bookingDetails.service.name,
      date: bookingDetails.date,
      bookingDate: dateKey,
      time: bookingDetails.time,
      status: 'pending',
      createdAt: serverTimestamp(),
      clientName: clientName,
      clientEmail: clientEmail,
      clientPhoneNumber: clientPhoneNumber,
      salonAddress: bookingDetails.salonAddress,
      salonPhoneNumber: bookingDetails.salonPhoneNumber,
      staffId: bookingDetails.staffId,
      staffName: bookingDetails.staffName,
      service: serviceToStore,
    };

    const docRef = await addDoc(collection(firestoreInstance, 'bookings'), bookingDataForFirestore as any);
    
    const salonRef = doc(firestoreInstance, 'salons', bookingDetails.salonId);
    await updateDoc(salonRef, {
        [`availability.${dateKey}`]: arrayRemove(bookingDetails.time)
    });

    return docRef.id;
  } catch (error) {
    throw error;
  }
};

export const getUserBookings = async (userId: string): Promise<Booking[]> => {
  if (!firestoreInstance || !userId || !isFirebaseConfigured || typeof window === 'undefined') return [];
  try {
    const q = query(
      collection(firestoreInstance, 'bookings'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapBooking({ id: docSnap.id, ...docSnap.data() }));
  } catch (e) {
    return [];
  }
};

export const getUserPayments = async (userId: string): Promise<Payment[]> => {
  if (!firestoreInstance || !userId || !isFirebaseConfigured || typeof window === 'undefined') return [];
  try {
    const q = query(
      collection(firestoreInstance, 'promotionsPayments'),
      where('userId', 'in', [userId]),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapPayment(docSnap.data(), docSnap.id));
  } catch (e) {
    return [];
  }
};

export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  if (!firestoreInstance || !userId || !isFirebaseConfigured || typeof window === 'undefined') return null;
  try {
    const userDocRef = doc(firestoreInstance, 'users', userId);
    const userDocSnap = await getDoc(userDocRef);
    
    if (userDocSnap.exists()) {
      const data = userDocSnap.data() || {};
      const mapped = mapUserProfile(data, userDocSnap.id);

      // Auto-backfill missing schema fields in Firestore if authenticated as this user
      const currentUser = authInstance?.currentUser;
      if (currentUser && currentUser.uid === userId) {
        const missingFields: Record<string, any> = {};
        if (data.role === undefined) missingFields.role = mapped.role || 'customer';
        if (data.preferences === undefined) missingFields.preferences = mapped.preferences;
        if (data.dailyCheckIns === undefined) missingFields.dailyCheckIns = [];
        if (data.deactivationRequested === undefined) missingFields.deactivationRequested = false;
        if (data.name === undefined && (mapped.name || currentUser.displayName)) {
          missingFields.name = mapped.name || currentUser.displayName;
        }
        if (data.displayName === undefined && (mapped.displayName || currentUser.displayName)) {
          missingFields.displayName = mapped.displayName || currentUser.displayName;
        }
        if (data.email === undefined && (mapped.email || currentUser.email)) {
          missingFields.email = mapped.email || currentUser.email;
        }
        if (data.phoneNumber === undefined && (mapped.phoneNumber || currentUser.phoneNumber)) {
          missingFields.phoneNumber = mapped.phoneNumber || currentUser.phoneNumber || '';
        }

        if (Object.keys(missingFields).length > 0) {
          setDoc(userDocRef, missingFields, { merge: true }).catch((err) => {
            console.debug('Background user profile field sync:', err);
          });
        }
      }

      // Check if Business+ subscription has expired
      if (mapped.role === 'business+' && mapped.businessPlusExpiresAt) {
        const expiryDate = new Date(mapped.businessPlusExpiresAt);
        if (!isNaN(expiryDate.getTime()) && expiryDate < new Date()) {
          const restoredRole = mapped.previousRole || 'business';
          mapped.role = restoredRole;
          mapped.businessplus = false;

          const currentUser = authInstance?.currentUser;
          if (currentUser && currentUser.uid === userId) {
            setDoc(userDocRef, {
              role: restoredRole,
              businessplus: false,
              lastUpdatedAt: new Date().toISOString(),
            }, { merge: true }).catch((err) => {
              console.debug('Background subscription expiration sync:', err);
            });
          }
        }
      }

      return mapped;
    } else {
      // Auto-create document if authenticated user doesn't have a document in Firestore
      const currentUser = authInstance?.currentUser;
      if (currentUser && currentUser.uid === userId) {
        const newProfile = {
          userId: currentUser.uid,
          email: currentUser.email || '',
          name: currentUser.displayName || 'Потребител',
          displayName: currentUser.displayName || 'Потребител',
          profilePhotoUrl: currentUser.photoURL || '',
          role: 'customer',
          preferences: {
            favoriteServices: [],
            priceRange: '',
            preferredLocations: [],
            favoriteSalons: [],
          },
          dailyCheckIns: [],
          deactivationRequested: false,
          phoneNumber: currentUser.phoneNumber || '',
          createdAt: serverTimestamp(),
        };
        await setDoc(userDocRef, newProfile, { merge: true });
        return mapUserProfile(newProfile, userId);
      }
    }
    return null;
  } catch (e) {
    return null;
  }
};

export const updateUserRole = async (userId: string, role: UserProfile['role']) => {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') throw new Error("Firebase not initialized.");
  try {
    const userDocRef = doc(firestoreInstance, 'users', userId);
    await setDoc(userDocRef, { role, lastUpdatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    throw error;
  }
};

export const getUserNotifications = async (userId: string): Promise<Notification[]> => {
  if (!firestoreInstance || !userId || !isFirebaseConfigured || typeof window === 'undefined') return [];
  try {
    const q = query(
      collection(firestoreInstance, 'notifications'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapNotification({ id: docSnap.id, ...docSnap.data() }));
  } catch (e) {
    return [];
  }
};

export const markNotificationAsRead = async (notificationId: string): Promise<void> => {
  if (!firestoreInstance || !notificationId || !isFirebaseConfigured || typeof window === 'undefined') return;
  try {
    const notificationRef = doc(firestoreInstance, 'notifications', notificationId);
    await updateDoc(notificationRef, { read: true });
  } catch (e) {}
};

export const markAllUserNotificationsAsRead = async (userId: string): Promise<void> => {
  if (!firestoreInstance || !userId || !isFirebaseConfigured || typeof window === 'undefined') return;
  try {
    const q = query(
      collection(firestoreInstance, 'notifications'),
      where('userId', '==', userId),
      where('read', '==', false)
    );
    const querySnapshot = await getDocs(q);
    const batchPromises = querySnapshot.docs.map((docSnap) => 
        updateDoc(doc(firestoreInstance, 'notifications', docSnap.id), { read: true })
    );
    if (batchPromises.length > 0) {
      await Promise.all(batchPromises);
    }
  } catch (e) {}
};

export async function subscribeToNewsletter(email: string): Promise<{ success: boolean; message: string }> {
  if (!firestoreInstance || !email || !isFirebaseConfigured || typeof window === 'undefined') {
    return { success: false, message: 'Инициализация или имейл липсват.' };
  }
  try {
    const subscribersCollectionRef = collection(firestoreInstance, 'newsletterSubscribers');
    const q = query(subscribersCollectionRef, where('email', '==', email.toLowerCase()));
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      return { success: false, message: 'Този имейл вече е абониран за нашия бюлетин.' };
    }

    await addDoc(collection(firestoreInstance, 'newsletterSubscribers'), {
      email: email.toLowerCase(),
      subscribedAt: serverTimestamp(),
    });
    return { success: true, message: 'Вие се абонирахте успешно!' };
  } catch (e) {
    return { success: false, message: 'Възникна грешка при абонирането. Моля, опитайте отново.' };
  }
}

export async function getNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') return [];
  try {
    const subscribersRef = collection(firestoreInstance, 'newsletterSubscribers');
    const q = query(subscribersRef, orderBy('subscribedAt', 'desc'));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapNewsletterSubscriber({ id: docSnap.id, ...docSnap.data() }));
  } catch (e) {
    return [];
  }
}

export async function getNewsletterSubscriptionStatus(email: string): Promise<boolean> {
  if (!firestoreInstance || !email || !isFirebaseConfigured || typeof window === 'undefined') return false;
  try {
    const subscribersRef = collection(firestoreInstance, 'newsletterSubscribers');
    const q = query(subscribersRef, where('email', '==', email), limit(1));
    const querySnapshot = await getDocs(q);
    return !querySnapshot.empty;
  } catch (e) {
    return false;
  }
}

export interface AssistantFeedbackItem {
  id: string;
  rating: number;
  tags?: string[];
  comment?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  createdAt?: any;
}

export async function submitAssistantFeedback(feedback: {
  rating: number;
  tags?: string[];
  comment?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
}): Promise<{ success: boolean; message?: string }> {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') {
    return { success: false, message: 'Firestore не е инициализиран.' };
  }
  try {
    const cleanData: Record<string, any> = {
      rating: Number(feedback.rating) || 5,
      createdAt: serverTimestamp(),
    };

    if (Array.isArray(feedback.tags) && feedback.tags.length > 0) {
      cleanData.tags = feedback.tags;
    }
    if (feedback.comment && feedback.comment.trim()) {
      cleanData.comment = feedback.comment.trim();
    }
    if (feedback.userId) {
      cleanData.userId = feedback.userId;
    }
    if (feedback.userName) {
      cleanData.userName = feedback.userName;
    }
    if (feedback.userEmail) {
      cleanData.userEmail = feedback.userEmail;
    }

    await addDoc(collection(firestoreInstance, 'assistantFeedback'), cleanData);
    return { success: true, message: 'Благодарим за Вашата оценка!' };
  } catch (error: any) {
    console.error("Error submitting assistant feedback:", error);
    return { success: false, message: error?.message || 'Грешка при записване на обратната връзка.' };
  }
}

export async function getAssistantFeedbacks(): Promise<AssistantFeedbackItem[]> {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') return [];
  try {
    const feedbackRef = collection(firestoreInstance, 'assistantFeedback');
    const q = query(feedbackRef, orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as AssistantFeedbackItem[];
  } catch (error) {
    console.error("Error loading assistant feedbacks:", error);
    return [];
  }
}

export async function deleteAssistantFeedback(feedbackId: string): Promise<boolean> {
  if (!firestoreInstance || !isFirebaseConfigured || typeof window === 'undefined') return false;
  try {
    await deleteDoc(doc(firestoreInstance, 'assistantFeedback', feedbackId));
    return true;
  } catch (error) {
    console.error("Error deleting assistant feedback:", error);
    return false;
  }
}

export { app, authInstance as auth, firestoreInstance as firestore, isFirebaseConfigured };

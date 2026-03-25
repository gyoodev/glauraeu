
// src/lib/firebase.ts

// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  where,
  getDocs,
  orderBy,
  updateDoc,
  limit,
  serverTimestamp,
  doc,
  getDoc,
  type FieldValue,
  arrayRemove,
  arrayUnion,
} from 'firebase/firestore';
import type { UserProfile, Service, Booking, Notification, NotificationType, NewsletterSubscriber, Payment } from '@/types';
import { mapUserProfile, mapBooking, mapNotification, mapNewsletterSubscriber, mapPayment } from '@/lib/mappers';
import { format } from 'date-fns';
import { bg } from 'date-fns/locale';

// Standard Firebase configuration object, populated from environment variables.
const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Check if all necessary config values are present. This is crucial for build time.
const isFirebaseConfigured =
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId;

let app: FirebaseApp;
let authInstance: ReturnType<typeof getAuth>;
let firestoreInstance: ReturnType<typeof getFirestore>;

// Initialize Firebase synchronously. This is the standard and most reliable way.
if (isFirebaseConfigured) {
  if (!getApps().length) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApp(); // If already initialized, get the existing app
  }
  authInstance = getAuth(app);
  firestoreInstance = getFirestore(app);
} else {
  // This block will run if config is missing.
  // It prevents the app from crashing but logs a critical error.
  console.error("CRITICAL: Firebase configuration is missing. The application will not function correctly. Check your environment variables.");
  // We provide dummy instances to prevent crashing on import, but they will fail on use.
  app = {} as FirebaseApp;
  authInstance = {} as ReturnType<typeof getAuth>;
  firestoreInstance = {} as ReturnType<typeof getFirestore>;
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
}) => {
  if (!isFirebaseConfigured) throw new Error("Firebase not initialized.");
  try {
    const userProfile = await getUserProfile(bookingDetails.userId);
    const clientName = userProfile?.name || bookingDetails.clientName;
    const clientEmail = userProfile?.email || bookingDetails.clientEmail;
    const clientPhoneNumber = userProfile?.phoneNumber || bookingDetails.clientPhoneNumber;

    const { categoryIcon, ...serviceToStore } = bookingDetails.service;

    const bookingDataForFirestore: Omit<Booking, 'id' | 'startTime' | 'endTime' | 'createdAt' | 'serviceId' | 'serviceName' | 'service'> & { serviceId: string; serviceName: string; service?: Omit<Service, 'categoryIcon'>; createdAt: FieldValue } = {
      salonId: bookingDetails.salonId,
      salonName: bookingDetails.salonName,
      salonOwnerId: bookingDetails.salonOwnerId,
      userId: bookingDetails.userId,
      serviceId: bookingDetails.service.id,
      serviceName: bookingDetails.service.name,
      date: bookingDetails.date,
      time: bookingDetails.time,
      status: 'pending',
      createdAt: serverTimestamp(),
      clientName: clientName,
      clientEmail: clientEmail,
      clientPhoneNumber: clientPhoneNumber,
      salonAddress: bookingDetails.salonAddress,
      salonPhoneNumber: bookingDetails.salonPhoneNumber,
      service: serviceToStore,
    };

    const docRef = await addDoc(collection(firestoreInstance, 'bookings'), bookingDataForFirestore as any);
    
    const salonRef = doc(firestoreInstance, 'salons', bookingDetails.salonId);
    const dateKey = format(new Date(bookingDetails.date), 'yyyy-MM-dd');
    await updateDoc(salonRef, {
        [`availability.${dateKey}`]: arrayRemove(bookingDetails.time)
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
    const formattedBookingDate = format(new Date(bookingDetails.date), 'dd.MM.yyyy', { locale: bg });

    if (bookingDetails.salonOwnerId) {
      const ownerProfile = await getUserProfile(bookingDetails.salonOwnerId);
      
      await addDoc(collection(firestoreInstance, 'notifications'), {
        userId: bookingDetails.salonOwnerId,
        message: `Нова резервация за ${bookingDetails.service.name} в ${bookingDetails.salonName} от ${clientName || 'клиент'} на ${formattedBookingDate} в ${bookingDetails.time}.`,
        link: `/business/salon-bookings/${bookingDetails.salonId}`,
        read: false,
        createdAt: serverTimestamp(),
        type: 'new_booking_business' as NotificationType,
        relatedEntityId: docRef.id,
      });

      if (ownerProfile?.email) {
          try {
              await fetch(`${appUrl}/api/send-email/new-booking-business`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                      ownerEmail: ownerProfile.email,
                      salonName: bookingDetails.salonName,
                      serviceName: bookingDetails.service.name,
                      bookingDate: formattedBookingDate,
                      bookingTime: bookingDetails.time,
                      clientName: clientName,
                      clientPhoneNumber: clientPhoneNumber,
                  }),
              });
          } catch (emailError) {
              console.warn('Error sending new booking email to business:', emailError);
          }
      }
    }

    if (clientEmail) {
        try {
            await fetch(`${appUrl}/api/send-email/new-booking-client`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    clientEmail: clientEmail,
                    clientName: clientName,
                    salonName: bookingDetails.salonName,
                    serviceName: bookingDetails.service.name,
                    bookingDate: formattedBookingDate,
                    bookingTime: bookingDetails.time,
                    salonAddress: bookingDetails.salonAddress,
                    salonPhoneNumber: bookingDetails.salonPhoneNumber,
                }),
            });
        } catch (emailError) {
            console.warn('Error sending booking confirmation email to client:', emailError);
        }
    }

    return docRef.id;
  } catch (error) {
    console.error('Error creating booking:', error);
    throw error;
  }
};

export const getUserBookings = async (userId: string): Promise<Booking[]> => {
  if (!isFirebaseConfigured || !userId) return [];
  try {
    const q = query(
      collection(firestoreInstance, 'bookings'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapBooking({ id: docSnap.id, ...docSnap.data() }));
  } catch (e) {
    console.error(`Error fetching bookings for user ${userId}`, e);
    return [];
  }
};

export const getUserPayments = async (userId: string): Promise<Payment[]> => {
  if (!isFirebaseConfigured || !userId) return [];
  try {
    const q = query(
      collection(firestoreInstance, 'promotionsPayments'),
      where('userId', 'in', [userId]),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapPayment(docSnap.data(), docSnap.id));
  } catch (e) {
    console.error(`Error fetching payments for user ${userId}`, e);
    return [];
  }
};

export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  if (!isFirebaseConfigured || !userId) return null;
  try {
    const userDocRef = doc(firestoreInstance, 'users', userId);
    const userDocSnap = await getDoc(userDocRef);
    if (userDocSnap.exists()) {
      return mapUserProfile(userDocSnap.data(), userDocSnap.id);
    }
    return null;
  } catch (e) {
    console.error(`Error fetching user profile for UID ${userId}`, e);
    return null;
  }
};

export const updateUserRole = async (userId: string, role: UserProfile['role']) => {
  if (!isFirebaseConfigured) throw new Error("Firebase not initialized.");
  try {
    const userDocRef = doc(firestoreInstance, 'users', userId);
    await updateDoc(userDocRef, { role });
  } catch (error) {
    console.error('Error updating user role:', error);
    throw error;
  }
};

export const getUserNotifications = async (userId: string): Promise<Notification[]> => {
  if (!isFirebaseConfigured || !userId) return [];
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
    console.error(`Error fetching user notifications for ${userId}`, e);
    return [];
  }
};

export const markNotificationAsRead = async (notificationId: string): Promise<void> => {
  if (!isFirebaseConfigured || !notificationId) return;
  try {
    const notificationRef = doc(firestoreInstance, 'notifications', notificationId);
    await updateDoc(notificationRef, { read: true });
  } catch (e) {
    console.error(`Error marking notification ${notificationId} as read`, e);
  }
};

export const markAllUserNotificationsAsRead = async (userId: string): Promise<void> => {
  if (!isFirebaseConfigured || !userId) return;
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
  } catch (e) {
    console.error(`Error marking all user notifications as read for ${userId}`, e);
  }
};

export async function subscribeToNewsletter(email: string): Promise<{ success: boolean; message: string }> {
  if (!isFirebaseConfigured || !email) {
    return { success: false, message: 'Имейлът е задължителен.' };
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
    console.error('Error subscribing to newsletter:', e);
    return { success: false, message: 'Възникна грешка при абонирането. Моля, опитайте отново.' };
  }
}

export async function getNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const subscribersRef = collection(firestoreInstance, 'newsletterSubscribers');
    const q = query(subscribersRef, orderBy('subscribedAt', 'desc'));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(docSnap => mapNewsletterSubscriber({ id: docSnap.id, ...docSnap.data() }));
  } catch (e) {
    console.error("Error fetching newsletter subscribers", e);
    return [];
  }
}

export async function getNewsletterSubscriptionStatus(email: string): Promise<boolean> {
  if (!isFirebaseConfigured || !email) return false;
  try {
    const subscribersRef = collection(firestoreInstance, 'newsletterSubscribers');
    const q = query(subscribersRef, where('email', '==', email), limit(1));
    const querySnapshot = await getDocs(q);
    return !querySnapshot.empty;
  } catch (e) {
    console.error('Could not check newsletter subscription status:', e);
    return false;
  }
}

// Re-export the initialized instances
export { app, authInstance as auth, firestoreInstance as firestore, isFirebaseConfigured };

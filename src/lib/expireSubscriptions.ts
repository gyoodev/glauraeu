import 'server-only';

import { adminDb } from '@/lib/firebaseAdmin';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

/**
 * Daily maintenance for subscriptions and promotions.
 *
 * Runs from the Vercel cron (`/api/cron/check-subscriptions`) and from the
 * Netlify scheduled function (`netlify/functions/cleanup-expired.mts`). It is
 * also triggered manually from the admin panels.
 *
 * What it does:
 *   1. Deactivates expired salon promotions.
 *   2. Deactivates expired last-minute offers.
 *   3. Downgrades Business+ users whose subscription has expired.
 *   4. Marks `subscriptions` documents whose billing period has ended as
 *      `expired` and downgrades the linked user if needed.
 */

const ACTIVE_SUBSCRIPTION_STATUSES = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'incomplete',
] as const;

export interface ExpiryMaintenanceStats {
  salonsCleaned: number;
  lastMinuteCleaned: number;
  usersCleaned: number;
  userSalonsCleaned: number;
  subscriptionsExpired: number;
  timestamp: string;
}

export interface ExpiryMaintenanceResult {
  success: boolean;
  message: string;
  stats: ExpiryMaintenanceStats;
}

interface MutableStats {
  usersCleaned: number;
  userSalonsCleaned: number;
}

/** Converts Firestore Timestamp / ISO string / Date / number to epoch millis. */
function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  const maybeTimestamp = value as { toMillis?: () => number; toDate?: () => Date };
  if (typeof maybeTimestamp.toMillis === 'function') return maybeTimestamp.toMillis();
  if (typeof maybeTimestamp.toDate === 'function') return maybeTimestamp.toDate().getTime();

  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  }

  return null;
}

async function downgradeBusinessPlusUser(
  userId: string,
  data: Record<string, any>,
  now: Date,
  stats: MutableStats
): Promise<boolean> {
  if (!adminDb) return false;
  if (data?.role !== 'business+') return false;

  const restoredRole = data.previousRole;
  const targetRole = restoredRole && restoredRole !== 'business+' ? restoredRole : 'business';
  const nowIso = now.toISOString();

  await adminDb.collection('users').doc(userId).update({
    role: targetRole,
    businessplus: false,
    businessPlusExpiresAt: null,
    lastUpdatedAt: nowIso,
  });
  stats.usersCleaned++;

  // Remove the Business+ flag from every salon the user owns.
  try {
    const userSalonsSnap = await adminDb
      .collection('salons')
      .where('ownerId', '==', userId)
      .get();

    for (const salonDoc of userSalonsSnap.docs) {
      if (salonDoc.data().isBusinessPlus) {
        await salonDoc.ref.update({
          isBusinessPlus: false,
          lastUpdatedAt: nowIso,
        });
        stats.userSalonsCleaned++;
      }
    }
  } catch (salonUpdateError) {
    console.error("Error updating user's salons on subscription expiration:", salonUpdateError);
  }

  try {
    await adminDb.collection('notifications').add({
      userId,
      message: `Вашият абонамент Glaura Бизнес+ изтече. Ролята Ви беше върната на "${
        targetRole === 'business' ? 'Бизнес' : 'Потребител'
      }". Можете да подновите абонамента си по всяко време за пълен достъп до премиум функциите.`,
      type: 'warning',
      read: false,
      createdAt: AdminTimestamp.fromDate(now),
      link: '/business/plus',
    });
  } catch (notificationError) {
    console.error('Failed to write subscription expiration notification:', notificationError);
  }

  return true;
}

export async function runExpiryMaintenance(): Promise<ExpiryMaintenanceResult> {
  if (!adminDb) {
    throw new Error('Firebase Admin is not configured on the server.');
  }

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const stats: ExpiryMaintenanceStats = {
    salonsCleaned: 0,
    lastMinuteCleaned: 0,
    usersCleaned: 0,
    userSalonsCleaned: 0,
    subscriptionsExpired: 0,
    timestamp: nowIso,
  };
  const mutableStats: MutableStats = { usersCleaned: 0, userSalonsCleaned: 0 };

  console.log('Starting daily subscription & promotion maintenance at:', nowIso);

  // 1. Expired salon promotions.
  try {
    const salonsSnapshot = await adminDb
      .collection('salons')
      .where('promotion.isActive', '==', true)
      .get();

    for (const salonDoc of salonsSnapshot.docs) {
      const data = salonDoc.data();
      const expiresMs = toMillis(data.promotion?.expiresAt);
      if (expiresMs === null || expiresMs >= nowMs) continue;

      await salonDoc.ref.update({
        'promotion.isActive': false,
        lastUpdatedAt: nowIso,
      });
      stats.salonsCleaned++;

      if (data.ownerId) {
        try {
          await adminDb.collection('notifications').add({
            userId: data.ownerId,
            message: `Промоцията за салон "${
              data.name || 'Вашият салон'
            }" изтече. За да запазите челна позиция и значка за промоция, можете да я подновите по всяко време.`,
            type: 'info',
            read: false,
            createdAt: AdminTimestamp.fromDate(now),
            link: `/business/promote/${salonDoc.id}`,
          });
        } catch (notificationError) {
          console.error('Failed to write salon promotion expiration notification:', notificationError);
        }
      }
    }
  } catch (salonError) {
    console.error('Salon promotions cleanup error:', salonError);
  }

  // 2. Expired last-minute offers.
  try {
    const lastMinuteSnapshot = await adminDb
      .collection('salons')
      .where('lastMinuteOffer.isActive', '==', true)
      .get();

    for (const salonDoc of lastMinuteSnapshot.docs) {
      const data = salonDoc.data();
      const expiresMs = toMillis(data.lastMinuteOffer?.expiresAt);
      if (expiresMs === null || expiresMs >= nowMs) continue;

      await salonDoc.ref.update({
        'lastMinuteOffer.isActive': false,
        lastUpdatedAt: nowIso,
      });
      stats.lastMinuteCleaned++;
    }
  } catch (lastMinuteError) {
    console.error('Last minute offers cleanup error:', lastMinuteError);
  }

  // 3. Business+ users whose subscription has expired.
  try {
    const usersSnapshot = await adminDb
      .collection('users')
      .where('role', '==', 'business+')
      .get();

    for (const userDoc of usersSnapshot.docs) {
      const data = userDoc.data();
      const expiresMs = toMillis(data.businessPlusExpiresAt);
      if (expiresMs === null || expiresMs >= nowMs) continue;

      await downgradeBusinessPlusUser(userDoc.id, data, now, mutableStats);
    }
  } catch (userError) {
    console.error('Business+ users cleanup error:', userError);
  }

  // 4. Subscription records whose billing period has ended.
  try {
    const subscriptionsSnapshot = await adminDb
      .collection('subscriptions')
      .where('status', 'in', [...ACTIVE_SUBSCRIPTION_STATUSES])
      .get();

    for (const subscriptionDoc of subscriptionsSnapshot.docs) {
      const subscription = subscriptionDoc.data();
      const periodEndMs = toMillis(subscription.currentPeriodEnd);
      if (periodEndMs === null || periodEndMs >= nowMs) continue;

      await subscriptionDoc.ref.update({
        status: 'expired',
        expiredAt: AdminTimestamp.fromDate(now),
        lastUpdatedAt: nowIso,
      });
      stats.subscriptionsExpired++;

      const userId = subscription.userId;
      if (!userId) continue;

      try {
        const userSnap = await adminDb.collection('users').doc(userId).get();
        if (!userSnap.exists) continue;

        const userData = userSnap.data() || {};
        const userExpiresMs = toMillis(userData.businessPlusExpiresAt);
        const hasFutureAccess = userExpiresMs !== null && userExpiresMs > nowMs;

        // The user record can be stale if the renewal webhook was missed.
        if (!hasFutureAccess) {
          await downgradeBusinessPlusUser(userId, userData, now, mutableStats);
        }
      } catch (userError) {
        console.error('Failed to downgrade user for expired subscription:', userError);
      }
    }
  } catch (subscriptionError) {
    console.error('Subscription records cleanup error:', subscriptionError);
  }

  stats.usersCleaned = mutableStats.usersCleaned;
  stats.userSalonsCleaned = mutableStats.userSalonsCleaned;

  return {
    success: true,
    message: 'Почистването и синхронизацията на изтекли планове и промоции завърши успешно.',
    stats,
  };
}

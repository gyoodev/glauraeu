# Daily maintenance — subscriptions & promotions

Glaura runs a daily maintenance job that closes expired subscriptions and
promotions automatically. It runs at **03:00 UTC** (06:00 EEST) every day.

## What it does

1. **Salon promotions** — any `salons` document with `promotion.isActive = true`
   and `promotion.expiresAt` in the past is set to `promotion.isActive = false`.
   The owner receives an in-app notification with a link to renew.
2. **Last-minute offers** — `salons.lastMinuteOffer.isActive` is set to `false`
   when `lastMinuteOffer.expiresAt` has passed.
3. **Business+ users** — any user with `role = 'business+'` whose
   `businessPlusExpiresAt` has passed is restored to `previousRole` (usually
   `business`), `businessplus` is set to `false`, every salon they own loses
   `isBusinessPlus`, and they get an in-app notification to renew.
4. **Subscription records** — any `subscriptions` document in an active status
   (`active`, `trialing`, `past_due`, `unpaid`, `incomplete`) whose
   `currentPeriodEnd` has passed is marked `status = 'expired'`. If the linked
   user is still on Business+ with no future expiry, they are downgraded too.

The shared implementation lives in `src/lib/expireSubscriptions.ts`.

## Schedules

| Platform | Trigger | Schedule |
|---|---|---|
| Vercel | `vercel.json` → `/api/cron/check-subscriptions` | `0 3 * * *` |
| Netlify | `netlify/functions/cleanup-expired.mts` | `0 3 * * *` |

Both call the same route and therefore the same logic. You only need one of them
depending on where the site is deployed.

## Authentication

- `/api/cron/check-subscriptions` accepts `GET` or `POST`.
- If `CRON_SECRET_TOKEN` (or Vercel's `CRON_SECRET`) is set, the caller must send
  either `?token=<secret>` or `Authorization: Bearer <secret>`.
- Vercel Cron automatically sends `Authorization: Bearer $CRON_SECRET` when that
  environment variable exists.
- The Netlify function reads `CRON_SECRET_TOKEN` / `CRON_SECRET` and forwards it.

Set the variable in the hosting provider's environment settings:

```env
CRON_SECRET_TOKEN=<long random string>
```

If the variable is not set, the route stays open for backwards compatibility, so
setting it is recommended for production.

## Manual run

Admins can trigger the same job without waiting for the schedule:

- **Admin → Абонаменти** → button that starts the maintenance worker.
- **Admin → Плащания** → „Обнови статуси“.

Both call `/api/admin/cleanup-promotions`, which requires a Firebase ID token for
a user with the `admin` role.

## Response

The job returns a summary:

```json
{
  "success": true,
  "message": "Почистването и синхронизацията на изтекли планове и промоции завърши успешно.",
  "stats": {
    "salonsCleaned": 0,
    "lastMinuteCleaned": 0,
    "usersCleaned": 0,
    "userSalonsCleaned": 0,
    "subscriptionsExpired": 0,
    "timestamp": "2026-01-01T03:00:00.000Z"
  }
}
```

## Stripe renewals

`customer.subscription.updated` renewals now update `currentPeriodStart`,
`currentPeriodEnd` and extend the user's `businessPlusExpiresAt`, so a paid
renewal is never treated as expired by the daily job. `customer.subscription.deleted`,
`canceled` and `unpaid` immediately downgrade the user.

## Firestore indexes

The job avoids composite indexes by querying only on one field and filtering
dates in code:

- `salons` where `promotion.isActive == true`
- `salons` where `lastMinuteOffer.isActive == true`
- `users` where `role == 'business+'`
- `subscriptions` where `status in [...]`

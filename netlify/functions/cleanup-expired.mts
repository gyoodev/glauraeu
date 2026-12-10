import type { Config } from "@netlify/functions";

export default async () => {
  const siteUrl = process.env.URL || process.env.DEPLOY_URL || "https://glaura.eu";
  const token = process.env.CRON_SECRET_TOKEN || process.env.CRON_SECRET || "";
  const endpoint = `${siteUrl}/api/cron/check-subscriptions${
    token ? `?token=${encodeURIComponent(token)}` : ""
  }`;

  console.log(
    `Cleanup scheduler: Running subscription & promotion check at ${new Date().toISOString()} for ${siteUrl}`
  );

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (response.ok && data.success) {
      console.log(
        `Cleanup scheduler: Success — salons: ${data.stats?.salonsCleaned ?? 0}, ` +
          `last-minute: ${data.stats?.lastMinuteCleaned ?? 0}, ` +
          `users reverted: ${data.stats?.usersCleaned ?? 0}, ` +
          `user salons updated: ${data.stats?.userSalonsCleaned ?? 0}, ` +
          `subscriptions expired: ${data.stats?.subscriptionsExpired ?? 0}`
      );
    } else {
      console.error(
        `Cleanup scheduler: API returned failure (${response.status}):`,
        data.message || data.error || "unknown error"
      );
    }
  } catch (error) {
    console.error("Cleanup scheduler: Failed to call cleanup API:", error);
  }
};

export const config: Config = {
  schedule: "0 3 * * *", // Runs every day at 03:00 UTC (06:00 EEST)
};

import type { Config } from "@netlify/functions";

export default async () => {
  const siteUrl = process.env.URL || process.env.DEPLOY_URL || "https://glaura.eu";

  console.log(`Cleanup scheduler: Running subscription & promotion check at ${new Date().toISOString()} for ${siteUrl}`);

  try {
    const response = await fetch(`${siteUrl}/api/admin/cleanup-promotions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    const data = await response.json();

    if (data.success) {
      console.log(`Cleanup scheduler: Success — Salons promotions cleaned: ${data.stats?.salonsCleaned ?? 0}, Last-minute offers cleaned: ${data.stats?.lastMinuteCleaned ?? 0}, Users reverted: ${data.stats?.usersCleaned ?? 0}, User salons updated: ${data.stats?.userSalonsCleaned ?? 0}`);
    } else {
      console.error("Cleanup scheduler: API returned failure:", data.message);
    }
  } catch (error) {
    console.error("Cleanup scheduler: Failed to call cleanup API:", error);
  }
};

export const config: Config = {
  schedule: "0 3 * * *", // Runs every day at 03:00 UTC (06:00 EEST)
};

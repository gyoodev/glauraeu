import type { Config } from "@netlify/functions";

export default async () => {
  const siteUrl = process.env.URL || process.env.DEPLOY_URL;
  
  if (!siteUrl) {
    console.error("Cleanup scheduler: No site URL found in environment variables.");
    return;
  }

  console.log(`Cleanup scheduler: Running at ${new Date().toISOString()}`);

  try {
    const response = await fetch(`${siteUrl}/api/admin/cleanup-promotions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    const data = await response.json();

    if (data.success) {
      console.log(`Cleanup scheduler: Success — Salons cleaned: ${data.stats.salonsCleaned}, Users cleaned: ${data.stats.usersCleaned}`);
    } else {
      console.error("Cleanup scheduler: API returned failure:", data.message);
    }
  } catch (error) {
    console.error("Cleanup scheduler: Failed to call cleanup API:", error);
  }
};

export const config: Config = {
  schedule: "0 3 * * *", // Runs every day at 03:00 UTC
};

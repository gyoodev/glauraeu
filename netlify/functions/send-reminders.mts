import type { Config } from "@netlify/functions";

export default async () => {
  const siteUrl = process.env.URL || process.env.DEPLOY_URL;
  const cronToken = process.env.CRON_SECRET_TOKEN || 'fallback-secret-token';
  
  if (!siteUrl) {
    console.error("Reminders scheduler: No site URL found in environment variables.");
    return;
  }

  console.log(`Reminders scheduler: Running at ${new Date().toISOString()}`);

  try {
    // Calling the Next.js API route we created
    const response = await fetch(`${siteUrl}/api/cron/reminders?token=${cronToken}`, {
      method: 'GET',
    });

    const data = await response.json();

    if (response.ok) {
      console.log(`Reminders scheduler: Success — Found: ${data.stats?.found}, Sent: ${data.stats?.sent}`);
    } else {
      console.error("Reminders scheduler: API returned failure:", data.error || data.message);
    }
  } catch (error) {
    console.error("Reminders scheduler: Failed to call reminders API:", error);
  }
};

export const config: Config = {
  schedule: "0 9 * * *", // Runs every day at 09:00 UTC (12:00 BG time)
};

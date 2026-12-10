#!/usr/bin/env node
/**
 * Generates the native app icons, splash screens and offline page used by
 * Capacitor. Runs locally and in GitHub Actions before `npx cap add/sync`.
 *
 * Source of truth for the artwork: public/favicon/android-chrome-512x512.png
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const assetsDir = path.join(root, 'mobile', 'assets');
const sourceIcon = path.join(root, 'public', 'favicon', 'android-chrome-512x512.png');
const offlinePage = path.join(root, 'mobile', 'www', 'index.html');
const serverUrl = (process.env.CAPACITOR_SERVER_URL || 'https://glaura.eu').replace(/\/+$/, '');

if (!existsSync(sourceIcon)) {
  throw new Error(`Source icon not found: ${sourceIcon}`);
}

await mkdir(assetsDir, { recursive: true });

const logo = await sharp(sourceIcon)
  .resize(760, 760, {
    fit: 'contain',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();

const gradient = (size, from, to) =>
  Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}" />
      <stop offset="100%" stop-color="${to}" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" fill="url(#g)" />
</svg>`);

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

// Main app icon (1024x1024) — "icon mode" asset expected by @capacitor/assets.
await sharp(gradient(1024, '#7C3AED', '#EC4899'))
  .composite([{ input: logo, gravity: 'center' }])
  .png()
  .toFile(path.join(assetsDir, 'icon-only.png'));

// Android adaptive icon layers.
const foreground = await sharp(logo)
  .resize(620, 620, { fit: 'contain', background: transparent })
  .png()
  .toBuffer();

await sharp({ create: { width: 1024, height: 1024, channels: 4, background: transparent } })
  .composite([{ input: foreground, gravity: 'center' }])
  .png()
  .toFile(path.join(assetsDir, 'icon-foreground.png'));

await sharp({
  create: {
    width: 1024,
    height: 1024,
    channels: 4,
    background: { r: 168, g: 85, b: 247, alpha: 1 },
  },
})
  .png()
  .toFile(path.join(assetsDir, 'icon-background.png'));

// Splash screens (light + dark variants use the Glaura night palette).
const splashLogo = await sharp(logo)
  .resize(512, 512, { fit: 'contain', background: transparent })
  .png()
  .toBuffer();

await sharp(gradient(2732, '#0F0A1F', '#2A1350'))
  .composite([{ input: splashLogo, gravity: 'center' }])
  .png()
  .toFile(path.join(assetsDir, 'splash.png'));

await sharp(gradient(2732, '#0F0A1F', '#2A1350'))
  .composite([{ input: splashLogo, gravity: 'center' }])
  .png()
  .toFile(path.join(assetsDir, 'splash-dark.png'));

// Keep the offline page pointed at the configured server (idempotent).
if (existsSync(offlinePage)) {
  const current = await readFile(offlinePage, 'utf8');
  const updated = current.replace(
    /(<meta name="glaura-server-url" content=")[^"]*(")/,
    `$1${serverUrl}$2`
  );
  if (updated !== current) {
    await writeFile(offlinePage, updated, 'utf8');
  }
}

console.log('[mobile] generated icons and splash screens in mobile/assets');
console.log('[mobile] offline fallback server URL:', serverUrl);

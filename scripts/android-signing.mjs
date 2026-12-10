#!/usr/bin/env node
/**
 * Adds a release signing config to the generated Android project.
 *
 * CI writes the keystore to android/app/release.keystore and exports:
 *   ANDROID_KEYSTORE_PASSWORD
 *   ANDROID_KEY_ALIAS
 *   ANDROID_KEY_PASSWORD
 *
 * Without these secrets the workflow builds a debug APK instead.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const buildGradle = path.join(process.cwd(), 'android', 'app', 'build.gradle');
const marker = '// Glaura CI signing';

if (!existsSync(buildGradle)) {
  throw new Error('android/app/build.gradle not found. Run `npx cap add android` first.');
}

const current = await readFile(buildGradle, 'utf8');
if (current.includes(marker)) {
  console.log('[mobile] Android signing config already present.');
  process.exit(0);
}

const signingConfig = `

${marker} - injected by scripts/android-signing.mjs
android {
    signingConfigs {
        release {
            storeFile file("release.keystore")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
}
`;

await writeFile(buildGradle, current + signingConfig, 'utf8');
console.log('[mobile] Android release signing config added.');

#!/usr/bin/env node
/**
 * Applies the version passed by the admin panel / GitHub Actions to the
 * generated native projects. Run after `npx cap add` and before the build.
 *
 * Env:
 *   MOBILE_VERSION_NAME       e.g. 1.0.0
 *   MOBILE_VERSION_CODE       Android versionCode, e.g. 1
 *   MOBILE_IOS_BUILD_NUMBER   iOS CURRENT_PROJECT_VERSION, defaults to version code
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const versionName = (process.env.MOBILE_VERSION_NAME || '1.0.0').trim();
const versionCode = (process.env.MOBILE_VERSION_CODE || '1').trim();
const iosBuildNumber = (process.env.MOBILE_IOS_BUILD_NUMBER || versionCode).trim();

function replaceAll(content, pattern, replacement) {
  const next = content.replace(pattern, replacement);
  return next;
}

async function patch(file, transforms) {
  const absolute = path.join(root, file);
  if (!existsSync(absolute)) {
    console.warn(`[mobile] skip (not found): ${file}`);
    return false;
  }
  const original = await readFile(absolute, 'utf8');
  let next = original;
  for (const transform of transforms) {
    next = replaceAll(next, transform.pattern, transform.replacement);
  }
  if (next !== original) {
    await writeFile(absolute, next, 'utf8');
    console.log(`[mobile] updated ${file}`);
  } else {
    console.log(`[mobile] unchanged ${file}`);
  }
  return true;
}

const androidPatched = await patch('android/app/build.gradle', [
  { pattern: /\bversionCode\s+\d+/g, replacement: `versionCode ${versionCode}` },
  { pattern: /\bversionName\s+"[^"]*"/g, replacement: `versionName "${versionName}"` },
]);

const iosPatched = await patch('ios/App/App.xcodeproj/project.pbxproj', [
  { pattern: /MARKETING_VERSION = [^;]+;/g, replacement: `MARKETING_VERSION = ${versionName};` },
  {
    pattern: /CURRENT_PROJECT_VERSION = [^;]+;/g,
    replacement: `CURRENT_PROJECT_VERSION = ${iosBuildNumber};`,
  },
]);

if (!androidPatched && !iosPatched) {
  console.warn('[mobile] no native project found. Run `npx cap add android` or `npx cap add ios` first.');
}

console.log(
  `[mobile] version: name=${versionName} androidCode=${versionCode} iosBuild=${iosBuildNumber}`
);

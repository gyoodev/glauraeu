# Glaura Mobile — Android & iOS builds

Този документ описва как Glaura се превръща в Android APK / AAB и iOS IPA, как се подписва и как се качва в Google Play и App Store.

> **Важно:** Native build-овете **не** се изпълняват на Netlify или Vercel. Те са Next.js хостинг и нямат Android SDK / Xcode. Затова build-овете се изпълняват в **GitHub Actions**, а админ панелът (`/admin/mobile`) ги стартира и показва готовите файлове.

---

## 1. Архитектура

Glaura използва Next.js route handlers, Firebase Admin, PayPal/Stripe webhooks и cron задачи. Това не позволява статичен export (`output: 'export'`). Затова мобилното приложение е **native shell**, който зарежда live сайта:

```text
Android / iOS WebView
        │
        ▼
https://glaura.eu  (Next.js + API routes + Firebase)
        │
        ├── Firebase Auth / Firestore (client SDK)
        ├── PayPal / Stripe / Revolut
        └── AI, cron, admin API
```

- `capacitor.config.ts` задава `server.url` (по подразбиране `https://glaura.eu`).
- `mobile/www/index.html` е offline/error страница, ако няма връзка.
- `webDir` е `mobile/www`; native проектите (`android/`, `ios/`) се генерират при всеки build и не се commit-ват.

### Защо не bundled static export?

Next.js не поддържа route handlers при `output: 'export'`. Ако в бъдеще API слоят се изнесе на отделен домейн, може да се мине към bundled режим. До тогава remote URL е единственият начин приложението да запази пълна функционалност.

### Apple guideline 4.2

Apple може да откаже приложение, което е само WebView около сайт. За да намалите риска:

- добавете push известия за резервации;
- добавете offline режим и native share;
- използвайте deep links към салони;
- подгответе описание, което показва native ползи, а не „това е сайтът в app“.

---

## 2. Локални предпоставки

| Инструмент | Версия |
|---|---|
| Node.js | 20.9+ (CI използва 22) |
| Java (Android) | JDK 21 |
| Android Studio / SDK | Compile SDK 35 |
| Xcode (iOS) | 15.3+ (CI използва macOS runner) |
| CocoaPods | за iOS |

Локални команди:

```bash
npm ci
npm run mobile:prepare
npx cap add android
npx cap add ios
npx cap sync
```

След това:

```bash
npm run mobile:open:android
npm run mobile:open:ios
```

> `npm run mobile:prepare` генерира икони, splash screen-ове и offline страницата от `public/favicon/android-chrome-512x512.png`.

---

## 3. GitHub Actions — еднократна настройка

### 3.1 Сървърни променливи (Netlify / Vercel)

Добавете в environment variables на хостинга:

| Променлива | Задължителна | Описание |
|---|---|---|
| `GITHUB_MOBILE_TOKEN` | да | Fine-grained PAT за repo-то |
| `GITHUB_OWNER` | не | по подразбиране `gyoodev` |
| `GITHUB_REPO` | не | по подразбиране `glauraeu` |
| `GITHUB_DEFAULT_BRANCH` | не | по подразбиране `main` |

Token-ът трябва да има:

- **Actions: read and write** (за `workflow_dispatch` и статус);
- **Contents: read** (за release assets).

Не използвайте класически token с пълен достъп, ако не е нужно. Токенът остава само на сървъра — никога не се връща към браузъра.

#### Ако панелът пише „GitHub Actions не е свързан“

1. Уверете се, че променливата е добавена в **хостинга** (Netlify / Vercel), а не само в GitHub → Actions secrets. GitHub secrets се виждат само от workflow-ите, не и от сайта.
2. В Netlify отворете **Site configuration → Environment variables** и проверете:
   - контекстът е **Production** (не само Deploy previews / Branch deploys);
   - за `GITHUB_MOBILE_TOKEN` е отметнат scope **Functions** (нужен е и **Builds**).
3. Направете нов deploy: **Deploys → Trigger deploy → Clear cache and deploy site**. Променливи, добавени след последния deploy, не се виждат от вече качените функции.
4. Уверете се, че token-ът е издаден за акаунта, който притежава repo-то, и че му е даден достъп до самото repository (не „All repositories“ на друг акаунт).
5. Страницата `/admin/mobile` показва кой repository се чете, от коя променлива идва токенът и точния отговор на GitHub (401 / 403 / 404), което локализира проблема.

### 3.2 Android signing secrets

В GitHub → **Settings → Secrets and variables → Actions** добавете:

| Secret | Описание |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64 на `.keystore` файла |
| `ANDROID_KEYSTORE_PASSWORD` | Парола на keystore-а |
| `ANDROID_KEY_ALIAS` | Alias, напр. `glaura` |
| `ANDROID_KEY_PASSWORD` | Парола на ключа |

Генериране на keystore:

```bash
keytool -genkeypair -v \
  -keystore glaura-release.keystore \
  -alias glaura \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Base64 (PowerShell):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("glaura-release.keystore")) | Set-Clipboard
```

Base64 (macOS / Linux):

```bash
base64 -i glaura-release.keystore | pbcopy      # macOS
base64 -w0 glaura-release.keystore               # Linux
```

> Пазете keystore-а и паролите. Без тях Google Play няма да приеме нови версии на същото приложение.

Ако secrets липсват, workflow-ът build-ва **debug APK**. Той се инсталира на устройство, но не е готов за Play Store.

### 3.3 iOS signing secrets

| Secret | Описание |
|---|---|
| `IOS_CERTIFICATE_BASE64` | Base64 на `.p12` distribution сертификат |
| `IOS_CERTIFICATE_PASSWORD` | Парола на `.p12` |
| `IOS_PROVISIONING_PROFILE_BASE64` | Base64 на `.mobileprovision` |
| `APPLE_TEAM_ID` | 10-символен Apple Team ID |
| `APP_STORE_CONNECT_API_KEY_ID` | по избор, за автоматичен TestFlight |
| `APP_STORE_CONNECT_API_ISSUER_ID` | по избор |
| `APP_STORE_CONNECT_API_KEY_P8_BASE64` | по избор, Base64 на `AuthKey_XXXX.p8` |

Без iOS secrets workflow-ът прави **simulator build** (`.zip`), който не се инсталира на устройство и не може да се качи в App Store.

---

## 4. Build от админ панела

1. Влезте като admin.
2. Отворете **Админ → Мобилно приложение** (`/admin/mobile`).
3. Задайте:
   - App name / App ID;
   - URL на сайта (HTTPS);
   - versionName / versionCode;
   - store линкове (по избор).
4. Натиснете **Запази настройките**.
5. Натиснете:
   - **Изгради Android APK**;
   - **Изгради iOS**;
   - или **Изгради и двете**.
6. Изчакайте 10–30 минути. Страницата се обновява автоматично на 30 секунди.
7. Готовите файлове се показват в картите **Android** и **iOS**, както и в GitHub Releases:
   - `mobile-android-latest` → APK + AAB;
   - `mobile-ios-latest` → IPA или simulator zip.

### Директен download на APK

След успешен Android build:

- от админ страницата — бутон върху името на `.apk` файла;
- или от GitHub: `https://github.com/gyoodev/glauraeu/releases/tag/mobile-android-latest`.

---

## 5. Google Play

1. Създайте app в [Google Play Console](https://play.google.com/console) с package name `com.glaura.app`.
2. Попълнете:
   - store listing (снимки, описание, икона);
   - privacy policy URL;
   - content rating;
   - data safety;
   - target audience.
3. Качете **`.aab`** файла от release-а в **Internal testing**.
4. Тествайте с internal testers.
5. Промотирайте към **Closed / Open / Production**.
6. При всяка нова версия увеличете `versionCode` (admin page → Build number) и качете новия AAB.

> Play Store изисква **AAB**, не APK. APK-то е за директна инсталация и тестове.

---

## 6. App Store

1. В [App Store Connect](https://appstoreconnect.apple.com) създайте app с bundle ID `com.glaura.app`.
2. Попълнете:
   - app information, screenshots, privacy;
   - age rating;
   - App Privacy;
   - support URL и marketing URL.
3. Build от админ панела (с iOS signing secrets).
4. Ако е зададен App Store Connect API key, IPA-то се качва автоматично в **TestFlight**.
5. Инсталирайте през TestFlight, тествайте и натиснете **Submit for review**.

> Ако Apple откаже заради guideline 4.2, добавете native функции (push, offline, deep links) и обяснете в review notes какви са те.

---

## 7. Версиониране

| Поле | Къде се използва | Правило |
|---|---|---|
| `versionName` | Android `versionName`, iOS `MARKETING_VERSION` | `1.0.0`, `1.0.1`, `1.1.0` |
| `versionCode` | Android `versionCode` | цяло число, само нагоре |
| iOS build number | `CURRENT_PROJECT_VERSION` | цяло число, само нагоре |

`scripts/mobile-set-version.mjs` прилага стойностите към генерираните native проекти преди build.

---

## 8. Структура на mobile файловете

```text
capacitor.config.ts              native shell конфигурация
mobile/
  assets/                        генерирани икони и splash (от prepare скрипта)
  www/index.html                 offline / error страница
scripts/
  mobile-prepare.mjs             икони, splash, offline URL
  mobile-set-version.mjs         versionName / versionCode / iOS build
  android-signing.mjs            release signing config за Gradle
  ios-build.sh                   archive / export / simulator build
.github/workflows/
  mobile-android.yml             APK + AAB + GitHub Release
  mobile-ios.yml                 IPA / simulator + TestFlight
src/app/admin/mobile/page.tsx    админ UI
src/app/api/admin/mobile/*       build + status API
```

---

## 9. Проблеми и решения

### „App shows blank / can't connect“

- Проверете `server.url` в admin page — трябва да е достъпен HTTPS адрес.
- Ако сайтът е зад защита (password protection), WebView-ът също ще иска парола.
- Offline page-ът е `mobile/www/index.html`; той се показва при мрежова грешка.

### „Gradle build failed: JDK“

- CI използва JDK 21. Локално също използвайте JDK 21.
- Проверете `java -version`.

### „Signing failed“

- Уверете се, че `ANDROID_KEYSTORE_BASE64` е чист Base64 без нови редове.
- За iOS проверете, че provisioning profile-ът съдържа bundle ID-то `com.glaura.app` и е App Store distribution.
- Сертификатът трябва да е валиден и да не е revoke-нат.

### „GitHub dispatch failed (403)“

- Token-ът няма **Actions: write**.
- Workflow файлът не е на default branch (`main`).
- Repo owner/name са сгрешени.

### „Release asset 404“

- Repo-то е private и browser download изисква auth. Направете repo public или изтегляйте през GitHub със своя акаунт.
- Release-ът още не е създаден — изчакайте build-а.

### „Apple 4.2 rejection“

- Вижте секция 1. Добавете native functionality и review notes.

---

## 10. Security

- `GITHUB_MOBILE_TOKEN` е server-only. Не го слагайте в `NEXT_PUBLIC_*`.
- Build API-то проверява Firebase ID token + `admin` роля.
- Не качвайте keystore, `.p12`, `.p8` или пароли в repo-то.
- Ротирайте token-а при съмнение за изтичане.
- Пазете Android keystore-а: загубата му блокира обновяванията в Play Store.

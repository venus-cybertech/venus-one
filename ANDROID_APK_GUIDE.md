# Building `venus-one.apk` (Android App) — Single Unified Backend

This project already includes the configured Android wrapper in `/android` (`com.venusgroup.venusone`), Venus One launcher icons, permissions for document uploads (Camera + Gallery + Internet), and the exact same Supabase backend (`bufogcathoyabdpoghbm`).

Because Android `.apk` binaries require Java 17 + Android SDK/Gradle (not available inside browser preview sandboxes), use any of the 3 easy methods below to generate **`venus-one.apk`**:

---

## Option 1: Build Automatically in Cloud (GitHub Actions — Zero Android Studio Needed)
1. Push/Sync this project to your GitHub repository.
2. (Optional, if using live Supabase) In GitHub Repo **Settings → Secrets and variables → Actions**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Go to the **Actions** tab → **Build Venus One Android APK** → click **Run workflow**.
4. Download **`venus-one-apk`** from the workflow run artifacts — it contains **`venus-one.apk`** ready to install on any Android phone!

---

## Option 2: Build Locally with Android Studio (Windows / Mac)
1. Make sure Node.js, Java 17, and Android Studio (with Android SDK) are installed.
2. Run:
   ```bash
   npm install
   npm run android:sync
   ```
3. Build APK via Gradle or open `/android` in Android Studio (**Build → Build Bundle(s) / APK(s) → Build APK(s)**):
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
   Output APK: `android/app/build/outputs/apk/debug/venus-one-debug.apk` (rename/copy to `venus-one.apk`).
   For Play Store / signed release APK, run `./gradlew assembleRelease` with your keystore in Android Studio.

---

## Option 3: Instant APK from Published URL via PWABuilder (60 Seconds)
1. Publish/Share this app so your public URL is live.
2. Open **https://www.pwabuilder.com**, paste your public **Shared App URL**, and click **Package for Stores → Android → Generate Package**.
3. Download the generated APK/AAB package.

---

## Hosting `venus-one.apk` for Customers Inside the App
Once you have your `venus-one.apk` file:
1. Upload `venus-one.apk` to your website, Google Drive direct download, GitHub Releases, or Supabase public storage bucket.
2. Log into **Admin Dashboard → Settings** (or **Website & App**) and paste the URL into **Customer Mobile APK Link (`venus-one.apk`)** and click **Save**.
3. Every customer tapping **Get Mobile App / Download `venus-one.apk`** on the Login, Home, or Profile screen will download your APK directly and use the exact same backend!

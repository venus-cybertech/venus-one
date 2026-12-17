# VENUS ONE — Customer & Admin Application Setup Guide

**Tagline:** All Services. One App.  
**Brand:** Venus Public Servises (`Venus One`)  
**Supabase Project Reference:** `bufogcathoyabdpoghbm`

---

## 1. Project Folder Structure

```text
/
├── .env.example
├── index.html
├── metadata.json
├── package.json
├── SETUP.md
├── tsconfig.json
├── vite.config.ts
├── public/
│   ├── apple-touch-icon.png
│   ├── favicon.ico
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   ├── pwa-maskable-512x512.png
│   └── assets/aistudio/ChatGPT_Image_Sep_26__2026__12_39_38_PM__2__988f3f3f.png
├── supabase/
│   ├── inspect_schema.sql
│   ├── migrations/
│   │   ├── 001_venus_one_security_and_pin_auth.sql
│   │   ├── 002_venus_one_offers_module.sql
│   │   ├── 003_venus_admin_dashboard_and_setup.sql
│   │   ├── 004_venus_super_admin_and_staff.sql
│   │   └── 005_venus_attendance_and_bulk_payouts.sql
│   └── functions/
│       ├── auth-register/index.ts       # Auto-activates customer accounts immediately
│       ├── auth-login/index.ts          # Verifies PIN via PBKDF2 + enforces customer / staff / admin portal role
│       ├── submit-application/index.ts
│       ├── sign-document-url/index.ts
│       ├── validate-offer/index.ts
│       ├── admin-manage-offers/index.ts
│       ├── admin-portal-ops/index.ts    # Super Admin operations (apps, staff, services, finance, commissions, settings, docs)
│       └── staff-portal-ops/index.ts    # Restricted Staff operations (assigned apps, docs, cash/UPI collections, follow-ups, attendance)
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── admin/
    │   ├── AdminDashboard.tsx           # 12-Module Super Admin Panel with Donut/Bar analytics charts
    │   ├── AdminFinanceAndSettingsModules.tsx
    │   ├── AdminLoginScreen.tsx         # Dedicated Super Admin Login Screen (/admin)
    │   ├── AdminOffersManager.tsx       # Top action buttons + Published & Draft Offers
    │   └── AdminOperationsModules.tsx
    ├── staff/
    │   ├── StaffDashboard.tsx           # Dedicated Staff Operations Panel
    │   └── StaffLoginScreen.tsx         # Dedicated Staff Login Screen (/staff)
    ├── config/
    │   └── appConfig.ts
    ├── context/
    │   ├── AuthContext.tsx
    │   └── LanguageContext.tsx          # Global English / Marathi (मराठी) toggle state
    ├── services/
    │   ├── supabaseClient.ts
    │   ├── supabaseRepository.ts
    │   ├── portalService.ts
    │   └── demoStore.ts
    ├── types/
    │   └── database.ts
    └── components/
        ├── AnalyticsCharts.tsx
        ├── AppShell.tsx                 # Top EN/मराठी switch + Nav: Home | Offers | Apply | Track | Profile
        ├── ApplyWizard.tsx
        ├── DocumentViewerModal.tsx
        ├── HomeDashboard.tsx            # Venus Public Servises branding, Google Maps button, Call/WhatsApp 93565 42082
        ├── HorizontalDragScroll.tsx
        ├── LanguageToggle.tsx
        ├── LegalModal.tsx
        ├── LoginScreen.tsx              # Customer Login + links to Staff & Super Admin Login
        ├── MyDocumentsPage.tsx
        ├── MyPaymentsPage.tsx
        ├── OfferDetailsPage.tsx
        ├── OffersPage.tsx
        ├── OfflineIndicator.tsx
        ├── ProfilePage.tsx
        ├── PWAInstallButton.tsx
        ├── RegisterScreen.tsx
        ├── SplashScreen.tsx
        ├── SupportPage.tsx
        ├── TrackApplicationPage.tsx     # Details + Document View/Download inside each application card
        └── VenusBrand.tsx
```

---

## 2. Contact & Location Configuration

- **Call Desk & WhatsApp:** `+91 93565 42082` (`VITE_SUPPORT_PHONE`, `VITE_SUPPORT_WHATSAPP`)
- **Office Google Maps Link:** `VITE_OFFICE_MAP_URL` (opens in Google Maps via the "Open Location in Google Maps" button)

---

## 3. Supabase Database & Edge Functions Setup

1. Open Supabase SQL Editor for project `bufogcathoyabdpoghbm` and run `supabase/inspect_schema.sql`.
2. Apply migrations in order:
   - `supabase/migrations/001_venus_one_security_and_pin_auth.sql`
   - `supabase/migrations/002_venus_one_offers_module.sql`
   - `supabase/migrations/003_venus_admin_dashboard_and_setup.sql`
   - `supabase/migrations/004_venus_super_admin_and_staff.sql`
   - `supabase/migrations/005_venus_attendance_and_bulk_payouts.sql`
3. Deploy Edge Functions using Supabase CLI:
   ```bash
   supabase link --project-ref bufogcathoyabdpoghbm
   supabase secrets set VENUS_AUTH_PEPPER="<strong-random-server-secret>"
   supabase functions deploy auth-register --no-verify-jwt
   supabase functions deploy auth-login --no-verify-jwt
   supabase functions deploy submit-application
   supabase functions deploy sign-document-url
   supabase functions deploy validate-offer
   supabase functions deploy admin-manage-offers
   supabase functions deploy admin-portal-ops
   supabase functions deploy staff-portal-ops
   ```
4. **Customer Registration**:
   - New customers register with their mobile number and 6-digit PIN and are automatically activated (`account_status = 'approved'`) without waiting for admin approval.
5. **Provisioning the Super Admin Account (`+91 9359169551`, Profile Name: `Admin`)**:
   - Never hardcode plaintext PINs in frontend code or SQL files.
   - Register mobile `9359169551` with your chosen 6-digit security PIN on the **Create Account** screen so its PBKDF2-SHA256 hash is stored securely in `customer_pin_credentials`.
   - Run the promotion query in `supabase/migrations/003_venus_admin_dashboard_and_setup.sql` in the Supabase SQL Editor to set `full_name = 'Admin'`, `role = 'admin'`, `account_status = 'approved'`, and `is_active = true`.
   - Sign in on the dedicated **Super Admin Login** screen (`/admin` or link at bottom of Customer Login).
6. **Provisioning Staff Accounts**:
   - Super Admin creates Staff accounts directly inside **Super Admin Panel → Staff**, specifying full name, 10-digit mobile, initial 6-digit PIN, Staff ID (`STF-XXXX`), role/permissions, and assigned services. Staff sign in via the dedicated **Staff Login** screen (`/staff`).

---

## 4. Production Build & Deployment

```bash
npm run lint
npm run build
```

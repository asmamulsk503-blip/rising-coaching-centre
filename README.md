# Rising Coaching Centre

A mobile-first, native-app-like Progressive Web App (PWA) for multi-branch coaching management, built with an iOS-inspired frosted glassmorphism UI (**Light & Dark** themes), custom Coaching ID + PIN authentication, soft-delete branches, monthly due generation, and immutable fee/payment audit logs.

## Production Stack (Firebase Spark Free Plan)
- **Frontend:** Vite + React 18 + TypeScript + Vanilla CSS (layered design tokens, native `<dialog>` sheets, View Transitions API)
- **Attendance Management:** Role-based daily Student & Teacher attendance (`studentAttendance` / `teacherAttendance` in Firestore) with local date picker, search, batch filter, live summary counters, quick Mark All Present / Save Attendance, and a built-in **English / বাংলা** toggle
- **PWA:** `public/manifest.webmanifest`, `public/sw.js`, `public/offline.html`, custom logo (`public/logo.png`)
- **Backend:** 100% live **Firebase Firestore** (Spark Free Plan compatible — no Blaze plan, Cloud Functions, or Secret Manager required)
- **Authentication:** Custom Coaching ID + numeric PIN verified with salted **PBKDF2-SHA256** hashes via Web Crypto API (`src/lib/pinAuth.ts`). First-time launch prompts **`Asmamul Sk` (`RCC-CEO-001`)** to create the private CEO PIN with zero demo data preloaded.

## Cloudflare Pages Deployment
This is a **Vite + React** static SPA outputting directly to `dist/`:

| Setting | Value |
| --- | --- |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Root directory** | `/` |
| **Node.js version** | `22` (pinned via `.node-version`) |

### Required Environment Variables
Set these in **Cloudflare Pages → Settings → Environment variables** (and in local `.env`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET` *(optional)*
- `VITE_FIREBASE_MESSAGING_SENDER_ID` *(optional)*
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID` *(optional; defaults to `(default)`)*

SPA routing (`public/_redirects`) and cache/security headers (`public/_headers`) are already configured.

## First-Time Production Setup
1. In **Firebase Console**, create/open your Spark (Free) project and enable **Firestore Database**.
2. In **Firebase Console → Firestore Database → Rules**, publish [`firestore.rules`](./firestore.rules).
3. *(Recommended)* In **Firebase Console → Authentication → Sign-in method**, enable **Anonymous** sign-in so client sessions obtain a Firebase Auth context.
4. Open your deployed Cloudflare Pages URL and complete the **First-Time CEO Setup** for **`Asmamul Sk` (`RCC-CEO-001`)**.
5. Start adding your real Branches, Staff/Teachers, Students, and Fees — all saved in real time to Firestore.

*(Optional: [`functions/`](./functions) contains Cloud Functions v2 code if you ever upgrade to the Blaze plan for server-side scheduled cron billing and custom-token minting.)*

## Local Development
```bash
cp .env.example .env   # Fill in your VITE_FIREBASE_* keys
npm install
npm run dev
```

Production build:
```bash
npm run build
```

See [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) and [`DEPLOY.md`](./DEPLOY.md) for Firestore schema and deployment details.

## Developer Contact
- **Developed by:** Asmamul Sk
- **Phone / Support:** [9749949417](tel:9749949417)
- **Instagram:** [@asmamul.07](https://instagram.com/asmamul.07)

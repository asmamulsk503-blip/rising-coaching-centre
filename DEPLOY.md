# Deployment Guide — Rising Coaching Centre (Firebase Spark Free Plan)

This guide deploys the **100% live production app** using **Firebase Spark (Free)** and **Cloudflare Pages** — no Blaze billing, Cloud Functions, or Secret Manager required.

## 1. Set Up Firebase (Free Spark Plan)
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Enable **Firestore Database** (`asia-south1` recommended for India).
3. Go to **Firestore Database → Rules**, paste the contents of [`firestore.rules`](./firestore.rules), and click **Publish**.
4. *(Recommended)* Go to **Authentication → Sign-in method** and enable **Anonymous** sign-in.
5. Go to **Project Settings → Your apps → Web App** and copy the Firebase config values.

## 2. Configure Environment Variables on Cloudflare Pages
Add these in **Cloudflare Pages → Settings → Environment variables** (for both Production & Preview):
```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_FIRESTORE_DATABASE_ID=(default)
```

Build settings:
- **Framework preset:** `Vite`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `22` (auto-detected from `.node-version`)

## 3. First-Time CEO Login (Clean Database)
1. Open your deployed Cloudflare Pages URL.
2. Because the database starts clean with zero demo records, the app displays **First-Time CEO Setup** for:
   - **Name:** `Asmamul Sk`
   - **Coaching ID:** `RCC-CEO-001`
3. Choose your private 4–8 digit PIN and click **Activate CEO Account**.
4. The setup screen locks permanently after `RCC-CEO-001` is created in Firestore. Add your real branches, teachers, students, and fees directly inside the app.

## 4. Generating Monthly Dues (Free Plan)
- Click **Run Monthly Dues** on the CEO Dashboard or Settings page at the start of each month.
- The app writes deterministic due records (`monthly_{studentId}_{YYYY-MM}`) directly to Firestore in batches of 400 — skipping already-billed students and soft-closed branches automatically.

*(Optional Blaze upgrade: [`functions/`](./functions) remains in the repository if you ever want automated cron scheduling via Cloud Scheduler.)*

## Developer Support
- **Developed by:** Asmamul Sk
- **Phone / Support:** [9749949417](tel:9749949417)
- **Instagram:** [@asmamul.07](https://instagram.com/asmamul.07)

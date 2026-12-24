# Deployment Guide — Rising Coaching Centre

## 1. Prerequisites
- Node.js 22+
- Firebase CLI (`npm i -g firebase-tools`)
- A Firebase project on the **Blaze** plan (required for scheduled Cloud Functions v2)

## 2. Configure Firebase Project
1. Replace `YOUR_FIREBASE_PROJECT_ID` in `.firebaserc` with your Firebase Project ID.
2. Enable **Firestore Database** (Standard or Enterprise, region `asia-south1` recommended for India).
3. Enable **Authentication** (Custom Tokens work automatically with Firebase Admin SDK — no email/password or Google Sign-In provider required!).
4. Copy `.env.example` to `.env` and fill in your Web App Firebase config keys:
   ```bash
   cp .env.example .env
   ```

## 3. Install & Build
```bash
npm install
npm --prefix functions install
npm run build
npm --prefix functions run build
```

## 4. Set Bootstrap Secret & Deploy Backend
Set a temporary secret for creating the very first CEO account via `bootstrapCeo`:
```bash
firebase functions:secrets:set BOOTSTRAP_SECRET
```
Or pass it as an env var in `functions/.env.<PROJECT_ID>`:
```
BOOTSTRAP_SECRET=your-long-random-secret
```

Deploy rules, indexes, Cloud Functions, and Hosting:
```bash
firebase deploy --only firestore:rules,firestore:indexes,functions,hosting
```

## 5. Create Your First CEO / Founder Account
Call `bootstrapCeo` once with your `BOOTSTRAP_SECRET`, desired Coaching ID (e.g. `RCC-CEO-001`), name, phone, and 4–8 digit PIN. Once created, the function locks itself permanently (`already-exists`) and you can add unlimited Head Teachers, Teachers, Students, and Branches directly inside the app!

## Developer Support
- **Developed by:** Asmamul Sk
- **Phone / Support:** [9749949417](tel:9749949417)
- **Instagram:** [@asmamul.07](https://instagram.com/asmamul.07)

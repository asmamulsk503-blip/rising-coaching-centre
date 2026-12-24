# Rising Coaching Centre

A mobile-first, native-app-like Progressive Web App (PWA) for multi-branch coaching management, built with an iOS-inspired frosted glassmorphism UI (**Light & Dark** themes), custom ID + PIN authentication, soft-delete branches, automated monthly due generation, and immutable fee/payment audit logs.

## Tech Stack
- **Frontend:** Vite + React 18 + TypeScript + Vanilla CSS (layered design tokens, native `<dialog>` sheets, View Transitions API)
- **PWA:** `public/manifest.webmanifest`, `public/sw.js`, `public/offline.html`, custom brand logo (`public/logo.png`)
- **Backend (Deploy-Ready):** Firebase Firestore, Firebase Auth (Custom Tokens via `loginWithPin`), Firebase Cloud Functions v2 (`asia-south1`, `Asia/Kolkata`), and audited `firestore.rules` (score **4 / 5**)
- **Preview Mode:** Runs seamlessly in local Interactive Sandbox Mode (`localStorage`) when Firebase `.env` keys are omitted

## Cloudflare Pages Deployment
This is a **Vite + React** static SPA (it does not use Next.js or `next.config.*` — Vite outputs static files directly to `dist/`):

| Setting | Value |
| --- | --- |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Root directory** | `/` |
| **Node.js version** | `22` (pinned via `.node-version`) |

SPA routing (`public/_redirects`) and cache/security headers (`public/_headers`) are already configured.

> **Optional Live Firebase Environment Variables:** Add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_FUNCTIONS_REGION`, and `VITE_FIREBASE_FIRESTORE_DATABASE_ID` in **Cloudflare Pages > Settings > Environment variables** when connecting a live Firebase project.

## Preview Accounts (Local Sandbox Mode)
| Role | Coaching ID | PIN | Scope |
| --- | --- | --- | --- |
| **CEO / Founder** | `RCC-CEO-001` | `1234` | Full control across all branches |
| **Head Teacher** | `RCC-HT-001` | `2345` | Staff, branches & dues across all branches |
| **Teacher** | `RCC-TCH-001` | `3456` | Assigned branch (`Main Campus`) |
| **Student** | `RCC-STU-1001` | `4567` | Own fees, dues & receipts |

## Local Development
```bash
npm install
npm run dev
```

Production build:
```bash
npm run build
npm --prefix functions run build
```

See [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) and [`DEPLOY.md`](./DEPLOY.md) for Firebase Cloud Functions, Firestore indexes, security rules, and first-time CEO bootstrap instructions.

## Developer Contact
- **Developed by:** Asmamul Sk
- **Phone / Support:** [9749949417](tel:9749949417)
- **Instagram:** [@asmamul.07](https://instagram.com/asmamul.07)

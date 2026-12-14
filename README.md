# BombaNotes — Next.js App Router (Vercel-Only Deployment)

Full 1:1 port of `Mamy32/NoteMarketplace` into a single **Next.js 15 App Router** project so both the React UI and the Express 5 + Prisma 7 API deploy together on **Vercel** with no separate Railway/Render server.

## What Changed for Vercel-Only Deployment
1. **Single Next.js App:** `src/app/[[...slug]]/page.tsx` renders the React app; `src/app/api/[[...route]]/route.ts` runs the full Express + Prisma backend on Node.js serverless functions.
2. **Clean URLs (No `#/` Hash):** `src/lib/router.tsx` now uses standard `pathname + search` History API routing, so `/payment/return`, `/explore`, `/note/:id`, etc. are clean URLs.
3. **25 MB Uploads:** Already uses Supabase signed upload URLs (`uploadToSignedUrl`) directly from the browser, bypassing Vercel's 4.5 MB serverless body limit.

## Local Development
```bash
cp .env.example .env.local
npm install
npm run db:deploy
npm run db:seed
npm run dev
```

## Deploy to Vercel
1. Push to GitHub and import into Vercel.
2. Add your environment variables in **Vercel -> Settings -> Environment Variables**:
   - `NODE_ENV=production`
   - `COOKIE_SECURE=true`
   - `EMAIL_PROVIDER=resend`
   - `STORAGE_DRIVER=supabase`
   - `APP_URL=https://your-app.vercel.app`
   - `DUITKU_CALLBACK_URL=https://your-app.vercel.app/api/payments/webhook`
   - `DUITKU_RETURN_URL=https://your-app.vercel.app/payment/return`
   - Plus `DATABASE_URL`, `DIRECT_DATABASE_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`, `DUITKU_API_KEY`, `DUITKU_MERCHANT_CODE`, `DUITKU_ENV`.
3. Deploy!

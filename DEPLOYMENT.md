# LifeVika — Render, Netlify & Firebase Deployment Guide

## Deploy to Render (Recommended All-in-One Full-Stack Host)

`render.yaml` configures LifeVika as a single Node.js Web Service running both the built React frontend (`dist/`) and the full Express API (`/api/*`) on the same origin.

1. **Create a Render Web Service (or use `render.yaml` Blueprint)**:
   - **Runtime**: Node (`>=22.18.0`, configured via `render.yaml` and `package.json` `engines`)
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start` (`node server.ts`)
   - **Health Check Path**: `/api/health`

2. **Environment Variables on Render**:
   - `NODE_ENV` = `production`
   - `NODE_VERSION` = `22.18.0`
   - `SESSION_SECRET` — auto-generated 64-char secret via `render.yaml` (keeps login sessions and quiz sessions valid across restarts)
   - `APP_URL` *(optional)* — your live Render URL (for example, `https://lifevika.onrender.com`; `RENDER_EXTERNAL_URL` is also recognized automatically)
   - `LIFEVIKA_DATA_DIR` *(optional)* — set to your mounted Render Persistent Disk path (e.g. `/var/data`) if you attach persistent storage
   - `ADMIN_PASSCODE` *(optional)* — staff portal passcode
   - `RESEND_API_KEY` *(optional)* — outbound contact form & password reset emails

3. **Authorize Your Render Domain in Firebase (`lifevika-d9273`)**:
   - In **Firebase Console → Authentication → Settings → Authorized domains**, add `your-service-name.onrender.com` (and any custom domain) so Google Sign-In works on your live Render URL.
   - Leave `VITE_API_BASE_URL` unset when deploying the unified Web Service so the frontend talks directly to `/api/*` on the same Render domain.

---

## Included Netlify Deployment Files

- `netlify.toml` — Configures Node 22 (`NODE_VERSION = "22"`), `npm run build`, `dist` publish directory, `netlify/functions` (`esbuild` bundler), forced `/api/*` → `/.netlify/functions/api/:splat` proxy, SPA `/*` → `/index.html` fallback, and security headers.
- `netlify/functions/api.ts` — Serverless Express wrapper (`serverless-http`) exposing all `/api/*` endpoints.
- `public/_redirects` — Redundant SPA/API redirect safety rule inside `dist/_redirects`.

### Deploy to Netlify

1. Build command: `npm run build`, Publish directory: `dist`, Functions directory: `netlify/functions`.
2. Set `SESSION_SECRET`, `APP_URL`, and optional `ADMIN_PASSCODE` / `RESEND_API_KEY`.
3. Add `your-site.netlify.app` to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## Local Verification Commands

```bash
npm install
npm run lint
npm run build
npm run dev
```

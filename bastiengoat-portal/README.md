# bastiengoat — mastering submission portal

A real, deployable site with an underground/playful aesthetic. Artists can submit a **WAV / AIFF / FLAC** file with resumable upload, or a private cloud-download link. Submissions automatically appear in a private project queue with status, payment checkbox, due date, notes and CSV export.

## What it does
- Public submission form at `/` with file upload or link, prep instructions, reference URL, mastering preference, file consent and mobile layout.
- Private dashboard at `/admin.html` with search, downloadable uploaded files, status updates and CSV export.
- Supabase Postgres stores project metadata automatically; Supabase **private** Storage bucket stores uploaded audio.
- Netlify hosts the static site and three backend flows. The backend, not the browser, holds the Supabase service-role secret.
- Uploading uses a temporary signed token and resumable TUS transfers. The form displays upload progress.
- New form submissions are automatically logged, including received timestamp. Project IDs begin with BG- on the receipt.

## What it does NOT yet do
- It doesn't send confirmation emails, charge customers, verify external Google Drive permissions automatically, or synchronize a separate Google Sheet. The dashboard and CSV export are the live log. A Google Sheet can be added via an automation/webhook later.
- The site is **not live** until you configure Supabase and Netlify. Actual large-file capacity depends on your Supabase plan's storage and upload limits, not just the 1 GB app limit.
- The dashboard uses a single password in the server environment; before substantial public traffic, add rate limiting and stronger admin authentication. Consider CAPTCHA and storage quotas to avoid abusive uploads.

## Launch setup

1. Create a project at https://supabase.com and open SQL Editor. Paste and run `schema.sql`. This creates the private bucket and locked-down table. Check your plan's per-file upload limit; raise the application's 1 GB cap only if your plan supports it.
2. In Supabase Project Settings → API keys, find the project URL and a **service_role** (or server-side secret) key. Never put it into a public JS file or repository.
3. Create a repository with this folder on GitHub; connect it to https://netlify.com as a new project. Netlify build settings: publish directory `public`; no build command required for the static site; Netlify installs the Node dependencies for the function.
4. In Netlify Site Configuration → Environment Variables, create:
   - `SUPABASE_URL` = `https://YOURPROJECT.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = the secret server-only key
   - `ADMIN_PASSWORD` = a **unique, long** password (at least 20 random characters)
   Then deploy (or trigger redeploy).
5. In Supabase Storage → Configuration, set up allowed origins/CORS if your deployment and storage project requires cross-origin TUS requests. Ensure the direct storage hostname `https://YOURPROJECT.storage.supabase.co` is reachable. Do NOT make the bucket public.
6. Open your Netlify homepage. Test one **link** submission, then a small WAV upload. Open `https://YOUR-SITE.netlify.app/admin.html` and log in. Confirm that the test entries appear and uploaded audio can be downloaded. Test the form from a phone, too.
7. For deployment on your own domain, add your domain in Netlify. Add anti-bot abuse protection and consider an alerting service before publishing broadly.

## Local development
`npm install` then `npx netlify dev`. Set the three environment variables locally in a gitignored `.env` file. Do not commit `.env` or a production admin password.

## Notes on Google Drive links
Artists see a reminder to set access to **Anyone with the link → Viewer**, with downloading enabled. It is not possible to guarantee all third-party links allow downloads without authenticating against those services. You can open links from the dashboard to check.

## Editing copy or appearance
- `public/index.html` — form copy, terms and guidance
- `public/style.css` — colors, typography and responsive styles
- `public/app.js` — submission and upload behavior
- `public/admin.html`, `public/admin.js` — private project tracker
- `netlify/functions/api.mjs` — backend routes, permissions and workflow
- `schema.sql` — database schema and private storage bucket

## Pricing
Netlify and Supabase both offer entry-level tiers, but free-plan limits and billing can change. Lossless audio may exceed free storage or per-file caps quickly. Check current prices and upload restrictions before inviting clients.

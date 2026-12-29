# OncShifts — Free Setup Guide (\$0/month, No Credit Card)

**OncShifts** runs **100% free** using:
- **GitHub Pages** to host the app files (PWA — installable on Android/iPhone & usable in any browser)
- **Supabase Free Tier** for private patient database, resident username logins, and **1 GB private photo storage** (~4,000–6,500 compressed outside lab/imaging photos!)

> **Important Privacy Rule:** Never put real patient data or lab photos inside a GitHub repository. Only the empty app code goes on GitHub.

---

## Step 1 — Test Locally in Demo Mode (1 minute)
```bash
npm install
npm run dev
```
Open the URL shown in your terminal and click **Open Demo Board**. You can test all sub-units (`Ward`, `ICU`, `Day Care`, `ER`), I-PASS handovers, Copy Forward, Egyptian lab units, photo compression, optional offline OCR, voice dictation, and WhatsApp export immediately.

---

## Step 2 — Create Your Free Private Supabase Backend (5 minutes)
1. Go to [supabase.com](https://supabase.com) and sign up (no credit card required).
2. Click **New Project** → pick a name (e.g. `oncshifts-unit`) → pick region closest to Egypt (e.g. **Central EU / Frankfurt**).
3. Inside your project, go to **SQL Editor** → **New query** → paste the entire contents of:
   ```
   supabase/migrations/001_init.sql
   ```
   Click **Run**. This creates all tables, Row-Level Security (RLS), and the private `lab-photos` bucket.
4. Go to **Authentication → Providers → Email** → **disable "Confirm email"** (so doctors can sign in immediately with `username` + password without checking an inbox).
5. Create your **first Admin doctor account**:
   - **Authentication → Users → Add user → Create new user**
   - Email: `dr.admin@oncshifts.local`
   - Password: pick a strong password
   - Check **Auto Confirm User** → Create
   - Copy the generated **User UID** and run this in **SQL Editor**:
     ```sql
     insert into public.profiles (id, username, display_name, role, active)
     values ('PASTE-USER-UID-HERE', 'dr.admin', 'Dr. Your Name', 'admin', true);
     ```
6. Copy your keys from **Project Settings → API**:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon public key** (`VITE_SUPABASE_ANON_KEY`) — safe for the browser; **NEVER** share the `service_role` key!

### Enable Admin "Add Resident Account" inside the app (optional, 2 minutes)
Install the Supabase CLI once, then deploy the included Edge Function:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy admin-users
```
Once deployed, the Admin account can create, enable, and disable resident accounts directly from **Menu → Resident Accounts (Admin)** inside the app.

---

## Step 3 — Publish Live to GitHub Pages (3 minutes)
1. Create a **GitHub** account and a new repo (e.g. `oncshifts`).
2. Push this project folder to `main`.
3. In your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `VITE_SUPABASE_URL` → your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` → your Supabase `anon` key
4. In **Settings → Pages → Build and deployment → Source**: select **GitHub Actions**.
5. Push any change (or click **Actions → Deploy OncShifts to GitHub Pages → Run workflow**).
6. Your HTTPS PWA URL will be live at `https://YOUR_USERNAME.github.io/oncshifts/`!

---

## Step 4 — Install on Doctors' Phones
- **Android (Chrome):** Open the URL → tap `⋮` → **Install app** / **Add to Home screen**.
- **iPhone (Safari):** Open the URL → tap **Share** → **Add to Home Screen**.
- **Tip for offline shifts:** While on ward Wi-Fi, go to **Menu → Download on Wi-Fi** under *Optional Offline Lab Scanner (OCR)* so printed lab scanning works even without internet.

---

## Free-Tier Care Checklist
- **Weekly backup:** Admin opens **Menu → Download Full Backup (.json)** once a week (Supabase Free Tier has no automatic daily backups).
- **7-day pause rule:** Supabase pauses free projects after 7 days of zero activity — daily ward handovers automatically keep it awake. If paused over a long break, click **Restore** in the Supabase dashboard (zero data is lost).

# Warehouse Inventory

A phone-friendly inventory website for the warehouse. Find anything by name, tag or spot, scan QR labels and barcodes with the phone camera, move items, check rentals out and in by job, log giveaway pulls by the case, build packing lists, and see everything on a floor map. It installs on phones like an app ("Add to Home Screen").

The site is plain files hosted free on GitHub Pages. The shared data and team logins live in Supabase (free plan).

## One-time setup

### 1. Supabase (the database)
1. Sign up at https://supabase.com and create a new project. Pick any name and a strong database password, and choose a US Central or US East region.
2. Open **SQL Editor > New query**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Authentication > Sign In / Providers** and turn off **Allow new users to sign up**, so only people you add can get in.
4. Add your team in **Authentication > Users > Add user > Create new user**. Enter their email and a password, and tick **Auto Confirm User**. Give each person their password.
5. Open **Project Settings > API** and copy the **Project URL** and the **anon public** key into `config.js`.

### 2. GitHub Pages (the website)
1. In the repository, open **Settings > Pages**, set **Source** to "Deploy from a branch", pick `main` and `/ (root)`, and save.
2. GitHub Pages is free only for public repositories. Making this one public is safe: the code holds no secrets, and the data stays locked behind the Supabase logins.
3. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`.

### 3. Phones
Open the site, sign in, then use **Share > Add to Home Screen** (iPhone) or **Install app** (Android).

### 4. Labels
In **Setup**, choose a zone and range and download the label sheet. Each QR code opens the site right at that spot.

## Files
- `index.html` - the whole app
- `store.js` - talks to Supabase
- `config.js` - your Supabase address and public key
- `sw.js`, `manifest.webmanifest`, `icon-*.png` - make it installable
- `supabase/schema.sql` - database tables and access rules

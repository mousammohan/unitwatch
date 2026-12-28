# Free Hosting Guide — Cloudflare Pages (\$0/month)

UnitWatch MVP is a **100% static browser app**. There is no server, no database, and no API key required.

## Why Cloudflare Pages (not Vercel Hobby)
- Vercel's Hobby plan limits use to personal/non-commercial projects.
- Cloudflare Pages Free allows commercial sites, gives **unlimited static requests**, 500 deploys/month, and works great for 50 to 50,000+ users at **\$0/month**.
- The included `public/_headers` file configures strict security headers (including CSP) automatically on Cloudflare Pages.

## Option A: Deploy via GitHub (Recommended)
1. Push `/home/antigravity/unitwatch` to a new GitHub repo (e.g. `unitwatch`).
2. Go to Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select the repo and use these build settings:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Click **Save and Deploy**. Your free HTTPS URL is live at `https://unitwatch.pages.dev` (or similar).

## Option B: Deploy from Command Prompt (No GitHub needed)
```bash
cd unitwatch
npm install
npm run build
npx wrangler pages deploy dist --project-name=unitwatch
```

## Optional Custom Domain
- Only paid item if you want one: a `.com` domain (~ \$8–\$12/year on Cloudflare Registrar, Porkbun, or Namecheap).
- Otherwise stay on `*.pages.dev` at **\$0/month**.

## Before Sharing Publicly (ShipSafe MVP Checklist)
- [ ] Run `npm test` (engine math, shrinkflation, CSV formula injection, barcode checks)
- [ ] Run `npm run build` (clean TypeScript + production bundle)
- [ ] Confirm no secrets, `.env` files, or customer spreadsheets in git
- [ ] Confirm `public/_headers` CSP is active
- [ ] Keep Disclaimer visible: *Calculations are informational only; verify before issuing payments or changing retail prices.*

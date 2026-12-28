<p align="center">
  <img src="docs/unitwatch-banner.jpg" alt="UnitWatch — Catch hidden supplier price hikes and shrinkflation" width="100%" />
</p>

<h1 align="center">UnitWatch</h1>

<p align="center">
  <strong>Catch hidden supplier price hikes and pack-size shrinks before you approve the next order — 100% private, right in your browser.</strong>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0d7a6e" />
  <img alt="Privacy: Browser-Local" src="https://img.shields.io/badge/privacy-browser--local-0f172a" />
  <img alt="AI Cost: Zero" src="https://img.shields.io/badge/AI%20burn-%240%20deterministic-c2410c" />
  <img alt="Tests: 14 passing" src="https://img.shields.io/badge/tests-vitest%20passing-0d7a6e" />
</p>

---

## The Problem

Suppliers rarely send a clean email saying *"We raised prices 8.6%."* Instead, a new CSV/Excel price list arrives with:
- **Silent shrinkflation** — Case of 12 (`$42.00` = `$3.50/ea`) becomes Case of 10 (`$38.00` = `$3.80/ea`). Sticker looks *cheaper*, unit cost jumped **+8.6%**.
- **Mixed pack sizes** — `25 kg sack` vs `20 kg bag`, `10 x 1 kg`, `6 × 750 ml`, `1 gal`, `12/cs`, `2 dozen`.
- **Broken Excel barcodes** — stripped leading zeros (`004123456789` → `4123456789`) and scientific notation (`7.11E+10`).
- **Renamed supplier codes** and **broken price holds** buried across hundreds of rows.

Small restaurants, cafes, bakeries, coffee roasters, caterers, and distributors lose **3%–8% silently** or pay **$179–$480+/month** for heavy inventory suites.

## Why UnitWatch

| Feature | UnitWatch (MIT) | CostRift | Orilami | MarketMan / MarginEdge |
|---|---|---|---|---|
| **Price** | **$0 local-first** | $0 (1 supplier) / $29–$59/mo | Token packs ($0.33–$0.40/run) | $179–$480+/mo |
| **Open Source (auditable math)** | **Yes (MIT)** | No | No | No |
| **Zero-upload browser privacy** | **Yes** | Yes (anon) | Yes | No (cloud) |
| **Pack-size & unit parser** | **Yes** | Mismatch flag only | Yes | Manual setup |
| **Silent Shrinkflation alerts** | **Yes** | No | Yes | Limited |
| **Tax basis (`Excl.` / `Incl.`) & FX** | **Yes** | Incompatible flag | Yes | Accounting suite |
| **Persistent SKU map + Price holds** | **Yes (local JSON)** | Basic / paid | No | Heavy catalog |
| **Barcode zero & `1.23E+11` guard** | **Yes** | Separate tool | No | No |
| **Free Cost-Only CSV + Dispute email** | **Yes (formula-safe)** | Partial | Paid export | No |

Full verified comparisons:
- [`docs/COMPETITOR_BIG3_REVIEW.md`](docs/COMPETITOR_BIG3_REVIEW.md) — **MarketMan ($249–$449/mo) vs xtraCHEF (Toast/US-only) vs MarginEdge ($350/mo)**
- [`docs/COMPETITOR_COMPARISON.md`](docs/COMPETITOR_COMPARISON.md) — **CostRift & Orilami**

## Switch-From-Them Wedge Features (Free Forever)

- **Menu & Recipe Margin Ripple** — link your top 5–20 hero dishes (no weeks of setup!) and see exact old → new plate cost, food-cost % drift, monthly profit hit, and suggested menu price tweak.
- **Zero-AI "Fix 1 Thing" Action Insight** — deterministic counter-punch to MarginEdge's $350/mo *Ask Tom*, ranking the single highest-dollar fix on every audit.
- **1-Click Bulk Price Lock** — locks every valid SKU for 90 days in one click (directly solving MarginEdge's #1 verified review complaint about one-by-one alerts).
- **Vendor Credit Claim Memo (`UW-CM-YYYYMMDD`)** — auto-calculates overcharges from breached price holds & shrinkflation, ready to copy or **Print / Save PDF**.
- **Competitor CSV Header Auto-Map** — recognizes MarketMan, MarginEdge, xtraCHEF, Toast, Square, and Shopify exports in 30 seconds.

## Core Features (Local-First MVP)

- **Dual CSV / TSV / Excel-Paste Comparator** — auto-detects comma, tab, or semicolon (`;`), skips banner/logo header rows and `Total` footer rows, supports US (`1,234.50`) and EU (`1.234,50`) money formats.
- **Interactive Visual Breakdown** — animated SVG donut + proportional stacked bar chart (click any segment to filter) + smooth count-up KPI cards.
- **Interactive Trap Showcase** — explains case shrink, weight drop, and barcode leading-zero traps right on the empty Audit screen (zero fake pre-filled data).
- **Deterministic Pack-Size & Unit Engine** — normalizes mass (`kg`), volume (`L`), and count (`ea`) with zero AI hallucinations.
- **Shrinkflation & Margin Erosion Math** — compares margin against equivalent *previous-pack volume* so pack shrinks show real margin drops and target selling prices.
- **Tax Basis (`Excl.` vs `Incl. GST/VAT`) & FX Rate Normalization** — prevents tax or currency switches from triggering fake price hikes.
- **Fuzzy Name Match Queue (`Needs Review`)** — never silently guesses renamed items; confirm or split manually.
- **Contracted Price-Hold Tracker** — flags active breaches and holds expiring within 30 days.
- **Safe Exports** — formula-injection-guarded Full Audit CSV, **Cost-Only CSV** (excludes stock & retail columns), copy-ready **Supplier Dispute Email**, and **Customer Price Notice**.
- **Built-in Step 2 Tester Kit** — anonymization guide, 4-question feedback form, cold DM script, blank CSV template, and synthetic edge-case test sheets.
- **Accessibility & Motion** — honors `prefers-reduced-motion`, full mobile responsiveness, strict CSP (`public/_headers`).

## Run Locally

```bash
git clone https://github.com/mousammohan/unitwatch.git
cd unitwatch
npm install
npm test
npm run build
npm run dev
```

## Deploy for $0/month

- **GitHub Pages (automatic):** Push to `main` → GitHub Actions (`.github/workflows/deploy.yml`) tests, builds, and deploys automatically once Pages is set to *GitHub Actions* in **Settings → Pages**.
- **Cloudflare Pages (recommended for commercial use):** See [`docs/DEPLOY_FREE.md`](docs/DEPLOY_FREE.md).

## Roadmap (MVP → SaaS)

1. **MVP (now):** 100% free local-first tool + MIT engine + Step 2 Tester Kit.
2. **Validation (0 → 50 testers):** Gather real anonymized CSV/TSV sheets, fix edge-case pack formats, track repeat monthly usage.
3. **Paid Cloud Beta (only after 3+ users confirm willingness to pay $19–$29/mo):** Optional encrypted sync, scheduled email price-hold reminders, team approvals, and paid PDF/photo invoice OCR add-on.

## Disclaimer

Calculations are informational only; verify before issuing payments or changing retail prices.

## License

[MIT](LICENSE)

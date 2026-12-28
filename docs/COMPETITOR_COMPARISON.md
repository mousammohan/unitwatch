# Competitor Comparison — UnitWatch vs 2026 Market

> Researched live on **December 28, 2026**. All prices, features, and quotes come directly from public competitor pages and verified reviews. No guessed numbers.

## 1. Side-by-Side Feature & Pricing Matrix

| Feature | **UnitWatch MVP (Ours)** | **CostRift** *(costrift.com)* | **Orilami** *(orilami.com)* | **MarketMan / MarginEdge** |
|---|---|---|---|---|
| **Price** | **\$0 Local-First** *(MIT OSS)*; planned \$19/\$49 cloud later | Free (1 saved supplier); **\$29/mo Pro**; **\$59/mo Business** | Free preview; **\$0.33–\$0.40/run** via token packs (\$12 / \$25 / \$49) | **\$179–\$480+/mo** per location |
| **Open Source (auditable math)** | **Yes (MIT)** | No | No | No |
| **Zero-upload browser privacy** | **Yes** (100% local) | Yes (anonymous mode) | Yes | No (cloud upload) |
| **Zero analytics/trackers by default** | **Yes** | No (optional GA banner) | Closed-source | No |
| **Independent column mapping** | **Yes** | Yes | Auto-detect | Complex onboarding |
| **CSV / TSV / Excel paste + EU `;` & decimal comma** | **Yes** | CSV/XLSX | PDF/Excel/CSV | Invoice scan |
| **Pack-size & unit parser** (`25 kg`, `10x1 kg`, `12/cs`, `1 gal`) | **Yes (normalized unit cost)** | Flags mismatch only | Yes | Manual setup |
| **Silent Shrinkflation alert** (`12→10` same price) | **Yes (dedicated badge & KPI)** | No | Yes (per kg/L/item) | Limited |
| **Tax basis toggle** (`Excl. vs Incl. GST/VAT` per file) | **Yes** | No | Yes | Full accounting |
| **Currency / FX override** (prevents fake hikes) | **Yes** | Flags incompatible | Yes | Limited |
| **Persistent Vendor SKU → Internal SKU map** | **Yes (local + JSON)** | Basic SKU match | No | Heavy catalog |
| **Uncertain description match queue** (`Confirm / Reject`) | **Yes (`Needs Review`)** | Duplicate/ambiguous only | Yes | No |
| **Contracted Price-Hold protection & expiry** | **Yes** | No | No | Contract module |
| **Barcode leading-zero & `1.23E+11` guard** | **Yes** | Health checker tool | No | No |
| **Case-vs-each big-jump warning (`>25%`)** | **Yes (configurable)** | No | Yes (10x/100x typo check) | Variance alerts |
| **Monthly / Annual qty impact calculator** | **Yes (optional Qty column)** | Per-unit delta | Yes | Full POS/COGS |
| **Safe Cost-Only CSV export** (no stock/retail overwrite) | **Yes (free, formula-safe)** | CSV export | Paid workbook/CSV | ERP sync |
| **Supplier dispute letter + Customer notice** | **Yes (free copy-ready)** | No | Paid export | No |
| **Saved local snapshot history + JSON backup** | **Yes (free)** | Requires login | Per-run only | Cloud |
| **CSV formula-injection sanitization** | **Yes (`= + - @ \t \r`)** | Not stated | Not stated | N/A |
| **PDF/Photo OCR** | *Planned Pro add-on* | No | **Yes (browser OCR)** | Yes (review bugs) |
| **Multi-supplier quote comparison** | *Roadmap* | Yes | Yes (up to 10 lists) | Yes |

## 2. Verified Competitor Weaknesses We Exploit

1. **CostRift** ([pricing](https://costrift.com/pricing), [comparison](https://costrift.com/supplier-price-list-comparison)) — Solid browser-local CSV/XLSX diff, **but**:
   - No deterministic pack-size parsing (`25 kg sack` vs `20 kg bag`, `12/cs` → `10/cs`).
   - No silent shrinkflation alert when sticker price stays flat.
   - No persistent Vendor-SKU mapping or contracted price-hold tracker.
   - No tax/VAT basis or FX rate normalization.
   - No supplier dispute message or barcode `1.23E+11` guard.
   - Closed-source; locks saved history & >1 supplier behind \$29/mo.
2. **Orilami Supplier Price Increase Checker** ([guide](https://www.orilami.com/guides/compare-supplier-price-lists), [pricing](https://www.orilami.com/pricing)) — Strong Dec 2026 local tool with good tax/FX & monthly-cost ideas, **but**:
   - Paywalls CSV/workbook/letter downloads behind token packs (~40 tokens/run).
   - No persistent SKU map across recurring monthly updates.
   - No contracted price-hold tracking or expiry alerts.
   - No saved multi-cycle snapshot history.
   - No safe cost-only CSV mode (risk of overwriting inventory/retail columns).
3. **MarketMan / MarginEdge / iFoodi** ([G2 reviews](https://www.g2.com/products/marketman/reviews?qs=pros-and-cons), [Capterra](https://www.capterra.com/p/136439/Marketman-Restaurant-Inventory/reviews/)) — Built for big full-inventory operations, **but**:
   - \$179–\$480+/mo is overkill when a buyer just wants to audit a price list before ordering.
   - Verified G2/Capterra complaints cite heavy initial setup, clunky daily UI, slow support, invoice-scanning bugs, and difficult cancellations.

## 3. Improvements Added to UnitWatch MVP From This Comparison

Inspired directly by the best UX ideas found in CostRift and Orilami — implemented 100% free & locally in `unitwatch-engine`:
1. **Per-file Tax Basis Normalization** (`Excl. Tax` vs `Incl. Tax` + custom GST/VAT %) so a tax-basis switch never looks like a fake 10%–20% supplier hike.
2. **Manual FX Rate Conversion** when a supplier switches billing currency between sheets (e.g., `EUR → USD`).
3. **Optional Monthly Qty Column** for real **Cycle / Monthly / Annual Cost Impact**.
4. **Fuzzy Description Match Queue (`Needs Review`)** with one-click **Confirm Match / Reject** so renamed SKUs without a saved map are never silently guessed or silently missed.
5. **Copy-Ready Customer Notice + Supplier Dispute Message** (both free, citing exact SKU, old/new unit cost, pack change, and % hike).
6. **Clean Editorial Light/Dark-free Daylight UI** with inline row decisions (`Approve` / `Flag` / `Ignore`), safe Cost-Only CSV export, and zero tracking banners.

## 4. What Stays Intentionally Out of MVP
- **No PDF/photo OCR yet** (zero API cost and zero OCR-hallucination risk on money during the 50-user test).
- **No login/cloud database/billing yet** (keeps testing at \$0/mo and builds immediate trust).
- **No multi-supplier sourcing matrix yet** (keeps MVP focused on #1 weekly pain: *old list vs new list from your supplier*).

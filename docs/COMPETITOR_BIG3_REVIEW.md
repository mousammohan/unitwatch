# Big 3 Competitor Review: MarketMan vs xtraCHEF vs MarginEdge vs UnitWatch

> Verified directly from live official pages and review platforms on **December 28, 2026**. Zero invented prices or features.

## 1. Live Pricing & Lock-In (Dec 2026)

| Platform | Entry Price | Mid / High Price | Lock-In / Setup | Region / POS Limits |
|---|---|---|---|---|
| **MarketMan** ([site](https://www.marketman.com/)) | **\$249/mo** Starter | **\$299/mo** Growth · **\$449+/mo** Enterprise | 2–4 wk setup; 3-mo promo requires **2-yr plan** | Global |
| **xtraCHEF by Toast** ([site](https://xtrachef.com/)) | Custom quote *(~\$149/mo cited on Capterra)* | *~\$349/mo cited on Softabase* | Quote-only via Toast sales | **US-only & Toast POS-only** |
| **MarginEdge** ([site](https://www.marginedge.com/)) | **\$350/mo** per location | Add-ons extra (Freepour, SmartScale, SmartPrep) | Weeks to months to fully load data | Mostly US/major POS |
| **UnitWatch (Ours)** | **\$0/mo Local-First (MIT)** | Planned **\$19/mo Solo · \$49/mo Team** | **< 2 minutes** (no setup, no contract) | **Global** (`USD/GBP/EUR/INR/CAD/AUD/AED/SGD`) |

## 2. Detailed Feature Gap Audit

| Feature | MarketMan | xtraCHEF | MarginEdge | UnitWatch **Free MVP (Now)** | UnitWatch **Paid SaaS (Planned)** |
|---|---|---|---|---|---|
| **Dual CSV / Excel-Paste Price Diff** | Via invoices | Via invoices | Via invoices | **Yes (instant, zero upload)** | Yes + auto email-in |
| **Pack-Size & Shrinkflation Detection** | Manual setup | Limited | Limited | **Yes (deterministic regex + math)** | Yes + OCR invoice packs |
| **Tax Basis (`Excl.`/`Incl.`) & FX Override** | Accounting | Limited | Limited | **Yes** | Yes |
| **Barcode `00` & `1.23E+11` Guard** | No | No | No | **Yes** | Yes |
| **Persistent Vendor SKU → Internal SKU Map** | Heavy catalog | Yes | Yes | **Yes (`localStorage` + JSON)** | Yes (team shared) |
| **Price-Hold Tracking & Expiry** | Manual | Basic | Manual 1-by-1 | **Yes + 1-Click Bulk Lock** | Yes + auto email alerts |
| **Menu / Recipe Margin Ripple** | Yes (weeks setup) | Yes (Toast-only) | Yes (weeks setup) | **Yes (Quick 5–20 Dish Ripple)** | Yes (unlimited + POS sales) |
| **"Fix 1 Thing" Action Insight** | No | No | *Ask Tom* (AI, \$350/mo) | **Yes (Zero-AI deterministic math)** | Yes + trend digests |
| **Credit Memo / Claim Pack** | Credit memos (manual) | Basic | Manual | **Yes (auto-calculated, printable)** | Yes + status tracking |
| **Competitor CSV Export Auto-Map** | N/A | N/A | N/A | **Yes (MarketMan/ME/xtraCHEF/Toast)** | Yes |
| **Invoice OCR (PDF / Phone Photo)** | Yes (50+/mo AI) | Yes (bugs cited) | Yes (AI + humans) | *Skipped (keeps Free \$0)* | **Yes (capped credits)** |
| **Automated Email-In Invoice Inbox** | Enterprise (\$449+) | Yes | Yes | *Skipped* | **Yes (\$19/\$49 plan)** |
| **Multi-Unit / Commissary Transfers** | Yes | Weak (G2 reviews) | Yes | *Out of scope* | Team Lite (up to 5 seats) |
| **POS / QuickBooks / Xero Live Sync** | Yes | Toast + QBO/Sage | Yes | Cost-Only CSV export | **Roadmap (CSV/API)** |
| **Live Physical Inventory & Waste Logs** | Yes | Deleted/limited | Yes | *Intentionally skipped* | *Out of scope (stay lean)* |
| **Bill Pay / Check Printing** | AP export | AP export | Yes (US-only) | *Out of scope* | *Out of scope* |
| **MCP Connector (ChatGPT/Claude/Gemini)** | No | No | Yes (\$350/mo) | *Out of scope* | **Roadmap (Pro add-on!)** |

## 3. Verified Weaknesses We Turn Into Conversion Triggers

1. **MarketMan:** G2/Capterra reviews cite slow support, buggy invoice scanning, clunky daily workflows, hard cancellation, and 2–4 week onboarding + 2-year lock-in promos.
2. **xtraCHEF:** Locked to **Toast POS** and **US-only** (not Canada, UK, Ireland, Australia). G2 reviewers flag inaccurate invoice data, slow loading, deleted inventory features, and unresolved support.
3. **MarginEdge:** Costs **\$4,200/yr per location**, takes weeks/months to fully populate, and SoftwareAdvice reviewers explicitly complain: *"I wish we could choose the Price Alerts in bulk with a quick check list instead of having to select them one-by-one."*

## 4. Our Extra-Special "Switch-From-Them" Wedge

Instead of trying to rebuild a bloated \$350/mo ERP, **UnitWatch wins their customers with 4 surgical features built right into the Free MVP:**

1. **Instant "Top-Dish Margin Ripple" (Zero-Setup Recipe Costing):** Add just 5–20 hero dishes (no 17,000-entry catalog needed!) linked to SKU codes. Every audit instantly updates **plate cost, food-cost %, monthly profit hit, and exact menu price tweak**.
2. **"Fix 1 Thing This Month" Card (Zero-AI Answer Engine):** MarginEdge charges \$350/mo for *Ask Tom*. UnitWatch gives the exact same actionable headline (*"Your House Latte jumped +\$0.18/cup — raise by \$0.50 to recover +\$320/mo"*) using **100% deterministic math** — zero hallucinations, \$0 cost.
3. **1-Click Bulk Price-Lock + Auto Vendor Credit Claim Pack:** Select or lock **every current/unchanged SKU in 1 click** (directly fixing MarginEdge's #1 Price Alert complaint), then generate a numbered **Vendor Credit Memo (`UW-CM-YYYYMMDD`)** summing exact overcharges (`Billed − Agreed × Monthly Qty`) — printable to PDF or copy-ready for your supplier rep.
4. **30-Second Competitor CSV Auto-Mapper:** Recognizes column headers exported from MarketMan, MarginEdge, xtraCHEF, Toast, Square, and Shopify automatically so existing users can test UnitWatch on their real data in **30 seconds**, with **zero lock-in and zero uploads**.

## 5. Free vs Paid Split (Profitable at 80–90% Lower Price)

- **Free (MIT Open Source, \$0/mo forever):** Dual CSV/TSV/paste diff, shrinkflation & unit math, tax/FX, SKU map, **Bulk Price Holds**, **Quick Recipe Ripple**, **Fix 1 Thing card**, **Credit Claim Pack**, safe Cost-Only CSV, Dispute Email, Customer Notice, local snapshot history + JSON backup.
- **Paid Solo (`\$19/mo` or `\$180/yr` — 92% cheaper than MarketMan, 95% cheaper than MarginEdge):** Encrypted cloud sync across devices, automated email price-hold expiry & weekly hike digests, email-forward inbox, **50 PDF/photo OCR pages/mo**.
- **Paid Team (`\$49/mo` or `\$470/yr` — 84–89% cheaper):** Up to 5 seats, shared SKU map + recipes + credit-claim status log, approval history, **200 OCR pages/mo**, optional **local MCP connector** for ChatGPT/Claude/Gemini.

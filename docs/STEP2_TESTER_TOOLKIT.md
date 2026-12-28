# Step 2: Real-World Messy Spreadsheet Tester Toolkit

Use this kit with your first **5–50 testers** (restaurants, cafes, bakeries, coffee roasters, caterers, small distributors, retail shops) to validate UnitWatch with real supplier sheets **without ever seeing confidential vendor info**.

---

## 1. Free-Audit Offer Reply (Copy & Paste)

Use when someone comments or DMs on your Reddit or LinkedIn validation post:

> Thanks for replying. If you want to test it on a real supplier update, send me **one old list and one new list** (CSV or Excel copy-paste) with your **supplier name, logo, and any private account number removed** — or just run it yourself in the browser tool (nothing uploads anywhere).
>
> I'll flag every hidden unit-cost hike, pack-size shrink (like 12 → 10 or 25 kg → 20 kg), broken barcode leading zero, and price-hold violation, and send back a clean summary for free.

---

## 2. How to Anonymize a Supplier Sheet in 60 Seconds

Share these 4 quick steps so testers feel safe:

1. **Delete** supplier name, address, email, phone, and account number.
2. **Rename** the file to `old-list.csv` and `new-list.csv`.
3. **Keep** only these columns (delete customer info, bank info, notes):
   - SKU / Item Code / Barcode
   - Item Name / Description
   - Pack Size (e.g. `25 kg sack`, `10 x 1 kg`, `case of 12`, `500 ml`)
   - Cost / Price (and Currency if mixed)
   - Selling Price *(optional, for margin check)*
4. **Never paste passwords, API keys, tax IDs, or invoice bank details.**

---

## 3. What to Check in Every Real Sheet You Collect

Tick off each edge case when inspecting a tester's sheet:

- [ ] Delimiter type: comma (`,`), tab (`TSV` Excel paste), or semicolon (`;`, common in EU sheets)
- [ ] Number format: US/UK (`1,234.50`) vs European (`1.234,50`)
- [ ] Currency symbols: `$`, `£`, `€`, `₹`, `CA$`, `A$`, `AED`, `SGD`
- [ ] Mixed pack strings: `25 kg sack`, `20kg bag`, `10 x 1 kg`, `case of 12`, `12/cs`, `6x750ml`, `1 gal`, `16 oz`, `24 pk`, `dozen`
- [ ] Silent shrinkflation: same SKU, same/lower sticker price, smaller pack size
- [ ] Renamed vendor SKU: same item under a new supplier code
- [ ] Barcode damage: stripped leading zeros (`004123456789` → `4123456789`) or Excel scientific notation (`1.23E+11`)
- [ ] Case-vs-each trap: unit cost jumped `>25%` (or dropped `>50%`) because one row is a case and the other is a single unit
- [ ] Header rows above the real table (logo text, date lines, blank rows)
- [ ] Footer rows (`Total`, `Subtotal`, `Prices subject to change`)
- [ ] Duplicate SKUs inside the same file

---

## 4. 4-Question Tester Feedback Form (Google Form / Typeform / Tally)

Keep it under 60 seconds:

1. **What kind of business do you run, and roughly how many supplier price lists do you check per month?** *(Short text)*
2. **Did UnitWatch catch a real hike, shrinkflation, or broken barcode you would have missed? What was the format that failed (if any)?** *(Paragraph)*
3. **Would you use this again next time a supplier sends a new list?** *(Yes / Maybe / No)*
4. **If we later add optional cloud history, email price-hold reminders, and PDF/photo invoice reading, would \$19/month (solo) or \$49/month (team) feel fair?** *(Yes \$19 / Yes \$49 / Only free local / Too expensive)*

---

## 5. Cold DM / Follow-Up Script (No Hype)

> Hi [Name] — quick question. When your supplier sends an updated price list with mixed pack sizes (like 25 kg vs 20 kg or case of 12 → 10), how do you currently catch small 3–5% unit-cost hikes?
>
> I built a free, browser-only tool called **UnitWatch** — your spreadsheets never upload to any server. It converts pack sizes to unit cost, catches silent shrinkflation, flags broken price holds, and writes a polite supplier pushback message in seconds.
>
> Happy to send you the link if you want to try it on one old/new sheet.

---

## 6. Synthetic Sample Files Included

For testing (never auto-loaded into the app), download or click **Load Synthetic Test Sheets** inside UnitWatch's **Tester Kit** tab. Those test files are **100% fictional** and cover:
- Shrinkflation (`Case of 12 $42` → `Case of 10 $38`, `+8.6%` unit cost)
- Mixed weight packs (`25 kg sack $50` → `20 kg bag $45`, `+12.5%` per kg)
- Case-vs-each big-jump warning
- Renamed vendor SKU mapped via `SKU Map`
- Contracted price-hold breach
- Barcode scientific-notation warning (`1.23E+11`) & stripped leading zero
- Duplicate SKU and blank cost warning
- CSV formula-injection safety test (`=cmd|' /C calc'!A0`)

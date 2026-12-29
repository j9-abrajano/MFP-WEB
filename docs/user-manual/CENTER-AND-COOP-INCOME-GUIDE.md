# DA-PCC MFP Income Monitoring Guidebook
### For Center Staff (Encoders), Cooperative Officers & Field Trainers

> **Companion Farmer Handout:** Share [`FARMER-WEEKLY-INCOME-GUIDE.md`](./FARMER-WEEKLY-INCOME-GUIDE.md) directly with farmers (cellphone-friendly, step-by-step, with brief Tagalog helper notes).

---

## 1. How the 3-Tier System Works

The MFP Farmer Income system connects **Farmers → Cooperatives → DA-PCC Centers & Super Admin** so weekly farm records automatically roll up into monthly farmer totals, cooperative summaries, and center/national reports.

```text
Farmers (/farmer-income)
   │  Submit weekly milk deliveries & farm costs (Mon–Sun)
   ▼
Cooperatives (/coop-income & /coop-income/farmers)
   │  • Create & manage farmer login accounts (or coop-managed farmers)
   │  • Monitor accumulated cooperative dashboard
   │  • Fill missed weekly entries OR apply Monthly Override if a farmer forgot
   ▼
Center Staff / Encoders (/coop-income/tracker) — READ-ONLY
   │  Monitor ONLY cooperatives participating in SDOs under their Center
   ▼
Super Admin (/coop-income/tracker & /users) — FULL ACCESS
      Add/edit cooperatives, manage all users, add/edit/delete any entry
```

### Role & Permission Matrix

| Role | Portal / Routes | Can View | Can Add / Edit / Delete |
|---|---|---|---|
| **Farmer** (`farmer`) | `/farmer-income` | Own weekly logs & monthly summary only | Add & edit own **weekly** entries |
| **Cooperative** (`cooperative`) | `/coop-income`, `/coop-income/farmers` | Own cooperative's farmers & accumulated income | Manage own farmers; add/edit/delete own farmers' **weekly** & **monthly override** entries |
| **Center User** (`encoder`) | `/coop-income/tracker`, `/table-generator`, `/pivot-generate` | **Read-only** — only cooperatives participating in SDOs under their assigned Center | View & export Excel (`.xlsx`) only |
| **Super Admin** (`super_admin`) | `/coop-income/tracker`, `/users`, `/table-generator`, `/pivot-generate` | All cooperatives & all farmers nationwide | Full access: add/edit cooperatives, users, farmers, weekly & monthly entries |
| **Viewer** (`viewer`) | No access | Hidden from income portals, tracker, Table Generator, and Pivot Generate | None |

---

## 2. The 13 Required Columns & Automatic Formulas

Every report, Excel export, Table Generator preset, and Pivot Generate view uses these exact 13 columns:

| # | Column | Input or Auto-Calculated | Formula / Rule |
|---|---|---|---|
| 1 | **Month and Year** | Auto-derived from week | Derived from the Monday start date of the `Mon–Sun` week (or selected directly in Monthly Override) |
| 2 | **Name of Farmer** | Registered farmer | Linked to the farmer's profile in the cooperative |
| 3 | **Name of Cooperative/Enterprise** | Registered cooperative | Region(s) are automatically enriched from SDO participation |
| 4 | **No. of lactating cows** | Whole number (`>= 0`) | **Monthly roll-up uses the LATEST week's cow count** (not summed across weeks) |
| 5 | **Volume of Milk Delivered (L)** | Decimal (`>= 0`) | **Monthly roll-up = SUM** of weekly liters |
| 6 | **Price/L** | Currency (`₱`, `>= 0`) | **Monthly roll-up = Weighted Average** (`Monthly Gross Income ÷ Monthly Volume`) |
| 7 | **Gross Income** | **Auto-calculated** | `Volume of Milk Delivered (L) × Price/L` |
| 8 | **Cost of Feeds/Forage** | Currency (`₱`, `>= 0`) | Default `0` if blank |
| 9 | **Cost of Biologics** | Currency (`₱`, `>= 0`) | Default `0` if blank |
| 10 | **Cost of Labor** | Currency (`₱`, `>= 0`) | Default `0` if blank |
| 11 | **Other Costs** | Currency (`₱`, `>= 0`) | Default `0` if blank |
| 12 | **Total Costs** | **Auto-calculated** | `Feeds/Forage + Biologics + Labor + Other Costs` |
| 13 | **Net Income** | **Auto-calculated** | `Gross Income − Total Costs` *(negative values are allowed if costs exceed gross income)* |

> **Important Roll-Up Rules (Zero Double-Counting)**
> - **Lactating Cows:** If a farmer reports **5 cows** in Week 1 and **6 cows** in Week 2 of the same month, their monthly row shows **6 cows** (the latest count), **NOT 11**. Across a cooperative, distinct farmers' latest cow counts are summed.
> - **Weighted Average Price/L:** Ensures `Monthly Volume × Monthly Price/L = Monthly Gross Income` stays mathematically exact even if the price changes mid-month.
> - **Monthly Override Precedence:** If a cooperative saves a **Monthly Override** (`Coop Monthly`) for a farmer in a given month, that official figure **replaces** the weekly sum for that month in all Monthly/Quarterly/Yearly reports while keeping weekly history visible for audit. Clearing the override reverts cleanly to the weekly sum.

### Worked Example (2 Weeks → 1 Monthly Row)

| Entry | Lactating Cows | Volume (L) | Price/L | Gross Income | Feeds | Biologics | Labor | Other | Total Costs | Net Income |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Week 1 (Dec 7–13) | 5 | 100.00 | ₱60.00 | ₱6,000.00 | ₱2,000 | ₱300 | ₱500 | ₱200 | ₱3,000.00 | ₱3,000.00 |
| Week 2 (Dec 14–20) | 6 | 200.00 | ₱75.00 | ₱15,000.00 | ₱2,000 | ₱300 | ₱500 | ₱200 | ₱3,000.00 | ₱12,000.00 |
| **December 2026 Total** | **6** *(latest)* | **300.00** *(sum)* | **₱70.00** *(₱21,000 ÷ 300)* | **₱21,000.00** *(sum)* | **₱4,000** | **₱600** | **₱1,000** | **₱400** | **₱6,000.00** *(sum)* | **₱15,000.00** *(sum)* |

---

## 3. Guide for DA-PCC Center Staff (`encoder`)

### Step 1: Open the Tracker
1. Log in to the DA-PCC MFP Monitoring System.
2. In the left sidebar under **Analytics & tools**, click **Coop Income** (`/coop-income/tracker`).
3. Confirm the badges in the header:
   - **`Read-Only View`** — Center accounts can monitor and export but cannot edit/delete farmer entries.
   - **`Center Scope: <YOUR CENTER>`** — You **only** see cooperatives participating in SDOs/programs belonging to your center across **SBFP**, **DSWD/LDS/LGU/Others**, and **MFP Data** (NIZ/NHQ aliases are automatically grouped together).

> **Why is a cooperative missing from my list?**
> A cooperative appears under your center **only** when it is assigned as `supplier` on at least one SDO/program row belonging to your center. If it should be under your center, check the supplier assignment in the relevant SBFP / Monitoring / MFP record or ask the Super Admin.

### Step 2: Filter & Monitor
Use the filter bar to narrow down data:
- **Time granularity toggle:** `weekly` | `monthly` | `quarterly` | `yearly`
- **Year**, **Month** (in weekly/monthly modes), or **Quarter** (in quarterly mode)
- **All Regions** dropdown (automatically enriched with all participating regions)
- **All Cooperatives** dropdown (scoped to your center)
- **Search** box (farmer name, cooperative, or remarks)
- **Reset** button to return to defaults

### Step 3: Read the KPI Cards & Charts
- **Gross Income** + weighted average `Price/L`
- **Total Costs** + cost ratio (`%` of gross income)
- **Net Income** + net margin `%` and average net per farmer
- **Coops & Farmers Reporting** — shows how many of your center's active cooperatives have submitted, plus distinct farmers, total lactating cows, and total liters delivered
- **4 Charts:**
  1. Income vs. Costs Trend (`bar` / `line` toggle)
  2. Cost Breakdown (Feeds/Forage, Biologics, Labor, Other Costs)
  3. Top Cooperatives (Net Income)
  4. Gross Share by Region

### Step 4: Review the 4 Tabs
1. **Farmers' Monthly Income** — exact 13 boss columns + Region + Source badge (`Weekly (X)` or `Coop Monthly`) + navy/gold `GRAND TOTAL` row.
2. **Cooperative Summary** — rolled-up totals per cooperative (`Farmers`, `Lactating Cows`, `Volume (L)`, `Avg Price/L`, `Gross`, `Costs`, `Net`, `Avg Net / Farmer`, `Margin`, `Latest`).
3. **Weekly Entries** — individual `Mon–Sun` weekly submissions.
4. **Not Yet Submitted Coops** — active cooperatives in your center that have **no entries** for the selected period. Use this tab for follow-ups!

### Step 5: Export Excel & Run Custom Analysis
- Click **Export Excel (`.xlsx`)** to download a styled workbook with **3 sheets**:
  1. `Farmers Monthly Income` — contains **live Excel formulas** (`=E2*F2`, `=SUM(H2:K2)`, `=G2-L2`, and `GRAND TOTAL` `SUM` row).
  2. `Cooperative Summary`
  3. `Weekly Entries`
- For custom columns/filters, open **Table Generator** (`/table-generator`) → **Farmer Income**.
- For Excel-style pivot tables and charts, open **Pivot Generate** (`/pivot-generate`) → **Farmer Income** (try presets *Net Income: Coop × Month* or *Costs & Profit by Coop*).

---

## 4. Guide for Cooperative Officers (`cooperative`)

### A. Setting Up Farmers (`/coop-income/farmers`)
1. Log in using your cooperative credentials.
2. In the left sidebar, click **My Farmers** (`/coop-income/farmers`).
3. Click **Add Farmer** and enter:
   - **Full Name** (required — must be unique within your cooperative)
   - **Default No. of Lactating Cows** (pre-fills the weekly form to save time)
4. Choose the account mode:
   - **Login Enabled (default — recommended for farmers with smartphones/email):** Keep *"Create login account for this farmer"* **checked**, then enter the farmer's **Email** and a **Password (min. 6 characters)**. Give these credentials securely to the farmer.
   - **Coop-Managed (for farmers with no email/phone yet):** **Uncheck** the box and click **Save**. You can encode their weekly or monthly income on their behalf, and click **Enable Login** later when they are ready.
5. **Managing existing farmers:**
   - **Edit** — update full name or default lactating cows.
   - **Reset Password** — set a new password if a farmer forgets theirs.
   - **Deactivate / Reactivate** — safely retires a farmer without deleting their past income history.

### B. Monitoring Your Cooperative Dashboard (`/coop-income`)
1. Click **Coop Dashboard** in the sidebar.
2. Use **weekly / monthly / quarterly / yearly** filters to monitor accumulated totals across all your farmers.
3. Check the **Not Yet Submitted** tab regularly to see which active farmers still need to submit for the current week or month.

### C. Helping a Farmer Who Forgot to Submit
You have **two options** on `/coop-income`:
- **Option 1 — Log Weekly (preferred when you have weekly slips):**
  Click **Record Income** (or **Log Weekly** beside the farmer in **Not Yet Submitted**), choose **Weekly Input (Mon–Sun)**, pick the week, fill in the numbers, and click **Save Entry**.
- **Option 2 — Monthly Override (when you only have the final monthly total):**
  Click **Edit Monthly** on the farmer's row in **Monthly Farmer Income** (or **Log Monthly** in **Not Yet Submitted**), choose **Monthly Override (Coop / Admin)**, select the Month & Year, enter the official monthly totals, and click **Save Entry**.
  - The row badge changes to **`Coop Monthly`**.
  - Weekly entries stay saved for audit, but are **not double-counted**.
  - To switch back to the weekly sum later, open **Edit Monthly** and click **Clear Override**.

---

## 5. Guide for Super Admin (`super_admin`)

- **Add or Edit Cooperatives:** On `/users` or `/coop-income/tracker`, click **Add Cooperative** to register a new cooperative/enterprise, select one or more participating **Region(s)**, and optionally tick *"Also create a Cooperative Portal login account"* to issue credentials in one step.
- **Edit Cooperatives:** In **Not Yet Submitted Coops** tab on `/coop-income/tracker`, click **Edit** to update name, short name, regions, or active status.
- **Manage Farmer/Coop Users:** On `/users`, you can create/edit `cooperative` or `farmer` users (selecting their assigned cooperative is required; creating a `farmer` user automatically creates a linked `coop_farmers` profile).
- **Edit/Delete Income Entries:** On `/coop-income/tracker`, Super Admin can click **Record Income** or **Edit** / **Delete** on any farmer's weekly or monthly override entry across all cooperatives.

---

## 6. 15-Minute Field Training Script (Teaching Farmers)

Use this checklist when conducting hands-on orientation with farmers:

| Minutes | Step | Trainer Action | Check |
|---|---|---|---|
| **0–2** | **Before the session** | Confirm the cooperative officer has created each farmer's account on `/coop-income/farmers` and written down their Email + Password. Hand out [`FARMER-WEEKLY-INCOME-GUIDE.md`](./FARMER-WEEKLY-INCOME-GUIDE.md). | ☐ |
| **2–4** | **Sign in** | Have each farmer open the system link on their phone/browser, enter their Email & Password, and confirm they land on **My Weekly MFP Income** showing their name and cooperative. | ☐ |
| **4–7** | **Pick the right week** | Point out the `<` (previous week), **This Week**, and `>` (next week) buttons. Explain that every week runs **Monday to Sunday**. | ☐ |
| **7–11** | **Enter a practice week** | Walk through **Lactating Cows**, **Volume (L)**, **Price / L (₱)**, and the 4 costs (**Feeds/Forage**, **Biologics**, **Labor**, **Other Costs**). Remind them to leave a cost blank or `0` if they had no expense that week. | ☐ |
| **11–13** | **Read the live preview** | Point to the dark navy box showing **Gross Income**, **Total Costs**, and **Net Income**. Explain that green = profit, red = costs exceeded sales that week (still valid — save it accurately). | ☐ |
| **13–15** | **Submit & verify** | Tap **Submit Weekly Income**, confirm the green *"Saved..."* message, then scroll down to show the entry in **Weekly Submission History** and the automatic update in **My Monthly Summary**. | ☐ |

### Trainer Tips
- Ask farmers to pick **one fixed day each week** (e.g., every Sunday evening or Monday morning) to submit.
- Clarify that **no internet / no smartphone is okay** — tell the farmer to keep their delivery slip and give it to their Cooperative officer to log under **Coop Dashboard**.
- Remind farmers **never** to multiply monthly figures manually — just enter each week's own numbers and the system calculates the rest.

---

## 7. Quick Troubleshooting

| Issue | Likely Cause | How to Fix |
|---|---|---|
| *"Your farmer profile is not linked to a cooperative yet."* | Farmer Auth account exists without a matching `coop_farmers` row | Cooperative officer checks `/coop-income/farmers`, or Super Admin checks `/users` and links the cooperative. |
| Center user sees **0 cooperatives** | Center has no assigned `supplier` in `sbfp_data`, `mfp_program_procurement`, or `mfp_data`, or `profile.center` is blank | Verify the user's assigned Center in `/users` and verify cooperatives are linked to that center's SDO records. |
| Cooperative total looks lower than expected | A farmer has a **Coop Monthly Override** set to a partial/old number | Open **Monthly Farmer Income**, look for the **`Coop Monthly`** badge, click **Edit Monthly**, and update or **Clear Override**. |
| Farmer forgot their password | Login credentials misplaced | Cooperative officer goes to **My Farmers** (`/coop-income/farmers`) and clicks **Reset Password** (no Super Admin needed). |
| Red warning banner about missing migration | Database migration not applied | Super Admin runs `supabase/migrations/20261229140000_farmer_coop_income_hierarchy.sql` in Supabase SQL Editor. |

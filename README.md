<p align="center">
  <img src="./docs/assets/calculator-coin.gif" alt="Loan Calculator animated calculator and coin emblem" width="400">
</p>

# Loan Calculator

A static, zero-dependency loan amortization calculator and repayment ledger built with vanilla HTML, CSS, and ES6 JavaScript. Enter your loan terms (or pick a preset), model recurring or one-off extra principal payments, see how much interest and time you save in real time, and export the full payment schedule directly from the browser.

> **Live Demo:** https://loan-calcu-eight.vercel.app/

![Loan Calculator — Private Bank Light Mode](./docs/screenshots/dashboard-light-v3.png)

---

## What It Does

Borrowers often only see a single monthly payment number from a lender. This app shows the full picture before you commit:

- **How much each payment actually costs** — breaks every period into principal (equity) vs. interest (borrowing fee).
- **How extra payments change the outcome** — add a recurring extra amount per period or edit any individual row in the schedule to immediately see periods shaved off, interest saved, and your new payoff month.
- **Side-by-side comparison** — plots a dashed baseline curve against your accelerated balance and lets you switch to cumulative principal vs. interest paid over time.
- **Plain-language explanations** — click any **`i`** button beside a term or metric for a quick everyday definition and example.
- **Zero-backend sharing & records** — every scenario syncs to the URL query string and `localStorage`, and schedules export cleanly to CSV, print, or PDF.

---

## Screenshots

### Dark Mode & Yearly Stacked Breakdown
![Loan Calculator — Dark Mode Yearly Breakdown](./docs/screenshots/dashboard-dark-v3.png)

### Compare Scenarios (Side-by-Side Offers)
![Loan Calculator — Compare Scenarios](./docs/screenshots/compare-v2.png)

### Yearly Summary & Bulk Extra-Payment Editor
![Loan Calculator — Yearly Summary Schedule](./docs/screenshots/schedule-yearly-v2.png)

---

## Features

- **Excel-Compatible Amortization Engine:** Implements `PMT`, `IPMT`, and `PPMT` formulas with zero-interest handling and automatic final-payment adjustment to prevent overpayment.
- **Interactive Controls:** Synced range sliders (loan amount, APR, term), **Personal / Auto / Home** presets scaled by currency, and live debounced recalculation.
- **Multi-Currency & Lakh/Crore Formatting:** Switch between **BDT (৳)**, **USD ($)**, **EUR (€)**, **GBP (£)**, and **INR (₹)**; `BDT`/`INR` use `en-IN` grouping (`৳12,50,000.00`) and compact `K / L / Cr` chart ticks (`৳5L`, `৳1.2Cr`).
- **Upfront Fees & Effective APR:** Collapsed drawer for flat or `%` origination fees, solving true **Effective APR** via Newton-Raphson IRR (with bisection fallback).
- **Goal-Seek Reverse Calculators:** Solve the recurring extra payment needed to hit a **target payoff date** (or cut 1–3 years), or calculate **maximum borrowing power (`PV`)** from a target payment — with 1-click apply.
- **Scenario Comparison (`Compare` tab):** Pin up to 3 loan offers in `localStorage` with a side-by-side delta table (`Load` / `Rename` / `Remove`), horizontal stacked **Total cost** bar, and overlaid **Payoff trajectory** lines.
- **Recurring & Per-Period Extra Payments:** Apply a recurring extra amount, override any period (including `0` to skip without double-counting), or use the inline **Bulk extra** toolbar (`Apply range`, `Apply every N`, `Clear range`).
- **Milestones & Interactive Visualizations:**
  - 3 milestone pills (**Crossover**, **50% interest paid**, **50% balance reached**) beneath the principal/interest ratio strip.
  - **`Balance` / `Yearly` / `Cumulative`:** Shaded savings wedge (`fill: '-1'`) vs. dashed baseline, inline **Crossover** hairline marker, and clickable **Yearly** stacked bar that jumps to that year in the schedule.
  - **Payment breakdown:** Doughnut chart splitting `Principal`, `Extra principal`, `Interest`, and `Upfront fees` with dynamic `centerText` percentage.
- **Yearly Summary & Period Schedule:** Toggle between `Periods` and `Yearly summary` (auto-defaults to `Yearly summary` when rows `> 360`), drill into any year on click, and filter dynamically by loan year.
- **4 Live Palettes × Light / Dark Frosted Glass:** Switch between **Private Bank** (navy & gold), **Emerald Ledger**, **Warm Paper & Brass**, and **Cobalt Precision** — featuring an elevated hero metric card, subtle dot-grid backdrop, tinted sidebar rail, and live logo/favicon/chart recoloring persisted in `localStorage`.
- **Accessible UX & 2s Intro:** 12 **`i`** glossary popovers, `aria-invalid` / `aria-describedby` validation, focusable `role="alert"` error summary, `Enter` / `Esc` shortcuts, `prefers-reduced-motion` / `prefers-reduced-transparency`, and a 2s interactive calculator-and-coin intro shown on every load (with **Skip** / `Esc` and **Replay intro** in `About`).
- **Export, Print & Share:** Copy a shareable scenario URL, export full schedules and summaries (including Effective APR, fees, and total cost) to **CSV**, or print/save **PDF** as a 1-page **Summary & graphs** report or **Full report** (with crisp light-paper chart snapshots, report header, and repeating table headers).

---

## Tech Stack

- **HTML5** — Semantic layout, native `<dialog>`, and accessible form/popover controls
- **CSS3** — Custom properties, 8 frosted-glass theme combinations, Grid/Flexbox, `tabular-nums lining-nums`, and print media queries
- **Vanilla JavaScript (ES6 Modules)** — Calculation, schedule, chart, persistence, URL sync, and UI controllers
- **Chart.js (v4.5.0)** — Canvas visualizations via CDN
- **Google Fonts** — `Newsreader` (headings & hero figure) and `Source Sans 3` (UI, tables & tabular numerals)

---

## Project Structure

```text
Loan-Calcu/
├── loan-calculator/
│   ├── index.html          # Layout, loader, glossary, Goal-Seek, Calculator/Schedule/Compare/About
│   ├── css/
│   │   └── style.css       # Frosted glass themes (4 palettes × light/dark) & print rules
│   └── js/
│       ├── app.js          # State, presets, sliders, Compare, Goal-Seek, bulk editor, URL sync, loader
│       ├── calculator.js   # Amortization engine, milestones, Effective APR, Goal-Seek, en-IN formats
│       ├── charts.js       # Balance (+wedge/crossover), Yearly, Cumulative, Breakdown, Compare charts
│       └── schedule.js     # Periods & Yearly summary views, year filter, CSV/PDF export
├── docs/
│   ├── assets/
│   │   └── calculator-coin.gif # Animated calculator + coin banner
│   └── screenshots/            # README preview screenshots
├── Loan calculator.xls     # Original Excel model
└── README.md
```

---

## How the Numbers Are Calculated

Each step builds on the one before it — no math degree needed:

| Step | Formula | What it means | Quick example |
| :--- | :--- | :--- | :--- |
| **1. Rate per period (`r`)** | `(Annual rate ÷ 100) ÷ Payments per year` | Turns the yearly rate into the rate for one bill | `12%` yearly, monthly → `1%` per month |
| **2. Total payments (`n`)** | `Loan years × Payments per year` | Total bills if you never pay extra | `5 years × 12` → `60` payments |
| **3. Fixed payment (`PMT`)** | `Loan × [r(1 + r)^n] ÷ [(1 + r)^n − 1]` *(if `r = 0`, just `Loan ÷ n`)* | Steady bill that brings the loan to zero on time | `৳5,00,000` at `11.5%`, 5 yr → `৳10,996.30/mo` |
| **4. Interest this period** | `Starting balance × r` | Fee charged on what you still owe (shrinks over time) | `৳5,00,000 × 1%` → `৳5,000` |
| **5. Principal this period** | `(Fixed payment + Extra) − Interest` | Amount that actually cuts your debt (extras go 100% here) | `৳10,996 − ৳4,792` → `৳6,204` |
| **6. Ending balance** | `Starting balance − Principal` | What you owe after this bill (capped so you never overpay) | Carries into the next period until `৳0` |
| **7. Effective APR (with fees)** | Find `r` where `(Loan − Fee) = sum of Payment ÷ (1 + r)^t` | Real yearly rate once upfront fees are counted | Solved automatically via IRR (`r × Payments/yr`) |
| **8. Borrowing power (`PV`)** | `Payment × [1 − (1 + r)^(-n)] ÷ r` *(if `r = 0`, `Payment × n`)* | Largest loan your comfortable payment can afford | `৳20,000/mo` at `11.5%`, 5 yr → `~৳9,09,396` |

---

## Running Locally

Because the app uses native ES6 JavaScript modules (`<script type="module">`), serve `loan-calculator/` over a local HTTP server instead of opening `index.html` directly via `file://`.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Washibro/Loan-Calcu.git
   cd Loan-Calcu
   ```

2. **Start a local server** (any option):
   - **Python:**
     ```bash
     python3 -m http.server 8000 --directory loan-calculator
     ```
   - **Node.js:**
     ```bash
     npx serve loan-calculator
     ```
   - **VS Code:** Right-click `loan-calculator/index.html` and select **Open with Live Server**.

3. Open `http://localhost:8000` (or the port shown in your terminal).

---

## Deployment

This is a static site with no build step.

### Vercel
1. Import `Washibro/Loan-Calcu` on [vercel.com](https://vercel.com).
2. Set **Root Directory** to `loan-calculator`.
3. Keep **Framework Preset** as `Other` with no build command, then click **Deploy**.

### GitHub Pages
Set the publishing source to serve the `loan-calculator/` folder (or copy its contents to the published branch/root).

---

## Credits

- **Idea:** [@sheikhmahirfaisal](https://github.com/sheikhmahirfaisal)
- **Developed & polished by:** [@Washibro](https://github.com/Washibro)

---

## Disclaimer

This tool is for informational planning only. Verify final repayment terms with your lender or financial advisor.

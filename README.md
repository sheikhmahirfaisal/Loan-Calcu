# Loan Calculator — Smart Loan & Repayment Planner

A responsive, web-based loan amortization calculator and repayment planner converted from an Excel financial model into a clean, zero-dependency frontend application. Calculate periodic payments, model extra principal payments, visualize loan payoff progress, and export complete schedules directly from the browser.

> **Live Demo:** _Add your Vercel or GitHub Pages URL here once deployed_

---

## Features

- **Excel-Compatible Amortization Engine:** Implements standard `PMT`, `IPMT`, and `PPMT` formulas (including zero-interest handling and automatic final-payment adjustment to prevent overpayment).
- **Flexible Loan Configuration:** Customize loan amount, annual interest rate, loan term (1–50 years), start date, lender name, and payment frequency (Monthly, Semi-Monthly, Bi-Weekly, Weekly, or Custom 60/year).
- **Multi-Currency Formatting:** Switch seamlessly between **BDT (৳)**, **USD ($)**, **EUR (€)**, **GBP (£)**, and **INR (₹)**.
- **Extra Payment Modeling:** Add one-time or recurring extra principal payments per period—either from the sidebar or inline inside the amortization table—to immediately recalculate interest savings and early payoff dates.
- **Interactive Data Visualizations:**
  - **Payment Breakdown:** Doughnut chart comparing total principal vs. total interest paid.
  - **Loan Balance Over Time:** Area line chart tracking remaining balance across payment periods.
- **Filterable Amortization Schedule:** View all periods, filter by specific years, or isolate periods containing extra payments.
- **Export & Print Ready:** Download the full schedule and loan summary as a **CSV**, print using a dedicated print stylesheet, or save directly as a **PDF**.
- **Responsive & Accessible:** Adapts cleanly to desktop, tablet, and mobile screens with keyboard shortcuts (`Enter` to calculate, `Esc` to dismiss dialogs) and reduced-motion support.

---

## Tech Stack

- **HTML5** — Semantic layout and accessible form controls
- **CSS3** — Custom properties, responsive Grid/Flexbox layouts, and print media queries
- **Vanilla JavaScript (ES6 Modules)** — Modular calculation, table management, and chart controllers
- **Chart.js (v4.5.0)** — Interactive canvas charts via CDN
- **Google Fonts** — `Inter` (UI) and `JetBrains Mono` (tabular numeric display)

---

## Project Structure

```text
Loan-Calcu/
├── index.html          # Main application layout and sections
├── css/
│   └── style.css       # Financial dashboard styling and print rules
├── js/
│   ├── app.js          # Application state, form handling, and navigation
│   ├── calculator.js   # Core amortization formulas (PMT, IPMT, PPMT)
│   ├── charts.js       # Chart.js breakdown and balance visualizations
│   └── schedule.js     # Schedule rendering, filtering, and CSV/PDF export
└── README.md
```

---

## Calculation Formulas

Let $P$ be the loan principal, $R$ be the annual interest rate (in percent), $Y$ be the loan period in years, and $m$ be the number of payments per year.

- **Periodic Interest Rate:**
  $$r = \frac{R}{100 \cdot m}$$

- **Total Scheduled Payments:**
  $$n = Y \cdot m$$

- **Scheduled Payment ($PMT$):**
  $$PMT = P \cdot \frac{r(1 + r)^n}{(1 + r)^n - 1}$$
  *(When $r = 0$, the scheduled payment simplifies to $PMT = \frac{P}{n}$.)*

- **Interest for Period $k$:**
  $$I_k = B_{k-1} \cdot r$$

- **Principal for Period $k$:**
  $$\text{Principal}_k = (PMT + \text{Extra}_k) - I_k$$

- **Ending Balance for Period $k$:**
  $$B_k = B_{k-1} - \text{Principal}_k$$

---

## Running Locally

Because the app uses native ES6 JavaScript modules (`<script type="module">`), open it through a local web server rather than double-clicking `index.html` directly (which triggers browser CORS restrictions).

1. **Clone the repository:**
   ```bash
   git clone https://github.com/sheikhmahirfaisal/Loan-Calcu.git
   cd Loan-Calcu
   ```

2. **Start a local server** (choose any option below):
   - **VS Code:** Install the **Live Server** extension, right-click `index.html`, and select **Open with Live Server**.
   - **Python:**
     ```bash
     python -m http.server 8000
     ```
   - **Node.js:**
     ```bash
     npx serve .
     ```

3. Open `http://localhost:8000` (or the port shown in your terminal) in your browser.

---

## Deployment

This project is a static site and requires no build step.

### Deploy on Vercel (Recommended)
1. Sign in at [vercel.com](https://vercel.com) with your GitHub account.
2. Click **Add New... → Project** and import `sheikhmahirfaisal/Loan-Calcu`.
3. Keep **Framework Preset** set to `Other` and leave the build settings blank.
4. Click **Deploy** to publish your live HTTPS URL.

### Deploy on GitHub Pages
1. Open your repository **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select the `main` branch and `/ (root)` folder, then click **Save**.

---

## Disclaimer

This tool is intended for educational and informational financial planning purposes only. Always verify final repayment terms with your lender or financial advisor.
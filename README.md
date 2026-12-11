<div align="center">

![Student Academic Performance BI Dashboard Banner](./assets/readme/hero-banner.svg)

# Student Academic Performance Analysis — Interactive BI Dashboard

**A schema-driven corporate Business Intelligence and predictive analytics platform for inspecting, cleaning, analyzing, and forecasting student academic performance datasets—featuring 5 executive BI pages, 4 client-side ML & statistical modules, zero-cost static GitHub Pages deployment, and Microsoft Power BI Desktop integration.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-2563EB?style=for-the-badge&logo=githubpages&logoColor=white)](https://rifat-009.github.io/academic-performance-bi-dashboard/)
[![React](https://img.shields.io/badge/React_19-142B4A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-142B4A?style=for-the-badge&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-0F766E?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Power BI Companion](https://img.shields.io/badge/Power_BI-DAX_%26_M_Export-F59E0B?style=for-the-badge&logo=powerbi&logoColor=white)](#power-bi-desktop-pbix-companion-exports)

[Live Application](https://rifat-009.github.io/academic-performance-bi-dashboard/) · [Architecture](#architecture--data-pipeline) · [Core BI Pages](#five-interactive-dashboard-pages) · [Advanced Analytics](#advanced-analytics-suite) · [Power BI Exports](#power-bi-desktop-pbix-companion-exports) · [Local Setup](#local-development--deployment)

</div>

---

## Overview

I designed and engineered this application as a full-featured **Data Analyst & Business Intelligence portfolio project** modeled on executive university reporting suites. Rather than hardcoding static charts around a single toy spreadsheet, the analytics engine dynamically profiles **any real CSV or Excel student performance dataset** uploaded by the user (or fetched directly from a public GitHub Raw / Google Sheets CSV URL), automatically maps valid numeric and categorical fields, enforces strict non-fabrication guarantees, and generates dataset-specific **Power BI Desktop** modeling artifacts.

### Core Analytical Principles

- **Strict Schema Grounding (Zero Fabrication):** Never invents missing columns, never generates synthetic student rows, and automatically excludes visuals for variables absent from the uploaded file (e.g., attendance or study hours).
- **Accurate Grain Detection:** Uses `DISTINCTCOUNT` only when a verified unique student identifier exists; otherwise switches transparently to `COUNTROWS` (`Total Records`) and detects multi-record-per-student tables.
- **Association vs. Causation Discipline:** Computes exact Pearson correlation coefficients ($r$), shared variance ($R^2$), and ordinary least squares (OLS) regression trendlines while framing all numeric relationships strictly as observed statistical associations.
- **Privacy-First Drill-Through:** Automatically identifies personally identifiable columns (names, emails, phone numbers, addresses) and masks them in drill-through and record-explorer tables by default.

---

## Interface & Layout Preview

<div align="center">

![Dashboard Interface Architecture Preview](./assets/readme/dashboard-preview.svg)

*Corporate 16:9 Power BI-inspired layout featuring Dark Navy (`#142B4A`) navigation, synchronized multi-select slicers, tabular monospace KPIs, cross-filtering charts, and one-click 2× PNG portfolio screenshot export.*

</div>

---

## Architecture & Data Pipeline

<div align="center">

![End-to-End Client-Side BI Pipeline Architecture](./assets/readme/architecture-flow.svg)

</div>

Everything runs **100% client-side in the browser** with zero backend infrastructure or paid API keys:

| Layer | Implementation | Purpose |
| :--- | :--- | :--- |
| **Ingestion** | `xlsx` (SheetJS) + CORS Fetch Normalizer | Parses local `.csv`, `.tsv`, `.xlsx`, `.xls` workbooks (including multi-sheet switching) and converts GitHub `blob/` or Google Sheets share links into direct CSV streams. |
| **Preparation** | Non-Destructive Cleaning Pipeline | Keeps raw source rows immutable while tracking trimmed cells, standardized casing, exact duplicate removal, missing numeric handling, and scale-aware grading cutoffs. |
| **Persistence** | Browser `IndexedDB` + `localStorage` | Preserves uploaded workbooks and Power Query settings across reloads locally, plus stores custom named view bookmarks. |
| **Statistical Core** | Custom TypeScript Math Engine (`stats.ts`) | Computes mean, median, sample standard deviation, quartiles (Q1/Q3), Tukey 1.5×IQR outlier fences, adaptive histograms, Pearson $r$ matrices, and OLS linear trendlines. |
| **ML & Hypothesis Engine** | Client-Side Predictive Core (`advancedStats.ts`) | Trains Ridge-regularized multiple linear regression models with one-hot encoding and 80/20 holdout validation (`Test R²`, `RMSE`, `MAE`), runs exact Welch’s two-sample *t*-tests (via regularized incomplete beta inversion & Cohen’s *d*), builds 1D/2D pivot cubes, and scores Z-score/IQR/grade-drop risk anomalies. |
| **Visualization** | Recharts + Bespoke SVG Charts | Renders cross-filtered histograms, donuts, grouped/stacked bars, custom interactive Box-and-Whisker plots, diverging correlation heatmaps, validation scatters, and pivot matrices. |
| **Exports** | `modern-screenshot` + SheetJS + Blob API | Exports high-DPI 2× PNG page screenshots, cleaned/filtered/pivot/advising `.xlsx` & `.csv` files, `_Measures.dax`, `PowerQuery_Transformations.pq`, and Power BI Theme `.json`. |

---

## Five Interactive Dashboard Pages

### 0. Dataset Inspection & Power Query Preparation
- Audits original vs. cleaned row counts, column types (`Numeric`, `Categorical`, `Identifier`, `Date`), missingness percentages, and exact duplicates.
- Allows overriding Primary Academic Grade, Unique Student ID, column data types, active columns, and Performance Category rules (`Scale Auto` for 4.0 / 5.0 / 20-point / 100-point scales, `Quartiles Q1/Q3`, `Custom Cutoffs`, or `Disabled`).
- Provides instant side-by-side **Cleaned Output vs. Original Source** table preview and direct cleaned `.xlsx` export.

### 1. Academic Performance — Executive Overview
- **6 Dynamic KPI Cards:** Total Students (or Total Records), Average Grade (with Median & SD), Highest Grade (with Q3), Lowest Grade (with Q1), Higher Performance Count/Share, and Lower Performance Support Watch.
- **Interactive Visuals:** Threshold-colored Grade Distribution Histogram, cross-filtering Performance Category Donut, sortable Average Grade by Student Group horizontal bar chart (with overall average reference line), and Mean vs. Median secondary benchmark chart.
- **Toolbar Controls:** Multi-select searchable dropdown slicers, Chart Data Labels toggle (`On/Off`), Saved Bookmarks manager, and **Reset Filters**.

### 2. Student Academic Performance
- **Interactive SVG Box-and-Whisker Plot:** Displays Min, Q1, Median, Mean diamond, Q3, Max, Tukey whiskers, and statistical outliers per group with report-page hover tooltips and click-to-cross-filter.
- **100% Stacked Tier Breakdown:** Compares High / Moderate / Low proportions across subjects, schools, or selected cohorts.
- **Academic Performance Summary Matrix:** Compact tabular grid with variance vs. overall mean, conditional color + text status indicators, and one-click **Drill Through** into any cohort.

### 3. Factors Associated with Student Performance
- **Pearson Correlation Matrix Heatmap:** Interactive diverging color matrix (`#DC2626` negative ↔ `#FFFFFF` neutral ↔ `#1E40AF` positive) across all real numeric variables; clicking any cell focuses that variable pair below.
- **Scatter Plots with OLS Trendlines:** Automatically prioritizes real predictors (such as study time, attendance, or previous grades when present) and displays exact $r$ and $R^2$ values.
- **Categorical Background Comparison:** Evaluates group-level average grade differences across real demographic/background attributes.

### 4. Student Profile & Performance Comparison
- Automatically renders demographic composition donuts and average grade comparisons for detected attributes (such as Gender, School/Institution, and an auto-derived `Age Group` cohort when a numeric Age column is present).
- Includes a **Drill-Through Directory** opening a dedicated detail page with local cohort KPIs, score distribution, and a PII-masked advising table sorted by lowest grade first.

### 5. Academic Insights & Performance Monitoring
- **Dynamic Data-Calculated Insight Cards:** Automatically identifies overall standing, highest-performing cohort, group requiring attention, and strongest observed numeric association (requiring $n \ge 3$ per group to avoid single-row noise).
- **Interactive What-If Threshold Simulator:** Live policy sliders to test how adjusting High Performance and Academic Support cutoffs impacts cohort volumes in real time, with one-click **Apply Cutoffs to Dashboard**.
- **Operational Watchlist & Data-Supported Actions:** Concise, metric-bound institutional actions derived strictly from active filtered measures.

---

## Advanced Analytics Suite

Beyond the five executive BI pages, the sidebar provides four self-service predictive and statistical modules running **100% locally in the browser** with zero paid API keys—fully synchronized with the global slicer bar:

### 6. Machine Learning Grade Prediction Simulator
- **Client-Side Regression Training:** Fits a Ridge-regularized ordinary least squares (OLS) multiple linear regression model with standardized numeric predictors and one-hot categorical encoding directly on your filtered dataset.
- **Smart Role Prioritization:** Automatically prioritizes **Study Hours / Time**, **Absences / Attendance**, and **Parental Education** whenever detected in the uploaded schema, transparently disclosing any absent fields while letting you toggle any eligible numeric or categorical predictors.
- **Validation & Scenario Forecasting:** Reports 80/20 holdout **Test $R^2$**, **Training $R^2$**, **RMSE**, and **MAE**; provides interactive student profile sliders and dropdowns with live **95% prediction intervals**, per-feature contribution bars, standardized feature influence rankings, and an **Actual vs. Predicted** diagnostic scatter plot.

### 7. Statistical Hypothesis Tester (A/B Cohort Comparison)
- **Exact Welch’s Two-Sample *t*-Test:** Compares any two cohorts across any categorical dimension without assuming equal variances—calculating exact two-tailed *p*-values via the regularized incomplete beta function, Welch-Satterthwaite degrees of freedom ($df$), exact 95% confidence intervals, and **Cohen’s $d$** practical effect sizes (`Negligible`, `Small`, `Medium`, `Large`).
- **Normalized Overlay Distribution:** Plots percentage-normalized histograms side-by-side so cohorts with unequal sample sizes compare fairly alongside a summary statistics table.

### 8. Ad-Hoc Pivot Table & Custom Chart Builder
- **Self-Service Cross-Tabulation:** Combine any categorical Row dimension, optional Column legend split, numeric measure, and 6 aggregations (`Mean`, `Median`, `Count`, `Min`, `Max`, `Std Dev`).
- **4 Switchable Views & Direct Export:** Toggle seamlessly between a heatmap-shaded **Pivot Matrix** (with row, column, and grand totals) and interactive **Bar**, **Line**, or **Area** charts, or export the aggregated matrix directly to `.xlsx` or `.csv`.

### 9. Outlier & Early-Warning Risk Triage
- **Multi-Signal Anomaly Detection:** Flags **Tukey 1.5×IQR** lower/upper outliers, tunable **Z-score** anomalies ($1.5\sigma$–$3.0\sigma$), and **Steep Grade Drops** whenever a prior-term grade column exists.
- **Advising Queue & Safe Export:** Displays a color-coded Z-score scatter map (`High Risk`, `Watch`, `High Outlier`) and a ranked, PII-masked advising queue exportable directly to `.xlsx` or `.csv`.

---

## Power BI Desktop (`.pbix`) Companion Exports

Inside the **Power BI Spec (.pbix)** tab, every artifact is generated dynamically using your uploaded file's exact table and column names:

1. **`_Measures.dax`:** Complete dedicated measure table using `VAR`/`RETURN`, `DIVIDE`, `ALLSELECTED`, `SELECTEDVALUE`, `ISFILTERED`, and conditional formatting HEX color measures (`Performance Status Color`).
2. **`PowerQuery_Transformations.pq`:** Copy-ready Power Query M script mirroring your source type (`.csv` or `.xlsx`), column types, whitespace/casing normalization, deduplication, null validation, and conditional `Performance Category` column.
3. **`StudentPerformance_PowerBI_Theme.json`:** Downloadable corporate theme JSON ready for **View → Themes → Browse for themes** in Power BI Desktop using the exact 10-color corporate palette.
4. **5-Page Build Blueprint:** Visual-by-visual field mappings, Edit Interactions configuration, Reset Filters bookmark steps, Report-Page Tooltip setup, and Drill-Through configuration.

---

## Corporate Design System

| Token | Hex | Role |
| :--- | :--- | :--- |
| Dark Navy | `#142B4A` | Sidebar navigation, primary headings, benchmark lines |
| Primary Blue | `#2563EB` | Active controls, primary bars, moderate tier |
| Light Blue | `#DBEAFE` | Box plot IQR fill, subtle selection tint |
| Teal | `#0F766E` | High performance, positive variance |
| Canvas | `#F5F7FB` | Neutral dashboard background |
| Surface | `#FFFFFF` | Flat single-elevation visual containers |
| Main Text | `#1F2937` | Primary body and table typography |
| Secondary Text | `#64748B` | Captions, axis labels, metadata |
| Warning | `#F59E0B` | Moderate/watch attention indicators |
| Low Performance | `#DC2626` | Academic support threshold & negative variance |

**Typography:** `Plus Jakarta Sans` (display & headings), `DM Sans` (body & controls), and `JetBrains Mono` with `tabular-nums` (all KPIs, percentages, and data grid metrics).

---

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # Automated GitHub Pages CI/CD pipeline
├── assets/readme/                 # Crisp SVG banner, layout preview & architecture visuals
├── public/.nojekyll               # Disables Jekyll processing for Vite asset bundles
├── src/
│   ├── components/
│   │   ├── BoxPlotChart.tsx       # Custom responsive SVG Box-and-Whisker chart
│   │   ├── CorrelationHeatmap.tsx # Interactive Pearson r diverging heatmap
│   │   ├── CustomTooltip.tsx      # Power BI report-page hover tooltips
│   │   ├── DataExplorerPage.tsx   # Searchable, sortable record grid + CSV/Excel export
│   │   ├── DataInspectorPage.tsx  # Schema profiler & Power Query prep panel
│   │   ├── DatasetUploadView.tsx  # Local file dropzone + public GitHub/Sheets URL loader
│   │   ├── DrillThroughModal.tsx  # Cohort drill-through detail & PII-safe preview
│   │   ├── ErrorBoundary.tsx      # Production recovery boundary
│   │   ├── KpiCard.tsx            # Tabular metric callout cards
│   │   ├── Page1Overview.tsx      # Page 1: Executive Overview
│   │   ├── Page2Performance.tsx   # Page 2: Academic Performance Analysis
│   │   ├── Page3Factors.tsx       # Page 3: Factors Associated with Performance
│   │   ├── Page4Groups.tsx        # Page 4: Student Profile & Group Comparison
│   │   ├── Page5Insights.tsx      # Page 5: Key Insights & What-If Simulator
│   │   ├── PageMlSimulator.tsx    # Advanced: Client-Side Ridge OLS ML Grade Simulator
│   │   ├── PageAbTester.tsx       # Advanced: Welch's Two-Sample t-Test & Effect Size
│   │   ├── PagePivotBuilder.tsx   # Advanced: Ad-Hoc Pivot Matrix & Custom Chart Builder
│   │   ├── PageRiskTriage.tsx     # Advanced: Tukey IQR, Z-Score & Grade-Drop Triage
│   │   ├── PowerBiSpecPage.tsx    # DAX, Power Query M, Theme JSON & .pbix guide
│   │   └── SlicerBar.tsx          # Dynamic slicers, Data Labels toggle & Bookmarks
│   ├── types/analytics.ts         # Core TypeScript domain models
│   ├── utils/
│   │   ├── advancedStats.ts       # Ridge OLS ML engine, Welch t-test, pivot & risk math
│   │   ├── datasetEngine.ts       # CSV/Excel/URL ingestion, profiling & cleaning
│   │   ├── exporters.ts           # Excel/CSV export & 2x PNG screenshot capture
│   │   ├── powerBiGenerator.ts    # Dynamic DAX, Power Query M & Theme JSON generator
│   │   ├── stats.ts               # Statistical aggregations, quartiles & OLS regression
│   │   └── storage.ts             # IndexedDB session & localStorage bookmark storage
│   ├── App.tsx                    # Workspace shell & synchronized filter state
│   ├── index.css                  # Tailwind CSS v4 theme tokens & print rules
│   └── main.tsx                   # Application entrypoint
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Local Development & Deployment

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/Rifat-009/academic-performance-bi-dashboard.git
cd academic-performance-bi-dashboard

# 2. Install dependencies
npm install

# 3. Start the local dev server (http://localhost:3000)
npm run dev
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite development server on port `3000` |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run build` | Builds optimized production bundle into `dist/` |
| `npm run build:docs` | Builds static bundle into `docs/` for manual branch deployment |
| `npm run preview` | Serves the production build locally for verification |

### Free Deployment to GitHub Pages

1. Push commits to `main` (or `master`).
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` automatically installs dependencies, runs `npm run lint`, builds `dist/`, and publishes to GitHub Pages.

---

## Author

**Arafatullah Rifat**  
Data Analytics & Business Intelligence Portfolio  
- GitHub: [@Rifat-009](https://github.com/Rifat-009)  
- Live Project: [https://rifat-009.github.io/academic-performance-bi-dashboard/](https://rifat-009.github.io/academic-performance-bi-dashboard/)

---

## License

This project is open-source and available under the [MIT License](https://opensource.org/licenses/MIT).

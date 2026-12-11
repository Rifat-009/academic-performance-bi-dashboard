# Student Academic Performance Analysis — Interactive BI Dashboard

An interactive, five-page corporate Business Intelligence dashboard built with React, TypeScript, Tailwind CSS, Recharts, and SheetJS. Runs 100% client-side with zero paid APIs, zero server dependencies, and automatic GitHub Pages deployment.

## Key Capabilities

- **Zero-Fabrication Ingestion**: Upload local `.csv`, `.xlsx`, or `.xls` files—or fetch live public CSV datasets directly from GitHub Raw URLs or published Google Sheets CSV links (free, no API keys required).
- **Non-Destructive Power Query Prep**: Automatic schema profiling, duplicate detection, missing-value diagnostics, whitespace/casing normalization, Excel sheet switching, and scale-aware performance thresholds.
- **Five Cross-Filtered Dashboard Pages**:
  1. **Executive Overview** — 6 dynamic KPI cards, grade histogram, cross-filtering tier donut, and group benchmarks.
  2. **Performance Analysis** — Interactive Box-and-Whisker plot, 100% stacked tier splits, school/subject comparisons, and drill-through summary matrix.
  3. **Performance Factors** — Pearson `r` correlation matrix heatmap and interactive scatter plots with linear regression trendlines (`r` & `R²`).
  4. **Student Group Analysis** — Demographic distributions, derived age cohorts, and PII-safe drill-through views.
  5. **Key Insights & Support** — Data-calculated highlights, interactive What-If threshold simulator, and operational watchlist.
- **Free Browser APIs & Exports**:
  - Automatic session persistence via **IndexedDB** (reopening preserves your uploaded dataset & cleaning config).
  - **Custom Bookmarks Manager** saved in `localStorage` + shareable filter state.
  - **One-click PNG Portfolio Screenshot** export per page.
  - **Cleaned / Filtered Data Export** to `.xlsx` or `.csv`.
  - **Power BI Desktop (`.pbix`) Companion Export**: Auto-generated `_Measures.dax`, `PowerQuery_Transformations.pq`, and downloadable `StudentPerformance_PowerBI_Theme.json`.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Free Deployment to GitHub Pages

This repository includes `.github/workflows/deploy.yml` configured with relative Vite asset paths (`base: './'`).

1. Push this repository to GitHub on the `main` branch.
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Every push to `main` automatically type-checks, builds, and publishes your live dashboard at `https://<your-username>.github.io/<your-repo>/` for free.

# Paralaxe

<p align="center">
  <img src="web/src/app/icon.svg" alt="Logo do Paralaxe" width="96">
</p>

**Dois planos. Zero ilusão.**

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![DuckDB](https://img.shields.io/badge/DuckDB-1.0+-FFF000?logo=duckdb&logoColor=black)
![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![pytest](https://img.shields.io/badge/pytest-Quality%20Gate-0A9EDC?logo=pytest&logoColor=white)

PARALAXE is an analytical platform for Brazilian Real Estate Investment Funds (**FIIs**) that separates **nominal return** from **real, inflation-adjusted performance** against **IPCA**, **IPCA + 6% (NTN-B)**, and **CDI/Selic**. Built on a local-first Medallion Lakehouse in DuckDB with automated `pytest` data-quality gates and a zero-backend Next.js analytical frontend.

---

## Key Features

- **Optimized 95 KB Weekly Payload + On-Demand Tickers:** Initial load fetches `gold_timeseries_weekly.json` (~95 KB) instead of multi-megabyte daily series, while individual FII histories (`/data/tickers/{TICKER}.json`) are fetched on demand with in-memory caching and Zod runtime validation.
- **IPCA + 6% a.a. (NTN-B) Benchmark:** Toggleable NTN-B real-return hurdle curve alongside Nominal FII, Real FII, CDI/Selic, and IPCA.
- **Simulador Poder de Compra Real:** Interactive investment simulator (*"Se você tivesse investido R$ 10.000 em [FII] há [1A/3A/5A]..."*) comparing Nominal Value, Real Purchasing Power (IPCA-deflated), and CDI/Selic side by side.
- **FII Drill-Down Drawer:** Clicking any row in the Radar table or any point in the Risk vs. Return scatter opens a slide-over drawer with Real vs. Nominal curves, Underwater Drawdown, Monthly Dividends bar chart, Dividend CV (12m), 30-day liquidity, Drawdown Recovery days, IPCA+6% spreads, and Z-Score diagnostics.
- **Comparador 1v1:** Side-by-side comparison of any two FIIs with normalized Real Return curves loaded on demand and key risk/yield metrics.
- **Pipeline Health & Observability:** Live `quality_report.json` panel displaying BCB/yfinance latencies, Silver glitch-filtered rows, DuckDB build time, and interactive browser-side SHA-256 manifest verification.
- **URL State Sync & CSV Export:** Active tab, period (`1A`/`3A`/`5A`), and segment filter sync cleanly in URL query parameters (`?aba=...&periodo=...&segmento=...`), plus one-click filtered CSV export.

---

## Medallion Architecture

```text
  BCB SGS API (Selic 432, IPCA 433, CDI 12) + yfinance (15 B3 FIIs, 5y)
                                │
                                ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ BRONZE (/data/bronze/)                                              │
  │ Raw immutable Parquet snapshots: bcb_macro.parquet, fii_cotacoes    │
  └─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ SILVER: Star Schema (/data/warehouse.duckdb)                        │
  │ • dim_ativos (15 FIIs across 4 segments)                            │
  │ • dim_calendario (daily calendar)                                   │
  │ • fato_cotacoes (glitch-filtered OHLCV + dividends)                 │
  │ • fato_macro (daily Selic, CDI, IPCA)                               │
  └─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ GOLD: Analytical Layer (DuckDB SQL: 02_gold_metrics.sql)            │
  │ • gold_timeseries & gold_timeseries_weekly (~95 KB)                 │
  │ • gold_asset_metrics (Sharpe, Drawdown, DY CV, Liquidity, Z-Score)  │
  │ • gold_segment_macro_corr (segment x Selic correlations)            │
  └─────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ SERVING (/web/public/data/ + Next.js App Router)                    │
  │ Weekly JSON + on-demand tickers/*.json + quality_report.json        │
  │ Zod-validated React UI with SHA-256 manifest verification           │
  └─────────────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```text
Paralaxe/
├── .github/workflows/
│   └── pipeline.yml            # Weekly CI pipeline + pytest + web build gate
├── data/
│   ├── bronze/                 # Raw Parquet extracts (gitignored)
│   └── warehouse.duckdb        # DuckDB Silver & Gold (gitignored)
├── pipeline/
│   ├── sql/
│   │   └── 02_gold_metrics.sql # Gold analytical SQL transformations
│   ├── config.py               # Asset universe, paths, and BCB series IDs
│   ├── extract.py              # Resilient BCB & yfinance ingestion (tenacity)
│   ├── transform.py            # Silver Star Schema & Gold DuckDB build
│   ├── export.py               # Weekly + ticker JSON export + quality_report
│   ├── run_pipeline.py         # End-to-end Bronze -> Silver -> Gold -> Export
│   └── requirements.txt        # Python dependencies
├── tests/
│   └── test_pipeline.py        # Referential integrity, bounds & JSON schema tests
└── web/
    ├── public/data/            # Static Gold JSONs, tickers/, metadata, quality_report
    ├── src/                    # Next.js App Router, Zod schemas, Recharts UI
    └── next.config.ts          # Strict HTTP security headers
```

---

## Local Setup & Execution

### 1. Data Pipeline & Quality Gate (`/pipeline` & `/tests`)

Requires **Python 3.11+**.

```bash
# Install dependencies
pip install -r pipeline/requirements.txt

# Run the full Medallion pipeline (Extract -> Transform -> Export)
python pipeline/run_pipeline.py

# Run the mandatory data-quality test suite
python -m pytest -v
```

### 2. Analytical Frontend (`/web`)

Requires **Node.js 20+**.

```bash
cd web

# Install dependencies
npm install

# Start local development server
npm run dev

# Type-check & build production bundle
npx tsc --noEmit
npm run build
```

---

## Vercel Auto-Deploy

1. Import the repository into **Vercel** and set the **Root Directory** to `web`.
2. Keep the default **Framework Preset** (`Next.js`), **Build Command** (`npm run build`), and **Output Directory** (`.next`).
3. Every weekly run of `.github/workflows/pipeline.yml` updates `web/public/data/` after passing `pytest` and `npm run build`, automatically triggering a fresh Vercel production deployment with zero runtime backend dependencies.

---

## Quality & Security Guarantees

- **Automated Data Gate:** `tests/test_pipeline.py` enforces Star Schema referential integrity, zero critical nulls, finite risk/return metrics, and SHA-256 integrity across exported JSONs.
- **Runtime Schema Safety:** All static JSON payloads in `/web/public/data/` are validated at runtime with **Zod** schemas before rendering.
- **Security Headers:** `web/next.config.ts` configures `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` with zero client-side secrets.

---

## Author

Built by **Italo Silva** · [LinkedIn](https://www.linkedin.com/in/italo-silvaa/) · [GitHub](https://github.com/ItaloSSilva)

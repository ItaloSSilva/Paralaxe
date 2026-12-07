-- ============================================================================
-- PARALAXE - Gold Layer Analytical Metrics (Pure DuckDB SQL)
-- Uses CTEs and Window Functions (OVER, LAG, AVG, MAX, STDDEV_SAMP, CORR)
-- ============================================================================

-- 1. Gold Time-Series: Daily Nominal vs. Real (IPCA-deflated) Wealth & Drawdown
CREATE OR REPLACE TABLE gold_timeseries AS
WITH monthly_ipca AS (
    -- Aggregate monthly IPCA (%) and build cumulative inflation index
    SELECT
        c.ano,
        c.mes,
        COALESCE(MAX(m.ipca_mensal), 0.0) / 100.0 AS ipca_rate
    FROM dim_calendario c
    LEFT JOIN fato_macro m ON m.data = c.data
    GROUP BY c.ano, c.mes
),
ipca_index AS (
    SELECT
        ano,
        mes,
        ipca_rate,
        EXP(
            SUM(LN(GREATEST(1.0 + ipca_rate, 1e-9)))
            OVER (ORDER BY ano, mes ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
        ) AS ipca_cum_factor
    FROM monthly_ipca
),
daily_returns AS (
    -- Compute daily total return (price appreciation + dividend) via LAG
    SELECT
        f.ticker,
        a.segmento,
        f.data,
        c.ano,
        c.mes,
        f.fechamento,
        f.dividendo,
        f.volume,
        LAG(f.fechamento) OVER (PARTITION BY f.ticker ORDER BY f.data) AS prev_fechamento,
        CASE
            WHEN LAG(f.fechamento) OVER (PARTITION BY f.ticker ORDER BY f.data) > 0
            THEN ((f.fechamento + f.dividendo) / LAG(f.fechamento) OVER (PARTITION BY f.ticker ORDER BY f.data)) - 1.0
            ELSE 0.0
        END AS daily_return
    FROM fato_cotacoes f
    INNER JOIN dim_ativos a ON a.ticker = f.ticker
    INNER JOIN dim_calendario c ON c.data = f.data
),
wealth_series AS (
    -- Compound daily returns into wealth index, deflate by relative IPCA index, and compute NTN-B (IPCA + 6% a.a.)
    SELECT
        d.ticker,
        d.segmento,
        d.data,
        d.fechamento,
        d.dividendo,
        d.volume,
        d.daily_return,
        EXP(
            SUM(LN(GREATEST(1.0 + d.daily_return, 1e-9)))
            OVER (PARTITION BY d.ticker ORDER BY d.data ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
        ) AS wealth_index,
        i.ipca_cum_factor / FIRST_VALUE(i.ipca_cum_factor) OVER (
            PARTITION BY d.ticker ORDER BY d.data
        ) AS ipca_rel_index,
        POWER(
            1.06,
            CAST(
                d.data - FIRST_VALUE(d.data) OVER (PARTITION BY d.ticker ORDER BY d.data)
                AS DOUBLE
            ) / 365.25
        ) AS ntnb_real_factor
    FROM daily_returns d
    INNER JOIN ipca_index i ON i.ano = d.ano AND i.mes = d.mes
),
drawdown_series AS (
    -- Compute running peak and peak-to-trough drawdown (<= 0.0)
    SELECT
        ticker,
        segmento,
        data,
        fechamento,
        dividendo,
        volume,
        daily_return,
        wealth_index,
        wealth_index - 1.0 AS nominal_cum_return,
        (wealth_index / GREATEST(ipca_rel_index, 1e-9)) AS real_wealth_index,
        (wealth_index / GREATEST(ipca_rel_index, 1e-9)) - 1.0 AS real_cum_return,
        ipca_rel_index - 1.0 AS ipca_cum_return,
        (ipca_rel_index * ntnb_real_factor) - 1.0 AS ipca_plus_6_cum_return,
        MAX(wealth_index) OVER (
            PARTITION BY ticker ORDER BY data ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS rolling_peak
    FROM wealth_series
)
SELECT
    ticker,
    segmento,
    data,
    fechamento,
    dividendo,
    volume,
    daily_return,
    wealth_index,
    nominal_cum_return,
    real_wealth_index,
    real_cum_return,
    ipca_cum_return,
    ipca_plus_6_cum_return,
    (wealth_index / GREATEST(rolling_peak, 1e-9)) - 1.0 AS drawdown
FROM drawdown_series
ORDER BY ticker, data;


-- 2. Gold Asset Metrics: 1A/3A/5A Nominal vs Real Returns, Max Drawdown, Volatility, Sharpe, DY Z-Score
CREATE OR REPLACE TABLE gold_asset_metrics AS
WITH asset_bounds AS (
    SELECT
        ticker,
        MAX(data) AS latest_date,
        MIN(data) AS earliest_date,
        COUNT(*) AS trading_days
    FROM gold_timeseries
    GROUP BY ticker
),
latest_snapshot AS (
    SELECT DISTINCT ON (g.ticker)
        g.ticker,
        g.fechamento AS latest_price,
        g.wealth_index AS latest_wealth,
        g.real_wealth_index AS latest_real_wealth
    FROM gold_timeseries g
    ORDER BY g.ticker, g.data DESC
),
anchor_1y AS (
    SELECT DISTINCT ON (g.ticker)
        g.ticker,
        g.wealth_index AS w_1y,
        g.real_wealth_index AS rw_1y
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    WHERE g.data >= b.latest_date - INTERVAL '1 year'
    ORDER BY g.ticker, g.data ASC
),
anchor_3y AS (
    SELECT DISTINCT ON (g.ticker)
        g.ticker,
        g.wealth_index AS w_3y,
        g.real_wealth_index AS rw_3y
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    WHERE g.data >= b.latest_date - INTERVAL '3 years'
    ORDER BY g.ticker, g.data ASC
),
anchor_5y AS (
    SELECT DISTINCT ON (g.ticker)
        g.ticker,
        g.wealth_index AS w_5y,
        g.real_wealth_index AS rw_5y
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    WHERE g.data >= b.latest_date - INTERVAL '5 years'
    ORDER BY g.ticker, g.data ASC
),
risk_metrics AS (
    -- Annualized volatility, max drawdown (<= 0), and trailing 12m dividends
    SELECT
        g.ticker,
        COALESCE(STDDEV_SAMP(g.daily_return), 0.0) * SQRT(252.0) AS annualized_volatility,
        COALESCE(MIN(g.drawdown), 0.0) AS max_drawdown,
        SUM(
            CASE
                WHEN g.data > b.latest_date - INTERVAL '365 days' THEN g.dividendo
                ELSE 0.0
            END
        ) AS dividends_12m
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    GROUP BY g.ticker
),
risk_free AS (
    -- Mean annualized Selic rate over the analysis window as risk-free benchmark
    SELECT
        COALESCE(AVG(selic) / 100.0, 0.10) AS avg_selic_rate
    FROM fato_macro
    WHERE selic IS NOT NULL
),
monthly_dividends_12m AS (
    -- Monthly dividend totals over the trailing 365 days for stability (CV) calculation
    SELECT
        g.ticker,
        EXTRACT(YEAR FROM g.data) AS ano,
        EXTRACT(MONTH FROM g.data) AS mes,
        SUM(g.dividendo) AS monthly_div
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    WHERE g.data > b.latest_date - INTERVAL '365 days'
    GROUP BY g.ticker, EXTRACT(YEAR FROM g.data), EXTRACT(MONTH FROM g.data)
),
div_cv AS (
    -- Coefficient of variation of monthly dividends (0-mean guarded)
    SELECT
        ticker,
        CASE
            WHEN AVG(monthly_div) > 1e-9
            THEN COALESCE(STDDEV_SAMP(monthly_div), 0.0) / AVG(monthly_div)
            ELSE 0.0
        END AS div_cv_12m
    FROM monthly_dividends_12m
    GROUP BY ticker
),
liquidity_30d AS (
    -- 30-day average daily financial volume (price * traded shares)
    SELECT
        g.ticker,
        COALESCE(AVG(g.fechamento * g.volume), 0.0) AS avg_daily_liquidity_30d
    FROM gold_timeseries g
    INNER JOIN asset_bounds b ON b.ticker = g.ticker
    WHERE g.data > b.latest_date - INTERVAL '30 days'
    GROUP BY g.ticker
),
indexed_ts AS (
    SELECT
        ticker,
        data,
        drawdown,
        ROW_NUMBER() OVER (PARTITION BY ticker ORDER BY data) AS trading_idx
    FROM gold_timeseries
),
mdd_trough AS (
    -- Earliest occurrence of Max Drawdown trough per ticker
    SELECT DISTINCT ON (ticker)
        ticker,
        trading_idx AS trough_idx,
        drawdown AS trough_dd
    FROM indexed_ts
    ORDER BY ticker, drawdown ASC, data ASC
),
mdd_recovery AS (
    -- First trading day after trough where drawdown returns to 0 (prior peak)
    SELECT
        t.ticker,
        t.trough_dd,
        t.trough_idx,
        MIN(i.trading_idx) AS recovery_idx
    FROM mdd_trough t
    LEFT JOIN indexed_ts i
        ON i.ticker = t.ticker
       AND i.trading_idx > t.trough_idx
       AND i.drawdown >= -1e-9
    GROUP BY t.ticker, t.trough_dd, t.trough_idx
),
recovery_stats AS (
    SELECT
        ticker,
        CASE
            WHEN trough_dd >= -1e-9 THEN 0
            WHEN recovery_idx IS NOT NULL THEN CAST(recovery_idx - trough_idx AS INTEGER)
            ELSE NULL
        END AS recovery_days,
        CASE
            WHEN trough_dd >= -1e-9 OR recovery_idx IS NOT NULL THEN TRUE
            ELSE FALSE
        END AS is_recovered
    FROM mdd_recovery
),
base_metrics AS (
    SELECT
        a.ticker,
        a.nome,
        a.segmento,
        a.risco_perfil,
        b.latest_date,
        b.trading_days,
        ls.latest_price,
        (ls.latest_wealth / GREATEST(a1.w_1y, 1e-9)) - 1.0 AS return_nominal_1y,
        (ls.latest_real_wealth / GREATEST(a1.rw_1y, 1e-9)) - 1.0 AS return_real_1y,
        (ls.latest_wealth / GREATEST(a3.w_3y, 1e-9)) - 1.0 AS return_nominal_3y,
        (ls.latest_real_wealth / GREATEST(a3.rw_3y, 1e-9)) - 1.0 AS return_real_3y,
        (ls.latest_wealth / GREATEST(a5.w_5y, 1e-9)) - 1.0 AS return_nominal_5y,
        (ls.latest_real_wealth / GREATEST(a5.rw_5y, 1e-9)) - 1.0 AS return_real_5y,
        ((ls.latest_real_wealth / GREATEST(a1.rw_1y, 1e-9)) - 1.0) - (POWER(1.06, 1.0) - 1.0) AS spread_real_ipca6_1a,
        ((ls.latest_real_wealth / GREATEST(a3.rw_3y, 1e-9)) - 1.0) - (POWER(1.06, 3.0) - 1.0) AS spread_real_ipca6_3a,
        ((ls.latest_real_wealth / GREATEST(a5.rw_5y, 1e-9)) - 1.0) - (POWER(1.06, 5.0) - 1.0) AS spread_real_ipca6_5a,
        POWER(GREATEST(ls.latest_wealth, 1e-9), 252.0 / GREATEST(b.trading_days, 1)) - 1.0 AS annualized_return,
        r.annualized_volatility,
        r.max_drawdown,
        rf.avg_selic_rate AS risk_free_rate,
        CASE
            WHEN r.annualized_volatility > 1e-9
            THEN (
                (POWER(GREATEST(ls.latest_wealth, 1e-9), 252.0 / GREATEST(b.trading_days, 1)) - 1.0)
                - rf.avg_selic_rate
            ) / r.annualized_volatility
            ELSE 0.0
        END AS sharpe_ratio,
        r.dividends_12m / GREATEST(ls.latest_price, 1e-9) AS dy_12m,
        COALESCE(dc.div_cv_12m, 0.0) AS div_cv_12m,
        COALESCE(lq.avg_daily_liquidity_30d, 0.0) AS avg_daily_liquidity_30d,
        rec.recovery_days,
        rec.is_recovered
    FROM dim_ativos a
    INNER JOIN asset_bounds b ON b.ticker = a.ticker
    INNER JOIN latest_snapshot ls ON ls.ticker = a.ticker
    INNER JOIN anchor_1y a1 ON a1.ticker = a.ticker
    INNER JOIN anchor_3y a3 ON a3.ticker = a.ticker
    INNER JOIN anchor_5y a5 ON a5.ticker = a.ticker
    INNER JOIN risk_metrics r ON r.ticker = a.ticker
    LEFT JOIN div_cv dc ON dc.ticker = a.ticker
    LEFT JOIN liquidity_30d lq ON lq.ticker = a.ticker
    LEFT JOIN recovery_stats rec ON rec.ticker = a.ticker
    CROSS JOIN risk_free rf
),
anomaly_scored AS (
    -- Anomaly Detector: DY Z-Score within each segment using Window Functions
    SELECT
        *,
        AVG(dy_12m) OVER (PARTITION BY segmento) AS segment_dy_mean,
        COALESCE(STDDEV_SAMP(dy_12m) OVER (PARTITION BY segmento), 0.0) AS segment_dy_std
    FROM base_metrics
)
SELECT
    ticker,
    nome,
    segmento,
    risco_perfil,
    latest_date,
    trading_days,
    latest_price,
    return_nominal_1y,
    return_real_1y,
    return_nominal_3y,
    return_real_3y,
    return_nominal_5y,
    return_real_5y,
    spread_real_ipca6_1a,
    spread_real_ipca6_3a,
    spread_real_ipca6_5a,
    annualized_return,
    annualized_volatility,
    max_drawdown,
    risk_free_rate,
    sharpe_ratio,
    dy_12m,
    div_cv_12m,
    avg_daily_liquidity_30d,
    recovery_days,
    is_recovered,
    segment_dy_mean,
    segment_dy_std,
    CASE
        WHEN segment_dy_std > 1e-9 THEN (dy_12m - segment_dy_mean) / segment_dy_std
        ELSE 0.0
    END AS dy_zscore,
    CASE
        WHEN segment_dy_std > 1e-9 AND ((dy_12m - segment_dy_mean) / segment_dy_std) > 2.0
        THEN TRUE
        ELSE FALSE
    END AS is_dy_anomaly
FROM anomaly_scored
ORDER BY segmento, sharpe_ratio DESC;


-- 3. Gold Macro Correlation: Segment Monthly Return vs. Selic Cycles
CREATE OR REPLACE TABLE gold_segment_macro_corr AS
WITH asset_monthly AS (
    SELECT
        g.segmento,
        g.ticker,
        c.ano,
        c.mes,
        EXP(SUM(LN(GREATEST(1.0 + g.daily_return, 1e-9)))) - 1.0 AS monthly_return
    FROM gold_timeseries g
    INNER JOIN dim_calendario c ON c.data = g.data
    GROUP BY g.segmento, g.ticker, c.ano, c.mes
),
segment_monthly AS (
    SELECT
        segmento,
        ano,
        mes,
        AVG(monthly_return) AS seg_monthly_return
    FROM asset_monthly
    GROUP BY segmento, ano, mes
),
macro_monthly AS (
    SELECT
        c.ano,
        c.mes,
        AVG(m.selic) AS avg_selic,
        AVG(m.selic) - LAG(AVG(m.selic)) OVER (ORDER BY c.ano, c.mes) AS selic_delta
    FROM dim_calendario c
    INNER JOIN fato_macro m ON m.data = c.data
    WHERE m.selic IS NOT NULL
    GROUP BY c.ano, c.mes
),
joined_cycles AS (
    SELECT
        s.segmento,
        s.ano,
        s.mes,
        s.seg_monthly_return,
        m.avg_selic,
        COALESCE(m.selic_delta, 0.0) AS selic_delta
    FROM segment_monthly s
    INNER JOIN macro_monthly m ON m.ano = s.ano AND m.mes = s.mes
)
SELECT
    segmento,
    COUNT(*) AS months_count,
    AVG(seg_monthly_return) AS avg_monthly_return,
    COALESCE(CORR(seg_monthly_return, avg_selic), 0.0) AS corr_selic_level,
    COALESCE(CORR(seg_monthly_return, selic_delta), 0.0) AS corr_selic_delta,
    CASE
        WHEN COALESCE(CORR(seg_monthly_return, avg_selic), 0.0) < -0.15 THEN 'Inversa'
        WHEN COALESCE(CORR(seg_monthly_return, avg_selic), 0.0) > 0.15 THEN 'Direta'
        ELSE 'Neutra'
    END AS selic_cycle_sensitivity
FROM joined_cycles
GROUP BY segmento
ORDER BY segmento;

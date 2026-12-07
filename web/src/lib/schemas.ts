import { z } from "zod";

export const MetadataFileSchema = z.object({
  rows: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().min(1),
});

export const MetadataSchema = z.object({
  updated_at: z.string(),
  sha256: z.string(),
  files: z.record(z.string(), MetadataFileSchema),
});

export const AssetMetricSchema = z.object({
  ticker: z.string(),
  nome: z.string(),
  segmento: z.string(),
  risco_perfil: z.string(),
  latest_date: z.string(),
  trading_days: z.number(),
  latest_price: z.number(),
  return_nominal_1y: z.number(),
  return_real_1y: z.number(),
  return_nominal_3y: z.number(),
  return_real_3y: z.number(),
  return_nominal_5y: z.number(),
  return_real_5y: z.number(),
  spread_real_ipca6_1a: z.number(),
  spread_real_ipca6_3a: z.number(),
  spread_real_ipca6_5a: z.number(),
  annualized_return: z.number(),
  annualized_volatility: z.number(),
  max_drawdown: z.number(),
  risk_free_rate: z.number(),
  sharpe_ratio: z.number(),
  dy_12m: z.number(),
  div_cv_12m: z.number().nonnegative(),
  avg_daily_liquidity_30d: z.number().nonnegative(),
  recovery_days: z.number().int().nonnegative().nullable(),
  is_recovered: z.boolean(),
  segment_dy_mean: z.number(),
  segment_dy_std: z.number(),
  dy_zscore: z.number(),
  is_dy_anomaly: z.boolean(),
});

export const AssetMetricsListSchema = z.array(AssetMetricSchema);

export const SegmentMacroCorrSchema = z.object({
  segmento: z.string(),
  months_count: z.number(),
  avg_monthly_return: z.number(),
  corr_selic_level: z.number(),
  corr_selic_delta: z.number(),
  selic_cycle_sensitivity: z.string(),
});

export const SegmentMacroCorrListSchema = z.array(SegmentMacroCorrSchema);

export const MacroPointSchema = z.object({
  data: z.string(),
  selic: z.number().nullable(),
  ipca_mensal: z.number().nullable(),
  cdi: z.number().nullable(),
});

export const MacroListSchema = z.array(MacroPointSchema);

export const WeeklySegmentReturnSchema = z.object({
  nominal: z.number(),
  real: z.number(),
});

export const WeeklyTimeseriesPointSchema = z.object({
  data: z.string(),
  portfolio_nominal: z.number(),
  portfolio_real: z.number(),
  ipca_cum: z.number(),
  ipca_plus_6_cum: z.number(),
  selic_cum: z.number(),
  segments: z.record(z.string(), WeeklySegmentReturnSchema),
});

export const WeeklyTimeseriesListSchema = z.array(WeeklyTimeseriesPointSchema);

export const TickerTimeseriesPointSchema = z.object({
  data: z.string(),
  fechamento: z.number(),
  dividendo: z.number(),
  nominal_cum_return: z.number(),
  real_cum_return: z.number(),
  ipca_plus_6_cum_return: z.number(),
  drawdown: z.number(),
});

export const TickerTimeseriesListSchema = z.array(TickerTimeseriesPointSchema);

export const QualityReportSchema = z.object({
  run_at: z.string(),
  bcb_latency_ms: z.number().nonnegative(),
  yfinance_latency_ms: z.number().nonnegative(),
  duckdb_build_ms: z.number().nonnegative(),
  bronze_macro_rows: z.number().int().nonnegative(),
  bronze_fii_rows: z.number().int().nonnegative(),
  silver_filtered_rows: z.number().int().nonnegative(),
  gold_timeseries_rows: z.number().int().nonnegative(),
  gold_weekly_rows: z.number().int().nonnegative(),
  tickers_exported: z.number().int().nonnegative(),
  sha256_manifest: z.string().min(1),
});

export type Metadata = z.infer<typeof MetadataSchema>;
export type AssetMetric = z.infer<typeof AssetMetricSchema>;
export type SegmentMacroCorr = z.infer<typeof SegmentMacroCorrSchema>;
export type MacroPoint = z.infer<typeof MacroPointSchema>;
export type WeeklyTimeseriesPoint = z.infer<typeof WeeklyTimeseriesPointSchema>;
export type TickerTimeseriesPoint = z.infer<typeof TickerTimeseriesPointSchema>;
export type QualityReport = z.infer<typeof QualityReportSchema>;

export type PeriodKey = "1A" | "3A" | "5A";
export type TabKey = "visao-geral" | "risco-retorno" | "radar-tabela" | "engenharia-sql";

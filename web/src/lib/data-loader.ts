import {
  AssetMetricsListSchema,
  MacroListSchema,
  MetadataSchema,
  QualityReportSchema,
  SegmentMacroCorrListSchema,
  TickerTimeseriesListSchema,
  WeeklyTimeseriesListSchema,
  type AssetMetric,
  type MacroPoint,
  type Metadata,
  type QualityReport,
  type SegmentMacroCorr,
  type TickerTimeseriesPoint,
  type WeeklyTimeseriesPoint,
} from "./schemas";
import type { z } from "zod";

export interface ParalaxeDataset {
  metadata: Metadata;
  qualityReport: QualityReport;
  assets: AssetMetric[];
  macroCorr: SegmentMacroCorr[];
  macro: MacroPoint[];
  weeklyTimeseries: WeeklyTimeseriesPoint[];
}

const tickerCache = new Map<string, TickerTimeseriesPoint[]>();

async function fetchAndValidate<T>(
  url: string,
  schema: z.ZodType<T>,
  label: string
): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Falha ao carregar ${label} (HTTP ${res.status})`);
  }
  const raw: unknown = await res.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      `Schema inválido em ${label}: ${issue?.path.join(".") || "raiz"}: ${issue?.message}`
    );
  }
  return parsed.data;
}

export async function loadParalaxeDataset(): Promise<ParalaxeDataset> {
  const [metadata, qualityReport, assets, macroCorr, macro, weeklyTimeseries] =
    await Promise.all([
      fetchAndValidate("/data/metadata.json", MetadataSchema, "metadata.json"),
      fetchAndValidate(
        "/data/quality_report.json",
        QualityReportSchema,
        "quality_report.json"
      ),
      fetchAndValidate(
        "/data/gold_asset_metrics.json",
        AssetMetricsListSchema,
        "gold_asset_metrics.json"
      ),
      fetchAndValidate(
        "/data/gold_segment_macro_corr.json",
        SegmentMacroCorrListSchema,
        "gold_segment_macro_corr.json"
      ),
      fetchAndValidate("/data/fato_macro.json", MacroListSchema, "fato_macro.json"),
      fetchAndValidate(
        "/data/gold_timeseries_weekly.json",
        WeeklyTimeseriesListSchema,
        "gold_timeseries_weekly.json"
      ),
    ]);

  return { metadata, qualityReport, assets, macroCorr, macro, weeklyTimeseries };
}

export async function loadTickerTimeseries(
  ticker: string
): Promise<TickerTimeseriesPoint[]> {
  const clean = ticker.replace(/\.SA$/i, "").toUpperCase();
  const cached = tickerCache.get(clean);
  if (cached) {
    return cached;
  }

  const data = await fetchAndValidate(
    `/data/tickers/${clean}.json`,
    TickerTimeseriesListSchema,
    `tickers/${clean}.json`
  );
  tickerCache.set(clean, data);
  return data;
}

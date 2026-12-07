import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  AssetMetric,
  MacroPoint,
  PeriodKey,
  SegmentMacroCorr,
  TickerTimeseriesPoint,
  WeeklyTimeseriesPoint,
} from "./schemas";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ALL_SEGMENTS = [
  "Logística",
  "Papel (CRI)",
  "Shoppings",
  "Híbrido/Lajes/Renda Urbana",
] as const;

export const SEGMENT_COLORS: Record<string, string> = {
  "Logística": "#10B981",
  "Papel (CRI)": "#F59E0B",
  "Shoppings": "#38BDF8",
  "Híbrido/Lajes/Renda Urbana": "#A78BFA",
};

export const SEGMENT_SHORT_LABELS: Record<string, string> = {
  "Logística": "Logística",
  "Papel (CRI)": "Papel (CRI)",
  "Shoppings": "Shoppings",
  "Híbrido/Lajes/Renda Urbana": "Híbrido / Lajes",
};

export function getSegmentColor(segmento: string): string {
  return SEGMENT_COLORS[segmento] ?? "#A1A1AA";
}

export function cleanTicker(ticker: string): string {
  return ticker.replace(/\.SA$/i, "");
}

export function formatPercent(value: number, decimals = 2, showSign = false): string {
  if (!Number.isFinite(value)) return "-";
  const pct = (value * 100).toFixed(decimals);
  if (showSign && value > 0) return `+${pct}%`;
  return `${pct}%`;
}

export function formatCurrencyBRL(value: number): string {
  if (!Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatCompactBRL(value: number): string {
  if (!Number.isFinite(value)) return "-";
  if (value >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(2)}M`;
  }
  if (value >= 1_000) {
    return `R$ ${(value / 1_000).toFixed(0)}k`;
  }
  return formatCurrencyBRL(value);
}

export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "-";
  return value.toFixed(decimals);
}

export function formatDatePtBR(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function getAssetReturnByPeriod(
  asset: AssetMetric,
  period: PeriodKey
): { nominal: number; real: number; spreadIpca6: number } {
  switch (period) {
    case "1A":
      return {
        nominal: asset.return_nominal_1y,
        real: asset.return_real_1y,
        spreadIpca6: asset.spread_real_ipca6_1a,
      };
    case "3A":
      return {
        nominal: asset.return_nominal_3y,
        real: asset.return_real_3y,
        spreadIpca6: asset.spread_real_ipca6_3a,
      };
    case "5A":
      return {
        nominal: asset.return_nominal_5y,
        real: asset.return_real_5y,
        spreadIpca6: asset.spread_real_ipca6_5a,
      };
  }
}

export interface ComparisonPoint {
  date: string;
  label: string;
  fiiNominal: number;
  fiiReal: number;
  ipcaCum: number;
  ipcaPlus6Cum: number;
  selicCum: number;
}

export function getCutoffDate(latestDateStr: string, period: PeriodKey): string {
  const d = new Date(`${latestDateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "2020-01-01";
  const years = period === "1A" ? 1 : period === "3A" ? 3 : 5;
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

function getSelectedSegmentReturn(
  point: WeeklyTimeseriesPoint,
  selectedSegments: string[]
): { nominal: number; real: number } {
  if (
    selectedSegments.length === 0 ||
    selectedSegments.length === ALL_SEGMENTS.length
  ) {
    return {
      nominal: point.portfolio_nominal,
      real: point.portfolio_real,
    };
  }

  let sumNominal = 0;
  let sumReal = 0;
  let count = 0;
  for (const seg of selectedSegments) {
    const entry = point.segments[seg];
    if (entry) {
      sumNominal += entry.nominal;
      sumReal += entry.real;
      count += 1;
    }
  }
  if (count === 0) {
    return {
      nominal: point.portfolio_nominal,
      real: point.portfolio_real,
    };
  }
  return {
    nominal: sumNominal / count,
    real: sumReal / count,
  };
}

/**
 * Rebases weekly Gold timeseries + BCB macro benchmarks into a clean
 * comparison series for "Ilusão Nominal vs. Retorno Real".
 */
export function buildNominalVsRealSeries(
  weeklyTimeseries: WeeklyTimeseriesPoint[],
  macro: MacroPoint[],
  period: PeriodKey,
  selectedSegments: string[]
): {
  series: ComparisonPoint[];
  ipcaPeriodAccum: number;
  ipcaPlus6PeriodAccum: number;
  selicPeriodAccum: number;
  selicLatest: number;
  fiiNominalEnd: number;
  fiiRealEnd: number;
} {
  let latestSelic = 0;
  for (const m of macro) {
    if (m.selic !== null) {
      latestSelic = m.selic / 100;
    }
  }

  if (weeklyTimeseries.length === 0) {
    return {
      series: [],
      ipcaPeriodAccum: 0,
      ipcaPlus6PeriodAccum: 0,
      selicPeriodAccum: 0,
      selicLatest: latestSelic,
      fiiNominalEnd: 0,
      fiiRealEnd: 0,
    };
  }

  const latestDate = weeklyTimeseries[weeklyTimeseries.length - 1].data;
  const cutoff = getCutoffDate(latestDate, period);
  const windowPoints = weeklyTimeseries.filter((pt) => pt.data >= cutoff);

  if (windowPoints.length === 0) {
    return {
      series: [],
      ipcaPeriodAccum: 0,
      ipcaPlus6PeriodAccum: 0,
      selicPeriodAccum: 0,
      selicLatest: latestSelic,
      fiiNominalEnd: 0,
      fiiRealEnd: 0,
    };
  }

  const first = windowPoints[0];
  const firstSeg = getSelectedSegmentReturn(first, selectedSegments);
  const baseNomWealth = Math.max(1 + firstSeg.nominal, 1e-9);
  const baseRealWealth = Math.max(1 + firstSeg.real, 1e-9);
  const baseIpcaWealth = Math.max(1 + first.ipca_cum, 1e-9);
  const baseIpca6Wealth = Math.max(1 + first.ipca_plus_6_cum, 1e-9);
  const baseSelicWealth = Math.max(1 + first.selic_cum, 1e-9);

  const series: ComparisonPoint[] = windowPoints.map((pt) => {
    const seg = getSelectedSegmentReturn(pt, selectedSegments);
    const fiiNominal = ((1 + seg.nominal) / baseNomWealth - 1) * 100;
    const fiiReal = ((1 + seg.real) / baseRealWealth - 1) * 100;
    const ipcaCum = ((1 + pt.ipca_cum) / baseIpcaWealth - 1) * 100;
    const ipcaPlus6Cum = ((1 + pt.ipca_plus_6_cum) / baseIpca6Wealth - 1) * 100;
    const selicCum = ((1 + pt.selic_cum) / baseSelicWealth - 1) * 100;
    const [y, m] = pt.data.split("-");

    return {
      date: pt.data,
      label: `${m}/${y.slice(2)}`,
      fiiNominal: Number(fiiNominal.toFixed(2)),
      fiiReal: Number(fiiReal.toFixed(2)),
      ipcaCum: Number(ipcaCum.toFixed(2)),
      ipcaPlus6Cum: Number(ipcaPlus6Cum.toFixed(2)),
      selicCum: Number(selicCum.toFixed(2)),
    };
  });

  const last = series[series.length - 1];
  return {
    series,
    ipcaPeriodAccum: last ? last.ipcaCum / 100 : 0,
    ipcaPlus6PeriodAccum: last ? last.ipcaPlus6Cum / 100 : 0,
    selicPeriodAccum: last ? last.selicCum / 100 : 0,
    selicLatest: latestSelic,
    fiiNominalEnd: last ? last.fiiNominal / 100 : 0,
    fiiRealEnd: last ? last.fiiReal / 100 : 0,
  };
}

export interface RebasedTickerPoint {
  date: string;
  label: string;
  nominal: number;
  real: number;
  ipcaPlus6: number;
  drawdown: number;
  fechamento: number;
  dividendo: number;
}

export function buildRebasedTickerSeries(
  points: TickerTimeseriesPoint[],
  period: PeriodKey
): RebasedTickerPoint[] {
  if (points.length === 0) return [];
  const latestDate = points[points.length - 1].data;
  const cutoff = getCutoffDate(latestDate, period);
  const windowPoints = points.filter((p) => p.data >= cutoff);
  if (windowPoints.length === 0) return [];

  const first = windowPoints[0];
  const baseNom = Math.max(1 + first.nominal_cum_return, 1e-9);
  const baseReal = Math.max(1 + first.real_cum_return, 1e-9);
  const baseIpca6 = Math.max(1 + first.ipca_plus_6_cum_return, 1e-9);

  // Sample to ~140 points max for smooth Recharts rendering
  const step = Math.max(1, Math.floor(windowPoints.length / 140));
  const result: RebasedTickerPoint[] = [];

  for (let i = 0; i < windowPoints.length; i++) {
    if (i % step !== 0 && i !== windowPoints.length - 1) continue;
    const pt = windowPoints[i];
    const [y, m] = pt.data.split("-");
    result.push({
      date: pt.data,
      label: `${m}/${y.slice(2)}`,
      nominal: Number((((1 + pt.nominal_cum_return) / baseNom - 1) * 100).toFixed(2)),
      real: Number((((1 + pt.real_cum_return) / baseReal - 1) * 100).toFixed(2)),
      ipcaPlus6: Number(
        (((1 + pt.ipca_plus_6_cum_return) / baseIpca6 - 1) * 100).toFixed(2)
      ),
      drawdown: Number((pt.drawdown * 100).toFixed(2)),
      fechamento: pt.fechamento,
      dividendo: pt.dividendo,
    });
  }

  return result;
}

export interface MonthlyDividendPoint {
  month: string;
  label: string;
  dividendo: number;
}

export function buildMonthlyDividends(
  points: TickerTimeseriesPoint[],
  maxMonths = 24
): MonthlyDividendPoint[] {
  const byMonth = new Map<string, number>();
  for (const pt of points) {
    if (pt.dividendo > 0) {
      const ym = pt.data.slice(0, 7);
      byMonth.set(ym, (byMonth.get(ym) ?? 0) + pt.dividendo);
    }
  }

  const sorted = Array.from(byMonth.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-maxMonths);

  return sorted.map(([ym, total]) => {
    const [y, m] = ym.split("-");
    return {
      month: ym,
      label: `${m}/${y.slice(2)}`,
      dividendo: Number(total.toFixed(4)),
    };
  });
}

export function computeDashboardInsights(
  assets: AssetMetric[],
  macroCorr: SegmentMacroCorr[],
  period: PeriodKey,
  ipcaPeriodAccum: number,
  selicLatest: number
) {
  if (assets.length === 0) {
    return {
      overview: "Aguardando dados do pipeline para calcular os retornos reais.",
      riskReturn: "Sem ativos disponíveis para análise de eficiência.",
      radar: "Nenhum ativo carregado no radar de anomalias.",
    };
  }

  const avgReal =
    assets.reduce((acc, a) => acc + getAssetReturnByPeriod(a, period).real, 0) /
    assets.length;
  const avgNominal =
    assets.reduce((acc, a) => acc + getAssetReturnByPeriod(a, period).nominal, 0) /
    assets.length;

  const beatIpcaCount = assets.filter(
    (a) => getAssetReturnByPeriod(a, period).real > 0
  ).length;

  const anomalies = assets.filter((a) => a.is_dy_anomaly);
  const topSharpe = [...assets].sort((a, b) => b.sharpe_ratio - a.sharpe_ratio)[0];
  const topCorr = [...macroCorr].sort(
    (a, b) => Math.abs(b.corr_selic_level) - Math.abs(a.corr_selic_level)
  )[0];

  const overview = `Em ${period}, a carteira entregou ${formatPercent(
    avgNominal,
    1,
    true
  )} nominal, mas a inflação de ${formatPercent(
    ipcaPeriodAccum,
    1
  )} reduziu o ganho real médio para ${formatPercent(
    avgReal,
    1,
    true
  )} (${beatIpcaCount} de ${assets.length} FIIs bateram o IPCA; Selic em ${formatPercent(
    selicLatest,
    2
  )}).`;

  const riskReturn = topSharpe
    ? `${cleanTicker(topSharpe.ticker)} (${topSharpe.segmento}) lidera em eficiência risco-retorno com Sharpe de ${formatNumber(
        topSharpe.sharpe_ratio,
        2
      )} e retorno real de ${formatPercent(
        getAssetReturnByPeriod(topSharpe, period).real,
        1,
        true
      )} em ${period}.`
    : "Não foi possível identificar o ativo líder em Sharpe.";

  const radar =
    anomalies.length > 0
      ? `${anomalies.length} ativo(s) em alerta de Z-Score > 2.0 (${anomalies
          .map((a) => cleanTicker(a.ticker))
          .join(", ")}). ${
          topCorr
            ? `Maior sensibilidade à Selic observada em ${topCorr.segmento} (corr ${formatNumber(
                topCorr.corr_selic_level,
                2
              )}).`
            : ""
        }`
      : `Nenhum FII apresenta distorção extrema de Dividend Yield (Z-Score > 2.0) no momento. ${
          topCorr
            ? `Segmento mais sensível à Selic: ${topCorr.segmento} (${formatNumber(
                topCorr.corr_selic_level,
                2
              )}).`
            : ""
        }`;

  return { overview, riskReturn, radar };
}

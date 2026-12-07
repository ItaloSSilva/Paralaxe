"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ArrowLeftRight, GitCompare } from "lucide-react";
import { loadTickerTimeseries } from "@/lib/data-loader";
import {
  ALL_SEGMENTS,
  buildRebasedTickerSeries,
  cleanTicker,
  cn,
  computeDashboardInsights,
  formatCompactBRL,
  formatNumber,
  formatPercent,
  getAssetReturnByPeriod,
  getSegmentColor,
  SEGMENT_SHORT_LABELS,
} from "@/lib/utils";
import type {
  AssetMetric,
  PeriodKey,
  SegmentMacroCorr,
  TickerTimeseriesPoint,
} from "@/lib/schemas";
import { InsightBanner } from "@/components/ui/insight-banner";
import { SmartTooltip } from "@/components/ui/smart-tooltip";

interface RiscoRetornoProps {
  assets: AssetMetric[];
  macroCorr: SegmentMacroCorr[];
  period: PeriodKey;
  segmentFilter: string | null;
  onSegmentFilterChange: (segment: string | null) => void;
  onSelectAsset: (asset: AssetMetric) => void;
}

interface ScatterItem {
  asset: AssetMetric;
  ticker: string;
  shortTicker: string;
  nome: string;
  segmento: string;
  xVol: number;
  yReal: number;
  nominal: number;
  sharpe: number;
  maxDrawdown: number;
  dy12m: number;
  color: string;
}

export function RiscoRetorno({
  assets,
  macroCorr,
  period,
  segmentFilter,
  onSegmentFilterChange,
  onSelectAsset,
}: RiscoRetornoProps) {
  const sortedAssets = useMemo(
    () => [...assets].sort((a, b) => a.ticker.localeCompare(b.ticker)),
    [assets]
  );

  // 1v1 Comparator state
  const [tickerA, setTickerA] = useState<string>(() => {
    const kncr = assets.find((a) => cleanTicker(a.ticker) === "KNCR11");
    return kncr?.ticker ?? assets[0]?.ticker ?? "";
  });
  const [tickerB, setTickerB] = useState<string>(() => {
    const hglg = assets.find((a) => cleanTicker(a.ticker) === "HGLG11");
    return hglg?.ticker ?? assets[1]?.ticker ?? assets[0]?.ticker ?? "";
  });
  const [seriesA, setSeriesA] = useState<TickerTimeseriesPoint[]>([]);
  const [seriesB, setSeriesB] = useState<TickerTimeseriesPoint[]>([]);
  const [loadingCompare, setLoadingCompare] = useState(false);

  useEffect(() => {
    if (!tickerA || !tickerB) return;
    let cancelled = false;
    setLoadingCompare(true);
    Promise.all([
      loadTickerTimeseries(tickerA),
      loadTickerTimeseries(tickerB),
    ])
      .then(([aData, bData]) => {
        if (!cancelled) {
          setSeriesA(aData);
          setSeriesB(bData);
        }
      })
      .catch(() => {
        // Keep previous series if fetch fails
      })
      .finally(() => {
        if (!cancelled) setLoadingCompare(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tickerA, tickerB]);

  const assetA = useMemo(
    () => assets.find((a) => a.ticker === tickerA) ?? sortedAssets[0],
    [assets, tickerA, sortedAssets]
  );
  const assetB = useMemo(
    () => assets.find((a) => a.ticker === tickerB) ?? sortedAssets[1] ?? sortedAssets[0],
    [assets, tickerB, sortedAssets]
  );

  const compareSeries = useMemo(() => {
    const rA = buildRebasedTickerSeries(seriesA, period);
    const rB = buildRebasedTickerSeries(seriesB, period);
    const mapB = new Map(rB.map((pt) => [pt.date, pt.real]));

    return rA
      .filter((pt) => mapB.has(pt.date))
      .map((pt) => ({
        date: pt.date,
        label: pt.label,
        realA: pt.real,
        realB: mapB.get(pt.date) ?? 0,
      }));
  }, [seriesA, seriesB, period]);

  const scatterData: ScatterItem[] = useMemo(() => {
    return assets
      .filter((a) => !segmentFilter || a.segmento === segmentFilter)
      .map((a) => {
        const { nominal, real } = getAssetReturnByPeriod(a, period);
        return {
          asset: a,
          ticker: a.ticker,
          shortTicker: cleanTicker(a.ticker),
          nome: a.nome,
          segmento: a.segmento,
          xVol: Number((a.annualized_volatility * 100).toFixed(2)),
          yReal: Number((real * 100).toFixed(2)),
          nominal,
          sharpe: a.sharpe_ratio,
          maxDrawdown: a.max_drawdown,
          dy12m: a.dy_12m,
          color: getSegmentColor(a.segmento),
        };
      });
  }, [assets, segmentFilter, period]);

  const medianVol = useMemo(() => {
    if (assets.length === 0) return 15;
    const sorted = [...assets]
      .map((a) => a.annualized_volatility * 100)
      .sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return Number(sorted[mid].toFixed(1));
  }, [assets]);

  const insights = useMemo(
    () => computeDashboardInsights(assets, macroCorr, period, 0, 0),
    [assets, macroCorr, period]
  );

  const swapTickers = () => {
    setTickerA(tickerB);
    setTickerB(tickerA);
  };

  const compareRows = useMemo(() => {
    if (!assetA || !assetB) return [];
    const retA = getAssetReturnByPeriod(assetA, period);
    const retB = getAssetReturnByPeriod(assetB, period);

    return [
      {
        label: `Retorno Real (${period})`,
        valA: formatPercent(retA.real, 2, true),
        valB: formatPercent(retB.real, 2, true),
        winner: retA.real > retB.real ? "A" : retB.real > retA.real ? "B" : null,
      },
      {
        label: `Retorno Nominal (${period})`,
        valA: formatPercent(retA.nominal, 2, true),
        valB: formatPercent(retB.nominal, 2, true),
        winner:
          retA.nominal > retB.nominal
            ? "A"
            : retB.nominal > retA.nominal
              ? "B"
              : null,
      },
      {
        label: `Spread vs. IPCA + 6% (${period})`,
        valA: formatPercent(retA.spreadIpca6, 2, true),
        valB: formatPercent(retB.spreadIpca6, 2, true),
        winner:
          retA.spreadIpca6 > retB.spreadIpca6
            ? "A"
            : retB.spreadIpca6 > retA.spreadIpca6
              ? "B"
              : null,
      },
      {
        label: "DY 12m",
        valA: formatPercent(assetA.dy_12m, 2),
        valB: formatPercent(assetB.dy_12m, 2),
        winner:
          assetA.dy_12m > assetB.dy_12m
            ? "A"
            : assetB.dy_12m > assetA.dy_12m
              ? "B"
              : null,
      },
      {
        label: "Estabilidade Div. (CV 12m)",
        valA: formatPercent(assetA.div_cv_12m, 1),
        valB: formatPercent(assetB.div_cv_12m, 1),
        winner:
          assetA.div_cv_12m < assetB.div_cv_12m
            ? "A"
            : assetB.div_cv_12m < assetA.div_cv_12m
              ? "B"
              : null,
      },
      {
        label: "Índice Sharpe",
        valA: formatNumber(assetA.sharpe_ratio, 2),
        valB: formatNumber(assetB.sharpe_ratio, 2),
        winner:
          assetA.sharpe_ratio > assetB.sharpe_ratio
            ? "A"
            : assetB.sharpe_ratio > assetA.sharpe_ratio
              ? "B"
              : null,
      },
      {
        label: "Volatilidade Anualizada",
        valA: formatPercent(assetA.annualized_volatility, 2),
        valB: formatPercent(assetB.annualized_volatility, 2),
        winner:
          assetA.annualized_volatility < assetB.annualized_volatility
            ? "A"
            : assetB.annualized_volatility < assetA.annualized_volatility
              ? "B"
              : null,
      },
      {
        label: "Max Drawdown",
        valA: formatPercent(assetA.max_drawdown, 2),
        valB: formatPercent(assetB.max_drawdown, 2),
        winner:
          assetA.max_drawdown > assetB.max_drawdown
            ? "A"
            : assetB.max_drawdown > assetA.max_drawdown
              ? "B"
              : null,
      },
      {
        label: "Liquidez Média Diária (30d)",
        valA: formatCompactBRL(assetA.avg_daily_liquidity_30d),
        valB: formatCompactBRL(assetB.avg_daily_liquidity_30d),
        winner:
          assetA.avg_daily_liquidity_30d > assetB.avg_daily_liquidity_30d
            ? "A"
            : assetB.avg_daily_liquidity_30d > assetA.avg_daily_liquidity_30d
              ? "B"
              : null,
      },
    ];
  }, [assetA, assetB, period]);

  return (
    <div className="space-y-6">
      <InsightBanner text={insights.riskReturn} tone="positive" />

      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#27282E] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F0] sm:text-lg">
              Mapa de Eficiência: Volatilidade × Retorno Real ({period})
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9CA0AB] sm:text-sm">
              <span>
                Clique em qualquer ponto para abrir o raio-X completo do FII.
              </span>
              <span className="inline-flex items-center gap-1 text-[#F5F5F0]">
                Sharpe <SmartTooltip term="Sharpe" />
              </span>
              <span className="inline-flex items-center gap-1 text-[#F5F5F0]">
                Max Drawdown <SmartTooltip term="Max Drawdown" />
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSegmentFilterChange(null)}
              className={cn(
                "tactile-press rounded-full border px-3 py-1 text-xs font-medium",
                segmentFilter === null
                  ? "border-[#00A86B]/50 bg-[#00A86B]/10 text-[#10B981]"
                  : "border-[#27282E] text-[#9CA0AB] hover:text-[#F5F5F0]"
              )}
            >
              Todos
            </button>
            {ALL_SEGMENTS.map((seg) => {
              const isSelected = segmentFilter === seg;
              const color = getSegmentColor(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() =>
                    onSegmentFilterChange(segmentFilter === seg ? null : seg)
                  }
                  className={cn(
                    "tactile-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                    isSelected
                      ? "border-[#F5F5F0]/40 bg-[#1D1F25] text-[#F5F5F0]"
                      : "border-[#27282E] text-[#9CA0AB] hover:text-[#F5F5F0]"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <span>{SEGMENT_SHORT_LABELS[seg] ?? seg}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Didactic Quadrant Legend */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-[#00A86B]/30 bg-[#00A86B]/[0.06] px-3 py-2 text-xs">
            <span className="font-semibold text-[#10B981]">Eficientes</span>
            <p className="mt-0.5 text-[#9CA0AB]">
              Retorno Real positivo com volatilidade abaixo da mediana ({medianVol}%).
            </p>
          </div>
          <div className="rounded-lg border border-[#F59E0B]/25 bg-[#F59E0B]/[0.05] px-3 py-2 text-xs">
            <span className="font-semibold text-[#F59E0B]">Alto Risco</span>
            <p className="mt-0.5 text-[#9CA0AB]">
              Volatilidade acima de {medianVol}%: exige prêmio real compatível.
            </p>
          </div>
          <div className="rounded-lg border border-[#27282E] bg-[#121315] px-3 py-2 text-xs">
            <span className="font-semibold text-[#F5F5F0]">Defensivos</span>
            <p className="mt-0.5 text-[#9CA0AB]">
              Baixa oscilação, mas retorno real pressionado no recorte {period}.
            </p>
          </div>
        </div>

        {/* Scatter Chart */}
        <div className="relative mt-5 h-[380px] w-full sm:h-[420px]">
          <span className="pointer-events-none absolute top-3 left-14 z-10 rounded bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-medium text-[#10B981]">
            Eficientes
          </span>
          <span className="pointer-events-none absolute top-3 right-6 z-10 rounded bg-[#F59E0B]/10 px-2 py-0.5 text-[11px] font-medium text-[#F59E0B]">
            Alto Risco
          </span>
          <span className="pointer-events-none absolute bottom-11 left-14 z-10 rounded bg-[#27272A]/80 px-2 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
            Defensivos
          </span>

          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 24, right: 24, bottom: 16, left: 4 }}>
              <CartesianGrid stroke="#27282E" strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="xVol"
                name="Volatilidade"
                stroke="#9CA0AB"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}%`}
                domain={["dataMin - 2", "dataMax + 2"]}
              />
              <YAxis
                type="number"
                dataKey="yReal"
                name="Retorno Real"
                stroke="#9CA0AB"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}%`}
                width={48}
              />
              <ZAxis range={[130, 130]} />
              <ReferenceLine
                y={0}
                stroke="#52565E"
                strokeDasharray="4 4"
                label={{
                  value: "IPCA (0% Real)",
                  position: "insideTopRight",
                  fill: "#9CA0AB",
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                x={medianVol}
                stroke="#363842"
                strokeDasharray="4 4"
              />
              <Tooltip
                cursor={{ strokeDasharray: "3 3", stroke: "#52565E" }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0]?.payload as ScatterItem;
                  return (
                    <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3 text-xs shadow-xl shadow-black/60">
                      <div className="flex items-center justify-between gap-4">
                        <span className="font-mono-num text-sm font-bold text-[#F5F5F0]">
                          {item.shortTicker}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: `${item.color}20`,
                            color: item.color,
                          }}
                        >
                          {SEGMENT_SHORT_LABELS[item.segmento] ?? item.segmento}
                        </span>
                      </div>
                      <p className="mb-2 text-[#9CA0AB]">{item.nome}</p>
                      <div className="space-y-1 font-mono-num tabular-nums">
                        <div className="flex justify-between gap-4">
                          <span className="text-[#9CA0AB]">Retorno Real ({period})</span>
                          <span
                            className={
                              item.yReal >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                            }
                          >
                            {item.yReal > 0 ? "+" : ""}
                            {formatNumber(item.yReal, 2)}%
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#9CA0AB]">Retorno Nominal</span>
                          <span className="text-[#F5F5F0]">
                            {formatPercent(item.nominal, 2, true)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#9CA0AB]">Volatilidade a.a.</span>
                          <span className="text-[#F5F5F0]">
                            {formatNumber(item.xVol, 2)}%
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#9CA0AB]">Sharpe</span>
                          <span className="text-[#F5F5F0]">
                            {formatNumber(item.sharpe, 2)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-[#9CA0AB]">Max Drawdown</span>
                          <span className="text-[#EF4444]">
                            {formatPercent(item.maxDrawdown, 2)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-2 border-t border-[#27282E] pt-1.5 text-[10px] text-[#10B981]">
                        Clique no ponto para abrir detalhes
                      </p>
                    </div>
                  );
                }}
              />
              <Scatter
                name="FIIs"
                data={scatterData}
                cursor="pointer"
                onClick={(entry) => {
                  const payload = (entry as unknown as { payload?: ScatterItem })?.payload ?? (entry as unknown as ScatterItem);
                  if (payload?.asset) {
                    onSelectAsset(payload.asset);
                  }
                }}
              >
                {scatterData.map((entry) => (
                  <Cell
                    key={entry.ticker}
                    fill={entry.color}
                    fillOpacity={0.9}
                    stroke="#0E0F11"
                    strokeWidth={1.5}
                    className="cursor-pointer"
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Comparador 1v1 */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#27282E] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F0] sm:text-lg">
              <GitCompare className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              Comparador 1v1 ({period})
            </h2>
            <p className="mt-1 text-xs text-[#9CA0AB] sm:text-sm">
              Compare quaisquer dois FIIs lado a lado com curva de Retorno Real normalizada carregada sob demanda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Selecionar FII A"
              value={tickerA}
              onChange={(e) => setTickerA(e.target.value)}
              className="rounded-xl border border-[#10B981]/40 bg-[#0E0F11] px-3 py-1.5 text-xs font-semibold text-[#F5F5F0] focus:border-[#10B981] focus:outline-none"
            >
              {sortedAssets.map((a) => (
                <option key={a.ticker} value={a.ticker}>
                  {cleanTicker(a.ticker)} ({SEGMENT_SHORT_LABELS[a.segmento] ?? a.segmento})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={swapTickers}
              aria-label="Inverter FIIs comparados"
              className="tactile-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#27282E] bg-[#121315] text-[#9CA0AB] hover:border-[#363842] hover:text-[#F5F5F0]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <select
              aria-label="Selecionar FII B"
              value={tickerB}
              onChange={(e) => setTickerB(e.target.value)}
              className="rounded-xl border border-[#38BDF8]/40 bg-[#0E0F11] px-3 py-1.5 text-xs font-semibold text-[#F5F5F0] focus:border-[#38BDF8] focus:outline-none"
            >
              {sortedAssets.map((a) => (
                <option key={a.ticker} value={a.ticker}>
                  {cleanTicker(a.ticker)} ({SEGMENT_SHORT_LABELS[a.segmento] ?? a.segmento})
                </option>
              ))}
            </select>
          </div>
        </div>

        {assetA && assetB && (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Normalized Real Return Curve */}
            <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F5F5F0]">
                  Curva de Retorno Real Normalizada ({period})
                </span>
                <div className="flex items-center gap-4 font-mono-num">
                  <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    {cleanTicker(assetA.ticker)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                    <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                    {cleanTicker(assetB.ticker)}
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                {loadingCompare && compareSeries.length === 0 ? (
                  <div className="h-full w-full animate-pulse rounded-lg bg-[#16171B]" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={compareSeries}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="#27282E"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        stroke="#9CA0AB"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        stroke="#9CA0AB"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                        width={44}
                      />
                      <ReferenceLine y={0} stroke="#52565E" strokeDasharray="3 3" />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0)
                            return null;
                          const pt = payload[0]?.payload as {
                            date: string;
                            realA: number;
                            realB: number;
                          };
                          return (
                            <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-2.5 text-xs shadow-xl">
                              <p className="mb-1 font-mono-num font-semibold text-[#F5F5F0]">
                                {pt.date}
                              </p>
                              <div className="space-y-0.5 font-mono-num tabular-nums">
                                <div className="flex justify-between gap-4">
                                  <span className="text-[#10B981]">
                                    {cleanTicker(assetA.ticker)}
                                  </span>
                                  <span className="text-[#F5F5F0]">
                                    {formatNumber(pt.realA, 2)}%
                                  </span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span className="text-[#38BDF8]">
                                    {cleanTicker(assetB.ticker)}
                                  </span>
                                  <span className="text-[#F5F5F0]">
                                    {formatNumber(pt.realB, 2)}%
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="realA"
                        stroke="#10B981"
                        strokeWidth={2.2}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="realB"
                        stroke="#38BDF8"
                        strokeWidth={2.2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Side-by-side Metrics Table */}
            <div className="overflow-hidden rounded-xl border border-[#27282E] bg-[#0E0F11] lg:col-span-5">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#27282E] bg-[#121315] text-[#9CA0AB]">
                    <th className="px-3.5 py-2.5 text-left font-medium">
                      Métrica
                    </th>
                    <th className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#10B981]">
                      {cleanTicker(assetA.ticker)}
                    </th>
                    <th className="px-3.5 py-2.5 text-right font-mono-num font-semibold text-[#38BDF8]">
                      {cleanTicker(assetB.ticker)}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27282E]/70">
                  {compareRows.map((row) => (
                    <tr key={row.label} className="hover:bg-[#16171B]/60">
                      <td className="px-3.5 py-2 text-[#9CA0AB]">{row.label}</td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right font-mono-num tabular-nums",
                          row.winner === "A"
                            ? "font-semibold text-[#10B981]"
                            : "text-[#F5F5F0]"
                        )}
                      >
                        {row.valA}
                      </td>
                      <td
                        className={cn(
                          "px-3.5 py-2 text-right font-mono-num tabular-nums",
                          row.winner === "B"
                            ? "font-semibold text-[#38BDF8]"
                            : "text-[#F5F5F0]"
                        )}
                      >
                        {row.valB}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

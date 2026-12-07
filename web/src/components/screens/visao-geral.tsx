"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Calculator,
  Percent,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  ALL_SEGMENTS,
  buildNominalVsRealSeries,
  cleanTicker,
  cn,
  computeDashboardInsights,
  formatCurrencyBRL,
  formatNumber,
  formatPercent,
  getAssetReturnByPeriod,
  getSegmentColor,
  SEGMENT_SHORT_LABELS,
} from "@/lib/utils";
import type {
  AssetMetric,
  MacroPoint,
  PeriodKey,
  SegmentMacroCorr,
  WeeklyTimeseriesPoint,
} from "@/lib/schemas";
import { InsightBanner } from "@/components/ui/insight-banner";
import { SmartTooltip } from "@/components/ui/smart-tooltip";

interface VisaoGeralProps {
  assets: AssetMetric[];
  macro: MacroPoint[];
  macroCorr: SegmentMacroCorr[];
  weeklyTimeseries: WeeklyTimeseriesPoint[];
  period: PeriodKey;
  segmentFilter: string | null;
  onSegmentFilterChange: (segment: string | null) => void;
}

const SIM_AMOUNTS = [1000, 10000, 50000, 100000] as const;
const SIM_PERIODS: PeriodKey[] = ["1A", "3A", "5A"];

export function VisaoGeral({
  assets,
  macro,
  macroCorr,
  weeklyTimeseries,
  period,
  segmentFilter,
  onSegmentFilterChange,
}: VisaoGeralProps) {
  const [selectedSegments, setSelectedSegments] = useState<string[]>(() =>
    segmentFilter ? [segmentFilter] : [...ALL_SEGMENTS]
  );
  const [showSelic, setShowSelic] = useState(true);
  const [showIpca, setShowIpca] = useState(true);
  const [showIpca6, setShowIpca6] = useState(true);

  // Simulator state
  const sortedAssets = useMemo(
    () => [...assets].sort((a, b) => a.ticker.localeCompare(b.ticker)),
    [assets]
  );
  const [simTicker, setSimTicker] = useState<string>(() => {
    const hglg = assets.find((a) => cleanTicker(a.ticker) === "HGLG11");
    return hglg?.ticker ?? assets[0]?.ticker ?? "";
  });
  const [simPeriod, setSimPeriod] = useState<PeriodKey>(period);
  const [simAmount, setSimAmount] = useState<number>(10000);

  useEffect(() => {
    setSimPeriod(period);
  }, [period]);

  useEffect(() => {
    if (segmentFilter) {
      setSelectedSegments([segmentFilter]);
    } else {
      setSelectedSegments([...ALL_SEGMENTS]);
    }
  }, [segmentFilter]);

  useEffect(() => {
    if (!simTicker && sortedAssets.length > 0) {
      const hglg = sortedAssets.find((a) => cleanTicker(a.ticker) === "HGLG11");
      setSimTicker(hglg?.ticker ?? sortedAssets[0].ticker);
    }
  }, [simTicker, sortedAssets]);

  const toggleSegment = (seg: string) => {
    setSelectedSegments((prev) => {
      let next: string[];
      if (prev.includes(seg)) {
        if (prev.length === 1) return prev;
        next = prev.filter((s) => s !== seg);
      } else {
        next = [...prev, seg];
      }
      if (next.length === 1) {
        onSegmentFilterChange(next[0]);
      } else if (next.length === ALL_SEGMENTS.length) {
        onSegmentFilterChange(null);
      }
      return next;
    });
  };

  const chartData = useMemo(
    () =>
      buildNominalVsRealSeries(weeklyTimeseries, macro, period, selectedSegments),
    [weeklyTimeseries, macro, period, selectedSegments]
  );

  const simMacro = useMemo(
    () => buildNominalVsRealSeries(weeklyTimeseries, macro, simPeriod, []),
    [weeklyTimeseries, macro, simPeriod]
  );

  const simAsset = useMemo(
    () => assets.find((a) => a.ticker === simTicker) ?? sortedAssets[0],
    [assets, simTicker, sortedAssets]
  );

  const simResults = useMemo(() => {
    if (!simAsset) return null;
    const { nominal, real, spreadIpca6 } = getAssetReturnByPeriod(
      simAsset,
      simPeriod
    );
    const nominalValue = simAmount * (1 + nominal);
    const realValue = simAmount * (1 + real);
    const selicValue = simAmount * (1 + simMacro.selicPeriodAccum);
    const ipcaErosion = nominalValue - realValue;
    const maxBar = Math.max(nominalValue, realValue, selicValue, simAmount, 1);

    return {
      nominal,
      real,
      spreadIpca6,
      nominalValue,
      realValue,
      selicValue,
      selicReturn: simMacro.selicPeriodAccum,
      ipcaAccum: simMacro.ipcaPeriodAccum,
      ipcaErosion,
      maxBar,
    };
  }, [simAsset, simPeriod, simAmount, simMacro]);

  const filteredAssets = useMemo(
    () => assets.filter((a) => selectedSegments.includes(a.segmento)),
    [assets, selectedSegments]
  );

  const avgRealReturn = useMemo(() => {
    if (filteredAssets.length === 0) return 0;
    const sum = filteredAssets.reduce(
      (acc, a) => acc + getAssetReturnByPeriod(a, period).real,
      0
    );
    return sum / filteredAssets.length;
  }, [filteredAssets, period]);

  const anomalyAssets = useMemo(
    () => assets.filter((a) => a.is_dy_anomaly || a.dy_zscore > 2.0),
    [assets]
  );

  const insights = useMemo(
    () =>
      computeDashboardInsights(
        assets,
        macroCorr,
        period,
        chartData.ipcaPeriodAccum,
        chartData.selicLatest
      ),
    [assets, macroCorr, period, chartData.ipcaPeriodAccum, chartData.selicLatest]
  );

  return (
    <div className="space-y-6">
      <InsightBanner
        text={insights.overview}
        tone={avgRealReturn >= 0 ? "positive" : "warning"}
      />

      {/* 4 KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-hover rounded-xl border border-[#27282E] bg-[#16171B] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA0AB]">
            <span>Selic Meta Atual</span>
            <Percent className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-2xl font-semibold tracking-tight text-[#F5F5F0] tabular-nums">
            {formatPercent(chartData.selicLatest, 2)}
          </p>
          <p className="mt-1 text-xs text-[#9CA0AB]">
            Taxa livre de risco (BCB SGS 432)
          </p>
        </div>

        <div className="surface-hover rounded-xl border border-[#27282E] bg-[#16171B] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA0AB]">
            <span>IPCA Acumulado ({period})</span>
            <TrendingUp className="h-4 w-4 text-[#9CA0AB]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-2xl font-semibold tracking-tight text-[#F5F5F0] tabular-nums">
            {formatPercent(chartData.ipcaPeriodAccum, 2)}
          </p>
          <p className="mt-1 text-xs text-[#9CA0AB]">
            Corrosão inflacionária no período
          </p>
        </div>

        <div className="surface-hover rounded-xl border border-[#27282E] bg-[#16171B] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA0AB]">
            <span className="inline-flex items-center gap-1.5">
              Retorno Real Médio ({period})
              <SmartTooltip term="Retorno Real" />
            </span>
            {avgRealReturn >= 0 ? (
              <TrendingUp className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            ) : (
              <TrendingDown className="h-4 w-4 text-[#EF4444]" aria-hidden="true" />
            )}
          </div>
          <p
            className={cn(
              "mt-3 font-mono-num text-2xl font-semibold tracking-tight tabular-nums",
              avgRealReturn >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
            )}
          >
            {formatPercent(avgRealReturn, 2, true)}
          </p>
          <p className="mt-1 text-xs text-[#9CA0AB]">
            Média de {filteredAssets.length} FIIs selecionados
          </p>
        </div>

        <div className="surface-hover rounded-xl border border-[#27282E] bg-[#16171B] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#9CA0AB]">
            <span className="inline-flex items-center gap-1.5">
              Alertas Z-Score
              <SmartTooltip term="Z-Score" />
            </span>
            <AlertTriangle
              className={cn(
                "h-4 w-4",
                anomalyAssets.length > 0 ? "text-[#EF4444]" : "text-[#10B981]"
              )}
              aria-hidden="true"
            />
          </div>
          <p
            className={cn(
              "mt-3 font-mono-num text-2xl font-semibold tracking-tight tabular-nums",
              anomalyAssets.length > 0 ? "text-[#EF4444]" : "text-[#F5F5F0]"
            )}
          >
            {anomalyAssets.length}
          </p>
          <p className="mt-1 text-xs text-[#9CA0AB]">
            {anomalyAssets.length > 0
              ? `DY > 2σ em ${anomalyAssets.map((a) => cleanTicker(a.ticker)).join(", ")}`
              : "Nenhuma distorção extrema (> 2σ)"}
          </p>
        </div>
      </div>

      {/* Main Chart: Ilusão Nominal vs. Retorno Real */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#27282E] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F0] sm:text-lg">
              Ilusão Nominal vs. Retorno Real ({period})
            </h2>
            <p className="mt-1 text-xs text-[#9CA0AB] sm:text-sm">
              Total Return acumulado da cesta semanal de FIIs antes e depois de descontar o IPCA, comparado ao CDI/Selic e NTN-B (IPCA + 6%).
            </p>
          </div>

          {/* Segment Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            {ALL_SEGMENTS.map((seg) => {
              const active = selectedSegments.includes(seg);
              const color = getSegmentColor(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() => toggleSegment(seg)}
                  aria-pressed={active}
                  className={cn(
                    "tactile-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]",
                    active
                      ? "border-[#27282E] bg-[#1D1F25] text-[#F5F5F0]"
                      : "border-[#27282E]/60 bg-transparent text-[#646873] hover:text-[#9CA0AB]"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: active ? color : "#52565E",
                    }}
                    aria-hidden="true"
                  />
                  <span>{SEGMENT_SHORT_LABELS[seg] ?? seg}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Series Toggles & End Values */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-2 text-[#F5F5F0]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
              FIIs Nominal:{" "}
              <strong className="font-mono-num tabular-nums text-[#F59E0B]">
                {formatPercent(chartData.fiiNominalEnd, 1, true)}
              </strong>
            </span>
            <span className="inline-flex items-center gap-2 text-[#F5F5F0]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#00A86B]" />
              FIIs Real (IPCA):{" "}
              <strong className="font-mono-num tabular-nums text-[#10B981]">
                {formatPercent(chartData.fiiRealEnd, 1, true)}
              </strong>
            </span>
            {showIpca6 && (
              <span className="inline-flex items-center gap-2 text-[#F5F5F0]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#A78BFA]" />
                IPCA + 6% a.a.:{" "}
                <strong className="font-mono-num tabular-nums text-[#A78BFA]">
                  {formatPercent(chartData.ipcaPlus6PeriodAccum, 1, true)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowIpca6((v) => !v)}
              aria-pressed={showIpca6}
              className={cn(
                "tactile-press rounded-lg border px-2.5 py-1 text-xs font-medium",
                showIpca6
                  ? "border-[#A78BFA]/40 bg-[#A78BFA]/10 text-[#A78BFA]"
                  : "border-[#27282E] text-[#9CA0AB]"
              )}
            >
              IPCA + 6% (NTN-B)
            </button>
            <button
              type="button"
              onClick={() => setShowSelic((v) => !v)}
              aria-pressed={showSelic}
              className={cn(
                "tactile-press rounded-lg border px-2.5 py-1 text-xs font-medium",
                showSelic
                  ? "border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]"
                  : "border-[#27282E] text-[#9CA0AB]"
              )}
            >
              CDI / Selic
            </button>
            <button
              type="button"
              onClick={() => setShowIpca((v) => !v)}
              aria-pressed={showIpca}
              className={cn(
                "tactile-press rounded-lg border px-2.5 py-1 text-xs font-medium",
                showIpca
                  ? "border-[#9CA0AB]/40 bg-[#9CA0AB]/10 text-[#F5F5F0]"
                  : "border-[#27282E] text-[#9CA0AB]"
              )}
            >
              IPCA
            </button>
          </div>
        </div>

        {/* Recharts AreaChart */}
        <div className="mt-5 h-[340px] w-full sm:h-[380px]">
          {chartData.series.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#27282E] text-sm text-[#9CA0AB]">
              Nenhum dado disponível para os filtros selecionados.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData.series}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradReal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00A86B" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#00A86B" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradNominal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#27282E"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#9CA0AB"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                />
                <YAxis
                  stroke="#9CA0AB"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                  width={48}
                />
                <ReferenceLine y={0} stroke="#52565E" strokeDasharray="3 3" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0]?.payload as {
                      date: string;
                      fiiNominal: number;
                      fiiReal: number;
                      ipcaCum: number;
                      ipcaPlus6Cum: number;
                      selicCum: number;
                    };
                    return (
                      <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3 text-xs shadow-xl shadow-black/60">
                        <p className="mb-2 font-mono-num font-semibold text-[#F5F5F0]">
                          {pt.date}
                        </p>
                        <div className="space-y-1 font-mono-num tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#F59E0B]">FIIs Nominal</span>
                            <span className="font-semibold text-[#F5F5F0]">
                              {formatNumber(pt.fiiNominal, 2)}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#10B981]">FIIs Real (IPCA)</span>
                            <span className="font-semibold text-[#10B981]">
                              {formatNumber(pt.fiiReal, 2)}%
                            </span>
                          </div>
                          {showIpca6 && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#A78BFA]">IPCA + 6% (NTN-B)</span>
                              <span className="text-[#A78BFA]">
                                {formatNumber(pt.ipcaPlus6Cum, 2)}%
                              </span>
                            </div>
                          )}
                          {showSelic && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#38BDF8]">CDI / Selic</span>
                              <span className="text-[#F5F5F0]">
                                {formatNumber(pt.selicCum, 2)}%
                              </span>
                            </div>
                          )}
                          {showIpca && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#9CA0AB]">IPCA Acum.</span>
                              <span className="text-[#9CA0AB]">
                                {formatNumber(pt.ipcaCum, 2)}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="fiiNominal"
                  name="FIIs Nominal"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fill="url(#gradNominal)"
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="fiiReal"
                  name="FIIs Real (IPCA)"
                  stroke="#10B981"
                  strokeWidth={2.25}
                  fill="url(#gradReal)"
                  dot={false}
                  isAnimationActive={false}
                />
                {showIpca6 && (
                  <Area
                    type="monotone"
                    dataKey="ipcaPlus6Cum"
                    name="IPCA + 6% (NTN-B)"
                    stroke="#A78BFA"
                    strokeWidth={1.75}
                    strokeDasharray="6 3"
                    fill="none"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                {showSelic && (
                  <Area
                    type="monotone"
                    dataKey="selicCum"
                    name="CDI / Selic"
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                {showIpca && (
                  <Area
                    type="monotone"
                    dataKey="ipcaCum"
                    name="IPCA"
                    stroke="#A1A1AA"
                    strokeWidth={1.5}
                    strokeDasharray="2 3"
                    fill="none"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Simulador Poder de Compra Real */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#27282E] pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F0] sm:text-lg">
              <Calculator className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              Simulador Poder de Compra Real
            </h2>
            <p className="mt-1 text-xs text-[#9CA0AB] sm:text-sm">
              Se você tivesse investido{" "}
              <strong className="font-mono-num text-[#F5F5F0]">
                {formatCurrencyBRL(simAmount)}
              </strong>{" "}
              em{" "}
              <strong className="font-mono-num text-[#10B981]">
                {simAsset ? cleanTicker(simAsset.ticker) : "..."}
              </strong>{" "}
              há <strong className="text-[#F5F5F0]">{simPeriod}</strong>, quanto teria em valor nominal versus poder de compra real?
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="sim-ticker-select">
              Selecionar FII para simulação
            </label>
            <select
              id="sim-ticker-select"
              value={simTicker}
              onChange={(e) => setSimTicker(e.target.value)}
              className="rounded-xl border border-[#27282E] bg-[#0E0F11] px-3 py-1.5 text-xs font-medium text-[#F5F5F0] focus:border-[#10B981] focus:outline-none focus:ring-1 focus:ring-[#10B981]"
            >
              {sortedAssets.map((a) => (
                <option key={a.ticker} value={a.ticker}>
                  {cleanTicker(a.ticker)} - {a.nome}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-[#27282E] bg-[#0E0F11] p-1">
              {SIM_PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSimPeriod(p)}
                  aria-pressed={simPeriod === p}
                  className={cn(
                    "tactile-press rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums",
                    simPeriod === p
                      ? "border border-[#00A86B]/40 bg-[#16171B] text-[#10B981]"
                      : "text-[#9CA0AB] hover:text-[#F5F5F0]"
                  )}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-[#27282E] bg-[#0E0F11] p-1">
              {SIM_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSimAmount(amt)}
                  aria-pressed={simAmount === amt}
                  className={cn(
                    "tactile-press rounded-lg px-2.5 py-1 font-mono-num text-xs font-medium tabular-nums",
                    simAmount === amt
                      ? "bg-[#1D1F25] text-[#F5F5F0]"
                      : "text-[#9CA0AB] hover:text-[#F5F5F0]"
                  )}
                >
                  {amt >= 1000 ? `${amt / 1000}k` : amt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {simResults && simAsset && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Nominal Card */}
              <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
                <div className="flex items-center justify-between text-xs text-[#9CA0AB]">
                  <span>Valor Nominal</span>
                  <span className="font-mono-num font-semibold text-[#F59E0B] tabular-nums">
                    {formatPercent(simResults.nominal, 2, true)}
                  </span>
                </div>
                <p className="mt-2 font-mono-num text-2xl font-semibold text-[#F5F5F0] tabular-nums">
                  {formatCurrencyBRL(simResults.nominalValue)}
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#16171B]">
                  <div
                    className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(4, (simResults.nominalValue / simResults.maxBar) * 100))}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#9CA0AB]">
                  Retorno bruto com proventos reinvestidos
                </p>
              </div>

              {/* Real Purchasing Power Card */}
              <div className="rounded-xl border border-[#00A86B]/30 bg-[#0E0F11] p-4">
                <div className="flex items-center justify-between text-xs text-[#9CA0AB]">
                  <span>Poder de Compra Real</span>
                  <span
                    className={cn(
                      "font-mono-num font-semibold tabular-nums",
                      simResults.real >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                    )}
                  >
                    {formatPercent(simResults.real, 2, true)}
                  </span>
                </div>
                <p
                  className={cn(
                    "mt-2 font-mono-num text-2xl font-semibold tabular-nums",
                    simResults.real >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                  )}
                >
                  {formatCurrencyBRL(simResults.realValue)}
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#16171B]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      simResults.real >= 0 ? "bg-[#10B981]" : "bg-[#EF4444]"
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(4, (simResults.realValue / simResults.maxBar) * 100))}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#9CA0AB]">
                  Deflacionado pelo IPCA acumulado ({formatPercent(simResults.ipcaAccum, 1)})
                </p>
              </div>

              {/* CDI / Selic Card */}
              <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
                <div className="flex items-center justify-between text-xs text-[#9CA0AB]">
                  <span>CDI / Selic ({simPeriod})</span>
                  <span className="font-mono-num font-semibold text-[#38BDF8] tabular-nums">
                    {formatPercent(simResults.selicReturn, 2, true)}
                  </span>
                </div>
                <p className="mt-2 font-mono-num text-2xl font-semibold text-[#38BDF8] tabular-nums">
                  {formatCurrencyBRL(simResults.selicValue)}
                </p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#16171B]">
                  <div
                    className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(4, (simResults.selicValue / simResults.maxBar) * 100))}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#9CA0AB]">
                  Benchmark livre de risco acumulado no período
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#27282E] bg-[#121315] px-4 py-3 text-xs text-[#9CA0AB]">
              <span>
                Corrosão inflacionária sobre o valor nominal:{" "}
                <strong className="font-mono-num text-[#F5F5F0] tabular-nums">
                  {formatCurrencyBRL(simResults.ipcaErosion)}
                </strong>
              </span>
              <span>
                Spread Real vs. IPCA + 6% (NTN-B):{" "}
                <strong
                  className={cn(
                    "font-mono-num tabular-nums",
                    simResults.spreadIpca6 >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                  )}
                >
                  {formatPercent(simResults.spreadIpca6, 2, true)}
                </strong>
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

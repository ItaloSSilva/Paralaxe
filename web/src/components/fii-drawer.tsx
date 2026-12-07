"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  Clock,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { loadTickerTimeseries } from "@/lib/data-loader";
import type {
  AssetMetric,
  PeriodKey,
  TickerTimeseriesPoint,
} from "@/lib/schemas";
import {
  buildMonthlyDividends,
  buildRebasedTickerSeries,
  cleanTicker,
  cn,
  formatCompactBRL,
  formatCurrencyBRL,
  formatNumber,
  formatPercent,
  getAssetReturnByPeriod,
  getSegmentColor,
  SEGMENT_SHORT_LABELS,
} from "@/lib/utils";

interface FiiDrawerProps {
  asset: AssetMetric | null;
  period: PeriodKey;
  onClose: () => void;
}

const EASE_OUT_EXPO = [0.23, 1, 0.32, 1] as const;
const DRAWER_PERIODS: PeriodKey[] = ["1A", "3A", "5A"];

export function FiiDrawer({ asset, period, onClose }: FiiDrawerProps) {
  const [drawerPeriod, setDrawerPeriod] = useState<PeriodKey>(period);
  const [series, setSeries] = useState<TickerTimeseriesPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDrawerPeriod(period);
  }, [period]);

  useEffect(() => {
    if (!asset) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    loadTickerTimeseries(asset.ticker)
      .then((data) => {
        if (!cancelled) {
          setSeries(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar a série do ativo."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [asset, onClose]);

  const rebased = useMemo(
    () => buildRebasedTickerSeries(series, drawerPeriod),
    [series, drawerPeriod]
  );

  const monthlyDividends = useMemo(
    () => buildMonthlyDividends(series, 24),
    [series]
  );

  const retryLoad = () => {
    if (!asset) return;
    setLoading(true);
    setError(null);
    loadTickerTimeseries(asset.ticker)
      .then(setSeries)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar a série do ativo."
        )
      )
      .finally(() => setLoading(false));
  };

  return (
    <AnimatePresence>
      {asset && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-fii-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-[#27282E] bg-[#0E0F11] shadow-2xl shadow-black/80"
          >
            {/* Header */}
            <div className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-[#27282E] bg-[#121315]/95 px-5 py-4 backdrop-blur-sm sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    id="drawer-fii-title"
                    className="font-mono-num text-xl font-bold tracking-tight text-[#F5F5F0]"
                  >
                    {cleanTicker(asset.ticker)}
                  </h2>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#27282E] bg-[#16171B] px-2.5 py-0.5 text-[11px] font-medium text-[#F5F5F0]"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: getSegmentColor(asset.segmento) }}
                    />
                    {SEGMENT_SHORT_LABELS[asset.segmento] ?? asset.segmento}
                  </span>
                  <span className="rounded-full border border-[#27282E] bg-[#0E0F11] px-2.5 py-0.5 text-[11px] text-[#9CA0AB]">
                    {asset.risco_perfil}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#9CA0AB]">{asset.nome}</p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar painel do FII"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#27282E] bg-[#16171B] text-[#9CA0AB] transition-transform duration-150 hover:border-[#363842] hover:text-[#F5F5F0] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 p-5 sm:p-6">
              {/* Top Summary Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3">
                  <span className="text-[11px] text-[#9CA0AB]">Cota Atual</span>
                  <p className="mt-1 font-mono-num text-base font-semibold text-[#F5F5F0] tabular-nums">
                    {formatCurrencyBRL(asset.latest_price)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3">
                  <span className="text-[11px] text-[#9CA0AB]">
                    Ret. Real ({drawerPeriod})
                  </span>
                  <p
                    className={cn(
                      "mt-1 font-mono-num text-base font-semibold tabular-nums",
                      getAssetReturnByPeriod(asset, drawerPeriod).real >= 0
                        ? "text-[#10B981]"
                        : "text-[#EF4444]"
                    )}
                  >
                    {formatPercent(
                      getAssetReturnByPeriod(asset, drawerPeriod).real,
                      2,
                      true
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3">
                  <span className="text-[11px] text-[#9CA0AB]">DY 12m</span>
                  <p className="mt-1 font-mono-num text-base font-semibold text-[#F5F5F0] tabular-nums">
                    {formatPercent(asset.dy_12m, 2)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3">
                  <span className="text-[11px] text-[#9CA0AB]">Sharpe</span>
                  <p
                    className={cn(
                      "mt-1 font-mono-num text-base font-semibold tabular-nums",
                      asset.sharpe_ratio >= 0
                        ? "text-[#10B981]"
                        : "text-[#9CA0AB]"
                    )}
                  >
                    {formatNumber(asset.sharpe_ratio, 2)}
                  </p>
                </div>
              </div>

              {/* Quality, Liquidity, Drawdown Recovery & Spreads */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9CA0AB]">
                    <Activity className="h-3.5 w-3.5 text-[#38BDF8]" />
                    <span>Estabilidade Div. (CV 12m)</span>
                  </div>
                  <p className="mt-1.5 font-mono-num text-base font-semibold text-[#F5F5F0] tabular-nums">
                    {formatPercent(asset.div_cv_12m, 1)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9CA0AB]">
                    Liquidez 30d:{" "}
                    <strong className="font-mono-num text-[#F5F5F0]">
                      {formatCompactBRL(asset.avg_daily_liquidity_30d)}/dia
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9CA0AB]">
                    <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
                    <span>Recuperação de Drawdown</span>
                  </div>
                  <p className="mt-1.5 font-mono-num text-base font-semibold text-[#F5F5F0] tabular-nums">
                    {asset.is_recovered && asset.recovery_days !== null
                      ? `${asset.recovery_days} dias`
                      : "Em recuperação"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9CA0AB]">
                    Max DD histórico:{" "}
                    <strong className="font-mono-num text-[#EF4444]">
                      {formatPercent(asset.max_drawdown, 2)}
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-[#27282E] bg-[#16171B] p-3.5">
                  <span className="text-[11px] text-[#9CA0AB]">
                    Spread Real vs. IPCA + 6%
                  </span>
                  <div className="mt-1.5 space-y-0.5 font-mono-num text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#9CA0AB]">1A</span>
                      <span
                        className={
                          asset.spread_real_ipca6_1a >= 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                        }
                      >
                        {formatPercent(asset.spread_real_ipca6_1a, 2, true)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9CA0AB]">3A</span>
                      <span
                        className={
                          asset.spread_real_ipca6_3a >= 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                        }
                      >
                        {formatPercent(asset.spread_real_ipca6_3a, 2, true)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9CA0AB]">5A</span>
                      <span
                        className={
                          asset.spread_real_ipca6_5a >= 0
                            ? "text-[#10B981]"
                            : "text-[#EF4444]"
                        }
                      >
                        {formatPercent(asset.spread_real_ipca6_5a, 2, true)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Z-Score Explanation */}
              <div
                className={cn(
                  "rounded-xl border p-4 text-xs",
                  asset.is_dy_anomaly || asset.dy_zscore > 2.0
                    ? "border-[#EF4444]/40 bg-[#EF4444]/[0.07]"
                    : "border-[#27282E] bg-[#16171B]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-[#F5F5F0]">
                    {asset.is_dy_anomaly || asset.dy_zscore > 2.0 ? (
                      <AlertTriangle className="h-4 w-4 text-[#EF4444]" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                    )}
                    Diagnóstico Z-Score de Dividend Yield
                  </span>
                  <span className="font-mono-num font-bold text-[#F5F5F0] tabular-nums">
                    {asset.dy_zscore > 0 ? "+" : ""}
                    {formatNumber(asset.dy_zscore, 2)}σ
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[#9CA0AB]">
                  O DY 12m de{" "}
                  <strong className="font-mono-num text-[#F5F5F0]">
                    {formatPercent(asset.dy_12m, 2)}
                  </strong>{" "}
                  está a{" "}
                  <strong className="font-mono-num text-[#F5F5F0]">
                    {formatNumber(asset.dy_zscore, 2)} desvios-padrão
                  </strong>{" "}
                  da média do segmento ({formatPercent(asset.segment_dy_mean, 2)}{" "}
                  ± {formatPercent(asset.segment_dy_std, 2)}).{" "}
                  {asset.is_dy_anomaly || asset.dy_zscore > 2.0
                    ? "Acima de +2,0σ indica possível distorção por queda acentuada da cota ou pagamento não recorrente."
                    : "Dentro da faixa estatística esperada para o segmento."}
                </p>
              </div>

              {/* On-demand Charts */}
              {loading ? (
                <div className="space-y-4">
                  <div className="h-56 animate-pulse rounded-xl border border-[#27282E] bg-[#16171B]" />
                  <div className="h-44 animate-pulse rounded-xl border border-[#27282E] bg-[#16171B]" />
                  <div className="h-44 animate-pulse rounded-xl border border-[#27282E] bg-[#16171B]" />
                </div>
              ) : error ? (
                <div className="rounded-xl border border-[#EF4444]/40 bg-[#16171B] p-5 text-center">
                  <p className="text-xs text-[#9CA0AB]">{error}</p>
                  <button
                    type="button"
                    onClick={retryLoad}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#27282E] bg-[#1D1F25] px-3 py-1.5 text-xs font-medium text-[#F5F5F0] active:scale-[0.97]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Tentar novamente
                  </button>
                </div>
              ) : (
                <>
                  {/* Chart 1: Individual Real vs Nominal */}
                  <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F5F5F0]">
                          Retorno Nominal vs. Real ({drawerPeriod})
                        </h3>
                        <p className="text-[11px] text-[#9CA0AB]">
                          Total Return acumulado do ativo vs. IPCA + 6% a.a.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[#27282E] bg-[#0E0F11] p-0.5">
                        {DRAWER_PERIODS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setDrawerPeriod(p)}
                            className={cn(
                              "rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums active:scale-[0.97]",
                              drawerPeriod === p
                                ? "bg-[#16171B] text-[#10B981]"
                                : "text-[#9CA0AB] hover:text-[#F5F5F0]"
                            )}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={rebased}
                          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient
                              id="drawerGradReal"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#10B981"
                                stopOpacity={0.25}
                              />
                              <stop
                                offset="95%"
                                stopColor="#10B981"
                                stopOpacity={0}
                              />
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
                            width={42}
                          />
                          <ReferenceLine y={0} stroke="#52565E" strokeDasharray="3 3" />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0)
                                return null;
                              const pt = payload[0]?.payload as {
                                date: string;
                                nominal: number;
                                real: number;
                                ipcaPlus6: number;
                              };
                              return (
                                <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-2.5 text-[11px] shadow-xl">
                                  <p className="mb-1 font-mono-num font-semibold text-[#F5F5F0]">
                                    {pt.date}
                                  </p>
                                  <div className="space-y-0.5 font-mono-num tabular-nums">
                                    <div className="flex justify-between gap-3">
                                      <span className="text-[#F59E0B]">Nominal</span>
                                      <span className="text-[#F5F5F0]">
                                        {formatNumber(pt.nominal, 2)}%
                                      </span>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                      <span className="text-[#10B981]">Real</span>
                                      <span className="text-[#10B981]">
                                        {formatNumber(pt.real, 2)}%
                                      </span>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                      <span className="text-[#A78BFA]">IPCA + 6%</span>
                                      <span className="text-[#A78BFA]">
                                        {formatNumber(pt.ipcaPlus6, 2)}%
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="nominal"
                            stroke="#F59E0B"
                            strokeWidth={1.75}
                            fill="none"
                            dot={false}
                            isAnimationActive={false}
                          />
                          <Area
                            type="monotone"
                            dataKey="real"
                            stroke="#10B981"
                            strokeWidth={2}
                            fill="url(#drawerGradReal)"
                            dot={false}
                            isAnimationActive={false}
                          />
                          <Area
                            type="monotone"
                            dataKey="ipcaPlus6"
                            stroke="#A78BFA"
                            strokeWidth={1.4}
                            strokeDasharray="4 4"
                            fill="none"
                            dot={false}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  {/* Chart 2: Underwater Drawdown */}
                  <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-4">
                    <h3 className="text-sm font-semibold text-[#F5F5F0]">
                      Underwater Drawdown ({drawerPeriod})
                    </h3>
                    <p className="text-[11px] text-[#9CA0AB]">
                      Distância percentual abaixo do topo histórico em cada data.
                    </p>
                    <div className="mt-3 h-40 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={rebased}
                          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient
                              id="drawerGradDD"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#EF4444"
                                stopOpacity={0.28}
                              />
                              <stop
                                offset="95%"
                                stopColor="#EF4444"
                                stopOpacity={0.02}
                              />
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
                            width={42}
                          />
                          <ReferenceLine y={0} stroke="#52565E" />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0)
                                return null;
                              const pt = payload[0]?.payload as {
                                date: string;
                                drawdown: number;
                              };
                              return (
                                <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-2.5 text-[11px] shadow-xl">
                                  <p className="font-mono-num font-semibold text-[#F5F5F0]">
                                    {pt.date}
                                  </p>
                                  <p className="mt-0.5 font-mono-num text-[#EF4444] tabular-nums">
                                    Drawdown: {formatNumber(pt.drawdown, 2)}%
                                  </p>
                                </div>
                              );
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="drawdown"
                            stroke="#EF4444"
                            strokeWidth={1.75}
                            fill="url(#drawerGradDD)"
                            dot={false}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </section>

                  {/* Chart 3: Monthly Dividends */}
                  <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-4">
                    <h3 className="text-sm font-semibold text-[#F5F5F0]">
                      Dividendos Mensais por Cota (últimos 24 meses)
                    </h3>
                    <p className="text-[11px] text-[#9CA0AB]">
                      Proventos pagos por cota em R$ agrupados por mês.
                    </p>
                    <div className="mt-3 h-40 w-full">
                      {monthlyDividends.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-xs text-[#9CA0AB]">
                          Sem proventos registrados no período.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={monthlyDividends}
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
                              minTickGap={16}
                            />
                            <YAxis
                              stroke="#9CA0AB"
                              fontSize={10}
                              tickLine={false}
                              axisLine={false}
                              tickFormatter={(v: number) => `R$${v.toFixed(2)}`}
                              width={50}
                            />
                            <Tooltip
                              content={({ active, payload }) => {
                                if (!active || !payload || payload.length === 0)
                                  return null;
                                const pt = payload[0]?.payload as {
                                  month: string;
                                  dividendo: number;
                                };
                                return (
                                  <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-2.5 text-[11px] shadow-xl">
                                    <p className="font-mono-num font-semibold text-[#F5F5F0]">
                                      {pt.month}
                                    </p>
                                    <p className="mt-0.5 font-mono-num text-[#10B981] tabular-nums">
                                      Dividendo: {formatCurrencyBRL(pt.dividendo)}
                                    </p>
                                  </div>
                                );
                              }}
                            />
                            <Bar
                              dataKey="dividendo"
                              fill="#10B981"
                              radius={[4, 4, 0, 0]}
                              isAnimationActive={false}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

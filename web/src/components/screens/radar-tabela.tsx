"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Download,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  ALL_SEGMENTS,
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
import type { AssetMetric, PeriodKey, SegmentMacroCorr } from "@/lib/schemas";
import { InsightBanner } from "@/components/ui/insight-banner";
import { SmartTooltip } from "@/components/ui/smart-tooltip";

interface RadarTabelaProps {
  assets: AssetMetric[];
  macroCorr: SegmentMacroCorr[];
  period: PeriodKey;
  segmentFilter: string | null;
  onSegmentFilterChange: (segment: string | null) => void;
  onSelectAsset: (asset: AssetMetric) => void;
}

type SortKey = "real" | "dy" | "sharpe" | "drawdown" | "zscore";
type SortDir = "asc" | "desc";

function getCorrCellStyle(corr: number): string {
  if (corr >= 0.2) {
    return "border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]";
  }
  if (corr <= -0.15) {
    return "border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]";
  }
  if (corr >= 0.08) {
    return "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]";
  }
  return "border-[#27282E] bg-[#121315] text-[#9CA0AB]";
}

function escapeCsvField(val: string | number | boolean | null): string {
  if (val === null) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function RadarTabela({
  assets,
  macroCorr,
  period,
  segmentFilter,
  onSegmentFilterChange,
  onSelectAsset,
}: RadarTabelaProps) {
  const [query, setQuery] = useState("");
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("zscore");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (segmentFilter && a.segmento !== segmentFilter) return false;
      if (onlyAnomalies && !a.is_dy_anomaly && a.dy_zscore <= 2.0) return false;
      if (q) {
        const matchTicker = a.ticker.toLowerCase().includes(q);
        const matchName = a.nome.toLowerCase().includes(q);
        if (!matchTicker && !matchName) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let valA = 0;
      let valB = 0;
      switch (sortKey) {
        case "real":
          valA = getAssetReturnByPeriod(a, period).real;
          valB = getAssetReturnByPeriod(b, period).real;
          break;
        case "dy":
          valA = a.dy_12m;
          valB = b.dy_12m;
          break;
        case "sharpe":
          valA = a.sharpe_ratio;
          valB = b.sharpe_ratio;
          break;
        case "drawdown":
          valA = a.max_drawdown;
          valB = b.max_drawdown;
          break;
        case "zscore":
          valA = a.dy_zscore;
          valB = b.dy_zscore;
          break;
      }
      return sortDir === "desc" ? valB - valA : valA - valB;
    });
  }, [assets, query, segmentFilter, onlyAnomalies, sortKey, sortDir, period]);

  const handleExportCsv = () => {
    const headers = [
      "Ticker",
      "Nome",
      "Segmento",
      "Perfil",
      "Preco_BRL",
      `Retorno_Real_${period}_Pct`,
      `Retorno_Nominal_${period}_Pct`,
      `Spread_IPCA6_${period}_Pct`,
      "DY_12m_Pct",
      "CV_Dividendos_12m_Pct",
      "Sharpe",
      "Max_Drawdown_Pct",
      "Liquidez_Media_30d_BRL",
      "Recuperado",
      "Dias_Recuperacao",
      "DY_ZScore",
    ];

    const rows = filteredAndSorted.map((a) => {
      const ret = getAssetReturnByPeriod(a, period);
      return [
        cleanTicker(a.ticker),
        a.nome,
        a.segmento,
        a.risco_perfil,
        a.latest_price.toFixed(2),
        (ret.real * 100).toFixed(2),
        (ret.nominal * 100).toFixed(2),
        (ret.spreadIpca6 * 100).toFixed(2),
        (a.dy_12m * 100).toFixed(2),
        (a.div_cv_12m * 100).toFixed(2),
        a.sharpe_ratio.toFixed(2),
        (a.max_drawdown * 100).toFixed(2),
        a.avg_daily_liquidity_30d.toFixed(2),
        a.is_recovered ? "Sim" : "Nao",
        a.recovery_days ?? "",
        a.dy_zscore.toFixed(2),
      ]
        .map(escapeCsvField)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `paralaxe-fiis-${period.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const insights = useMemo(
    () => computeDashboardInsights(assets, macroCorr, period, 0, 0),
    [assets, macroCorr, period]
  );

  const hasAnomalies = assets.some((a) => a.is_dy_anomaly || a.dy_zscore > 2.0);

  const SortIndicator = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) {
      return <ArrowDownUp className="h-3.5 w-3.5 text-[#9CA0AB]/60" />;
    }
    return sortDir === "desc" ? (
      <ArrowDown className="h-3.5 w-3.5 text-[#10B981]" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-[#10B981]" />
    );
  };

  return (
    <div className="space-y-6">
      <InsightBanner
        text={insights.radar}
        tone={hasAnomalies ? "warning" : "positive"}
      />

      {/* Segment x Selic Correlation Heatmap */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-1 border-b border-[#27282E] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F0]">
              Correlação Segmento × Ciclos da Selic
            </h2>
            <p className="mt-0.5 text-xs text-[#9CA0AB]">
              Correlação mensal entre retorno do segmento, nível da taxa Selic e variação marginal (Δ Selic) em {macroCorr[0]?.months_count ?? 61} meses.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {macroCorr.map((seg) => {
            const color = getSegmentColor(seg.segmento);
            return (
              <div
                key={seg.segmento}
                className="rounded-xl border border-[#27282E] bg-[#0E0F11]/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F0]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {SEGMENT_SHORT_LABELS[seg.segmento] ?? seg.segmento}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                      seg.selic_cycle_sensitivity === "Direta"
                        ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                        : seg.selic_cycle_sensitivity === "Inversa"
                          ? "border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]"
                          : "border-[#27282E] bg-[#121315] text-[#9CA0AB]"
                    )}
                  >
                    {seg.selic_cycle_sensitivity}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div
                    className={cn(
                      "rounded-lg border p-2 text-center font-mono-num tabular-nums",
                      getCorrCellStyle(seg.corr_selic_level)
                    )}
                  >
                    <span className="block text-[10px] opacity-80">Nível Selic</span>
                    <span className="mt-0.5 block text-sm font-semibold">
                      {seg.corr_selic_level > 0 ? "+" : ""}
                      {formatNumber(seg.corr_selic_level, 2)}
                    </span>
                  </div>
                  <div
                    className={cn(
                      "rounded-lg border p-2 text-center font-mono-num tabular-nums",
                      getCorrCellStyle(seg.corr_selic_delta)
                    )}
                  >
                    <span className="block text-[10px] opacity-80">Δ Selic</span>
                    <span className="mt-0.5 block text-sm font-semibold">
                      {seg.corr_selic_delta > 0 ? "+" : ""}
                      {formatNumber(seg.corr_selic_delta, 2)}
                    </span>
                  </div>
                </div>

                <p className="mt-2.5 flex items-center justify-between text-[11px] text-[#9CA0AB]">
                  <span>Retorno mensal médio</span>
                  <span className="font-mono-num font-medium text-[#F5F5F0] tabular-nums">
                    {formatPercent(seg.avg_monthly_return, 2, true)}
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Radar de Anomalias & Tabela */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#27282E] pb-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F0] sm:text-lg">
                Radar de Anomalias & Métricas ({period})
                <SmartTooltip term="Value Trap" />
              </h2>
              <p className="mt-0.5 text-xs text-[#9CA0AB]">
                Clique em qualquer linha para abrir o raio-X do FII ou nos cabeçalhos numéricos para ordenar.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredAndSorted.length === 0}
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#27282E] bg-[#121315] px-3 py-1.5 text-xs font-medium text-[#F5F5F0] hover:border-[#363842] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                Exportar CSV
              </button>

              <button
                type="button"
                onClick={() => setOnlyAnomalies((v) => !v)}
                aria-pressed={onlyAnomalies}
                className={cn(
                  "tactile-press inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium",
                  onlyAnomalies
                    ? "border-[#EF4444]/50 bg-[#EF4444]/15 text-[#EF4444]"
                    : "border-[#27282E] bg-[#121315] text-[#9CA0AB] hover:text-[#F5F5F0]"
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Somente Alertas Z-Score
              </button>
            </div>
          </div>

          {/* Search & Segment Filters */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA0AB]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar ticker ou nome (ex: HGLG11)..."
                aria-label="Buscar ativo por ticker ou nome"
                className="w-full rounded-xl border border-[#27282E] bg-[#0E0F11] py-2 pr-3 pl-9 text-xs text-[#F5F5F0] placeholder-[#9CA0AB] focus:border-[#10B981] focus:outline-none focus:ring-1 focus:ring-[#10B981]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSegmentFilterChange(null)}
                className={cn(
                  "tactile-press rounded-full border px-3 py-1 text-xs font-medium",
                  segmentFilter === null
                    ? "border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981]"
                    : "border-[#27282E] text-[#9CA0AB] hover:text-[#F5F5F0]"
                )}
              >
                Todos ({assets.length})
              </button>
              {ALL_SEGMENTS.map((seg) => (
                <button
                  key={seg}
                  type="button"
                  onClick={() =>
                    onSegmentFilterChange(segmentFilter === seg ? null : seg)
                  }
                  className={cn(
                    "tactile-press rounded-full border px-3 py-1 text-xs font-medium",
                    segmentFilter === seg
                      ? "border-[#F5F5F0]/40 bg-[#121315] text-[#F5F5F0]"
                      : "border-[#27282E] text-[#9CA0AB] hover:text-[#F5F5F0]"
                  )}
                >
                  {SEGMENT_SHORT_LABELS[seg] ?? seg}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="mt-4 overflow-x-auto">
          {filteredAndSorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#27282E] py-12 text-center">
              <ShieldCheck
                className="mb-2 h-6 w-6 text-[#10B981]"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-[#F5F5F0]">
                Nenhum fundo encontrado para os filtros aplicados.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  onSegmentFilterChange(null);
                  setOnlyAnomalies(false);
                }}
                className="tactile-press mt-3 rounded-lg border border-[#27282E] bg-[#121315] px-3 py-1.5 text-xs font-medium text-[#F5F5F0] hover:border-[#363842]"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#27282E] text-[#9CA0AB]">
                  <th className="py-3 pr-4 font-medium">Ativo</th>
                  <th className="px-3 py-3 font-medium">Segmento</th>
                  <th className="px-3 py-3 text-right font-medium">Preço</th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("real")}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F5F0]"
                    >
                      <span>Ret. Real ({period})</span>
                      <SmartTooltip term="Retorno Real" />
                      <SortIndicator col="real" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("dy")}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F5F0]"
                    >
                      <span>DY 12m</span>
                      <SortIndicator col="dy" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("sharpe")}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F5F0]"
                    >
                      <span>Sharpe</span>
                      <SmartTooltip term="Sharpe" />
                      <SortIndicator col="sharpe" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("drawdown")}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F5F0]"
                    >
                      <span>Max DD</span>
                      <SmartTooltip term="Max Drawdown" />
                      <SortIndicator col="drawdown" />
                    </button>
                  </th>
                  <th className="py-3 pl-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("zscore")}
                      className="inline-flex items-center justify-end gap-1 hover:text-[#F5F5F0]"
                    >
                      <span>Z-Score</span>
                      <SmartTooltip term="Z-Score" />
                      <SortIndicator col="zscore" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27282E]/70">
                {filteredAndSorted.map((asset) => {
                  const { real } = getAssetReturnByPeriod(asset, period);
                  const isAnomaly = asset.is_dy_anomaly || asset.dy_zscore > 2.0;
                  const isElevated = !isAnomaly && asset.dy_zscore > 1.2;
                  const segColor = getSegmentColor(asset.segmento);

                  return (
                    <tr
                      key={asset.ticker}
                      tabIndex={0}
                      onClick={() => onSelectAsset(asset)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectAsset(asset);
                        }
                      }}
                      className={cn(
                        "cursor-pointer transition-colors duration-150 hover:bg-[#1D1F25]/70 focus-visible:bg-[#1D1F25]/80 focus-visible:outline-none",
                        isAnomaly && "bg-[#EF4444]/[0.04]"
                      )}
                    >
                      <td className="py-3 pr-4">
                        <div className="font-mono-num font-semibold text-[#F5F5F0]">
                          {cleanTicker(asset.ticker)}
                        </div>
                        <div className="max-w-[180px] truncate text-[11px] text-[#9CA0AB]">
                          {asset.nome}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#27282E] bg-[#0E0F11] px-2.5 py-0.5 text-[11px] text-[#F5F5F0]">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: segColor }}
                          />
                          {SEGMENT_SHORT_LABELS[asset.segmento] ?? asset.segmento}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-[#F5F5F0] tabular-nums">
                        {formatCurrencyBRL(asset.latest_price)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-3 text-right font-mono-num font-semibold tabular-nums",
                          real >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                        )}
                      >
                        {formatPercent(real, 2, true)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-[#F5F5F0] tabular-nums">
                        {formatPercent(asset.dy_12m, 2)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-3 text-right font-mono-num tabular-nums",
                          asset.sharpe_ratio >= 0
                            ? "text-[#10B981]"
                            : "text-[#9CA0AB]"
                        )}
                      >
                        {formatNumber(asset.sharpe_ratio, 2)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-[#EF4444] tabular-nums">
                        {formatPercent(asset.max_drawdown, 2)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num text-[11px] font-semibold tabular-nums",
                            isAnomaly
                              ? "border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]"
                              : isElevated
                                ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]"
                                : "border-[#27282E] bg-[#0E0F11] text-[#9CA0AB]"
                          )}
                        >
                          {isAnomaly && (
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          )}
                          {asset.dy_zscore > 0 ? "+" : ""}
                          {formatNumber(asset.dy_zscore, 2)}σ
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

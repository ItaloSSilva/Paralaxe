"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertCircle, RefreshCw } from "lucide-react";
import { loadParalaxeDataset, type ParalaxeDataset } from "@/lib/data-loader";
import type { AssetMetric, PeriodKey, TabKey } from "@/lib/schemas";
import { ALL_SEGMENTS } from "@/lib/utils";
import { Header } from "@/components/header";
import { ParalaxeLogo } from "@/components/paralaxe-logo";
import { FiiDrawer } from "@/components/fii-drawer";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { VisaoGeral } from "@/components/screens/visao-geral";
import { RiscoRetorno } from "@/components/screens/risco-retorno";
import { RadarTabela } from "@/components/screens/radar-tabela";
import { EngenhariaSql } from "@/components/screens/engenharia-sql";

interface ParalaxeAppProps {
  sqlSource: string;
}

const VALID_TABS = new Set<TabKey>([
  "visao-geral",
  "risco-retorno",
  "radar-tabela",
  "engenharia-sql",
]);
const VALID_PERIODS = new Set<PeriodKey>(["1A", "3A", "5A"]);
const VALID_SEGMENTS = new Set<string>(ALL_SEGMENTS);

export function ParalaxeApp({ sqlSource }: ParalaxeAppProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("visao-geral");
  const [period, setPeriod] = useState<PeriodKey>("5A");
  const [segmentFilter, setSegmentFilter] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<AssetMetric | null>(null);
  const [dataset, setDataset] = useState<ParalaxeDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const urlReadyRef = useRef(false);

  // Hydrate URL query params cleanly after mount to avoid SSR/hydration mismatch
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const aba = params.get("aba") as TabKey | null;
    const periodo = params.get("periodo") as PeriodKey | null;
    const segmento = params.get("segmento");

    if (aba && VALID_TABS.has(aba)) {
      setActiveTab(aba);
    }
    if (periodo && VALID_PERIODS.has(periodo)) {
      setPeriod(periodo);
    }
    if (segmento && VALID_SEGMENTS.has(segmento)) {
      setSegmentFilter(segmento);
    }
    urlReadyRef.current = true;
  }, []);

  // Sync URL query params when state changes
  useEffect(() => {
    if (!urlReadyRef.current) return;
    const params = new URLSearchParams(window.location.search);
    params.set("aba", activeTab);
    params.set("periodo", period);
    if (segmentFilter) {
      params.set("segmento", segmentFilter);
    } else {
      params.delete("segmento");
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", nextUrl);
  }, [activeTab, period, segmentFilter]);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadParalaxeDataset();
      setDataset(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao validar os dados do pipeline."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#0E0F11] text-[#F5F5F0]">
        <Header
          activeTab={activeTab}
          onTabChange={setActiveTab}
          period={period}
          onPeriodChange={setPeriod}
          metadata={dataset?.metadata}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <DashboardSkeleton />
          ) : error || !dataset ? (
            <div
              role="alert"
              className="mx-auto my-12 max-w-lg rounded-xl border border-[#EF4444]/40 bg-[#16171B] p-6 text-center"
            >
              <AlertCircle
                className="mx-auto h-8 w-8 text-[#EF4444]"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-base font-semibold text-[#F5F5F0]">
                Falha ao validar dados do pipeline
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9CA0AB]">
                {error ?? "Os arquivos JSON da camada Gold não puderam ser carregados."}
              </p>
              <button
                type="button"
                onClick={() => void fetchAll()}
                className="tactile-press mt-4 inline-flex items-center gap-2 rounded-xl border border-[#27282E] bg-[#1D1F25] px-4 py-2 text-xs font-medium text-[#F5F5F0] hover:border-[#363842]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Tentar novamente
              </button>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              >
                {activeTab === "visao-geral" && (
                  <VisaoGeral
                    assets={dataset.assets}
                    macro={dataset.macro}
                    macroCorr={dataset.macroCorr}
                    weeklyTimeseries={dataset.weeklyTimeseries}
                    period={period}
                    segmentFilter={segmentFilter}
                    onSegmentFilterChange={setSegmentFilter}
                  />
                )}
                {activeTab === "risco-retorno" && (
                  <RiscoRetorno
                    assets={dataset.assets}
                    macroCorr={dataset.macroCorr}
                    period={period}
                    segmentFilter={segmentFilter}
                    onSegmentFilterChange={setSegmentFilter}
                    onSelectAsset={setSelectedAsset}
                  />
                )}
                {activeTab === "radar-tabela" && (
                  <RadarTabela
                    assets={dataset.assets}
                    macroCorr={dataset.macroCorr}
                    period={period}
                    segmentFilter={segmentFilter}
                    onSegmentFilterChange={setSegmentFilter}
                    onSelectAsset={setSelectedAsset}
                  />
                )}
                {activeTab === "engenharia-sql" && (
                  <EngenhariaSql
                    sqlSource={sqlSource}
                    metadata={dataset.metadata}
                    qualityReport={dataset.qualityReport}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>

        <FiiDrawer
          asset={selectedAsset}
          period={period}
          onClose={() => setSelectedAsset(null)}
        />

        <footer className="border-t border-[#27282E] bg-[#121315] py-5">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#9CA0AB] sm:flex-row sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <ParalaxeLogo
                markClassName="h-5"
                wordmarkClassName="text-sm font-semibold"
              />
              <span className="text-[#646873]">·</span>
              <span>Dois planos. Zero ilusão.</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <span>
                Fontes: BCB SGS (Selic, IPCA, CDI) &amp; Yahoo Finance · Uso educacional.
              </span>
              <span className="hidden text-[#646873] sm:inline">·</span>
              <div className="flex items-center gap-3">
                <a
                  href="https://www.linkedin.com/in/italo-silvaa/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-press font-medium text-[#F5F5F0]/80 underline-offset-4 hover:text-[#10B981] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
                >
                  LinkedIn
                </a>
                <a
                  href="https://github.com/ItaloSSilva"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-press font-medium text-[#F5F5F0]/80 underline-offset-4 hover:text-[#10B981] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
                >
                  GitHub
                </a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

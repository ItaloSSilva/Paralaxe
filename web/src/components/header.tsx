"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Layers,
  ScatterChart,
} from "lucide-react";
import { ParalaxeLogo } from "@/components/paralaxe-logo";
import { cn, formatDatePtBR } from "@/lib/utils";
import type { Metadata, PeriodKey, TabKey } from "@/lib/schemas";

interface HeaderProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  period: PeriodKey;
  onPeriodChange: (period: PeriodKey) => void;
  metadata?: Metadata;
}

const TABS: { id: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "visao-geral", label: "Visão Geral", icon: Layers },
  { id: "risco-retorno", label: "Risco vs. Retorno", icon: ScatterChart },
  { id: "radar-tabela", label: "Radar & Tabela", icon: AlertTriangle },
  { id: "engenharia-sql", label: "Engenharia & SQL", icon: Database },
];

const PERIODS: PeriodKey[] = ["1A", "3A", "5A"];

const EASE_OUT_EXPO = [0.23, 1, 0.32, 1] as const;

export function Header({
  activeTab,
  onTabChange,
  period,
  onPeriodChange,
  metadata,
}: HeaderProps) {
  return (
    <header className="two-plane-accent border-b border-[#27282E] bg-[#121315]">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        {/* Top Row: Brand + Verified Badge + Social Links + Period Selector */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="flex items-center">
                <ParalaxeLogo />
              </h1>

              {metadata && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00A86B]/35 bg-[#00A86B]/10 px-2.5 py-0.5 text-xs font-medium text-[#10B981]">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Pipeline verificado · Atualizado em{" "}
                  <span className="tabular-nums">
                    {formatDatePtBR(metadata.updated_at)}
                  </span>
                </span>
              )}
            </div>
            <p className="text-sm text-[#9CA0AB]">
              Dois planos. Zero ilusão.
            </p>
          </div>

          {/* Right Controls: Author Links + Global Period Selector */}
          <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
            <div className="flex items-center gap-1.5">
              <a
                href="https://www.linkedin.com/in/italo-silvaa/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn de Italo Silva"
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#27282E] bg-[#16171B] px-2.5 py-1.5 text-xs font-medium text-[#9CA0AB] hover:border-[#363842] hover:text-[#F5F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
                <span className="hidden sm:inline">LinkedIn</span>
              </a>
              <a
                href="https://github.com/ItaloSSilva"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub de Italo Silva"
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#27282E] bg-[#16171B] px-2.5 py-1.5 text-xs font-medium text-[#9CA0AB] hover:border-[#363842] hover:text-[#F5F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z" />
                </svg>
                <span className="hidden sm:inline">GitHub</span>
              </a>
            </div>

            <div className="h-4 w-px bg-[#27282E]" aria-hidden="true" />

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#9CA0AB]">Janela:</span>
              <div
                role="group"
                aria-label="Seletor de período global"
                className="inline-flex rounded-xl border border-[#27282E] bg-[#0E0F11] p-1"
              >
                {PERIODS.map((p) => {
                  const isActive = period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onPeriodChange(p)}
                      aria-pressed={isActive}
                      className={cn(
                        "tactile-press relative rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]",
                        isActive
                          ? "text-[#F5F5F0]"
                          : "text-[#9CA0AB] hover:text-[#F5F5F0]"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="period-pill"
                          transition={{
                            duration: 0.2,
                            ease: EASE_OUT_EXPO,
                          }}
                          className="absolute inset-0 rounded-lg border border-[#00A86B]/30 bg-[#16171B]"
                        />
                      )}
                      <span className="relative z-10">{p}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Navegação principal"
          className="-mb-px mt-5 flex gap-1 overflow-x-auto pb-1.5"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "tactile-press relative flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]",
                  isActive
                    ? "text-[#F5F5F0]"
                    : "text-[#9CA0AB] hover:text-[#F5F5F0]"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-tab-pill"
                    transition={{
                      duration: 0.22,
                      ease: EASE_OUT_EXPO,
                    }}
                    className="absolute inset-0 rounded-xl border border-[#27282E] bg-[#16171B]"
                  />
                )}
                <Icon
                  className={cn(
                    "relative z-10 h-4 w-4 transition-colors duration-150",
                    isActive ? "text-[#10B981]" : "text-[#646873]"
                  )}
                  aria-hidden="true"
                />
                <span className="relative z-10">{tab.label}</span>
                {isActive && (
                  <motion.span
                    layoutId="active-tab-underline"
                    transition={{
                      duration: 0.22,
                      ease: EASE_OUT_EXPO,
                    }}
                    className="absolute right-3 bottom-0 left-3 z-10 h-0.5 rounded-full bg-[#00A86B]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

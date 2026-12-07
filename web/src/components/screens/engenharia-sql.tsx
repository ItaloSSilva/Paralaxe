"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  FileJson,
  Filter,
  Layers,
  Loader2,
  Server,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { cn, formatDatePtBR, formatNumber } from "@/lib/utils";
import type { Metadata, QualityReport } from "@/lib/schemas";

interface EngenhariaSqlProps {
  sqlSource: string;
  metadata?: Metadata;
  qualityReport?: QualityReport;
}

const SQL_KEYWORDS = new Set([
  "CREATE",
  "OR",
  "REPLACE",
  "TABLE",
  "WITH",
  "AS",
  "SELECT",
  "FROM",
  "LEFT",
  "INNER",
  "JOIN",
  "ON",
  "GROUP",
  "BY",
  "ORDER",
  "ASC",
  "DESC",
  "WHERE",
  "AND",
  "IS",
  "NOT",
  "NULL",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "OVER",
  "PARTITION",
  "ROWS",
  "BETWEEN",
  "UNBOUNDED",
  "PRECEDING",
  "CURRENT",
  "ROW",
  "DISTINCT",
  "INTERVAL",
  "CROSS",
  "TRUE",
  "FALSE",
]);

const SQL_FUNCTIONS = new Set([
  "COALESCE",
  "MAX",
  "MIN",
  "AVG",
  "SUM",
  "COUNT",
  "EXP",
  "LN",
  "GREATEST",
  "LAG",
  "FIRST_VALUE",
  "STDDEV_SAMP",
  "SQRT",
  "POWER",
  "CORR",
]);

function renderSqlLine(line: string, idx: number) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("--")) {
    return (
      <div key={idx} className="flex leading-6">
        <span className="mr-4 inline-block w-8 shrink-0 select-none text-right text-[#52525B] tabular-nums">
          {idx + 1}
        </span>
        <span className="text-[#71717A] italic">{line}</span>
      </div>
    );
  }

  const tokens = line.split(/(\s+|'[^']*'|[(),.;=<>+\-*/]+)/g).filter(Boolean);

  return (
    <div key={idx} className="flex leading-6">
      <span className="mr-4 inline-block w-8 shrink-0 select-none text-right text-[#52525B] tabular-nums">
        {idx + 1}
      </span>
      <span className="whitespace-pre">
        {tokens.map((tok, tIdx) => {
          const upper = tok.toUpperCase();
          if (tok.startsWith("'") && tok.endsWith("'")) {
            return (
              <span key={tIdx} className="text-[#F59E0B]">
                {tok}
              </span>
            );
          }
          if (SQL_KEYWORDS.has(upper)) {
            return (
              <span key={tIdx} className="font-semibold text-[#10B981]">
                {tok}
              </span>
            );
          }
          if (SQL_FUNCTIONS.has(upper)) {
            return (
              <span key={tIdx} className="text-[#38BDF8]">
                {tok}
              </span>
            );
          }
          if (/^\d+(\.\d+)?(e-?\d+)?$/i.test(tok)) {
            return (
              <span key={tIdx} className="text-[#A78BFA]">
                {tok}
              </span>
            );
          }
          return (
            <span key={tIdx} className="text-[#FAFAFA]/90">
              {tok}
            </span>
          );
        })}
      </span>
    </div>
  );
}

const MEDALLION_STAGES = [
  {
    title: "Fontes Oficiais",
    subtitle: "BCB SGS API & yfinance",
    detail: "Selic (432), IPCA (433), CDI (12) + 15 FIIs B3 (5 anos)",
    icon: Server,
    accent: "text-[#38BDF8] border-[#38BDF8]/30 bg-[#38BDF8]/10",
  },
  {
    title: "Bronze",
    subtitle: "Parquet Imutável",
    detail: "Escrita atômica com retry exponencial (tenacity)",
    icon: Layers,
    accent: "text-[#F59E0B] border-[#F59E0B]/30 bg-[#F59E0B]/10",
  },
  {
    title: "Silver",
    subtitle: "Pydantic + Star Schema",
    detail: "dim_ativos, dim_calendario, fato_cotacoes, fato_macro",
    icon: ShieldCheck,
    accent: "text-[#A78BFA] border-[#A78BFA]/30 bg-[#A78BFA]/10",
  },
  {
    title: "Gold (DuckDB)",
    subtitle: "SQL Analítico Puro",
    detail: "CTEs & Window Functions: Retorno Real, Sharpe, Z-Score",
    icon: Database,
    accent: "text-[#10B981] border-[#10B981]/30 bg-[#10B981]/10",
  },
  {
    title: "Next.js App",
    subtitle: "JSONs Validados (Zod)",
    detail: "Payload semanal ~95KB + tickers sob demanda + SHA-256",
    icon: FileJson,
    accent: "text-[#F5F5F0] border-[#27282E] bg-[#16171B]",
  },
];

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function EngenhariaSql({
  sqlSource,
  metadata,
  qualityReport,
}: EngenhariaSqlProps) {
  const [copied, setCopied] = useState(false);
  const [verifyState, setVerifyState] = useState<
    "idle" | "verifying" | "verified" | "mismatch"
  >("idle");
  const [verifyMessage, setVerifyMessage] = useState<string>("");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sqlSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleVerifySha256 = async () => {
    if (!metadata || !qualityReport) return;
    setVerifyState("verifying");
    setVerifyMessage("");
    const start = performance.now();

    try {
      const coreFiles = [
        "gold_asset_metrics.json",
        "gold_segment_macro_corr.json",
        "fato_macro.json",
        "gold_timeseries_weekly.json",
      ];

      const computedMap: Record<string, string> = {};
      for (const file of coreFiles) {
        const res = await fetch(`/data/${file}`, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`Falha ao baixar ${file}`);
        }
        const buf = await res.arrayBuffer();
        const hex = await sha256Hex(buf);
        computedMap[file] = hex;
        if (metadata.files[file]?.sha256 !== hex) {
          setVerifyState("mismatch");
          setVerifyMessage(`Divergência detectada em ${file}.`);
          return;
        }
      }

      const manifestInput = Object.keys(metadata.files)
        .sort()
        .map((name) => `${name}:${computedMap[name] ?? metadata.files[name].sha256}`)
        .join("|");

      const encoder = new TextEncoder();
      const manifestDigest = await sha256Hex(
        encoder.encode(manifestInput).buffer
      );

      const elapsed = Math.round(performance.now() - start);
      if (manifestDigest === qualityReport.sha256_manifest) {
        setVerifyState("verified");
        setVerifyMessage(
          `Integridade confirmada (${coreFiles.length} payloads + manifesto) em ${elapsed} ms.`
        );
      } else {
        setVerifyState("mismatch");
        setVerifyMessage("Manifesto SHA-256 não confere com quality_report.json.");
      }
    } catch (err) {
      setVerifyState("mismatch");
      setVerifyMessage(
        err instanceof Error ? err.message : "Erro ao verificar SHA-256."
      );
    }
  };

  const sqlLines = sqlSource.split(/\r?\n/);

  return (
    <div className="space-y-6">
      {/* 3-line origin story */}
      <section className="two-plane-accent rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#F5F5F0] sm:text-lg">
          Por que Paralaxe?
        </h2>
        <div className="mt-3 max-w-3xl space-y-1.5 text-sm leading-relaxed text-[#9CA0AB]">
          <p>
            Na física e na astronomia, <strong className="text-[#F5F5F0]">paralaxe</strong> é o deslocamento aparente de um objeto quando observado a partir de dois planos distintos.
          </p>
          <p>
            No mercado de FIIs brasileiro, olhar apenas o retorno nominal cria uma ilusão de ótica: dividendos altos escondem a corrosão silenciosa do IPCA.
          </p>
          <p>
            Este projeto coloca os dois planos lado a lado com engenharia de dados reprodutível, separando ganho nominal de poder de compra real.
          </p>
        </div>
      </section>

      {/* Painel de Saúde do Pipeline */}
      {qualityReport && (
        <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-[#27282E] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F0]">
                <Activity className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                Painel de Saúde do Pipeline
              </h2>
              <p className="mt-0.5 text-xs text-[#9CA0AB]">
                Telemetria da última execução ({formatDatePtBR(qualityReport.run_at)}) via{" "}
                <code className="font-mono-num text-[#F5F5F0]">quality_report.json</code>.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleVerifySha256()}
              disabled={verifyState === "verifying"}
              className="tactile-press inline-flex items-center gap-2 self-start rounded-xl border border-[#00A86B]/40 bg-[#00A86B]/10 px-3.5 py-2 text-xs font-semibold text-[#10B981] hover:bg-[#00A86B]/20 disabled:opacity-60 sm:self-auto"
            >
              {verifyState === "verifying" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Verificar Integridade SHA-256
            </button>
          </div>

          {/* Latencies & Quality Metrics */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
              <span className="text-[11px] text-[#9CA0AB]">Latência BCB SGS</span>
              <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#38BDF8] tabular-nums">
                {formatNumber(qualityReport.bcb_latency_ms, 0)} ms
              </p>
              <p className="mt-1 text-[11px] text-[#9CA0AB]">
                {qualityReport.bronze_macro_rows.toLocaleString("pt-BR")} linhas macro
              </p>
            </div>

            <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
              <span className="text-[11px] text-[#9CA0AB]">Latência yfinance</span>
              <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#F59E0B] tabular-nums">
                {formatNumber(qualityReport.yfinance_latency_ms, 0)} ms
              </p>
              <p className="mt-1 text-[11px] text-[#9CA0AB]">
                {qualityReport.bronze_fii_rows.toLocaleString("pt-BR")} cotações brutas
              </p>
            </div>

            <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
              <span className="text-[11px] text-[#9CA0AB]">Build DuckDB (Silver + Gold)</span>
              <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#10B981] tabular-nums">
                {formatNumber(qualityReport.duckdb_build_ms, 0)} ms
              </p>
              <p className="mt-1 text-[11px] text-[#9CA0AB]">
                {qualityReport.gold_weekly_rows} semanas · {qualityReport.tickers_exported} tickers
              </p>
            </div>

            <div className="rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
              <span className="flex items-center gap-1.5 text-[11px] text-[#9CA0AB]">
                <Filter className="h-3 w-3 text-[#A78BFA]" />
                Glitches Filtrados (Silver)
              </span>
              <p className="mt-1.5 font-mono-num text-xl font-semibold text-[#F5F5F0] tabular-nums">
                {qualityReport.silver_filtered_rows}
              </p>
              <p className="mt-1 text-[11px] text-[#9CA0AB]">
                {qualityReport.gold_timeseries_rows.toLocaleString("pt-BR")} linhas Gold válidas
              </p>
            </div>
          </div>

          {/* Interactive SHA-256 Verification Result */}
          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-[#27282E] bg-[#0E0F11] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="font-mono-num text-[#9CA0AB]">
              Manifesto SHA-256:{" "}
              <span className="break-all text-[#F5F5F0]">
                {qualityReport.sha256_manifest}
              </span>
            </div>

            {verifyState === "verified" && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 px-3 py-1 font-medium text-[#10B981]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {verifyMessage}
              </span>
            )}
            {verifyState === "mismatch" && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-1 font-medium text-[#EF4444]">
                <ShieldAlert className="h-3.5 w-3.5" />
                {verifyMessage}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Medallion Architecture Diagram */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-2 border-b border-[#27282E] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F0]">
              Arquitetura Medallion (End-to-End)
            </h2>
            <p className="mt-0.5 text-xs text-[#9CA0AB]">
              Pipeline automatizado em Python + DuckDB com validação Pydantic, testes pytest e exportação verificada por hash.
            </p>
          </div>
          {metadata && (
            <div className="font-mono-num text-[11px] text-[#9CA0AB] tabular-nums">
              SHA-256:{" "}
              <span className="text-[#10B981]">
                {metadata.sha256.slice(0, 16)}...
              </span>{" "}
              · {formatDatePtBR(metadata.updated_at)}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-stretch lg:gap-2">
          {MEDALLION_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            return (
              <React.Fragment key={stage.title}>
                <div className="flex-1 rounded-xl border border-[#27282E] bg-[#0E0F11] p-4">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        stage.accent
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-xs font-semibold text-[#F5F5F0]">
                        {stage.title}
                      </h3>
                      <p className="text-[11px] text-[#9CA0AB]">
                        {stage.subtitle}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#9CA0AB]">
                    {stage.detail}
                  </p>
                </div>

                {idx < MEDALLION_STAGES.length - 1 && (
                  <div
                    className="flex items-center justify-center text-[#646873]"
                    aria-hidden="true"
                  >
                    <ArrowRight className="h-4 w-4 rotate-90 lg:rotate-0" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Syntax-highlighted SQL viewer */}
      <section className="rounded-xl border border-[#27282E] bg-[#16171B] p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#27282E] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Code2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            <div>
              <h2 className="font-mono-num text-sm font-semibold text-[#F5F5F0]">
                pipeline/sql/02_gold_metrics.sql
              </h2>
              <p className="text-xs text-[#9CA0AB]">
                {sqlLines.length} linhas · DuckDB SQL com CTEs e Window Functions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="tactile-press inline-flex items-center gap-1.5 self-start rounded-xl border border-[#27282E] bg-[#121315] px-3 py-1.5 text-xs font-medium text-[#F5F5F0] hover:border-[#363842] sm:self-auto"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                <span className="text-[#10B981]">Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#9CA0AB]" aria-hidden="true" />
                <span>Copiar SQL</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-4 max-h-[520px] overflow-auto rounded-xl border border-[#27282E] bg-[#0E0F11] p-4 font-mono-num text-xs">
          {sqlLines.map((line, i) => renderSqlLine(line, i))}
        </div>
      </section>

      <AnimatePresence>
        {copied && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="fixed right-5 bottom-5 z-50 inline-flex items-center gap-2 rounded-xl border border-[#00A86B]/40 bg-[#16171B] px-4 py-2.5 text-xs font-medium text-[#F5F5F0] shadow-xl shadow-black/60"
          >
            <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            <span>SQL copiado para a área de transferência</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

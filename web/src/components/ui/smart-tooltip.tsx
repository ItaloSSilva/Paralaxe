"use client";

import React, { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const GLOSSARY = {
  "Retorno Real":
    "É o ganho efetivo acima da inflação (IPCA), medindo o aumento real do seu poder de compra após descontar a desvalorização da moeda.",
  Sharpe:
    "Mede quanto retorno extra um fundo entregou acima da Selic para cada unidade de volatilidade assumida: quanto maior, mais eficiente.",
  "Max Drawdown":
    "É a maior queda percentual registrada do pico ao fundo em todo o histórico analisado, indicando o pior cenário já enfrentado pelo cotista.",
  "Z-Score":
    "Indica quantos desvios-padrão o Dividend Yield atual de um fundo está distante da média do seu próprio segmento; valores acima de 2,0 acendem alerta.",
  "Value Trap":
    "Armadilha de valor: um dividendo aparentemente altíssimo causado por queda brusca no preço da cota ou pagamento pontual não recorrente.",
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;

interface SmartTooltipProps {
  term: GlossaryTerm;
  className?: string;
}

export function SmartTooltip({ term, className }: SmartTooltipProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <span
      ref={containerRef}
      className={cn("relative inline-flex items-center align-middle", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Explicação sobre ${term}`}
        aria-expanded={open}
        className="tactile-press inline-flex h-5 w-5 items-center justify-center rounded-full text-[#9CA0AB] hover:bg-[#27282E] hover:text-[#F5F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A86B]"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, scale: 0.95, y: 2 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 1 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: "bottom center" }}
            className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-xl border border-[#27282E] bg-[#16171B] p-3 text-left text-xs leading-relaxed text-[#F5F5F0] shadow-xl shadow-black/60"
          >
            <span className="mb-1 block font-semibold text-[#10B981]">
              {term}
            </span>
            <span className="block text-[#9CA0AB]">{GLOSSARY[term]}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

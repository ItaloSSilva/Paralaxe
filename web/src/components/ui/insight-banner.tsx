import React from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface InsightBannerProps {
  text: string;
  tone?: "neutral" | "positive" | "warning";
  className?: string;
}

export function InsightBanner({
  text,
  tone = "neutral",
  className,
}: InsightBannerProps) {
  const toneStyles = {
    neutral: "border-[#27282E] bg-[#16171B]",
    positive: "border-[#00A86B]/35 bg-[#00A86B]/[0.07]",
    warning: "border-[#F59E0B]/35 bg-[#F59E0B]/[0.07]",
  };

  const iconStyles = {
    neutral: "text-[#10B981]",
    positive: "text-[#10B981]",
    warning: "text-[#F59E0B]",
  };

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed",
        toneStyles[tone],
        className
      )}
    >
      <Sparkles
        className={cn("mt-0.5 h-4 w-4 shrink-0", iconStyles[tone])}
        aria-hidden="true"
      />
      <p className="text-[#F5F5F0]/90">
        <span className="mr-2 font-semibold text-[#F5F5F0]">Leitura Rápida:</span>
        <span className="text-[#9CA0AB]">{text}</span>
      </p>
    </div>
  );
}

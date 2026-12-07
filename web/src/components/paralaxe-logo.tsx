import React from "react";
import { cn } from "@/lib/utils";

interface ParalaxeLogoProps {
  className?: string;
  markClassName?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

export function ParalaxeLogo({
  className,
  markClassName,
  showWordmark = true,
  wordmarkClassName,
}: ParalaxeLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 68 56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn("h-8 w-auto shrink-0", markClassName)}
        aria-hidden="true"
      >
        {/* Left hollow 45-deg diamond: warm ivory */}
        <polygon
          points="25,8 45,28 25,48 5,28"
          stroke="#F5F5F0"
          strokeWidth="5.2"
          strokeLinejoin="miter"
        />

        {/* Right hollow 45-deg diamond: slate (passes over ivory at top intersection) */}
        <polygon
          points="43,8 63,28 43,48 23,28"
          stroke="#52565E"
          strokeWidth="5.2"
          strokeLinejoin="miter"
        />

        {/* Interlocking weave: ivory lower-right arm passes over slate at bottom intersection */}
        <line
          x1="40.5"
          y1="32.5"
          x2="28"
          y2="45"
          stroke="#F5F5F0"
          strokeWidth="5.2"
          strokeLinecap="butt"
        />

        {/* Central faceted emerald diamond */}
        <polygon points="34,21.5 27.5,28 34,34.5" fill="#00A86B" />
        <polygon points="34,21.5 40.5,28 34,34.5" fill="#007A4D" />
      </svg>

      {showWordmark && (
        <span
          className={cn(
            "text-xl font-semibold tracking-tight text-[#F5F5F0] sm:text-2xl",
            wordmarkClassName
          )}
        >
          Paralaxe
        </span>
      )}
    </span>
  );
}

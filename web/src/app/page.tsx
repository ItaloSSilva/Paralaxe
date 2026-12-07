import fs from "node:fs";
import path from "node:path";
import { ParalaxeApp } from "@/components/paralaxe-app";

function readGoldSql(): string {
  const candidates = [
    path.resolve(process.cwd(), "../pipeline/sql/02_gold_metrics.sql"),
    path.resolve(process.cwd(), "pipeline/sql/02_gold_metrics.sql"),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, "utf-8");
      }
    } catch {
      // ignore and try next
    }
  }
  return "-- Arquivo pipeline/sql/02_gold_metrics.sql não encontrado no ambiente de build.";
}

export default function HomePage() {
  const sqlSource = readGoldSql();
  return <ParalaxeApp sqlSource={sqlSource} />;
}

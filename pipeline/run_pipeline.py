"""End-to-end orchestrator for the PARALAXE Medallion pipeline."""

from __future__ import annotations

import sys
import time
from pathlib import Path

# Ensure pipeline directory is importable regardless of current working directory
sys.path.insert(0, str(Path(__file__).resolve().parent))

from export import run_export
from extract import get_logger, run_extract
from transform import run_transform

logger = get_logger("paralaxe.runner")


def main() -> None:
    logger.info("Starting PARALAXE pipeline")
    extract_info = run_extract()
    logger.info(
        "Bronze stage complete: files=%s bcb_latency_ms=%.2f yfinance_latency_ms=%.2f",
        {
            "bcb_macro": str(extract_info["bcb_macro"]),
            "fii_cotacoes": str(extract_info["fii_cotacoes"]),
        },
        extract_info["bcb_latency_ms"],
        extract_info["yfinance_latency_ms"],
    )

    t0_db = time.perf_counter()
    table_counts = run_transform()
    duckdb_build_ms = round((time.perf_counter() - t0_db) * 1000.0, 2)
    logger.info("Silver/Gold stage complete in %.2f ms: %s", duckdb_build_ms, table_counts)

    metadata = run_export(
        bcb_latency_ms=float(extract_info["bcb_latency_ms"]),
        yfinance_latency_ms=float(extract_info["yfinance_latency_ms"]),
        duckdb_build_ms=duckdb_build_ms,
    )
    logger.info("Export stage complete: sha256=%s", metadata["sha256"])


if __name__ == "__main__":
    main()

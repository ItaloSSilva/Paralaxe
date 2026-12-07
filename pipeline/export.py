"""Export Gold analytical tables and macro series to minified JSONs with SHA-256 metadata."""

from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb

from config import EXPORT_DIR, WAREHOUSE_PATH
from extract import get_logger

logger = get_logger("paralaxe.export")


def _atomic_write_json(payload: Any, target_path: Path) -> tuple[str, int]:
    """Write minified JSON atomically and return (sha256_hex, byte_size)."""
    if payload is None or (isinstance(payload, list) and len(payload) == 0):
        raise ValueError(f"Refusing to write empty JSON payload to {target_path}")

    target_path.parent.mkdir(parents=True, exist_ok=True)
    raw_bytes = json.dumps(payload, separators=(",", ":"), ensure_ascii=False, default=str).encode("utf-8")
    digest = hashlib.sha256(raw_bytes).hexdigest()

    tmp_path = target_path.with_suffix(".json.tmp")
    try:
        tmp_path.write_bytes(raw_bytes)
        os.replace(tmp_path, target_path)
        logger.info("Exported %s (%d bytes, sha256=%s)", target_path.name, len(raw_bytes), digest[:12])
        return digest, len(raw_bytes)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


def _query_records(
    con: duckdb.DuckDBPyConnection, query: str, params: list[Any] | None = None
) -> list[dict[str, Any]]:
    rel = con.execute(query, params) if params else con.execute(query)
    cols = [desc[0] for desc in rel.description]
    rows = rel.fetchall()
    records: list[dict[str, Any]] = []
    for row in rows:
        rec: dict[str, Any] = {}
        for col, val in zip(cols, row):
            if hasattr(val, "isoformat"):
                rec[col] = val.isoformat()
            else:
                rec[col] = val
        records.append(rec)
    return records


def _build_weekly_timeseries(con: duckdb.DuckDBPyConnection) -> list[dict[str, Any]]:
    """Sample weekly (last trading day of week) portfolio, segment, and macro benchmarks."""
    rows = _query_records(
        con,
        """
        WITH trading_dates AS (
            SELECT DISTINCT data FROM gold_timeseries
        ),
        macro_ffill AS (
            SELECT
                t.data,
                LAST_VALUE(m.selic IGNORE NULLS) OVER (
                    ORDER BY t.data ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                ) AS selic_rate
            FROM trading_dates t
            LEFT JOIN fato_macro m ON m.data = t.data
        ),
        selic_daily AS (
            SELECT
                data,
                CASE
                    WHEN ROW_NUMBER() OVER (ORDER BY data) = 1 THEN 0.0
                    ELSE POWER(1.0 + COALESCE(selic_rate, 0.0) / 100.0, 1.0 / 252.0) - 1.0
                END AS selic_daily_ret
            FROM macro_ffill
        ),
        selic_curve AS (
            SELECT
                data,
                EXP(
                    SUM(LN(GREATEST(1.0 + selic_daily_ret, 1e-9)))
                    OVER (ORDER BY data ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
                ) - 1.0 AS selic_cum
            FROM selic_daily
        ),
        daily_portfolio AS (
            SELECT
                g.data,
                AVG(g.nominal_cum_return) AS portfolio_nominal,
                AVG(g.real_cum_return) AS portfolio_real,
                AVG(g.ipca_cum_return) AS ipca_cum,
                AVG(g.ipca_plus_6_cum_return) AS ipca_plus_6_cum
            FROM gold_timeseries g
            GROUP BY g.data
        ),
        daily_segments AS (
            SELECT
                g.data,
                g.segmento,
                AVG(g.nominal_cum_return) AS seg_nominal,
                AVG(g.real_cum_return) AS seg_real
            FROM gold_timeseries g
            GROUP BY g.data, g.segmento
        ),
        weekly_dates AS (
            SELECT
                DATE_TRUNC('week', data) AS week_start,
                MAX(data) AS week_date
            FROM daily_portfolio
            GROUP BY DATE_TRUNC('week', data)
        )
        SELECT
            w.week_date AS data,
            ROUND(p.portfolio_nominal, 6) AS portfolio_nominal,
            ROUND(p.portfolio_real, 6) AS portfolio_real,
            ROUND(p.ipca_cum, 6) AS ipca_cum,
            ROUND(p.ipca_plus_6_cum, 6) AS ipca_plus_6_cum,
            ROUND(s.selic_cum, 6) AS selic_cum,
            ds.segmento,
            ROUND(ds.seg_nominal, 6) AS seg_nominal,
            ROUND(ds.seg_real, 6) AS seg_real
        FROM weekly_dates w
        INNER JOIN daily_portfolio p ON p.data = w.week_date
        INNER JOIN selic_curve s ON s.data = w.week_date
        INNER JOIN daily_segments ds ON ds.data = w.week_date
        ORDER BY w.week_date, ds.segmento
        """,
    )

    by_date: dict[str, dict[str, Any]] = {}
    for row in rows:
        dt = row["data"]
        if dt not in by_date:
            by_date[dt] = {
                "data": dt,
                "portfolio_nominal": row["portfolio_nominal"],
                "portfolio_real": row["portfolio_real"],
                "ipca_cum": row["ipca_cum"],
                "ipca_plus_6_cum": row["ipca_plus_6_cum"],
                "selic_cum": row["selic_cum"],
                "segments": {},
            }
        by_date[dt]["segments"][row["segmento"]] = {
            "nominal": row["seg_nominal"],
            "real": row["seg_real"],
        }
    return list(by_date.values())


def run_export(
    warehouse_path: Path = WAREHOUSE_PATH,
    export_dir: Path = EXPORT_DIR,
    bcb_latency_ms: float = 0.0,
    yfinance_latency_ms: float = 0.0,
    duckdb_build_ms: float = 0.0,
) -> dict[str, Any]:
    """Export Gold tables, weekly series, per-ticker series, metadata, and quality report."""
    if not warehouse_path.exists():
        raise FileNotFoundError(f"DuckDB warehouse not found at {warehouse_path}")

    # Remove legacy multi-megabyte gold_timeseries.json if present
    legacy_ts = export_dir / "gold_timeseries.json"
    if legacy_ts.exists():
        legacy_ts.unlink(missing_ok=True)
        logger.info("Removed legacy %s", legacy_ts)

    con = duckdb.connect(str(warehouse_path), read_only=True)
    try:
        datasets: dict[str, list[dict[str, Any]]] = {
            "gold_asset_metrics.json": _query_records(
                con,
                "SELECT * FROM gold_asset_metrics ORDER BY segmento, sharpe_ratio DESC",
            ),
            "gold_timeseries_weekly.json": _build_weekly_timeseries(con),
            "gold_segment_macro_corr.json": _query_records(
                con,
                "SELECT * FROM gold_segment_macro_corr ORDER BY segmento",
            ),
            "fato_macro.json": _query_records(
                con,
                "SELECT data, selic, ipca_mensal, cdi FROM fato_macro ORDER BY data",
            ),
        }

        tickers = [r[0] for r in con.execute("SELECT DISTINCT ticker FROM gold_timeseries ORDER BY ticker").fetchall()]
        for raw_ticker in tickers:
            clean_ticker = raw_ticker.removesuffix(".SA")
            datasets[f"tickers/{clean_ticker}.json"] = _query_records(
                con,
                """
                SELECT
                    data,
                    ROUND(fechamento, 4) AS fechamento,
                    ROUND(dividendo, 6) AS dividendo,
                    ROUND(nominal_cum_return, 6) AS nominal_cum_return,
                    ROUND(real_cum_return, 6) AS real_cum_return,
                    ROUND(ipca_plus_6_cum_return, 6) AS ipca_plus_6_cum_return,
                    ROUND(drawdown, 6) AS drawdown
                FROM gold_timeseries
                WHERE ticker = ?
                ORDER BY data
                """,
                [raw_ticker],
            )

        bronze_macro_rows = int(con.execute("SELECT COUNT(*) FROM bronze.bcb_macro").fetchone()[0])
        bronze_fii_rows = int(con.execute("SELECT COUNT(*) FROM bronze.fii_cotacoes").fetchone()[0])
        silver_fii_rows = int(con.execute("SELECT COUNT(*) FROM fato_cotacoes").fetchone()[0])
        gold_timeseries_rows = int(con.execute("SELECT COUNT(*) FROM gold_timeseries").fetchone()[0])
    finally:
        con.close()

    file_manifests: dict[str, dict[str, Any]] = {}
    for rel_path, records in datasets.items():
        digest, size_bytes = _atomic_write_json(records, export_dir / rel_path)
        file_manifests[rel_path] = {
            "rows": len(records),
            "bytes": size_bytes,
            "sha256": digest,
        }

    bundle_hash_input = "|".join(
        f"{name}:{file_manifests[name]['sha256']}" for name in sorted(file_manifests)
    ).encode("utf-8")
    overall_sha256 = hashlib.sha256(bundle_hash_input).hexdigest()
    run_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    metadata = {
        "updated_at": run_at,
        "sha256": overall_sha256,
        "files": file_manifests,
    }
    _atomic_write_json(metadata, export_dir / "metadata.json")

    quality_report = {
        "run_at": run_at,
        "bcb_latency_ms": round(bcb_latency_ms, 2),
        "yfinance_latency_ms": round(yfinance_latency_ms, 2),
        "duckdb_build_ms": round(duckdb_build_ms, 2),
        "bronze_macro_rows": bronze_macro_rows,
        "bronze_fii_rows": bronze_fii_rows,
        "silver_filtered_rows": max(0, bronze_fii_rows - silver_fii_rows),
        "gold_timeseries_rows": gold_timeseries_rows,
        "gold_weekly_rows": len(datasets["gold_timeseries_weekly.json"]),
        "tickers_exported": len(tickers),
        "sha256_manifest": overall_sha256,
    }
    _atomic_write_json(quality_report, export_dir / "quality_report.json")
    return metadata


if __name__ == "__main__":
    run_export()

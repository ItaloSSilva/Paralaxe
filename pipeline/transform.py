"""Silver Star Schema and Gold DuckDB transformation with Pydantic validation."""

from __future__ import annotations

import logging
import math
import os
from datetime import date
from pathlib import Path

import duckdb
import pandas as pd
from pydantic import BaseModel, Field, TypeAdapter, field_validator

from config import BRONZE_DIR, FII_ASSETS, SQL_DIR, WAREHOUSE_PATH
from extract import get_logger

logger = get_logger("paralaxe.transform")

VALID_TICKERS = {a["ticker"] for a in FII_ASSETS}


class CotacaoRecord(BaseModel):
    ticker: str = Field(min_length=4)
    data: date
    fechamento: float = Field(gt=0.0)
    dividendo: float = Field(ge=0.0)
    volume: float = Field(ge=0.0)

    @field_validator("ticker")
    @classmethod
    def check_known_ticker(cls, v: str) -> str:
        if v not in VALID_TICKERS:
            raise ValueError(f"Unknown FII ticker: {v}")
        return v

    @field_validator("fechamento", "dividendo", "volume")
    @classmethod
    def check_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Non-finite float value")
        return v


class MacroRecord(BaseModel):
    data: date
    selic: float | None = None
    ipca_mensal: float | None = None
    cdi: float | None = None

    @field_validator("selic", "cdi")
    @classmethod
    def check_non_negative_rate(cls, v: float | None) -> float | None:
        if v is not None and (not math.isfinite(v) or v < 0):
            raise ValueError(f"Invalid macro rate: {v}")
        return v

    @field_validator("ipca_mensal")
    @classmethod
    def check_finite_ipca(cls, v: float | None) -> float | None:
        if v is not None and not math.isfinite(v):
            raise ValueError(f"Invalid IPCA value: {v}")
        return v


def validate_cotacoes(df: pd.DataFrame) -> pd.DataFrame:
    """Validate FII quotes using Pydantic and enforce unique (ticker, data) keys."""
    if df.empty:
        raise ValueError("Bronze fii_cotacoes is empty")
    if df.duplicated(subset=["ticker", "data"]).any():
        dups = df[df.duplicated(subset=["ticker", "data"], keep=False)]
        raise ValueError(f"Duplicate (ticker, data) keys found: {len(dups)} rows")

    clean_df = df[["ticker", "data", "fechamento", "dividendo"]].copy()
    if "volume" in df.columns:
        clean_df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0.0)
    else:
        clean_df["volume"] = 0.0

    records = clean_df.to_dict(orient="records")
    validated = TypeAdapter(list[CotacaoRecord]).validate_python(records)
    logger.info("Validated %d FII quote rows with Pydantic", len(validated))
    return clean_df


def validate_macro(df: pd.DataFrame) -> pd.DataFrame:
    """Validate BCB macro records using Pydantic and enforce unique data keys."""
    if df.empty:
        raise ValueError("Bronze bcb_macro is empty")
    if df.duplicated(subset=["data"]).any():
        raise ValueError("Duplicate data keys found in bcb_macro")

    clean_df = df[["data", "selic", "ipca_mensal", "cdi"]].copy()
    records = clean_df.where(pd.notnull(clean_df), None).to_dict(orient="records")
    # Convert pandas NaN to None explicitly for Pydantic
    for rec in records:
        for k in ("selic", "ipca_mensal", "cdi"):
            val = rec[k]
            if isinstance(val, float) and math.isnan(val):
                rec[k] = None
    validated = TypeAdapter(list[MacroRecord]).validate_python(records)
    logger.info("Validated %d BCB macro rows with Pydantic", len(validated))
    return clean_df


def run_transform(
    bronze_dir: Path = BRONZE_DIR,
    warehouse_path: Path = WAREHOUSE_PATH,
    sql_dir: Path = SQL_DIR,
) -> dict[str, int]:
    """Build Silver Star Schema and Gold analytical tables in DuckDB atomically."""
    fii_path = bronze_dir / "fii_cotacoes.parquet"
    macro_path = bronze_dir / "bcb_macro.parquet"
    gold_sql_path = sql_dir / "02_gold_metrics.sql"

    df_fii = validate_cotacoes(pd.read_parquet(fii_path))
    df_macro = validate_macro(pd.read_parquet(macro_path))
    df_ativos = pd.DataFrame(FII_ASSETS)

    warehouse_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_db = warehouse_path.with_suffix(".duckdb.tmp")
    if tmp_db.exists():
        tmp_db.unlink()

    try:
        con = duckdb.connect(str(tmp_db))
        try:
            # Bronze tables inside DuckDB
            con.execute("CREATE SCHEMA IF NOT EXISTS bronze")
            con.register("df_fii_src", df_fii)
            con.register("df_macro_src", df_macro)
            con.register("df_ativos_src", df_ativos)

            con.execute("CREATE OR REPLACE TABLE bronze.fii_cotacoes AS SELECT * FROM df_fii_src")
            con.execute("CREATE OR REPLACE TABLE bronze.bcb_macro AS SELECT * FROM df_macro_src")

            # Silver Star Schema in main
            con.execute(
                """
                CREATE OR REPLACE TABLE dim_ativos AS
                SELECT
                    CAST(ticker AS VARCHAR) AS ticker,
                    CAST(nome AS VARCHAR) AS nome,
                    CAST(segmento AS VARCHAR) AS segmento,
                    CAST(risco_perfil AS VARCHAR) AS risco_perfil
                FROM df_ativos_src
                ORDER BY ticker
                """
            )

            con.execute(
                """
                CREATE OR REPLACE TABLE fato_cotacoes AS
                WITH raw_quotes AS (
                    SELECT
                        CAST(ticker AS VARCHAR) AS ticker,
                        CAST(data AS DATE) AS data,
                        CAST(fechamento AS DOUBLE) AS fechamento,
                        CAST(dividendo AS DOUBLE) AS dividendo,
                        CAST(volume AS DOUBLE) AS volume,
                        MEDIAN(CAST(fechamento AS DOUBLE)) OVER (
                            PARTITION BY ticker ORDER BY data ROWS BETWEEN 10 PRECEDING AND 10 FOLLOWING
                        ) AS local_median
                    FROM bronze.fii_cotacoes
                )
                SELECT
                    ticker,
                    data,
                    fechamento,
                    dividendo,
                    volume
                FROM raw_quotes
                -- Filter out short-lived feed scale glitches (e.g. 100x price errors)
                WHERE local_median IS NULL
                   OR (fechamento >= 0.2 * local_median AND fechamento <= 5.0 * local_median)
                ORDER BY ticker, data
                """
            )

            con.execute(
                """
                CREATE OR REPLACE TABLE fato_macro AS
                SELECT
                    CAST(data AS DATE) AS data,
                    CAST(selic AS DOUBLE) AS selic,
                    CAST(ipca_mensal AS DOUBLE) AS ipca_mensal,
                    CAST(cdi AS DOUBLE) AS cdi
                FROM bronze.bcb_macro
                ORDER BY data
                """
            )

            con.execute(
                """
                CREATE OR REPLACE TABLE dim_calendario AS
                WITH all_dates AS (
                    SELECT DISTINCT data FROM fato_cotacoes
                    UNION
                    SELECT DISTINCT data FROM fato_macro
                )
                SELECT
                    data,
                    CAST(EXTRACT(YEAR FROM data) AS INTEGER) AS ano,
                    CAST(EXTRACT(MONTH FROM data) AS INTEGER) AS mes,
                    CAST(((EXTRACT(MONTH FROM data) - 1) / 3) + 1 AS INTEGER) AS trimestre
                FROM all_dates
                ORDER BY data
                """
            )

            # Gold Layer via pure SQL
            gold_sql = gold_sql_path.read_text(encoding="utf-8")
            con.execute(gold_sql)

            tables = [
                "dim_ativos",
                "dim_calendario",
                "fato_cotacoes",
                "fato_macro",
                "gold_timeseries",
                "gold_asset_metrics",
                "gold_segment_macro_corr",
            ]
            counts: dict[str, int] = {}
            for tbl in tables:
                cnt = con.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
                if cnt <= 0:
                    raise ValueError(f"Table {tbl} is empty after transformation")
                counts[tbl] = int(cnt)
                logger.info("Table %s populated with %d rows", tbl, cnt)
        finally:
            con.close()

        os.replace(tmp_db, warehouse_path)
        logger.info("DuckDB warehouse written atomically to %s", warehouse_path)
        return counts
    except Exception:
        if tmp_db.exists():
            tmp_db.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    run_transform()

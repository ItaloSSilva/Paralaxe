"""Bronze layer extraction for BCB SGS macro series and yfinance FII quotes."""

from __future__ import annotations

import json
import logging
import os
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pyarrow.parquet as pq
import requests
import yfinance as yf
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from config import BCB_SERIES, BRONZE_DIR, FII_ASSETS, LOOKBACK_YEARS


class JsonFormatter(logging.Formatter):
    """Emit structured JSON log lines."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def get_logger(name: str = "paralaxe.extract") -> logging.Logger:
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger


logger = get_logger()

BCB_URL_TEMPLATE = (
    "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados"
    "?formato=json&dataInicial={data_inicial}&dataFinal={data_final}"
)
REQUEST_TIMEOUT_SEC = 20


def atomic_write_parquet(df: pd.DataFrame, target_path: Path) -> Path:
    """Write DataFrame to Parquet atomically; never overwrite valid data with empty/corrupt output."""
    if df is None or df.empty:
        raise ValueError(f"Refusing to write empty DataFrame to {target_path}")

    target_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target_path.with_suffix(".parquet.tmp")
    try:
        df.to_parquet(tmp_path, index=False, engine="pyarrow")
        meta = pq.read_metadata(tmp_path)
        if meta.num_rows <= 0:
            raise ValueError(f"Written temp parquet has 0 rows: {tmp_path}")
        os.replace(tmp_path, target_path)
        logger.info("Wrote %d rows atomically to %s", meta.num_rows, target_path)
        return target_path
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


def _has_valid_parquet(path: Path) -> bool:
    if not path.exists() or path.stat().st_size == 0:
        return False
    try:
        return pq.read_metadata(path).num_rows > 0
    except Exception:
        return False


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    retry=retry_if_exception_type((requests.RequestException, ValueError)),
    reraise=True,
)
def fetch_bcb_series(codigo: int, start_date: date, end_date: date) -> pd.DataFrame:
    """Fetch a single BCB SGS time series with retry and strict timeout."""
    url = BCB_URL_TEMPLATE.format(
        codigo=codigo,
        data_inicial=start_date.strftime("%d/%m/%Y"),
        data_final=end_date.strftime("%d/%m/%Y"),
    )
    resp = requests.get(
        url,
        timeout=REQUEST_TIMEOUT_SEC,
        headers={"Accept": "application/json", "User-Agent": "ParalaxePipeline/1.0"},
    )
    resp.raise_for_status()
    records = resp.json()
    if not isinstance(records, list) or len(records) == 0:
        raise ValueError(f"BCB series {codigo} returned empty or invalid payload")

    df = pd.DataFrame(records)
    df["data"] = pd.to_datetime(df["data"], format="%d/%m/%Y").dt.date
    df["valor"] = pd.to_numeric(df["valor"], errors="coerce")
    df = df.dropna(subset=["data", "valor"]).drop_duplicates(subset=["data"], keep="last")
    return df[["data", "valor"]]


def extract_bcb_macro(
    start_date: date, end_date: date, bronze_dir: Path = BRONZE_DIR
) -> tuple[Path, float]:
    """Extract Selic (432), IPCA mensal (433), and CDI diario (12) to Bronze Parquet."""
    target_path = bronze_dir / "bcb_macro.parquet"
    t0 = time.perf_counter()
    try:
        merged: pd.DataFrame | None = None
        for col_name, codigo in BCB_SERIES.items():
            logger.info("Fetching BCB series %s (codigo=%d)", col_name, codigo)
            df_series = fetch_bcb_series(codigo, start_date, end_date).rename(
                columns={"valor": col_name}
            )
            merged = df_series if merged is None else pd.merge(merged, df_series, on="data", how="outer")

        if merged is None or merged.empty:
            raise ValueError("Merged BCB macro DataFrame is empty")

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        merged = merged.sort_values("data").reset_index(drop=True)
        logger.info("BCB SGS extraction completed in %.2f ms", latency_ms)
        return atomic_write_parquet(merged, target_path), latency_ms
    except Exception as exc:
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        if _has_valid_parquet(target_path):
            logger.warning(
                "BCB extraction failed (%s); preserving existing valid Bronze file %s",
                exc,
                target_path,
            )
            return target_path, latency_ms
        raise


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    retry=retry_if_exception_type((Exception,)),
    reraise=True,
)
def fetch_fii_history(ticker: str, start_date: date, end_date: date) -> pd.DataFrame:
    """Fetch daily quotes and dividends for a single FII ticker via yfinance."""
    yf_ticker = yf.Ticker(ticker)
    hist = yf_ticker.history(
        start=start_date.isoformat(),
        end=(end_date + timedelta(days=1)).isoformat(),
        auto_adjust=False,
        actions=True,
    )
    if hist is None or hist.empty:
        raise ValueError(f"yfinance returned empty history for {ticker}")

    hist = hist.reset_index()
    date_col = "Date" if "Date" in hist.columns else hist.columns[0]
    hist["data"] = pd.to_datetime(hist[date_col]).dt.date
    hist["ticker"] = ticker
    hist["fechamento"] = pd.to_numeric(hist["Close"], errors="coerce")
    if "Dividends" in hist.columns:
        hist["dividendo"] = pd.to_numeric(hist["Dividends"], errors="coerce").fillna(0.0)
    else:
        hist["dividendo"] = 0.0

    if "Volume" in hist.columns:
        hist["volume"] = pd.to_numeric(hist["Volume"], errors="coerce").fillna(0.0).clip(lower=0.0)
    else:
        hist["volume"] = 0.0

    out = hist[["ticker", "data", "fechamento", "dividendo", "volume"]].dropna(subset=["data", "fechamento"])
    out = out[out["fechamento"] > 0].drop_duplicates(subset=["ticker", "data"], keep="last")
    if out.empty:
        raise ValueError(f"No valid positive quotes for {ticker}")
    return out


def extract_fii_quotes(
    start_date: date, end_date: date, bronze_dir: Path = BRONZE_DIR
) -> tuple[Path, float]:
    """Extract 5 years of daily quotes, dividends, and volume for all 15 configured FIIs."""
    target_path = bronze_dir / "fii_cotacoes.parquet"
    frames: list[pd.DataFrame] = []
    failed: list[str] = []
    t0 = time.perf_counter()

    for asset in FII_ASSETS:
        ticker = asset["ticker"]
        try:
            logger.info("Fetching yfinance history for %s", ticker)
            df_ticker = fetch_fii_history(ticker, start_date, end_date)
            frames.append(df_ticker)
        except Exception as exc:
            logger.error("Failed to fetch %s: %s", ticker, exc)
            failed.append(ticker)

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    try:
        if not frames:
            raise ValueError("All FII extractions failed")
        if failed:
            logger.warning("Partial extraction: failed tickers=%s", failed)

        combined = pd.concat(frames, ignore_index=True)
        combined = combined.sort_values(["ticker", "data"]).reset_index(drop=True)
        logger.info("yfinance extraction completed in %.2f ms", latency_ms)
        return atomic_write_parquet(combined, target_path), latency_ms
    except Exception as exc:
        if _has_valid_parquet(target_path):
            logger.warning(
                "FII extraction failed (%s); preserving existing valid Bronze file %s",
                exc,
                target_path,
            )
            return target_path, latency_ms
        raise


def run_extract(lookback_years: int = LOOKBACK_YEARS) -> dict[str, Any]:
    """Run full Bronze extraction for BCB macro series and FII quotes with API latency tracking."""
    end_date = date.today()
    start_date = end_date - timedelta(days=lookback_years * 365 + 2)
    logger.info("Starting Bronze extraction window=%s..%s", start_date, end_date)

    macro_path, bcb_latency_ms = extract_bcb_macro(start_date, end_date)
    fii_path, yfinance_latency_ms = extract_fii_quotes(start_date, end_date)
    return {
        "bcb_macro": macro_path,
        "fii_cotacoes": fii_path,
        "bcb_latency_ms": bcb_latency_ms,
        "yfinance_latency_ms": yfinance_latency_ms,
    }


if __name__ == "__main__":
    run_extract()

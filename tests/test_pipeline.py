"""QA test suite for PARALAXE DuckDB warehouse and exported JSON artifacts."""

from __future__ import annotations

import hashlib
import json
import math
from datetime import datetime
from pathlib import Path

import duckdb
import pytest

ROOT_DIR = Path(__file__).resolve().parent.parent
WAREHOUSE_PATH = ROOT_DIR / "data" / "warehouse.duckdb"
EXPORT_DIR = ROOT_DIR / "web" / "public" / "data"

EXPECTED_TICKERS = {
    "HGLG11.SA",
    "BTLG11.SA",
    "XPLG11.SA",
    "VILG11.SA",
    "MXRF11.SA",
    "KNCR11.SA",
    "CPTS11.SA",
    "RBRR11.SA",
    "XPML11.SA",
    "VISC11.SA",
    "HGBS11.SA",
    "KNRI11.SA",
    "HGRU11.SA",
    "TRXF11.SA",
    "BRCO11.SA",
}

EXPECTED_SEGMENTS = {
    "Logística",
    "Papel (CRI)",
    "Shoppings",
    "Híbrido/Lajes/Renda Urbana",
}

EXPECTED_TOP_LEVEL_JSON_FILES = {
    "gold_asset_metrics.json",
    "gold_timeseries_weekly.json",
    "gold_segment_macro_corr.json",
    "fato_macro.json",
}
EXPECTED_TICKER_JSON_FILES = {f"tickers/{t.removesuffix('.SA')}.json" for t in EXPECTED_TICKERS}
EXPECTED_METADATA_FILES = EXPECTED_TOP_LEVEL_JSON_FILES | EXPECTED_TICKER_JSON_FILES


@pytest.fixture(scope="module")
def db_con() -> duckdb.DuckDBPyConnection:
    assert WAREHOUSE_PATH.exists(), f"Warehouse not found at {WAREHOUSE_PATH}"
    con = duckdb.connect(str(WAREHOUSE_PATH), read_only=True)
    yield con
    con.close()


# ---------------------------------------------------------------------------
# 1. Referential Integrity & Coverage
# ---------------------------------------------------------------------------


def test_required_tables_populated(db_con: duckdb.DuckDBPyConnection) -> None:
    tables = {row[0] for row in db_con.execute("SHOW TABLES").fetchall()}
    required = {
        "dim_ativos",
        "dim_calendario",
        "fato_cotacoes",
        "fato_macro",
        "gold_timeseries",
        "gold_asset_metrics",
        "gold_segment_macro_corr",
    }
    missing = required - tables
    assert not missing, f"Missing tables in warehouse: {missing}"

    for table in required:
        count = db_con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        assert count > 0, f"Table {table} is empty"


def test_dim_ativos_completeness_and_uniqueness(db_con: duckdb.DuckDBPyConnection) -> None:
    rows = db_con.execute("SELECT ticker, segmento FROM dim_ativos").fetchall()
    tickers = [r[0] for r in rows]
    segments = {r[1] for r in rows}
    assert len(tickers) == len(set(tickers)), "Duplicate tickers in dim_ativos"
    assert set(tickers) == EXPECTED_TICKERS, f"Unexpected tickers: {set(tickers) ^ EXPECTED_TICKERS}"
    assert segments == EXPECTED_SEGMENTS, f"Unexpected segments: {segments ^ EXPECTED_SEGMENTS}"


def test_referential_integrity_fato_cotacoes(db_con: duckdb.DuckDBPyConnection) -> None:
    orphan_tickers = db_con.execute(
        """
        SELECT DISTINCT f.ticker
        FROM fato_cotacoes f
        LEFT JOIN dim_ativos a ON a.ticker = f.ticker
        WHERE a.ticker IS NULL
        """
    ).fetchall()
    assert not orphan_tickers, f"Orphan tickers in fato_cotacoes: {orphan_tickers}"

    orphan_dates = db_con.execute(
        """
        SELECT COUNT(*)
        FROM fato_cotacoes f
        LEFT JOIN dim_calendario c ON c.data = f.data
        WHERE c.data IS NULL
        """
    ).fetchone()[0]
    assert orphan_dates == 0, f"{orphan_dates} fato_cotacoes rows missing from dim_calendario"

    dupes = db_con.execute(
        """
        SELECT COUNT(*) FROM (
            SELECT ticker, data, COUNT(*) AS cnt
            FROM fato_cotacoes
            GROUP BY ticker, data
            HAVING COUNT(*) > 1
        )
        """
    ).fetchone()[0]
    assert dupes == 0, f"Found {dupes} duplicate (ticker, data) keys in fato_cotacoes"


def test_dim_calendario_coverage_and_macro_fk(db_con: duckdb.DuckDBPyConnection) -> None:
    cal_dupes = db_con.execute(
        "SELECT COUNT(*) FROM (SELECT data FROM dim_calendario GROUP BY data HAVING COUNT(*) > 1)"
    ).fetchone()[0]
    assert cal_dupes == 0, f"Duplicate dates in dim_calendario: {cal_dupes}"

    macro_orphans = db_con.execute(
        """
        SELECT COUNT(*)
        FROM fato_macro m
        LEFT JOIN dim_calendario c ON c.data = m.data
        WHERE c.data IS NULL
        """
    ).fetchone()[0]
    assert macro_orphans == 0, f"{macro_orphans} fato_macro rows missing from dim_calendario"

    missing_gold_tickers = db_con.execute(
        """
        SELECT a.ticker
        FROM dim_ativos a
        LEFT JOIN gold_asset_metrics g ON g.ticker = a.ticker
        WHERE g.ticker IS NULL
        """
    ).fetchall()
    assert not missing_gold_tickers, f"Tickers missing from gold_asset_metrics: {missing_gold_tickers}"


# ---------------------------------------------------------------------------
# 2. Absence of Critical Nulls
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("table", "columns"),
    [
        ("dim_ativos", ["ticker", "nome", "segmento", "risco_perfil"]),
        ("dim_calendario", ["data", "ano", "mes", "trimestre"]),
        ("fato_cotacoes", ["ticker", "data", "fechamento", "dividendo", "volume"]),
        ("fato_macro", ["data"]),
        (
            "gold_timeseries",
            [
                "ticker",
                "segmento",
                "data",
                "fechamento",
                "dividendo",
                "volume",
                "daily_return",
                "wealth_index",
                "nominal_cum_return",
                "real_wealth_index",
                "real_cum_return",
                "ipca_cum_return",
                "ipca_plus_6_cum_return",
                "drawdown",
            ],
        ),
        (
            "gold_asset_metrics",
            [
                "ticker",
                "nome",
                "segmento",
                "risco_perfil",
                "latest_date",
                "trading_days",
                "latest_price",
                "return_nominal_1y",
                "return_real_1y",
                "return_nominal_3y",
                "return_real_3y",
                "return_nominal_5y",
                "return_real_5y",
                "spread_real_ipca6_1a",
                "spread_real_ipca6_3a",
                "spread_real_ipca6_5a",
                "annualized_return",
                "annualized_volatility",
                "max_drawdown",
                "risk_free_rate",
                "sharpe_ratio",
                "dy_12m",
                "div_cv_12m",
                "avg_daily_liquidity_30d",
                "is_recovered",
                "segment_dy_mean",
                "segment_dy_std",
                "dy_zscore",
                "is_dy_anomaly",
            ],
        ),
        (
            "gold_segment_macro_corr",
            [
                "segmento",
                "months_count",
                "avg_monthly_return",
                "corr_selic_level",
                "corr_selic_delta",
                "selic_cycle_sensitivity",
            ],
        ),
    ],
)
def test_no_critical_nulls(db_con: duckdb.DuckDBPyConnection, table: str, columns: list[str]) -> None:
    checks = " OR ".join(f"{col} IS NULL" for col in columns)
    null_count = db_con.execute(f"SELECT COUNT(*) FROM {table} WHERE {checks}").fetchone()[0]
    assert null_count == 0, f"Found {null_count} rows with critical NULLs in {table}"


def test_fato_macro_series_populated(db_con: duckdb.DuckDBPyConnection) -> None:
    selic_cnt, ipca_cnt, cdi_cnt = db_con.execute(
        "SELECT COUNT(selic), COUNT(ipca_mensal), COUNT(cdi) FROM fato_macro"
    ).fetchone()
    assert selic_cnt > 0, "fato_macro.selic has no non-null values"
    assert ipca_cnt > 0, "fato_macro.ipca_mensal has no non-null values"
    assert cdi_cnt > 0, "fato_macro.cdi has no non-null values"


# ---------------------------------------------------------------------------
# 3. Sane Bounds on Calculated Metrics
# ---------------------------------------------------------------------------


def test_fato_cotacoes_bounds(db_con: duckdb.DuckDBPyConnection) -> None:
    bad_prices = db_con.execute(
        "SELECT COUNT(*) FROM fato_cotacoes WHERE fechamento <= 0 OR dividendo < 0 OR volume < 0"
    ).fetchone()[0]
    assert bad_prices == 0, f"Found {bad_prices} rows with non-positive price or negative dividend/volume"


def test_gold_timeseries_bounds(db_con: duckdb.DuckDBPyConnection) -> None:
    bad_rows = db_con.execute(
        """
        SELECT COUNT(*)
        FROM gold_timeseries
        WHERE fechamento <= 0
           OR volume < 0
           OR wealth_index <= 0
           OR real_wealth_index <= 0
           OR drawdown > 1e-12
           OR drawdown < -1.0
           OR NOT isfinite(ipca_cum_return)
           OR NOT isfinite(ipca_plus_6_cum_return)
        """
    ).fetchone()[0]
    assert bad_rows == 0, f"Found {bad_rows} out-of-bounds rows in gold_timeseries"


def test_gold_asset_metrics_bounds_and_finiteness(db_con: duckdb.DuckDBPyConnection) -> None:
    rows = db_con.execute(
        """
        SELECT
            ticker,
            trading_days,
            latest_price,
            return_nominal_1y,
            return_real_1y,
            return_nominal_3y,
            return_real_3y,
            return_nominal_5y,
            return_real_5y,
            spread_real_ipca6_1a,
            spread_real_ipca6_3a,
            spread_real_ipca6_5a,
            annualized_return,
            annualized_volatility,
            max_drawdown,
            risk_free_rate,
            sharpe_ratio,
            dy_12m,
            div_cv_12m,
            avg_daily_liquidity_30d,
            recovery_days,
            is_recovered,
            dy_zscore,
            is_dy_anomaly
        FROM gold_asset_metrics
        """
    ).fetchall()
    assert len(rows) == len(EXPECTED_TICKERS)

    for row in rows:
        (
            ticker,
            trading_days,
            latest_price,
            ret_n1,
            ret_r1,
            ret_n3,
            ret_r3,
            ret_n5,
            ret_r5,
            sp_1a,
            sp_3a,
            sp_5a,
            ann_ret,
            ann_vol,
            max_dd,
            rf_rate,
            sharpe,
            dy_12m,
            div_cv_12m,
            avg_liq_30d,
            recovery_days,
            is_recovered,
            dy_zscore,
            is_anomaly,
        ) = row

        assert trading_days > 0, f"{ticker}: trading_days <= 0"
        assert latest_price > 0, f"{ticker}: latest_price <= 0"
        assert ann_vol >= 0, f"{ticker}: negative volatility {ann_vol}"
        assert -1.0 <= max_dd <= 0.0, f"{ticker}: max_drawdown {max_dd} outside [-1, 0]"
        assert dy_12m >= 0, f"{ticker}: negative dy_12m {dy_12m}"
        assert div_cv_12m >= 0, f"{ticker}: negative div_cv_12m {div_cv_12m}"
        assert avg_liq_30d >= 0, f"{ticker}: negative avg_daily_liquidity_30d {avg_liq_30d}"
        assert 0.0 <= rf_rate <= 1.0, f"{ticker}: implausible risk_free_rate {rf_rate}"

        assert isinstance(is_recovered, bool), f"{ticker}: is_recovered is not bool"
        if is_recovered:
            assert recovery_days is not None and recovery_days >= 0, (
                f"{ticker}: recovered asset must have recovery_days >= 0, got {recovery_days}"
            )
        else:
            assert recovery_days is None, (
                f"{ticker}: unrecovered asset must have null recovery_days, got {recovery_days}"
            )

        numeric_vals = [
            ret_n1,
            ret_r1,
            ret_n3,
            ret_r3,
            ret_n5,
            ret_r5,
            sp_1a,
            sp_3a,
            sp_5a,
            ann_ret,
            ann_vol,
            max_dd,
            rf_rate,
            sharpe,
            dy_12m,
            div_cv_12m,
            avg_liq_30d,
            dy_zscore,
        ]
        assert all(math.isfinite(v) for v in numeric_vals), f"{ticker}: non-finite metric in {numeric_vals}"
        assert is_anomaly == (dy_zscore > 2.0), f"{ticker}: is_dy_anomaly mismatch with dy_zscore={dy_zscore}"


def test_gold_segment_macro_corr_bounds(db_con: duckdb.DuckDBPyConnection) -> None:
    rows = db_con.execute(
        "SELECT segmento, months_count, avg_monthly_return, corr_selic_level, corr_selic_delta FROM gold_segment_macro_corr"
    ).fetchall()
    assert {r[0] for r in rows} == EXPECTED_SEGMENTS
    for seg, months, avg_ret, corr_lvl, corr_dlt in rows:
        assert months > 0, f"{seg}: months_count <= 0"
        assert math.isfinite(avg_ret), f"{seg}: non-finite avg_monthly_return"
        assert math.isfinite(corr_lvl) and -1.0 <= corr_lvl <= 1.0, f"{seg}: invalid corr_selic_level {corr_lvl}"
        assert math.isfinite(corr_dlt) and -1.0 <= corr_dlt <= 1.0, f"{seg}: invalid corr_selic_delta {corr_dlt}"


# ---------------------------------------------------------------------------
# 4. Exported JSON Schema & Integrity
# ---------------------------------------------------------------------------


def test_metadata_json_and_hashes(db_con: duckdb.DuckDBPyConnection) -> None:
    meta_path = EXPORT_DIR / "metadata.json"
    assert meta_path.exists(), f"Missing {meta_path}"

    metadata = json.loads(meta_path.read_text(encoding="utf-8"))
    assert "updated_at" in metadata and "sha256" in metadata and "files" in metadata

    # Validate ISO-8601 UTC timestamp
    parsed_ts = datetime.strptime(metadata["updated_at"], "%Y-%m-%dT%H:%M:%SZ")
    assert parsed_ts.year >= 2024

    files_meta = metadata["files"]
    assert set(files_meta.keys()) == EXPECTED_METADATA_FILES

    for filename, info in files_meta.items():
        fpath = EXPORT_DIR / filename
        assert fpath.exists(), f"Missing exported file {fpath}"
        raw_bytes = fpath.read_bytes()
        assert len(raw_bytes) == info["bytes"], f"{filename}: byte size mismatch"
        actual_sha = hashlib.sha256(raw_bytes).hexdigest()
        assert actual_sha == info["sha256"], f"{filename}: sha256 mismatch"
        records = json.loads(raw_bytes.decode("utf-8"))
        assert isinstance(records, list) and len(records) == info["rows"], f"{filename}: row count mismatch"

    expected_bundle_input = "|".join(
        f"{name}:{files_meta[name]['sha256']}" for name in sorted(files_meta)
    ).encode("utf-8")
    expected_bundle_sha = hashlib.sha256(expected_bundle_input).hexdigest()
    assert metadata["sha256"] == expected_bundle_sha, "Overall metadata sha256 mismatch"


def test_quality_report_json(db_con: duckdb.DuckDBPyConnection) -> None:
    qr_path = EXPORT_DIR / "quality_report.json"
    assert qr_path.exists(), f"Missing {qr_path}"

    report = json.loads(qr_path.read_text(encoding="utf-8"))
    required_keys = {
        "run_at",
        "bcb_latency_ms",
        "yfinance_latency_ms",
        "duckdb_build_ms",
        "bronze_macro_rows",
        "bronze_fii_rows",
        "silver_filtered_rows",
        "gold_timeseries_rows",
        "gold_weekly_rows",
        "tickers_exported",
        "sha256_manifest",
    }
    missing = required_keys - set(report.keys())
    assert not missing, f"quality_report.json missing keys: {missing}"

    parsed_ts = datetime.strptime(report["run_at"], "%Y-%m-%dT%H:%M:%SZ")
    assert parsed_ts.year >= 2024
    assert report["bcb_latency_ms"] >= 0
    assert report["yfinance_latency_ms"] >= 0
    assert report["duckdb_build_ms"] >= 0
    assert report["bronze_macro_rows"] > 0
    assert report["bronze_fii_rows"] > 0
    assert report["silver_filtered_rows"] >= 0
    assert report["tickers_exported"] == len(EXPECTED_TICKERS)

    ts_count = db_con.execute("SELECT COUNT(*) FROM gold_timeseries").fetchone()[0]
    assert report["gold_timeseries_rows"] == ts_count

    weekly = json.loads((EXPORT_DIR / "gold_timeseries_weekly.json").read_text(encoding="utf-8"))
    assert report["gold_weekly_rows"] == len(weekly)

    metadata = json.loads((EXPORT_DIR / "metadata.json").read_text(encoding="utf-8"))
    assert report["sha256_manifest"] == metadata["sha256"]


def test_gold_timeseries_weekly_json() -> None:
    weekly_path = EXPORT_DIR / "gold_timeseries_weekly.json"
    assert weekly_path.exists(), f"Missing {weekly_path}"

    records = json.loads(weekly_path.read_text(encoding="utf-8"))
    assert isinstance(records, list) and len(records) > 0

    required_keys = {
        "data",
        "portfolio_nominal",
        "portfolio_real",
        "ipca_cum",
        "ipca_plus_6_cum",
        "selic_cum",
        "segments",
    }
    dates = []
    for row in records:
        missing = required_keys - set(row.keys())
        assert not missing, f"gold_timeseries_weekly.json row missing keys: {missing}"
        dates.append(row["data"])
        for k in ("portfolio_nominal", "portfolio_real", "ipca_cum", "ipca_plus_6_cum", "selic_cum"):
            assert math.isfinite(row[k]), f"Non-finite {k} at {row['data']}"
        segs = row["segments"]
        assert set(segs.keys()) == EXPECTED_SEGMENTS, f"Unexpected segments at {row['data']}: {segs.keys()}"
        for seg_name, seg_vals in segs.items():
            assert set(seg_vals.keys()) == {"nominal", "real"}, f"Bad segment keys for {seg_name}"
            assert math.isfinite(seg_vals["nominal"]) and math.isfinite(seg_vals["real"])

    assert dates == sorted(dates), "gold_timeseries_weekly.json dates are not sorted ascending"


def test_per_ticker_json_files(db_con: duckdb.DuckDBPyConnection) -> None:
    required_keys = {
        "data",
        "fechamento",
        "dividendo",
        "nominal_cum_return",
        "real_cum_return",
        "ipca_plus_6_cum_return",
        "drawdown",
    }
    for full_ticker in sorted(EXPECTED_TICKERS):
        clean_ticker = full_ticker.removesuffix(".SA")
        fpath = EXPORT_DIR / "tickers" / f"{clean_ticker}.json"
        assert fpath.exists(), f"Missing per-ticker JSON {fpath}"

        records = json.loads(fpath.read_text(encoding="utf-8"))
        db_count = db_con.execute(
            "SELECT COUNT(*) FROM gold_timeseries WHERE ticker = ?", [full_ticker]
        ).fetchone()[0]
        assert len(records) == db_count, f"{clean_ticker}.json rows ({len(records)}) != DB rows ({db_count})"

        dates = []
        for row in records:
            missing = required_keys - set(row.keys())
            assert not missing, f"{clean_ticker}.json missing keys: {missing}"
            dates.append(row["data"])
            assert row["fechamento"] > 0, f"{clean_ticker}.json non-positive fechamento at {row['data']}"
            assert row["dividendo"] >= 0, f"{clean_ticker}.json negative dividendo at {row['data']}"
            assert -1.0 <= row["drawdown"] <= 1e-12, f"{clean_ticker}.json invalid drawdown at {row['data']}"
            for k in ("nominal_cum_return", "real_cum_return", "ipca_plus_6_cum_return"):
                assert math.isfinite(row[k]), f"{clean_ticker}.json non-finite {k} at {row['data']}"

        assert dates == sorted(dates), f"{clean_ticker}.json dates not sorted ascending"


def test_exported_json_schemas_and_db_parity(db_con: duckdb.DuckDBPyConnection) -> None:
    expected_schemas = {
        "gold_asset_metrics.json": {
            "table": "gold_asset_metrics",
            "keys": {
                "ticker",
                "nome",
                "segmento",
                "risco_perfil",
                "latest_date",
                "trading_days",
                "latest_price",
                "return_nominal_1y",
                "return_real_1y",
                "return_nominal_3y",
                "return_real_3y",
                "return_nominal_5y",
                "return_real_5y",
                "spread_real_ipca6_1a",
                "spread_real_ipca6_3a",
                "spread_real_ipca6_5a",
                "annualized_return",
                "annualized_volatility",
                "max_drawdown",
                "risk_free_rate",
                "sharpe_ratio",
                "dy_12m",
                "div_cv_12m",
                "avg_daily_liquidity_30d",
                "recovery_days",
                "is_recovered",
                "dy_zscore",
                "is_dy_anomaly",
            },
        },
        "gold_segment_macro_corr.json": {
            "table": "gold_segment_macro_corr",
            "keys": {
                "segmento",
                "months_count",
                "avg_monthly_return",
                "corr_selic_level",
                "corr_selic_delta",
                "selic_cycle_sensitivity",
            },
        },
        "fato_macro.json": {
            "table": "fato_macro",
            "keys": {"data", "selic", "ipca_mensal", "cdi"},
        },
    }

    for filename, spec in expected_schemas.items():
        records = json.loads((EXPORT_DIR / filename).read_text(encoding="utf-8"))
        db_count = db_con.execute(f"SELECT COUNT(*) FROM {spec['table']}").fetchone()[0]
        assert len(records) == db_count, f"{filename}: JSON rows ({len(records)}) != DB rows ({db_count})"
        sample = records[0]
        missing_keys = spec["keys"] - set(sample.keys())
        assert not missing_keys, f"{filename}: missing keys {missing_keys}"

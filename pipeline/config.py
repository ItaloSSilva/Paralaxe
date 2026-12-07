"""Shared configuration and asset metadata for the PARALAXE pipeline."""

from __future__ import annotations

from pathlib import Path
from typing import TypedDict


class AssetMetadata(TypedDict):
    ticker: str
    nome: str
    segmento: str
    risco_perfil: str


ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
BRONZE_DIR = DATA_DIR / "bronze"
WAREHOUSE_PATH = DATA_DIR / "warehouse.duckdb"
SQL_DIR = Path(__file__).resolve().parent / "sql"
EXPORT_DIR = ROOT_DIR / "web" / "public" / "data"

LOOKBACK_YEARS = 5

BCB_SERIES: dict[str, int] = {
    "selic": 432,       # Taxa Selic Meta (% a.a.)
    "ipca_mensal": 433, # IPCA - Variação mensal (%)
    "cdi": 12,          # Taxa CDI diária (% a.d.)
}

FII_ASSETS: list[AssetMetadata] = [
    # Logística
    {"ticker": "HGLG11.SA", "nome": "CSHG Logística", "segmento": "Logística", "risco_perfil": "Moderado"},
    {"ticker": "BTLG11.SA", "nome": "BTG Pactual Logística", "segmento": "Logística", "risco_perfil": "Moderado"},
    {"ticker": "XPLG11.SA", "nome": "XP Log", "segmento": "Logística", "risco_perfil": "Moderado"},
    {"ticker": "VILG11.SA", "nome": "Vinci Logística", "segmento": "Logística", "risco_perfil": "Moderado"},
    # Papel (CRI)
    {"ticker": "MXRF11.SA", "nome": "Maxi Renda", "segmento": "Papel (CRI)", "risco_perfil": "Moderado"},
    {"ticker": "KNCR11.SA", "nome": "Kinea Rendimentos Imobiliários", "segmento": "Papel (CRI)", "risco_perfil": "Conservador"},
    {"ticker": "CPTS11.SA", "nome": "Capitânia Securities II", "segmento": "Papel (CRI)", "risco_perfil": "Arrojado"},
    {"ticker": "RBRR11.SA", "nome": "RBR Rendimento High Grade", "segmento": "Papel (CRI)", "risco_perfil": "Moderado"},
    # Shoppings
    {"ticker": "XPML11.SA", "nome": "XP Malls", "segmento": "Shoppings", "risco_perfil": "Moderado"},
    {"ticker": "VISC11.SA", "nome": "Vinci Shopping Centers", "segmento": "Shoppings", "risco_perfil": "Moderado"},
    {"ticker": "HGBS11.SA", "nome": "Hedge Brasil Shopping", "segmento": "Shoppings", "risco_perfil": "Moderado"},
    # Híbrido / Lajes / Renda Urbana
    {"ticker": "KNRI11.SA", "nome": "Kinea Renda Imobiliária", "segmento": "Híbrido/Lajes/Renda Urbana", "risco_perfil": "Conservador"},
    {"ticker": "HGRU11.SA", "nome": "CSHG Renda Urbana", "segmento": "Híbrido/Lajes/Renda Urbana", "risco_perfil": "Moderado"},
    {"ticker": "TRXF11.SA", "nome": "TRX Real Estate", "segmento": "Híbrido/Lajes/Renda Urbana", "risco_perfil": "Moderado"},
    {"ticker": "BRCO11.SA", "nome": "Bresco Logística", "segmento": "Híbrido/Lajes/Renda Urbana", "risco_perfil": "Moderado"},
]

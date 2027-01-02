"""Environment configuration for EchoTrace Risk Intelligence API."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = BASE_DIR.parent
_IS_SERVERLESS = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
DATA_DIR = Path("/tmp/echotrace_risk_data") if _IS_SERVERLESS else BASE_DIR / "data"
EVIDENCE_DIR = Path("/tmp/echotrace_evidence_vault") if _IS_SERVERLESS else BACKEND_DIR / "storage" / "evidence_vault"
STORE_FILE = DATA_DIR / "echotrace_store.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

MONGODB_URI: str = os.getenv("MONGODB_URI", "").strip()
MONGODB_DB: str = os.getenv("MONGODB_DB", "echotrace_risk_intel").strip() or "echotrace_risk_intel"

MAX_UPLOAD_BYTES: int = int(os.getenv("MAX_UPLOAD_BYTES", str(25 * 1024 * 1024)))  # 25 MB
RISK_WARN_THRESHOLD: int = int(os.getenv("RISK_WARN_THRESHOLD", "25"))
RISK_HOLD_THRESHOLD: int = int(os.getenv("RISK_HOLD_THRESHOLD", "50"))
RISK_BLOCK_THRESHOLD: int = int(os.getenv("RISK_BLOCK_THRESHOLD", "75"))

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://echotrace-mu.vercel.app",
]

_env_origins = os.getenv("CORS_ORIGINS", "").strip()
CORS_ORIGINS: list[str] = (
    [o.strip() for o in _env_origins.split(",") if o.strip()]
    if _env_origins
    else DEFAULT_CORS_ORIGINS
)

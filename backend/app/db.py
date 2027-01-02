"""Database repository layer: MongoDB (pymongo) with zero-setup persistent JSON fallback.

If MONGODB_URI is set and reachable, collections live in MongoDB.
Otherwise, the store persists atomically to backend/app/data/echotrace_store.json
with identical CRUD semantics so the app runs cleanly out of the box with zero setup.
"""

from __future__ import annotations

import copy
import json
import logging
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.config import MONGODB_DB, MONGODB_URI, STORE_FILE
from app.risk_engine import normalize_bank, normalize_phone, normalize_upi

logger = logging.getLogger("echotrace.db")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def display_timestamp() -> str:
    return datetime.now().strftime("%b %d, %Y · %H:%M IST")


def _build_seed_data() -> dict[str, list[dict[str, Any]]]:
    """Start completely clean with zero demo/fake pre-seeded records."""
    return {
        "evidence": [],
        "incidents": [],
        "watchlist": [],
        "conversations": [],
        "assessments": [],
    }


class DataRepository:
    """Unified repository supporting MongoDB or atomic persistent JSON storage."""

    COLLECTIONS = ("evidence", "incidents", "watchlist", "conversations", "assessments")

    def __init__(self, store_path: Path = STORE_FILE) -> None:
        self._lock = threading.RLock()
        self._store_path = store_path
        self._mongo_client = None
        self._mongo_db = None
        self._mode = "local_persistent"
        self._data: dict[str, list[dict[str, Any]]] = {}

        if MONGODB_URI:
            try:
                from pymongo import MongoClient

                client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=2500)
                client.admin.command("ping")
                self._mongo_client = client
                self._mongo_db = client[MONGODB_DB]
                self._mode = "mongodb"
                logger.info("Connected to MongoDB database '%s'", MONGODB_DB)
            except Exception as exc:
                logger.warning("MongoDB unavailable (%s); falling back to persistent local store.", exc)
                self._mode = "local_persistent"

        if self._mode == "mongodb":
            self._ensure_mongo_seed()
        else:
            self._load_or_seed_json()

    @property
    def storage_mode(self) -> str:
        return self._mode

    @property
    def db_name(self) -> str:
        return MONGODB_DB if self._mode == "mongodb" else self._store_path.name

    def _ensure_mongo_seed(self) -> None:
        assert self._mongo_db is not None
        seed = _build_seed_data()
        for col in self.COLLECTIONS:
            collection = self._mongo_db[col]
            if collection.count_documents({}) == 0:
                docs = copy.deepcopy(seed[col])
                if docs:
                    collection.insert_many(docs)

    def _load_or_seed_json(self) -> None:
        with self._lock:
            if self._store_path.exists():
                try:
                    raw = json.loads(self._store_path.read_text(encoding="utf-8"))
                    if isinstance(raw, dict) and all(k in raw for k in self.COLLECTIONS):
                        self._data = raw
                        return
                except Exception as exc:
                    logger.warning("Store file corrupted (%s); recreating with seed data.", exc)
            self._data = _build_seed_data()
            self._save_json()

    def _save_json(self) -> None:
        self._store_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._store_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._data, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self._store_path)

    def list_all(self, collection: str) -> list[dict[str, Any]]:
        if self._mode == "mongodb":
            assert self._mongo_db is not None
            docs = list(self._mongo_db[collection].find({}, {"_id": 0}))
            return docs
        with self._lock:
            return copy.deepcopy(self._data.get(collection, []))

    def get_by_id(self, collection: str, item_id: str) -> dict[str, Any] | None:
        if self._mode == "mongodb":
            assert self._mongo_db is not None
            return self._mongo_db[collection].find_one({"id": item_id}, {"_id": 0})
        with self._lock:
            for item in self._data.get(collection, []):
                if item.get("id") == item_id:
                    return copy.deepcopy(item)
            return None

    def insert(self, collection: str, doc: dict[str, Any]) -> dict[str, Any]:
        payload = copy.deepcopy(doc)
        if self._mode == "mongodb":
            assert self._mongo_db is not None
            self._mongo_db[collection].insert_one(copy.deepcopy(payload))
            return payload
        with self._lock:
            self._data.setdefault(collection, []).insert(0, payload)
            self._save_json()
            return copy.deepcopy(payload)

    def update(self, collection: str, item_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if self._mode == "mongodb":
            assert self._mongo_db is not None
            self._mongo_db[collection].update_one({"id": item_id}, {"$set": copy.deepcopy(updates)})
            return self.get_by_id(collection, item_id)
        with self._lock:
            items = self._data.get(collection, [])
            for idx, item in enumerate(items):
                if item.get("id") == item_id:
                    items[idx] = {**item, **copy.deepcopy(updates)}
                    self._save_json()
                    return copy.deepcopy(items[idx])
            return None

    def delete(self, collection: str, item_id: str) -> bool:
        if self._mode == "mongodb":
            assert self._mongo_db is not None
            res = self._mongo_db[collection].delete_one({"id": item_id})
            return res.deleted_count > 0
        with self._lock:
            items = self._data.get(collection, [])
            before = len(items)
            self._data[collection] = [item for item in items if item.get("id") != item_id]
            if len(self._data[collection]) != before:
                self._save_json()
                return True
            return False

    def upsert_watchlist_from_incident(self, incident: dict[str, Any]) -> int:
        """Auto-add suspect phone, UPI, and bank account indicators to the watchlist."""
        candidates: list[tuple[str, str, int]] = []
        norm_phone = normalize_phone(incident.get("phoneReported"))
        norm_upi = normalize_upi(incident.get("suspectUpiId"))
        norm_bank = normalize_bank(incident.get("suspectBankAccount"))

        if norm_phone:
            candidates.append(("PHONE", norm_phone, 84))
        if norm_upi:
            candidates.append(("UPI_ID", norm_upi, 90))
        if norm_bank:
            candidates.append(("BANK_ACCOUNT", norm_bank, 90))

        updated_count = 0
        existing_entries = self.list_all("watchlist")
        now = utc_now_iso()

        for itype, ival, base_weight in candidates:
            match = next(
                (
                    w
                    for w in existing_entries
                    if w.get("indicatorType") == itype and str(w.get("indicatorValue", "")).lower() == ival.lower()
                ),
                None,
            )
            if match:
                self.update(
                    "watchlist",
                    match["id"],
                    {
                        "reportCount": int(match.get("reportCount", 1)) + 1,
                        "riskWeight": min(100, max(int(match.get("riskWeight", base_weight)), base_weight) + 3),
                        "lastSeenAt": now,
                        "status": "ACTIVE",
                    },
                )
            else:
                new_doc = {
                    "id": f"WL-{uuid.uuid4().hex[:6].upper()}",
                    "indicatorType": itype,
                    "indicatorValue": ival,
                    "riskWeight": base_weight,
                    "reportCount": 1,
                    "source": "INCIDENT_REPORT",
                    "status": "ACTIVE",
                    "notes": f"Auto-indexed from incident {incident.get('id', 'unknown')}.",
                    "lastSeenAt": now,
                }
                self.insert("watchlist", new_doc)
                existing_entries.append(new_doc)
            updated_count += 1
        return updated_count


def create_repository() -> DataRepository:
    return DataRepository()

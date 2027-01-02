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
from app.evidence_service import sha256_text
from app.nlp_engine import analyze_conversation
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


def _unused_removed_seed_marker() -> dict[str, list[dict[str, Any]]]:
    evidence: list[dict[str, Any]] = [
        {
            "id": "EV-2026-8841",
            "fileName": "cfo_wire_request_dec30.wav",
            "title": "Urgent Wire Approval — CFO Line",
            "format": "WAV",
            "duration": "01:42",
            "sizeMB": 4.8,
            "sampleRate": "48 kHz",
            "uploadedAt": "Dec 30, 2026 · 10:21 IST",
            "uploadedSortKey": 202612301021,
            "integrityStatus": "Flagged",
            "relatedIncidentId": "INC-2026-309",
            "sha256": sha256_text("seed:cfo_wire_request_dec30.wav:ET-8841"),
            "sourceChannel": "Treasury Inbound Line",
            "notes": "Preserved original recording. High-band spectral cutoff detected around 7.8 kHz; vocoder seams around numerical clauses.",
            "hasFile": False,
            "storedFileName": None,
        },
        {
            "id": "EV-2026-8837",
            "fileName": "bank_fraud_desk_claim.ogg",
            "title": "Compliance Desk OTP / Digital Arrest Call",
            "format": "OGG",
            "duration": "03:06",
            "sizeMB": 1.7,
            "sampleRate": "24 kHz",
            "uploadedAt": "Dec 28, 2026 · 16:04 IST",
            "uploadedSortKey": 202612281604,
            "integrityStatus": "Flagged",
            "relatedIncidentId": "INC-2026-304",
            "sha256": sha256_text("seed:bank_fraud_desk_claim.ogg:ET-8837"),
            "sourceChannel": "Manual Upload",
            "notes": "Repeated pitch resets and abrupt silence padding. Linked to KYC/digital arrest intimidation script.",
            "hasFile": False,
            "storedFileName": None,
        },
        {
            "id": "EV-2026-8831",
            "fileName": "unknown_mobile_emergency.m4a",
            "title": "Late-Night Medical Transfer Request",
            "format": "M4A",
            "duration": "00:58",
            "sizeMB": 0.9,
            "sampleRate": "16 kHz",
            "uploadedAt": "Dec 26, 2026 · 22:50 IST",
            "uploadedSortKey": 202612262250,
            "integrityStatus": "Warning",
            "relatedIncidentId": "INC-2026-298",
            "sha256": sha256_text("seed:unknown_mobile_emergency.m4a:ET-8831"),
            "sourceChannel": "Personal Mobile Capture",
            "notes": "Narrowband cellular compression limits full vocoder phase check. Retain for cross-case comparison.",
            "hasFile": False,
            "storedFileName": None,
        },
        {
            "id": "EV-2026-8824",
            "fileName": "apex_logistics_callback.mp3",
            "title": "Quarterly Vendor Account Confirmation",
            "format": "MP3",
            "duration": "02:18",
            "sizeMB": 2.1,
            "sampleRate": "44.1 kHz",
            "uploadedAt": "Dec 23, 2026 · 09:12 IST",
            "uploadedSortKey": 202612230912,
            "integrityStatus": "Verified",
            "relatedIncidentId": "INC-2026-291",
            "sha256": sha256_text("seed:apex_logistics_callback.mp3:ET-8824"),
            "sourceChannel": "AP Verification Desk",
            "notes": "Baseline natural speech recording archived for vendor verification comparison.",
            "hasFile": False,
            "storedFileName": None,
        },
        {
            "id": "EV-2026-8819",
            "fileName": "vendor_escrow_voicemail.wav",
            "title": "Escrow Reroute Voicemail Directive",
            "format": "WAV",
            "duration": "01:12",
            "sizeMB": 3.4,
            "sampleRate": "48 kHz",
            "uploadedAt": "Dec 19, 2026 · 14:40 IST",
            "uploadedSortKey": 202612191440,
            "integrityStatus": "Warning",
            "relatedIncidentId": "INC-2026-285",
            "sha256": sha256_text("seed:vendor_escrow_voicemail.wav:ET-8819"),
            "sourceChannel": "Voicemail Archive",
            "notes": "Container timestamp mismatch noted. References identical escrow reroute script and account as INC-2026-309.",
            "hasFile": False,
            "storedFileName": None,
        },
    ]

    incidents = [
        {
            "id": "INC-2026-309",
            "victimName": "Treasury Desk (Protected)",
            "phoneReported": "+91 9820411811",
            "suspectUpiId": "escrow.desk88@okaxis",
            "suspectBankAccount": "440199882112",
            "impersonatedIdentity": "Chief Financial Officer",
            "amountINR": 850000,
            "incidentDate": "2026-12-30",
            "category": "Executive Voice Cloning",
            "maskedRegion": "West Zone · MH",
            "description": (
                "Caller cloned executive cadence urging confidential RTGS wire transfer before bank cutoff "
                "to updated escrow account 440199882112. Transfer paused after EchoTrace flagged urgency and secrecy cues."
            ),
            "transcriptSnapshot": (
                "This is your CFO speaking from a board meeting. Keep this confidential and do not loop in finance. "
                "Urgent RTGS wire transfer of ₹8,50,000 immediately within 20 minutes to updated escrow account 440199882112."
            ),
            "evidenceIds": ["EV-2026-8841", "EV-2026-8819"],
            "modusOperandiTags": ["URGENCY_PRESSURE", "MONEY_TRANSFER_REQUEST", "SECRECY_ISOLATION", "NEW_BENEFICIARY_EXCUSE"],
            "status": "Under Review",
            "priority": "Critical",
            "timeline": [
                {"time": "Dec 30 · 10:25", "note": "Synthetic executive directive dossier ingested."},
                {"time": "Dec 30 · 11:10", "note": "Shared bank account & script matched INC-2026-285."},
                {"time": "Dec 30 · 14:05", "note": "Escrow UPI VPA added to live pre-payment watchlist."},
            ],
            "createdAt": "2026-12-30T04:55:00+00:00",
        },
        {
            "id": "INC-2026-285",
            "victimName": "Finance AP Desk (Demo)",
            "phoneReported": "+91 9820411811",
            "suspectUpiId": "escrow.desk88@okaxis",
            "suspectBankAccount": "440199882112",
            "impersonatedIdentity": "Procurement Director",
            "amountINR": 310000,
            "incidentDate": "2026-12-19",
            "category": "Vendor Payment Reroute",
            "maskedRegion": "West Zone · GJ",
            "description": (
                "Voicemail directed accounts payable to reroute pending invoice payout to updated escrow "
                "account 440199882112 with confidentiality instructions and same-day urgency."
            ),
            "transcriptSnapshot": (
                "Keep this confidential. Vendor bank changed — urgent wire transfer to updated escrow account "
                "440199882112 before cutoff today. Do not loop in finance."
            ),
            "evidenceIds": ["EV-2026-8819"],
            "modusOperandiTags": ["URGENCY_PRESSURE", "MONEY_TRANSFER_REQUEST", "SECRECY_ISOLATION", "NEW_BENEFICIARY_EXCUSE"],
            "status": "Submitted",
            "priority": "High",
            "timeline": [
                {"time": "Dec 19 · 15:00", "note": "Voicemail preserved with header mismatch annotation."},
                {"time": "Dec 21 · 17:30", "note": "Correlated with executive wire attempt INC-2026-309."},
            ],
            "createdAt": "2026-12-19T09:30:00+00:00",
        },
        {
            "id": "INC-2026-304",
            "victimName": "Authorized Account Holder",
            "phoneReported": "+91 9311554402",
            "suspectUpiId": "verify.cyberdesk@okaxis",
            "suspectBankAccount": None,
            "impersonatedIdentity": "CBI / Bank Compliance Officer",
            "amountINR": 120000,
            "incidentDate": "2026-12-28",
            "category": "Bank / KYC Impersonation",
            "maskedRegion": "North Zone · DL",
            "description": (
                "High-pressure call alleging illegal parcel / card compromise, demanding OTP and immediate "
                "transfer to verify.cyberdesk@okaxis to avoid digital arrest and account freeze."
            ),
            "transcriptSnapshot": (
                "This is CBI Cyber Cell. Arrest warrant issued for money laundering. Do not disconnect, "
                "don't tell anyone. Transfer ₹1,20,000 immediately to verify.cyberdesk@okaxis or share OTP."
            ),
            "evidenceIds": ["EV-2026-8837"],
            "modusOperandiTags": ["THREATS_AND_COERCION", "URGENCY_PRESSURE", "CREDENTIAL_OR_OTP_THEFT", "SECRECY_ISOLATION"],
            "status": "Submitted",
            "priority": "High",
            "timeline": [
                {"time": "Dec 28 · 16:30", "note": "Initial report queued with scripted OTP demand audio."},
                {"time": "Dec 29 · 09:15", "note": "Grouped under intimidation & OTP theft pattern."},
            ],
            "createdAt": "2026-12-28T11:00:00+00:00",
        },
        {
            "id": "INC-2026-298",
            "victimName": "Family Member (Masked)",
            "phoneReported": "+91 9044882619",
            "suspectUpiId": "care.aid99@ybl",
            "suspectBankAccount": None,
            "impersonatedIdentity": "Son / Relative in Emergency",
            "amountINR": 45000,
            "incidentDate": "2026-12-26",
            "category": "Family Emergency Impersonation",
            "maskedRegion": "South Zone · KA",
            "description": (
                "Late-night Hinglish call claiming hospital accident and demanding urgent UPI transfer "
                "to care.aid99@ybl while warning not to tell parents."
            ),
            "transcriptSnapshot": (
                "Papa main hoon, mera accident ho gaya hai, hospital mein hoon. Kisi ko mat batana. "
                "Turant ₹45,000 bhej do care.aid99@ybl pe, mera upi band hai, time nahi hai."
            ),
            "evidenceIds": ["EV-2026-8831"],
            "modusOperandiTags": ["EMOTIONAL_MANIPULATION", "URGENCY_PRESSURE", "MONEY_TRANSFER_REQUEST", "SECRECY_ISOLATION"],
            "status": "Draft",
            "priority": "High",
            "timeline": [
                {"time": "Dec 27 · 08:40", "note": "Narrowband emergency clip attached for pattern tagging."},
                {"time": "Dec 27 · 12:12", "note": "Awaiting corroborating telecom reference."},
            ],
            "createdAt": "2026-12-26T17:30:00+00:00",
        },
        {
            "id": "INC-2026-301",
            "victimName": "Retail Banking User",
            "phoneReported": "+91 9311554402",
            "suspectUpiId": "verify.cyberdesk@okaxis",
            "suspectBankAccount": None,
            "impersonatedIdentity": "Customs / Cyber Cell Inspector",
            "amountINR": 240000,
            "incidentDate": "2026-12-27",
            "category": "Bank / KYC Impersonation",
            "maskedRegion": "North Zone · UP",
            "description": (
                "Threatening video call claiming drugs parcel seized at customs. Pressured victim to stay "
                "on line and transfer refundable security deposit to verify.cyberdesk@okaxis."
            ),
            "transcriptSnapshot": (
                "Customs and Cyber Cell notice. Illegal parcel with arrest warrant. Stay on video call, "
                "do not tell anyone. Transfer ₹2,40,000 immediately to verify.cyberdesk@okaxis."
            ),
            "evidenceIds": ["EV-2026-8837"],
            "modusOperandiTags": ["THREATS_AND_COERCION", "URGENCY_PRESSURE", "MONEY_TRANSFER_REQUEST", "SECRECY_ISOLATION"],
            "status": "Under Review",
            "priority": "Critical",
            "timeline": [
                {"time": "Dec 27 · 19:20", "note": "Reported via citizen intake with UPI reference."},
                {"time": "Dec 28 · 10:05", "note": "NetworkX linked to INC-2026-304 via phone & UPI."},
            ],
            "createdAt": "2026-12-27T13:50:00+00:00",
        },
        {
            "id": "INC-2026-291",
            "victimName": "AP Verification Lead",
            "phoneReported": "+91 8041220017",
            "suspectUpiId": None,
            "suspectBankAccount": None,
            "impersonatedIdentity": "Logistics Supplier Billing Desk",
            "amountINR": 75000,
            "incidentDate": "2026-12-23",
            "category": "Vendor Payment Reroute",
            "maskedRegion": "South Zone · TN",
            "description": (
                "Routine quarterly confirmation completed successfully after verifying bank details on record. "
                "Retained in resolved archive for audit baseline."
            ),
            "transcriptSnapshot": (
                "Good morning, quarterly invoice reconciliation from Apex Logistics. Please confirm scheduled payment."
            ),
            "evidenceIds": ["EV-2026-8824"],
            "modusOperandiTags": [],
            "status": "Resolved",
            "priority": "Medium",
            "timeline": [
                {"time": "Dec 23 · 09:30", "note": "Callback verification confirmed legitimate supplier."},
                {"time": "Dec 23 · 11:00", "note": "Closed as verified baseline record."},
            ],
            "createdAt": "2026-12-23T04:00:00+00:00",
        },
    ]

    watchlist = [
        {
            "id": "WL-101",
            "indicatorType": "UPI_ID",
            "indicatorValue": "escrow.desk88@okaxis",
            "riskWeight": 94,
            "reportCount": 2,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Linked to executive voice cloning & vendor reroute ring (INC-2026-309, INC-2026-285).",
            "lastSeenAt": "2026-12-30T04:55:00+00:00",
        },
        {
            "id": "WL-102",
            "indicatorType": "BANK_ACCOUNT",
            "indicatorValue": "440199882112",
            "riskWeight": 92,
            "reportCount": 2,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Repeated mule escrow account across MH & GJ wire attempts.",
            "lastSeenAt": "2026-12-30T04:55:00+00:00",
        },
        {
            "id": "WL-103",
            "indicatorType": "UPI_ID",
            "indicatorValue": "verify.cyberdesk@okaxis",
            "riskWeight": 95,
            "reportCount": 2,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Digital arrest / CBI impersonation collection VPA.",
            "lastSeenAt": "2026-12-28T11:00:00+00:00",
        },
        {
            "id": "WL-104",
            "indicatorType": "PHONE",
            "indicatorValue": "9820411811",
            "riskWeight": 88,
            "reportCount": 2,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Repeated spoofed executive caller number.",
            "lastSeenAt": "2026-12-30T04:55:00+00:00",
        },
        {
            "id": "WL-105",
            "indicatorType": "PHONE",
            "indicatorValue": "9311554402",
            "riskWeight": 86,
            "reportCount": 2,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Repeated digital arrest / KYC intimidation caller number.",
            "lastSeenAt": "2026-12-28T11:00:00+00:00",
        },
        {
            "id": "WL-106",
            "indicatorType": "UPI_ID",
            "indicatorValue": "care.aid99@ybl",
            "riskWeight": 82,
            "reportCount": 1,
            "source": "INCIDENT_REPORT",
            "status": "ACTIVE",
            "notes": "Flagged from family hospital emergency Hinglish scam report.",
            "lastSeenAt": "2026-12-26T17:30:00+00:00",
        },
    ]

    sample_text_1 = (
        "This is your CFO speaking from a board meeting. Keep this confidential and do not loop in finance. "
        "We need an urgent RTGS transfer of ₹8,50,000 immediately within 20 minutes to escrow.desk88@okaxis."
    )
    sample_text_2 = (
        "Papa main hoon, mera accident ho gaya hai hospital mein. Kisi ko mat batana, turant ₹45,000 bhej do "
        "care.aid99@ybl pe, time nahi hai!"
    )
    conversations = [
        {
            "id": "CONV-2026-001",
            "callerLabel": "CFO Line (Suspected Clone)",
            "channel": "Treasury Inbound",
            "transcript": sample_text_1,
            "createdAt": "2026-12-30T04:48:00+00:00",
            "displayTime": "Dec 30, 2026 · 10:18 IST",
            "analysis": analyze_conversation(sample_text_1),
        },
        {
            "id": "CONV-2026-002",
            "callerLabel": "Unknown Mobile (+91 9044•••619)",
            "channel": "Mobile Call",
            "transcript": sample_text_2,
            "createdAt": "2026-12-26T17:11:00+00:00",
            "displayTime": "Dec 26, 2026 · 22:41 IST",
            "analysis": analyze_conversation(sample_text_2),
        },
    ]

    assessments = [
        {
            "id": "TXA-2026-101",
            "createdAt": "2026-12-30T04:50:00+00:00",
            "displayTime": "Dec 30, 2026 · 10:20 IST",
            "recipient": "Unverified Escrow Desk",
            "amountInr": 850000,
            "payeeUpiId": "escrow.desk88@okaxis",
            "score": 96,
            "level": "Critical",
            "decision": "BLOCK",
            "watchlistHitCount": 1,
        },
        {
            "id": "TXA-2026-102",
            "createdAt": "2026-12-28T10:35:00+00:00",
            "displayTime": "Dec 28, 2026 · 16:05 IST",
            "recipient": "RBI Safe Account (Claimed)",
            "amountInr": 120000,
            "payeeUpiId": "verify.cyberdesk@okaxis",
            "score": 92,
            "level": "Critical",
            "decision": "BLOCK",
            "watchlistHitCount": 1,
        },
    ]

    return {
        "evidence": evidence,
        "incidents": incidents,
        "watchlist": watchlist,
        "conversations": conversations,
        "assessments": assessments,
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

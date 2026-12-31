"""Comprehensive automated tests for EchoTrace Risk Intelligence FastAPI backend."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import app.main as main_mod  # noqa: E402
from app.db import DataRepository  # noqa: E402


class EchoTraceApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        store_path = Path(self._tmpdir.name) / "test_store.json"
        main_mod.repo = DataRepository(store_path=store_path)
        self.client = TestClient(main_mod.app)

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def test_health_and_overview(self) -> None:
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["storageMode"], "local_persistent")
        self.assertGreaterEqual(body["counts"]["incidents"], 5)

        ov = self.client.get("/api/overview")
        self.assertEqual(ov.status_code, 200)
        ov_body = ov.json()
        self.assertEqual(len(ov_body["kpis"]), 4)
        self.assertEqual(len(ov_body["threatDistribution"]), 4)
        self.assertGreaterEqual(ov_body["graphStats"]["fraudRingsDetected"], 2)

    def test_conversation_nlp_english_scam_and_entities(self) -> None:
        res = self.client.post(
            "/api/conversation/analyze",
            json={
                "callerLabel": "Inspector Fake",
                "channel": "WhatsApp Video",
                "transcript": (
                    "This is CBI Cyber Cell. Arrest warrant issued for money laundering. "
                    "Do not disconnect and don't tell anyone. Transfer ₹2,50,000 immediately "
                    "to verify.cyberdesk@okaxis or share OTP. Call +91 9820411822."
                ),
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        analysis = data["analysis"]
        self.assertGreaterEqual(analysis["riskScore"], 80)
        self.assertEqual(analysis["riskLevel"], "Critical")
        self.assertIn("THREATS_AND_COERCION", analysis["modusOperandiTags"])
        self.assertIn("URGENCY_PRESSURE", analysis["modusOperandiTags"])
        self.assertIn("verify.cyberdesk@okaxis", analysis["extractedEntities"]["upiIds"])
        self.assertGreaterEqual(len(analysis["highlightedSpans"]), 4)

    def test_conversation_nlp_hinglish_scam(self) -> None:
        res = self.client.post(
            "/api/conversation/analyze",
            json={
                "transcript": (
                    "Papa main hoon, mera accident ho gaya hai hospital mein. "
                    "Kisi ko mat batana, turant ₹45,000 bhej do care.aid99@ybl pe, "
                    "mera upi band hai, time nahi hai!"
                ),
                "persist": False,
            },
        )
        self.assertEqual(res.status_code, 200)
        analysis = res.json()["analysis"]
        self.assertGreaterEqual(analysis["riskScore"], 75)
        self.assertIn("EMOTIONAL_MANIPULATION", analysis["modusOperandiTags"])
        self.assertIn("SECRECY_ISOLATION", analysis["modusOperandiTags"])
        self.assertIn("care.aid99@ybl", analysis["extractedEntities"]["upiIds"])

    def test_conversation_nlp_benign_low_risk(self) -> None:
        res = self.client.post(
            "/api/conversation/analyze",
            json={
                "transcript": (
                    "Good morning, quarterly invoice reconciliation from Apex Logistics. "
                    "Please confirm scheduled payment of ₹75,000 matches PO #4412 next Tuesday."
                ),
                "persist": False,
            },
        )
        self.assertEqual(res.status_code, 200)
        analysis = res.json()["analysis"]
        self.assertLess(analysis["riskScore"], 25)
        self.assertEqual(analysis["riskLevel"], "Low")

    def test_prepayment_watchlist_cannot_be_overridden(self) -> None:
        res = self.client.post(
            "/api/risk/assess",
            json={
                "amountINR": 50000,
                "recipient": "Safe Account Desk",
                "relationship": "Verified Family / Exec",
                "urgency": "Normal (No rush)",
                "verifiedOutOfBand": True,
                "selectedFlags": [],
                "payeeUpiId": "escrow.desk88@okaxis",
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(len(body["watchlistHits"]), 1)
        self.assertGreaterEqual(body["score"], 50)
        self.assertEqual(body["breakdown"]["verificationAdjustment"], 0)
        self.assertIn(body["decision"], ("HOLD", "BLOCK"))

    def test_prepayment_clean_verified_is_low(self) -> None:
        res = self.client.post(
            "/api/risk/assess",
            json={
                "amountINR": 12000,
                "recipient": "Trusted Vendor",
                "relationship": "Verified Family / Exec",
                "urgency": "Normal (No rush)",
                "verifiedOutOfBand": True,
                "selectedFlags": [],
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["decision"], "ALLOW")
        self.assertEqual(body["level"], "Low")

    def test_evidence_upload_download_and_delete(self) -> None:
        payload = b"RIFF....fake-wav-content-for-sha256-test"
        up = self.client.post(
            "/api/evidence/upload",
            files={"file": ("../../evil_name.wav", payload, "audio/wav")},
            data={
                "title": "Test Uploaded Clip",
                "relatedIncidentId": "INC-2026-309",
                "integrityStatus": "Flagged",
            },
        )
        self.assertEqual(up.status_code, 200)
        ev = up.json()
        self.assertEqual(ev["fileName"], "evil_name.wav")
        self.assertTrue(ev["hasFile"])
        self.assertEqual(len(ev["sha256"]), 64)

        dl = self.client.get(f"/api/evidence/{ev['id']}/download")
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl.content, payload)

        rm = self.client.delete(f"/api/evidence/{ev['id']}")
        self.assertEqual(rm.status_code, 200)
        missing = self.client.get(f"/api/evidence/{ev['id']}/download")
        self.assertEqual(missing.status_code, 404)

    def test_incident_lifecycle_networkx_linking_and_xss_safe_report(self) -> None:
        created = self.client.post(
            "/api/incidents",
            json={
                "victimName": "<script>alert(1)</script> Victim",
                "phoneReported": "+91 9820411811",
                "suspectUpiId": "escrow.desk88@okaxis",
                "suspectBankAccount": "440199882112",
                "impersonatedIdentity": "CFO Clone",
                "amountINR": 450000,
                "category": "Executive Voice Cloning",
                "description": "Urgent confidential wire transfer to updated escrow account 440199882112.",
                "status": "Submitted",
            },
        )
        self.assertEqual(created.status_code, 200)
        inc = created.json()
        self.assertIsNotNone(inc["clusterId"])
        self.assertGreaterEqual(inc["relatedLinksCount"], 2)

        # HTML report escapes raw script tags
        html_rep = self.client.get(f"/api/incidents/{inc['id']}/report?format=html")
        self.assertEqual(html_rep.status_code, 200)
        self.assertNotIn("<script>alert(1)</script>", html_rep.text)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html_rep.text)

        # JSON report includes SHA-256 integrity seal
        json_rep = self.client.get(f"/api/incidents/{inc['id']}/report?format=json")
        self.assertEqual(json_rep.status_code, 200)
        self.assertEqual(len(json_rep.json()["dossierIntegritySha256"]), 64)

        # Status update works
        patch = self.client.patch(f"/api/incidents/{inc['id']}", json={"status": "Under Review"})
        self.assertEqual(patch.status_code, 200)
        self.assertEqual(patch.json()["status"], "Under Review")

        # Cleanup
        rm = self.client.delete(f"/api/incidents/{inc['id']}")
        self.assertEqual(rm.status_code, 200)

    def test_cyber_cell_network_and_watchlist(self) -> None:
        net = self.client.get("/api/cyber-cell/network")
        self.assertEqual(net.status_code, 200)
        body = net.json()
        self.assertGreaterEqual(body["stats"]["fraudRingsDetected"], 2)
        self.assertGreater(len(body["hubIndicators"]), 0)
        self.assertGreater(len(body["similarPairs"]), 0)
        self.assertTrue(body["stats"]["engine"].startswith("NetworkX"))

        wl = self.client.post(
            "/api/cyber-cell/watchlist",
            json={
                "indicatorType": "UPI_ID",
                "indicatorValue": "NewScam@okaxis",
                "riskWeight": 90,
            },
        )
        self.assertEqual(wl.status_code, 200)
        self.assertEqual(wl.json()["indicatorValue"], "newscam@okaxis")


if __name__ == "__main__":
    unittest.main(verbosity=2)

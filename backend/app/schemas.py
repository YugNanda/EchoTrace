"""Pydantic v2 request/response models for EchoTrace Risk Intelligence API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ConversationAnalyzeRequest(BaseModel):
    transcript: str = Field(..., min_length=1, max_length=20000)
    channel: str = Field(default="Inbound Call", max_length=80)
    callerLabel: str = Field(default="Unknown Caller", max_length=120)
    persist: bool = True


class RiskAssessRequest(BaseModel):
    amountINR: float = Field(..., ge=0, le=1_000_000_000)
    recipient: str = Field(default="Unspecified", max_length=140)
    relationship: str = Field(default="Unknown", max_length=80)
    urgency: str = Field(default="Normal (No rush)", max_length=80)
    verifiedOutOfBand: bool = False
    selectedFlags: list[str] = Field(default_factory=list, max_length=20)
    conversationRiskScore: int | None = Field(default=None, ge=0, le=100)
    payeePhone: str | None = Field(default=None, max_length=32)
    payeeUpiId: str | None = Field(default=None, max_length=120)
    payeeBankAccount: str | None = Field(default=None, max_length=40)


class EvidenceCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    fileName: str = Field(..., min_length=1, max_length=160)
    format: str = Field(default="WAV", max_length=16)
    duration: str = Field(default="00:00", max_length=20)
    sizeMB: float = Field(default=0.1, ge=0.0, le=500.0)
    sampleRate: str = Field(default="48 kHz", max_length=24)
    integrityStatus: Literal["Verified", "Warning", "Flagged"] = "Warning"
    relatedIncidentId: str = Field(default="UNASSIGNED", max_length=40)
    sourceChannel: str = Field(default="Manual Upload", max_length=80)
    notes: str = Field(default="", max_length=2000)
    transcriptExcerpt: str = Field(default="", max_length=8000)


class IncidentCreateRequest(BaseModel):
    victimName: str = Field(default="Account Holder", max_length=120)
    phoneReported: str = Field(default="", max_length=40)
    suspectUpiId: str | None = Field(default=None, max_length=120)
    suspectBankAccount: str | None = Field(default=None, max_length=40)
    impersonatedIdentity: str = Field(default="Unspecified", max_length=120)
    amountINR: float = Field(default=0, ge=0, le=1_000_000_000)
    incidentDate: str = Field(default="", max_length=32)
    category: Literal[
        "Executive Voice Cloning",
        "Family Emergency Impersonation",
        "Bank / KYC Impersonation",
        "Vendor Payment Reroute",
    ] = "Executive Voice Cloning"
    description: str = Field(default="", max_length=4000)
    transcriptSnapshot: str = Field(default="", max_length=8000)
    evidenceIds: list[str] = Field(default_factory=list, max_length=30)
    status: Literal["Draft", "Submitted", "Under Review", "Resolved"] = "Submitted"
    maskedRegion: str = Field(default="West Zone · MH", max_length=60)


class IncidentUpdateRequest(BaseModel):
    status: Literal["Draft", "Submitted", "Under Review", "Resolved"] | None = None
    priority: Literal["Critical", "High", "Medium"] | None = None
    description: str | None = Field(default=None, max_length=4000)
    evidenceIds: list[str] | None = None


class WatchlistCreateRequest(BaseModel):
    indicatorType: Literal["PHONE", "UPI_ID", "BANK_ACCOUNT", "AUDIO_SHA256"]
    indicatorValue: str = Field(..., min_length=3, max_length=160)
    riskWeight: int = Field(default=85, ge=20, le=100)
    notes: str = Field(default="Added by Cyber Cell analyst", max_length=400)


class ApiMessage(BaseModel):
    ok: bool = True
    message: str
    data: dict[str, Any] | None = None

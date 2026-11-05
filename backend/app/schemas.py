from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ── Auth ────────────────────────────────────────────────────────────────
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    phone: str | None = Field(default=None, description="Format international, ex. +33612345678")
    channel: Literal["email", "sms"] = "email"

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None):
        if v is None or v == "":
            return None
        v = re.sub(r"[\s.\-()]", "", v)
        if not re.fullmatch(r"\+\d{8,15}", v):
            raise ValueError("Numéro invalide : utilisez le format international (+237…, +33…).")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class VerifyOtpIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class ResendOtpIn(BaseModel):
    email: EmailStr


class UserOut(ORM):
    id: uuid.UUID
    email: str
    phone: str | None
    role: str
    is_verified: bool
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


# ── Sessions ────────────────────────────────────────────────────────────
class SessionOut(ORM):
    id: uuid.UUID
    name: str
    status: str
    original_filename: str
    kind: str
    mime_type: str
    size_bytes: int
    entity_count: int
    leak_warnings: int
    reinjection_count: int
    created_at: datetime
    updated_at: datetime


class SessionAdminOut(SessionOut):
    owner_email: str


class SessionPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    status: Literal["ready", "review"] | None = None


class EntityOut(BaseModel):
    label: str
    type: str
    value: str
    occurrences: int


class CompareOut(BaseModel):
    original_text: str
    tagged_text: str
    entities: list[EntityOut]


class ReinjectionOut(ORM):
    id: uuid.UUID
    session_id: uuid.UUID
    input_filename: str
    resolved_count: int
    unresolved_labels: list[str]
    output_size: int
    created_at: datetime


# ── Admin ───────────────────────────────────────────────────────────────
class UserPatch(BaseModel):
    is_active: bool | None = None
    role: Literal["user", "admin"] | None = None


class AuditLogOut(ORM):
    id: int
    user_id: uuid.UUID | None
    user_email: str | None
    action: str
    resource_type: str | None
    resource_id: str | None
    ip: str | None
    user_agent: str | None
    details: dict | None
    created_at: datetime


class AuditPage(BaseModel):
    total: int
    items: list[AuditLogOut]

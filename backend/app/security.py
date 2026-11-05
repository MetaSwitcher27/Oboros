"""Hachage des mots de passe, JWT, et coffre AES-256-GCM (mappings + fichiers)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from .config import settings

_ph = PasswordHasher()
_DUMMY_HASH = _ph.hash("dummy-password-for-timing")


# ── Mots de passe ────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Temps constant même si l'utilisateur n'existe pas (anti-énumération)."""
    try:
        return _ph.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, InvalidHashError):
        return False


# ── JWT ──────────────────────────────────────────────────────────────────
def create_access_token(user_id: uuid.UUID, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


# ── OTP ──────────────────────────────────────────────────────────────────
def hash_otp(user_id: uuid.UUID, code: str) -> str:
    msg = f"{user_id}:{code}".encode()
    return hmac.new(settings.otp_pepper.encode(), msg, hashlib.sha256).hexdigest()


# ── Coffre AES-256-GCM ───────────────────────────────────────────────────
@lru_cache
def _master_key() -> bytes:
    key = base64.b64decode(settings.master_key_b64)
    if len(key) != 32:
        raise RuntimeError("MASTER_KEY_B64 doit décoder exactement 32 octets (AES-256).")
    return key


@lru_cache
def _subkey(purpose: str) -> bytes:
    """Séparation des clés par usage (HKDF) : mapping ≠ fichiers."""
    return HKDF(
        algorithm=hashes.SHA256(), length=32, salt=None, info=f"oboros/{purpose}".encode()
    ).derive(_master_key())


class Vault:
    """Chiffrement authentifié. Format : nonce(12) || ciphertext+tag.

    `aad` lie le chiffré à son contexte (id de session) : impossible de
    permuter deux lignes en base sans que le déchiffrement échoue.
    """

    @staticmethod
    def encrypt(purpose: str, plaintext: bytes, aad: bytes) -> bytes:
        nonce = os.urandom(12)
        return nonce + AESGCM(_subkey(purpose)).encrypt(nonce, plaintext, aad)

    @staticmethod
    def decrypt(purpose: str, blob: bytes, aad: bytes) -> bytes:
        return AESGCM(_subkey(purpose)).decrypt(blob[:12], blob[12:], aad)

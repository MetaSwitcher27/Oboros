"""Chiffrement / déchiffrement de la table de mapping d'une session."""
from __future__ import annotations

import json
import uuid

from sqlalchemy.orm import Session

from ..models import AnonSession, EncryptedMapping
from ..security import Vault


def _aad(session_id: uuid.UUID) -> bytes:
    return str(session_id).encode()


def seal(db: Session, session_id: uuid.UUID, mapping: dict) -> EncryptedMapping:
    blob = Vault.encrypt("mapping", json.dumps(mapping, ensure_ascii=False).encode(), _aad(session_id))
    row = EncryptedMapping(session_id=session_id, nonce=blob[:12], ciphertext=blob[12:], key_version=1)
    db.add(row)
    return row


def load(session: AnonSession) -> dict[str, dict[str, str]]:
    if session.mapping is None:
        raise ValueError("Mapping introuvable pour cette session.")
    blob = session.mapping.nonce + session.mapping.ciphertext
    return json.loads(Vault.decrypt("mapping", blob, _aad(session.id)))

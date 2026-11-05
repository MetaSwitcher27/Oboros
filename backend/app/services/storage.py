"""Stockage disque des documents — toujours chiffrés au repos (AES-256-GCM)."""
from __future__ import annotations

import os
import shutil
import uuid
from pathlib import Path

from ..config import settings
from ..security import Vault


def _dir(session_id: uuid.UUID) -> Path:
    return Path(settings.storage_dir) / str(session_id)


def _aad(session_id: uuid.UUID, name: str) -> bytes:
    return f"{session_id}:{name}".encode()


def put(session_id: uuid.UUID, name: str, data: bytes) -> None:
    d = _dir(session_id)
    d.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = d / f".{name}.tmp"
    tmp.write_bytes(Vault.encrypt("files", data, _aad(session_id, name)))
    os.chmod(tmp, 0o600)
    os.replace(tmp, d / f"{name}.bin")


def get(session_id: uuid.UUID, name: str) -> bytes:
    path = _dir(session_id) / f"{name}.bin"
    if not path.exists():
        raise FileNotFoundError(name)
    return Vault.decrypt("files", path.read_bytes(), _aad(session_id, name))


def purge(session_id: uuid.UUID) -> None:
    shutil.rmtree(_dir(session_id), ignore_errors=True)

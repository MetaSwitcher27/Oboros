"""Façade : détection du type, extraction de texte, substitution — quel que soit le format."""
from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path

from . import docx_engine, image_engine, pdf_engine, text_engine  # noqa: F401
from .patterns import LABEL_RE, Substitution, compile_pattern, normalize_ws  # noqa: F401


class DocumentError(Exception):
    """Erreur exploitable par l'utilisateur (format, fichier corrompu, etc.)."""


_MIME = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "txt": "text/plain; charset=utf-8",
}
_IMG_MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


def safe_filename(name: str | None) -> str:
    name = Path(name or "document").name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip() or "document"
    return name[:200]


def detect_kind(filename: str, data: bytes) -> str:
    """Détection par signature binaire (jamais uniquement par l'extension)."""
    ext = Path(filename).suffix.lower()
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:4] == b"PK\x03\x04":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if "word/document.xml" in z.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            pass
        raise DocumentError("Archive non reconnue : seuls les .docx sont acceptés.")
    if data[:8] == b"\x89PNG\r\n\x1a\n" or data[:3] == b"\xff\xd8\xff":
        return "image"
    if ext in (".txt", ".md", ".csv", ".log") and b"\x00" not in data[:4096]:
        return "txt"
    raise DocumentError("Format non pris en charge. Formats acceptés : PDF, DOCX, TXT, PNG, JPG.")


def mime_for(kind: str, data: bytes) -> str:
    if kind == "image":
        return "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    return _MIME[kind]


def extension_for(kind: str, filename: str, data: bytes) -> str:
    if kind == "image":
        return ".png" if data[:4] == b"\x89PNG" else ".jpg"
    return {"pdf": ".pdf", "docx": ".docx", "txt": Path(filename).suffix.lower() or ".txt"}[kind]


def extract_text(kind: str, data: bytes) -> str:
    try:
        return {
            "pdf": pdf_engine.extract_text,
            "docx": docx_engine.extract_text,
            "txt": text_engine.extract_text,
            "image": image_engine.extract_text,
        }[kind](data)
    except DocumentError:
        raise
    except ValueError as e:
        raise DocumentError(str(e)) from e
    except Exception as e:  # fichier corrompu
        raise DocumentError(f"Impossible de lire le document ({kind}) : {e}") from e


def substitute(kind: str, data: bytes, sub: Substitution) -> bytes:
    try:
        return {
            "pdf": pdf_engine.replace,
            "docx": docx_engine.replace,
            "txt": text_engine.replace,
            "image": image_engine.replace_bytes,
        }[kind](data, sub)
    except ValueError as e:
        raise DocumentError(str(e)) from e
    except Exception as e:
        raise DocumentError(f"Échec de la substitution ({kind}) : {e}") from e

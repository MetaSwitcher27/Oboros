from __future__ import annotations

from .patterns import Substitution


def decode(data: bytes) -> str:
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def extract_text(data: bytes) -> str:
    return decode(data)


def replace(data: bytes, sub: Substitution) -> bytes:
    return sub.apply(decode(data)).encode("utf-8")

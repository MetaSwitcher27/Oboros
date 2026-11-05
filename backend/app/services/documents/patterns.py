"""Moteur de correspondance partagé par tous les formats (PDF, DOCX, TXT, image).

Une seule logique de recherche/remplacement → comportement identique quel que
soit le format, et symétrique entre anonymisation (valeur → [ÉTIQUETTE]) et
ré-injection ([ÉTIQUETTE] → valeur).
"""
from __future__ import annotations

import re
from typing import Iterable, Iterator

LABEL_RE = re.compile(r"\[([A-Z][A-Z_]*)_(\d+)\]")


def normalize_ws(value: str) -> str:
    return " ".join(value.split())


def compile_pattern(keys: Iterable[str]) -> re.Pattern | None:
    """Alternance regex, clés les plus longues d'abord (« Hôtel Pirate » avant « Pirate »).

    - les espaces d'une clé acceptent n'importe quelle suite de blancs (retours à la ligne inclus) ;
    - des bornes de mot évitent de remplacer « Paris » dans « Parisien ».
    """
    ordered = sorted({normalize_ws(k) for k in keys if k and k.strip()}, key=len, reverse=True)
    if not ordered:
        return None
    parts = []
    for key in ordered:
        body = r"\s+".join(re.escape(tok) for tok in key.split(" "))
        pre = r"(?<!\w)" if re.match(r"\w", key[0]) else ""
        post = r"(?!\w)" if re.match(r"\w", key[-1]) else ""
        parts.append(f"{pre}{body}{post}")
    return re.compile("|".join(parts))


class Substitution:
    """Table de substitution {clé: remplacement} + itérateur de correspondances."""

    def __init__(self, table: dict[str, str]):
        self.table = {normalize_ws(k): v for k, v in table.items() if k and k.strip()}
        self.pattern = compile_pattern(self.table.keys())

    def __bool__(self) -> bool:
        return self.pattern is not None

    def find(self, text: str) -> Iterator[tuple[int, int, str]]:
        """Renvoie (début, fin, remplacement) pour chaque occurrence."""
        if not self.pattern:
            return
        for m in self.pattern.finditer(text):
            repl = self.table.get(normalize_ws(m.group(0)))
            if repl is not None:
                yield m.start(), m.end(), repl

    def apply(self, text: str) -> str:
        out, last = [], 0
        for s, e, repl in self.find(text):
            out.append(text[last:s])
            out.append(repl)
            last = e
        out.append(text[last:])
        return "".join(out)

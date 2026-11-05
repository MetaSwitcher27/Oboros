"""Attribution des étiquettes uniques : « Jean Dupont » → [NOM_1], « Hôtel Pirate » → [HOTEL_1]."""
from __future__ import annotations

from collections import defaultdict

from .detector import Entity
from .documents.patterns import compile_pattern


def build_mapping(text: str, entities: list[Entity]) -> dict[str, dict[str, str]]:
    """{ "[NOM_1]": {"type": "NOM", "value": "Jean Dupont"}, … } numéroté dans l'ordre d'apparition."""

    def first_pos(value: str) -> int:
        pat = compile_pattern([value])
        m = pat.search(text) if pat else None
        return m.start() if m else len(text) + 1

    counters: dict[str, int] = defaultdict(int)
    mapping: dict[str, dict[str, str]] = {}
    for ent in sorted(entities, key=lambda e: first_pos(e.value)):
        counters[ent.tag] += 1
        mapping[f"[{ent.tag}_{counters[ent.tag]}]"] = {"type": ent.tag, "value": ent.value}
    return mapping

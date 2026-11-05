"""Orchestration : anonymisation et ré-injection de bout en bout."""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field

from . import detector
from .documents import (LABEL_RE, DocumentError, Substitution, compile_pattern, detect_kind,
                        extract_text, substitute)
from .labels import build_mapping


@dataclass
class AnonymizationResult:
    kind: str
    original_size: int
    tagged: bytes
    mapping: dict[str, dict[str, str]]
    leaks: list[str] = field(default_factory=list)


@dataclass
class ReinjectionResult:
    output: bytes
    resolved: dict[str, int]
    unresolved: list[str]


def anonymize(filename: str, data: bytes) -> AnonymizationResult:
    kind = detect_kind(filename, data)
    text = extract_text(kind, data)
    if not text.strip():
        raise DocumentError("Aucun texte détecté dans ce document (même après OCR).")

    entities = detector.detect(text)
    mapping = build_mapping(text, entities)
    sub = Substitution({m["value"]: label for label, m in mapping.items()})
    tagged = substitute(kind, data, sub) if sub else data

    # Contrôle qualité : aucune valeur réelle ne doit subsister dans le document étiqueté.
    tagged_text = extract_text(kind, tagged)
    leaks = [
        m["value"] for m in mapping.values()
        if (p := compile_pattern([m["value"]])) is not None and p.search(tagged_text)
    ]
    return AnonymizationResult(kind, len(data), tagged, mapping, leaks)


def reinject(filename: str, data: bytes, mapping: dict[str, dict[str, str]]) -> ReinjectionResult:
    kind = detect_kind(filename, data)
    text = extract_text(kind, data)
    present = Counter(m.group(0) for m in LABEL_RE.finditer(text))
    if not present:
        raise DocumentError("Aucune étiquette de type [NOM_1] trouvée dans ce document.")
    resolved = {label: n for label, n in present.items() if label in mapping}
    unresolved = sorted(set(present) - set(mapping))
    sub = Substitution({label: mapping[label]["value"] for label in resolved})
    output = substitute(kind, data, sub) if sub else data
    return ReinjectionResult(output, resolved, unresolved)

"""Détection des données personnelles (PII), 100 % locale.

Trois sources, fusionnées avec priorité :
  1. regex  — Presidio PatternRecognizer (email, téléphone, IBAN, CB+Luhn, IP, URL, SIRET, NIR, adresses FR)
  2. ner    — Presidio + spaCy `fr_core_news_lg` (personnes, organisations, lieux)
  3. llm    — Ollama (Mistral / Llama 3) pour le contexte : hôtels, noms de projets, identifiants
              internes, adresses atypiques… Chaque extrait renvoyé par le LLM est vérifié
              mot pour mot dans le texte (anti-hallucination).
"""
from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from functools import lru_cache

import httpx

from ..config import settings
from .documents.patterns import normalize_ws

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Entity:
    value: str
    tag: str  # NOM, ENTREPRISE, HOTEL, …
    source: str  # regex | ner | llm
    score: float = 1.0


PRESIDIO_TO_TAG = {
    "PERSON": "NOM",
    "ORGANIZATION": "ENTREPRISE",
    "LOCATION": "LIEU",
    "EMAIL_ADDRESS": "EMAIL",
    "PHONE_NUMBER": "TEL",
    "IBAN_CODE": "IBAN",
    "CREDIT_CARD": "CB",
    "IP_ADDRESS": "IP",
    "URL": "URL",
    "FR_ADDRESS": "ADRESSE",
    "FR_SIRET": "SIRET",
    "FR_NIR": "NIR",
}
LLM_TAGS = {
    "NOM", "ENTREPRISE", "HOTEL", "ADRESSE", "LIEU", "TEL", "EMAIL", "ID", "IBAN",
    "DATE_NAISSANCE", "PROJET", "AUTRE",
}
_TAG_ALIASES = {
    "PERSONNE": "NOM", "PERSON": "NOM", "SOCIETE": "ENTREPRISE", "ORGANISATION": "ENTREPRISE",
    "COMPANY": "ENTREPRISE", "ADDRESS": "ADRESSE", "PHONE": "TEL", "TELEPHONE": "TEL",
    "IDENTIFIANT": "ID", "LOCATION": "LIEU", "VILLE": "LIEU",
}
SOURCE_PRIORITY = {"regex": 3, "llm": 2, "ner": 1}
_STOP = {"monsieur", "madame", "mademoiselle", "m.", "mme", "mr", "contrat", "société", "client"}

# Ajoutez ici vos formats locaux (ex. numéros de dossier internes) : (entité, regex, score)
CUSTOM_PATTERNS: list[tuple[str, str, float]] = [
    # ("ID_NUMBER", r"\bDOS-\d{4}-\d{5}\b", 0.9),
]

_NAME = r"[A-ZÀ-Ý][\wÀ-ÿ'’\-]*"
_STREET = (
    r"\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?i:rue|avenue|av\.|boulevard|bd|chemin|impasse|place|all[ée]e|"
    r"route|quai|cours|square|passage|carrefour|quartier)"
    rf"(?:\s+(?:(?i:de|du|des|la|le|les)|[dl]['’]{_NAME}|{_NAME})){{1,6}}"
)
_POSTAL = rf"\b\d{{5}}\s+{_NAME}(?:[ \-]{_NAME}){{0,3}}"

_PATTERNS: list[tuple[str, str, float]] = [
    ("EMAIL_ADDRESS", r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b", 0.95),
    ("PHONE_NUMBER", r"(?<![\w+])(?:\+|00)\d{1,3}[\s.\-]?\(?\d{1,4}\)?(?:[\s.\-]?\d{2,4}){2,4}(?!\w)", 0.85),
    ("PHONE_NUMBER", r"(?<!\d)0[1-9](?:[\s.\-]?\d{2}){4}(?!\d)", 0.85),
    ("IBAN_CODE", r"\b[A-Z]{2}\d{2}(?:[ ]?[A-Za-z0-9]{4}){3,7}(?:[ ]?[A-Za-z0-9]{1,3})?\b", 0.85),
    ("IP_ADDRESS", r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b", 0.8),
    ("URL", r"\bhttps?://[^\s<>\"']+", 0.8),
    ("FR_NIR", r"\b[12][ ]?\d{2}[ ]?(?:0[1-9]|1[0-2])[ ]?(?:\d{2}|2[AB])[ ]?\d{3}[ ]?\d{3}(?:[ ]?\d{2})?\b", 0.8),
    ("FR_ADDRESS", _STREET, 0.75),
    ("FR_ADDRESS", _POSTAL, 0.6),
]
_LUHN_PATTERNS = [
    ("CREDIT_CARD", r"\b(?:\d[ -]?){13,19}\b", 0.5),
    ("FR_SIRET", r"\b\d{3}[ ]?\d{3}[ ]?\d{3}[ ]?\d{5}\b", 0.5),
]


def _luhn(digits: str) -> bool:
    ds = [int(c) for c in digits if c.isdigit()]
    if len(ds) < 9:
        return False
    total = 0
    for i, d in enumerate(reversed(ds)):
        if i % 2:
            d = d * 2 - 9 if d * 2 > 9 else d * 2
        total += d
    return total % 10 == 0


@lru_cache(maxsize=1)
def _analyzer():
    import regex
    from presidio_analyzer import AnalyzerEngine, Pattern, PatternRecognizer, RecognizerRegistry
    from presidio_analyzer.nlp_engine import NlpEngineProvider
    from presidio_analyzer.predefined_recognizers import SpacyRecognizer

    nlp_engine = NlpEngineProvider(
        nlp_configuration={
            "nlp_engine_name": "spacy",
            "models": [{"lang_code": "fr", "model_name": "fr_core_news_lg"}],
        }
    ).create_engine()

    class LuhnRecognizer(PatternRecognizer):
        def validate_result(self, pattern_text: str):
            return True if _luhn(pattern_text) else False

    flags = regex.MULTILINE  # (Presidio active IGNORECASE par défaut : on le retire pour les majuscules)
    registry = RecognizerRegistry(supported_languages=["fr"])
    registry.add_recognizer(
        SpacyRecognizer(supported_language="fr", supported_entities=["PERSON", "LOCATION", "ORGANIZATION"])
    )
    for i, (entity, rx, score) in enumerate(_PATTERNS + CUSTOM_PATTERNS):
        registry.add_recognizer(
            PatternRecognizer(
                supported_entity=entity, name=f"rx_{entity}_{i}", supported_language="fr",
                patterns=[Pattern(f"p{i}", rx, score)], global_regex_flags=flags,
            )
        )
    for i, (entity, rx, score) in enumerate(_LUHN_PATTERNS):
        registry.add_recognizer(
            LuhnRecognizer(
                supported_entity=entity, name=f"luhn_{entity}", supported_language="fr",
                patterns=[Pattern(f"l{i}", rx, score)], global_regex_flags=flags,
            )
        )
    return AnalyzerEngine(nlp_engine=nlp_engine, registry=registry, supported_languages=["fr"])


def _chunks(text: str, size: int, overlap: int = 0):
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):  # coupe sur un retour à la ligne si possible
            nl = text.rfind("\n", start + size // 2, end)
            end = nl + 1 if nl > 0 else end
        yield text[start:end]
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)


def _clean(value: str) -> str:
    return normalize_ws(value).strip(" \t\n.,;:()[]{}«»\"'“”")


def _keep(value: str) -> bool:
    if len(value) < 2 or value.lower() in _STOP:
        return False
    return not (value.isdigit() and len(value) < 6)


def _presidio_detect(text: str) -> list[Entity]:
    analyzer, found = _analyzer(), []
    for chunk in _chunks(text, 50_000):
        results = analyzer.analyze(
            text=chunk, language="fr", score_threshold=settings.presidio_min_score,
            entities=list(PRESIDIO_TO_TAG),
        )
        for r in results:
            value = _clean(chunk[r.start:r.end])
            tag = PRESIDIO_TO_TAG.get(r.entity_type)
            if tag and value:
                found.append(Entity(value, tag, "ner" if tag in ("NOM", "ENTREPRISE", "LIEU") else "regex", r.score))
    return found


_SYSTEM = (
    "Tu es un moteur de détection d'informations personnelles et confidentielles (PII) pour un outil "
    "d'anonymisation de documents. Tu extrais UNIQUEMENT des passages EXACTEMENT présents dans le texte, "
    "sans jamais les modifier ni en inventer. Types autorisés : "
    + ", ".join(sorted(LLM_TAGS)) + ". "
    "NOM = personnes ; ENTREPRISE = sociétés, organisations, institutions ; HOTEL = hôtels, résidences, "
    "établissements d'hébergement ; ADRESSE = adresses postales complètes ; LIEU = villes, pays, sites "
    "nommés ; ID = numéros de dossier, contrat, facture, passeport, client, immatriculation ; "
    "PROJET = noms de code ou de projets confidentiels. "
    "N'extrais PAS les mots génériques (Monsieur, Madame, contrat, société) ni les dates courantes. "
    'Réponds uniquement par un objet JSON : {"entities":[{"text":"<extrait exact>","type":"<TYPE>"}]}.'
)


def _llm_detect(text: str) -> list[Entity]:
    if not settings.ollama_enabled:
        return []
    found: list[Entity] = []
    for chunk in _chunks(text, 3500, overlap=250):
        if not chunk.strip():
            continue
        try:
            r = httpx.post(
                f"{settings.ollama_url}/api/chat",
                json={
                    "model": settings.ollama_model, "stream": False, "format": "json",
                    "options": {"temperature": 0},
                    "messages": [
                        {"role": "system", "content": _SYSTEM},
                        {"role": "user", "content": f"Texte :\n\"\"\"\n{chunk}\n\"\"\""},
                    ],
                },
                timeout=settings.ollama_timeout,
            )
            r.raise_for_status()
            items = json.loads(r.json()["message"]["content"]).get("entities", [])
        except Exception as exc:  # LLM indisponible → on continue avec NER + regex
            log.warning("Ollama indisponible ou réponse invalide : %s", exc)
            return found
        flat_chunk = normalize_ws(chunk)
        for it in items if isinstance(items, list) else []:
            if not isinstance(it, dict):
                continue
            value = _clean(str(it.get("text", "")))
            tag = str(it.get("type", "AUTRE")).upper()
            tag = _TAG_ALIASES.get(tag, tag)
            if tag not in LLM_TAGS or not (2 <= len(value) <= 120) or value not in flat_chunk:
                continue  # vérification mot pour mot : pas d'hallucination
            found.append(Entity(value, tag, "llm", 0.8))
    return found


def detect(text: str) -> list[Entity]:
    """Renvoie une entité par valeur distincte, avec le meilleur type/source."""
    best: dict[str, Entity] = {}
    for e in _presidio_detect(text) + _llm_detect(text):
        if not _keep(e.value):
            continue
        cur = best.get(e.value)
        if cur is None or (SOURCE_PRIORITY[e.source], e.score) > (SOURCE_PRIORITY[cur.source], cur.score):
            best[e.value] = e
    return list(best.values())

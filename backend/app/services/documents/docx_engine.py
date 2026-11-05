"""Substitution dans un .docx en conservant styles, tableaux, en-têtes et zones de texte.

Technique : on travaille sur les nœuds <w:t> d'un paragraphe (donc aussi ceux
des hyperliens). Une entité coupée en plusieurs « runs » (gras au milieu d'un
nom, par ex.) est remplacée : le remplacement va dans le premier nœud touché
et la partie correspondante est retirée des suivants. Le formatage du premier
run est donc conservé.
"""
from __future__ import annotations

import io
from typing import Iterator

from docx import Document
from docx.oxml.ns import qn

from .patterns import Substitution

_XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"


def _iter_paragraph_elements(doc) -> Iterator:
    seen: set[int] = set()

    def walk(root):
        for p in root.iter(qn("w:p")):  # inclut tableaux imbriqués et zones de texte
            if id(p) not in seen:
                seen.add(id(p))
                yield p

    yield from walk(doc.element.body)
    for section in doc.sections:
        for hf in (section.header, section.footer, section.first_page_header,
                   section.first_page_footer, section.even_page_header, section.even_page_footer):
            if not hf.is_linked_to_previous:
                yield from walk(hf._element)


def _text_nodes(p) -> list:
    return list(p.iter(qn("w:t")))


def extract_text(data: bytes) -> str:
    doc = Document(io.BytesIO(data))
    lines = []
    for p in _iter_paragraph_elements(doc):
        text = "".join(t.text or "" for t in _text_nodes(p))
        if text.strip():
            lines.append(text)
    return "\n".join(lines)


def _replace_in_paragraph(p, sub: Substitution) -> None:
    nodes = _text_nodes(p)
    if not nodes:
        return
    texts = [n.text or "" for n in nodes]
    full = "".join(texts)
    hits = list(sub.find(full))
    if not hits:
        return

    starts, pos = [], 0
    for t in texts:
        starts.append(pos)
        pos += len(t)

    def node_at(offset: int) -> int:
        idx = 0
        for i, s in enumerate(starts):
            if s <= offset:
                idx = i
        return idx

    # De la fin vers le début : les décalages des correspondances précédentes restent valides.
    for s, e, repl in reversed(hits):
        i, j = node_at(s), node_at(e - 1)
        first = nodes[i].text or ""
        if i == j:
            a, b = s - starts[i], e - starts[i]
            nodes[i].text = first[:a] + repl + first[b:]
        else:
            nodes[i].text = first[: s - starts[i]] + repl
            for k in range(i + 1, j):
                nodes[k].text = ""
            last = nodes[j].text or ""
            nodes[j].text = last[e - starts[j]:]
        for k in (i, j):
            nodes[k].set(_XML_SPACE, "preserve")


def replace(data: bytes, sub: Substitution) -> bytes:
    doc = Document(io.BytesIO(data))
    for p in _iter_paragraph_elements(doc):
        _replace_in_paragraph(p, sub)

    # Métadonnées pouvant contenir des données personnelles (auteur, etc.)
    cp = doc.core_properties
    for attr in ("author", "last_modified_by", "title", "subject", "comments", "keywords", "category"):
        setattr(cp, attr, "")
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()

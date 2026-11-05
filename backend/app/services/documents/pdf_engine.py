"""Substitution dans un PDF en conservant la mise en page.

Principe (précision au caractère) :
  1. `rawdict` donne chaque caractère avec sa boîte, sa taille, sa police, sa couleur ;
  2. on reconstruit le texte de la page et on y cherche les entités par regex
     (bornes de mot, entités sur plusieurs lignes) ;
  3. pour chaque occurrence : rédaction réelle (le texte d'origine est retiré du
     fichier, pas simplement masqué), puis écriture de l'étiquette à la même
     position, même taille (réduite si trop large), même couleur, police proche ;
  4. pages scannées (sans texte) : OCR → recouvrement sur l'image → remplacement de la page.
Les métadonnées, pièces jointes, miniatures et texte caché sont purgés (`scrub`).
"""
from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import pymupdf
from PIL import Image

from . import image_engine
from .patterns import Substitution

_FLAGS = (pymupdf.TEXTFLAGS_RAWDICT | pymupdf.TEXT_PRESERVE_WHITESPACE) & ~pymupdf.TEXT_PRESERVE_LIGATURES
_UNICODE_FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
_MIN_FONT = 5.0

_BASE14 = {  # (serif, mono, bold, italic) simplifié -> nom base-14
    "sans": ("helv", "hebo", "heit", "hebi"),
    "serif": ("tiro", "tibo", "tiit", "tibi"),
    "mono": ("cour", "cobo", "coit", "cobi"),
}


@dataclass
class _Ch:
    bbox: tuple
    origin: tuple
    size: float
    flags: int
    color: int


def _page_stream(page) -> tuple[str, list[_Ch | None]]:
    text: list[str] = []
    refs: list[_Ch | None] = []
    for block in page.get_text("rawdict", flags=_FLAGS)["blocks"]:
        if block.get("type") != 0:
            continue
        for line in block["lines"]:
            for span in line["spans"]:
                for ch in span["chars"]:
                    ref = _Ch(ch["bbox"], ch["origin"], span["size"], span["flags"], span["color"])
                    for c in ch["c"]:
                        text.append(c)
                        refs.append(ref)
            text.append(" ")  # fin de ligne : l'entité peut continuer à la ligne suivante
            refs.append(None)
        if text:
            text[-1] = "\n"  # fin de bloc : jamais de correspondance à cheval sur deux blocs
    return "".join(text), refs


def _line_groups(refs: list[_Ch | None], s: int, e: int) -> list[tuple[pymupdf.Rect, _Ch]]:
    lines: dict[float, list[_Ch]] = {}
    for r in refs[s:e]:
        if r is not None:
            lines.setdefault(round(r.origin[1], 0), []).append(r)
    groups = []
    for _, chars in sorted(lines.items()):
        rect = pymupdf.Rect(chars[0].bbox)
        for c in chars[1:]:
            rect |= pymupdf.Rect(c.bbox)
        groups.append((rect, chars[0]))
    return groups


def _font_for(flags: int, need_unicode: bool) -> pymupdf.Font:
    if need_unicode and Path(_UNICODE_FONT).exists():
        return pymupdf.Font(fontfile=_UNICODE_FONT)
    family = "mono" if flags & 8 else "serif" if flags & 4 else "sans"
    regular, bold, italic, bolditalic = _BASE14[family]
    is_b, is_i = bool(flags & 16), bool(flags & 2)
    return pymupdf.Font(bolditalic if is_b and is_i else bold if is_b else italic if is_i else regular)


def _write_label(page, rect: pymupdf.Rect, ch: _Ch, text: str) -> None:
    font = _font_for(ch.flags, any(ord(c) > 255 for c in text))
    size = ch.size
    width = font.text_length(text, fontsize=size)
    if width > rect.width > 0:
        size = max(size * rect.width / width, min(size, _MIN_FONT))
    tw = pymupdf.TextWriter(page.rect)
    tw.append((rect.x0, ch.origin[1]), text, font=font, fontsize=size)
    tw.write_text(page, color=pymupdf.sRGB_to_pdf(ch.color))


def _scanned_page(page, sub: Substitution) -> None:
    pix = page.get_pixmap(dpi=300)
    img = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
    out = image_engine.replace_in_image(img, sub)
    if out is None:
        return
    buf = io.BytesIO()
    out.save(buf, "PNG")
    page.add_redact_annot(page.rect, fill=(1, 1, 1))
    page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_REMOVE)  # retire le scan d'origine
    page.insert_image(page.rect, stream=buf.getvalue())


def _open(data: bytes):
    doc = pymupdf.open(stream=data, filetype="pdf")
    if doc.needs_pass:
        raise ValueError("PDF protégé par mot de passe : retirez la protection avant l'envoi.")
    return doc


def extract_text(data: bytes) -> str:
    doc = _open(data)
    pages = []
    for page in doc:
        text, _ = _page_stream(page)
        if not text.strip():  # page scannée → OCR
            pix = page.get_pixmap(dpi=300)
            text = image_engine.ocr_text(Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB"))
        pages.append(text)
    doc.close()
    return "\n\n".join(pages)


def replace(data: bytes, sub: Substitution) -> bytes:
    doc = _open(data)
    for page in doc:
        text, refs = _page_stream(page)
        if not text.strip():
            _scanned_page(page, sub)
            continue
        plans = []
        for s, e, repl in sub.find(text):
            groups = _line_groups(refs, s, e)
            if not groups:
                continue
            for rect, _ in groups:
                page.add_redact_annot(rect, fill=False)  # pas d'aplat : le fond d'origine reste visible
            plans.append((groups[0][0], groups[0][1], repl))
        if not plans:
            continue
        page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_NONE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
        )
        for rect, ch, repl in plans:
            _write_label(page, rect, ch, repl)
    try:
        doc.scrub()  # métadonnées, XMP, pièces jointes, miniatures, texte caché, JS
    except Exception:
        doc.set_metadata({})
    out = doc.tobytes(garbage=4, deflate=True, clean=True)
    doc.close()
    return out

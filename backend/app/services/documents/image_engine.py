"""OCR Tesseract + recouvrement des zones détectées (images et pages PDF scannées)."""
from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import pytesseract
from PIL import Image, ImageDraw, ImageFont
from pytesseract import Output

from ...config import settings
from .patterns import Substitution

_FONTS = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/Library/Fonts/Arial.ttf",
    "C:/Windows/Fonts/arial.ttf",
)


@dataclass
class _Word:
    text: str
    x0: int
    y0: int
    x1: int
    y1: int
    line_key: tuple
    par_key: tuple


def _words(img: Image.Image) -> list[_Word]:
    d = pytesseract.image_to_data(img, lang=settings.ocr_lang, output_type=Output.DICT)
    words = []
    for i, raw in enumerate(d["text"]):
        text = (raw or "").strip()
        if not text or float(d["conf"][i]) < 0:
            continue
        x, y, w, h = d["left"][i], d["top"][i], d["width"][i], d["height"][i]
        par = (d["block_num"][i], d["par_num"][i])
        words.append(_Word(text, x, y, x + w, y + h, par + (d["line_num"][i],), par))
    return words


def _stream(words: list[_Word]) -> tuple[str, list[tuple[int, int]]]:
    parts, spans, pos, prev = [], [], 0, None
    for w in words:
        if prev is not None:
            sep = "\n" if w.par_key != prev.par_key else " "
            parts.append(sep)
            pos += 1
        parts.append(w.text)
        spans.append((pos, pos + len(w.text)))
        pos += len(w.text)
        prev = w
    return "".join(parts), spans


def ocr_text(img: Image.Image) -> str:
    return _stream(_words(img))[0]


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in _FONTS:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def _draw_label(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], text: str, bg) -> None:
    x0, y0, x1, y1 = box
    size = max(int((y1 - y0) * 0.85), 8)
    font = _font(size)
    while size > 7:
        l, t, r, b = draw.textbbox((0, 0), text, font=font)
        if r - l <= (x1 - x0) or size <= 8:
            break
        size -= 1
        font = _font(size)
    lum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]
    ink = (10, 10, 10) if lum > 128 else (245, 245, 245)
    l, t, r, b = draw.textbbox((0, 0), text, font=font)
    draw.text((x0, y0 + ((y1 - y0) - (b - t)) // 2 - t), text, font=font, fill=ink)


def replace_in_image(img: Image.Image, sub: Substitution) -> Image.Image | None:
    """Renvoie l'image modifiée, ou None si rien à remplacer."""
    img = img.convert("RGB")
    words = _words(img)
    text, spans = _stream(words)
    hits = list(sub.find(text))
    if not hits:
        return None
    out = img.copy()
    draw = ImageDraw.Draw(out)
    for s, e, repl in hits:
        idx = [i for i, (a, b) in enumerate(spans) if a < e and b > s]
        lines: dict[tuple, list[_Word]] = {}
        for i in idx:
            lines.setdefault(words[i].line_key, []).append(words[i])
        boxes = [
            (min(w.x0 for w in ws) - 2, min(w.y0 for w in ws) - 1,
             max(w.x1 for w in ws) + 2, max(w.y1 for w in ws) + 1)
            for ws in lines.values()
        ]
        first_bg = None
        for n, box in enumerate(boxes):
            px = (max(box[0] - 3, 0), max(box[1] - 3, 0))
            bg = out.getpixel(px)
            first_bg = first_bg or bg
            draw.rectangle(box, fill=bg)
        _draw_label(draw, boxes[0], repl, first_bg)
    return out


def replace_bytes(data: bytes, sub: Substitution) -> bytes:
    src = Image.open(io.BytesIO(data))
    fmt = (src.format or "PNG").upper()
    res = replace_in_image(src, sub) or src.convert("RGB")
    buf = io.BytesIO()
    if fmt in ("JPEG", "JPG"):
        res.save(buf, "JPEG", quality=95)  # ré-encodage : EXIF supprimé
    else:
        res.save(buf, "PNG")
    return buf.getvalue()


def extract_text(data: bytes) -> str:
    return ocr_text(Image.open(io.BytesIO(data)).convert("RGB"))

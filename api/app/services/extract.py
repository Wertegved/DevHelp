"""Local, no-network helpers: pull text out of .md/.pdf uploads and validate drawings."""
import io
import re

from PIL import Image
from pypdf import PdfReader

Image.MAX_IMAGE_PIXELS = 20_000_000  # decompression-bomb guard
TEXT_LIMIT = 20_000
PDF_MAX_PAGES = 30
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def safe_filename(name: str) -> str:
    name = re.split(r"[\\/]", name or "file")[-1]
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return (name or "file")[:255]


def md_text(data: bytes) -> str:
    return data.decode("utf-8", errors="replace").replace("\x00", "")[:TEXT_LIMIT]


def pdf_text(data: bytes) -> str:
    """Text layer only. Scanned PDFs return '' (no OCR)."""
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            return ""
        parts, total = [], 0
        for page in reader.pages[:PDF_MAX_PAGES]:
            t = (page.extract_text() or "").strip()
            parts.append(t)
            total += len(t)
            if total >= TEXT_LIMIT:
                break
        return "\n".join(parts)[:TEXT_LIMIT]
    except Exception:
        return ""


def inspect_drawing(data: bytes) -> bool:
    """Validate a PNG and return True if it is blank (nothing drawn).
    Raises ValueError for anything that is not a sane PNG."""
    if not data.startswith(PNG_MAGIC):
        raise ValueError("Drawing must be a PNG image")
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as e:
        raise ValueError("Unreadable image") from e
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    lo, _hi = img.convert("L").getextrema()
    return lo >= 250  # every pixel (almost) white => the canvas was never drawn on

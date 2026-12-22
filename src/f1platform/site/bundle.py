"""Fold a built site into one HTML file that opens anywhere.

Styles, scripts, data, fonts and images are embedded, so the file can be sent
to someone or opened from a phone with nothing beside it. The folder stays the
main output: it opens faster because each page loads only its own data.
"""

from __future__ import annotations

import base64
import json
import re
from pathlib import Path

SCRIPT = re.compile(r'<script src="([^"]+)"></script>')
STYLE = '<link rel="stylesheet" href="css/base.css">'
FONT = re.compile(r'url\("\.\./(fonts/[^"]+\.woff2)"\)')


def _data_uri(path: Path, kind: str) -> str:
    return f"data:{kind};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def _script(code: str) -> str:
    # "</script" inside a string would close the tag early.
    return "<script>" + re.sub(r"</(?=script)", r"<\\/", code, flags=re.IGNORECASE) + "</script>"


def render(site: Path) -> str:
    """The whole site as one HTML document."""
    html = (site / "index.html").read_text(encoding="utf-8")
    css = (site / "css" / "base.css").read_text(encoding="utf-8")
    css = FONT.sub(lambda m: f'url("{_data_uri(site / m[1], "font/woff2")}")', css)
    images = {
        path.relative_to(site).as_posix(): _data_uri(path, "image/webp")
        for path in sorted((site / "img").rglob("*.webp"))
    }
    data = [path.read_text(encoding="utf-8") for path in sorted((site / "data").glob("*.js"))]

    def inline(match: re.Match[str]) -> str:
        if match[1].startswith("data/"):
            embedded = f"window.F1=window.F1||{{}};F1.arquivos={json.dumps(images)};"
            return _script(embedded) + "".join(_script(text) for text in data)
        path = site / match[1]
        return _script(path.read_text(encoding="utf-8")) if path.exists() else ""

    html = html.replace(STYLE, f"<style>{css}</style>")
    return SCRIPT.sub(inline, html)


def write(site: Path, target: Path) -> int:
    """Write the single file and return its size in bytes."""
    content = render(site).encode("utf-8")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return len(content)

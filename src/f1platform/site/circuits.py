"""Circuit outlines for the site, one entry per Grand Prix.

``build()`` reads ``circuits.json``, which is generated and committed.
To regenerate it after a calendar change, download ``f1-circuits.geojson``
from https://github.com/bacinger/f1-circuits and run
``python -m f1platform.site.circuits <file.geojson>``.

Track geometry: (c) Tomislav Bacinger, f1-circuits, MIT License. The licence
asks for its notice to travel with the data, so CREDIT is written into the
JSON and must stay there.

The outlines are drawn from maps, not surveyed: the start line is within a
few tens of metres and every circuit carries ``aprox: True``.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

DATA = Path(__file__).with_name("circuits.json")
CREDIT = (
    "Track outlines derived from https://github.com/bacinger/f1-circuits. MIT License. "
    "Copyright (c) Tomislav Bacinger. "
    "Permission is hereby granted, free of charge, to any person obtaining a copy of this "
    "software and associated documentation files (the \"Software\"), to deal in the Software "
    "without restriction, including without limitation the rights to use, copy, modify, merge, "
    "publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons "
    "to whom the Software is furnished to do so, subject to the following conditions: The above "
    "copyright notice and this permission notice shall be included in all copies or substantial "
    "portions of the Software. THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY "
    "KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, "
    "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR "
    "COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION "
    "OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR "
    "THE USE OR OTHER DEALINGS IN THE SOFTWARE."
)
POINTS = 240
SIZE = 1000
MARGIN = 40

# gp -> (geojson id, display name, direction the race runs: H clockwise, A anticlockwise)
CIRCUITS: dict[str, tuple[str, str, str]] = {
    "australian": ("au-1953", "Albert Park", "H"),
    "chinese": ("cn-2004", "Circuito Internacional de Xangai", "H"),
    "japanese": ("jp-1962", "Suzuka", "H"),
    "miami": ("us-2022", "Autódromo Internacional de Miami", "A"),
    "canadian": ("ca-1978", "Circuito Gilles Villeneuve", "H"),
    "monaco": ("mc-1929", "Circuito de Mônaco", "H"),
    "barcelona": ("es-1991", "Circuito de Barcelona-Catalunha", "H"),
    "austrian": ("at-1969", "Red Bull Ring", "H"),
    "british": ("gb-1948", "Silverstone", "H"),
    "belgian": ("be-1925", "Spa-Francorchamps", "H"),
    "hungarian": ("hu-1986", "Hungaroring", "H"),
    "dutch": ("nl-1948", "Zandvoort", "H"),
    "italian": ("it-1922", "Monza", "H"),
    "spanish": ("es-2026", "Madring", "H"),
    "azerbaijan": ("az-2016", "Circuito Urbano de Baku", "A"),
    "bahrain": ("my-1999", "Circuito Internacional de Sepang", "H"),
    "singapore": ("sg-2008", "Circuito Urbano de Marina Bay", "A"),
    "united-states": ("us-2012", "Circuito das Américas", "A"),
    "mexico-city": ("mx-1962", "Autódromo Hermanos Rodríguez", "H"),
    "sao-paulo": ("br-1940", "Interlagos", "A"),
    "las-vegas": ("us-2023", "Circuito Urbano de Las Vegas", "A"),
    "qatar": ("qa-2004", "Circuito Internacional de Lusail", "H"),
    "abu-dhabi": ("ae-2009", "Yas Marina", "A"),
}

# gp -> (lon, lat, why): where the source does not start at the start line
START_LINES: dict[str, tuple[float, float, str]] = {
    "monaco": (7.42055, 43.73480, "source starts at Casino; the line is on Bd Albert 1er"),
    "british": (-1.02220, 52.06920, "source starts on the pre-2011 straight, now Hamilton's"),
}

# gp -> official length in km where the source is outdated
LENGTHS: dict[str, float] = {"qatar": 5.419, "barcelona": 4.657}


def _signed_area(points: list[tuple[float, float]]) -> float:
    closed = zip(points, points[1:] + points[:1], strict=True)
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in closed) / 2


def _start_at(points: list, target: tuple[float, float]) -> list:
    """Rotate a closed ring so it begins at the point of it nearest ``target``."""
    best = None
    for i, a in enumerate(points):
        b = points[(i + 1) % len(points)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = dx * dx + dy * dy or 1
        u = max(0, min(1, ((target[0] - a[0]) * dx + (target[1] - a[1]) * dy) / length))
        p = (a[0] + u * dx, a[1] + u * dy)
        gap = math.dist(p, target)
        if best is None or gap < best[0]:
            best = (gap, i, p)
    _, i, p = best
    ring = [p, *points[i + 1:], *points[: i + 1]]
    return [q for k, q in enumerate(ring) if k == 0 or math.dist(q, ring[k - 1]) > 1e-6]


def _smooth(points: list, step: float) -> list:
    """Centripetal Catmull-Rom through a closed ring: round corners, no overshoot."""
    out = []
    n = len(points)
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        t1 = math.dist(p0, p1) ** 0.5
        t2 = t1 + math.dist(p1, p2) ** 0.5
        t3 = t2 + math.dist(p2, p3) ** 0.5
        count = max(1, math.ceil(math.dist(p1, p2) / step))

        def mix(a, b, ta, tb, t):
            w = (t - ta) / (tb - ta)
            return (a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w)

        for k in range(count):
            t = t1 + (t2 - t1) * k / count
            a1, a2, a3 = mix(p0, p1, 0, t1, t), mix(p1, p2, t1, t2, t), mix(p2, p3, t2, t3, t)
            b1, b2 = mix(a1, a2, 0, t2, t), mix(a2, a3, t1, t3, t)
            out.append(mix(b1, b2, t1, t2, t))
    return out


def _even(points: list, count: int) -> list:
    """``count`` points equally spaced along a closed ring, from its first."""
    ring = [*points, points[0]]
    walked = [0.0]
    for a, b in zip(ring, ring[1:], strict=False):
        walked.append(walked[-1] + math.dist(a, b))
    out, k = [], 0
    for i in range(count):
        target = walked[-1] * i / count
        while walked[k + 1] < target:
            k += 1
        u = (target - walked[k]) / ((walked[k + 1] - walked[k]) or 1)
        a, b = ring[k], ring[k + 1]
        out.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
    return out


def _simplify(points: list, tolerance: float) -> list:
    """Ramer-Douglas-Peucker."""
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        i, j = stack.pop()
        a, b = points[i], points[j]
        base = math.dist(a, b)
        worst, where = 0.0, None
        for k in range(i + 1, j):
            p = points[k]
            if base:
                gap = abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / base
            else:
                gap = math.dist(a, p)
            if gap > worst:
                worst, where = gap, k
        if where is not None and worst > tolerance:
            keep.add(where)
            stack += [(i, where), (where, j)]
    return [points[k] for k in sorted(keep)]


def outline(coordinates: list, direction: str, start: tuple[float, float] | None = None) -> dict:
    """Project one lon/lat ring into the drawing box, running the right way."""
    ring = [tuple(c[:2]) for c in coordinates]
    if ring[0] == ring[-1]:
        ring.pop()
    middle = math.radians(sum(c[1] for c in ring) / len(ring))

    def flat(c):
        return (c[0] * math.cos(middle) * 111_320, -c[1] * 110_574)

    ring = [flat(c) for c in ring]
    if start:
        ring = _start_at(ring, flat(start))
    # With y pointing down, a positive area is clockwise on screen.
    if (_signed_area(ring) > 0) != (direction == "H"):
        ring = [ring[0], *reversed(ring[1:])]
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    scale = (SIZE - 2 * MARGIN) / max(max(xs) - min(xs), max(ys) - min(ys))
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    ring = [((x - cx) * scale + SIZE / 2, (y - cy) * scale + SIZE / 2) for x, y in ring]
    curve = _smooth(ring, 3)
    drawn = _simplify([*curve, curve[0]], 0.35)[:-1]
    return {
        "path": "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in drawn) + "Z",
        "pts": [[round(x, 1), round(y, 1)] for x, y in _even(curve, POINTS)],
    }


def extract(geojson: str | Path) -> dict:
    """``circuits.json`` content from the upstream geojson file."""
    features = json.loads(Path(geojson).read_text(encoding="utf-8"))["features"]
    by_id = {f["properties"]["id"]: f for f in features}
    circuits = {}
    for gp, (key, name, direction) in CIRCUITS.items():
        feature = by_id[key]
        start = START_LINES.get(gp)
        circuits[gp] = {
            "nome": name,
            "km": LENGTHS.get(gp, feature["properties"]["length"] / 1000),
            "sentido": "horario" if direction == "H" else "antihorario",
            **outline(feature["geometry"]["coordinates"], direction, start and start[:2]),
            "aprox": True,
        }
    return {"credit": CREDIT, "circuits": circuits}


def build() -> dict:
    """{gp: {nome, km, sentido, path, pts, aprox}}."""
    return json.loads(DATA.read_text(encoding="utf-8"))["circuits"]


if __name__ == "__main__":
    DATA.write_text(
        json.dumps(extract(sys.argv[1]), ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )

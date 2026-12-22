"""One Grand Prix as the site's ``gp-<gp>`` object.

``build(con, gp)`` takes the connection from ``clean.open_clean`` and returns
the dict described in docs/site/CONTRATO.md. ``python -m
f1platform.site.export_gp <db> <folder>`` writes every GP and the circuits,
and stops if ``problems()`` finds anything wrong in one.

All text on screen is Portuguese and produced by rule from the data; the
headline and the turning point come from ``editorial.json``.
"""

from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import duckdb

from f1platform.site import circuits, clean

# Notices for one GP that no rule can write. Reason: see clean.CLOCK_FIXES
# and clean.GP_OVERRIDES, which hold the matching corrections.
NOTICES: dict[str, list[str]] = {
    "bahrain": [
        "O GP do Bahrein de 2026 foi disputado em Sepang, na Malásia.",
        "O relógio de Leclerc veio 19,57 s atrasado na cronometragem e foi corrigido aqui.",
    ],
}

# Infringements exactly as race control writes them -> how a sentence ends.
# Longest prefix wins, so a new detail after a known reason still translates.
REASONS: dict[str, str] = {
    "CAUSING A COLLISION": "por causar uma colisão",
    "CAUSING A COLLISON": "por causar uma colisão",
    "SPEEDING IN THE PIT LANE": "por excesso de velocidade nos boxes",
    "TRACK LIMITS": "por exceder os limites da pista",
    "LEAVING THE TRACK AND GAINING AN ADVANTAGE": "por levar vantagem fora da pista",
    "LEAVING THE TRACK MULTIPLE TIMES": "por sair da pista várias vezes",
    "YELLOW FLAG INFRINGEMENT": "por desrespeitar bandeira amarela",
    "RED FLAG INFRINGEMENT": "por infração sob bandeira vermelha",
    "FALSE START - OUT OF POSITION": "por largar fora da posição",
    "FALSE START": "por queimar a largada",
    "FAILING TO SERVE TIME PENALTY CORRECTLY": "por cumprir errado uma punição anterior",
    "REJOINING UNSAFELY": "por voltar à pista de forma perigosa",
    "STARTING PROCEDURE INFRINGEMENT": "por infração no procedimento de largada",
    "MORE THAN ONE CHANGE OF DIRECTION": "por mudar de direção mais de uma vez na defesa",
    "VSC INFRINGEMENT": "por infração sob safety car virtual",
    "SAFETY CAR INFRINGEMENT": "por infração sob safety car",
    "FORCING ANOTHER DRIVER OFF THE TRACK": "por forçar um rival para fora da pista",
    "IGNORING BLUE FLAGS": "por ignorar bandeiras azuis",
    "FAILING TO FOLLOW RACE DIRECTORS INSTRUCTIONS": "por descumprir ordem da direção de prova",
    "MOVING UNDER BRAKING": "por mudar de direção na frenagem",
    "DRIVING ERRATICALLY": "por pilotagem errática",
    "DRIVING UNNECESSARILY SLOWLY": "por andar devagar demais",
    "UNSAFE RELEASE": "por saída perigosa dos boxes",
    "UNSAFE CONDITION": "por andar com o carro em condição insegura",
    "LEAVING PIT EXIT ON RED LIGHT": "por sair dos boxes com luz vermelha",
    "CROSSING THE LINE AT PIT EXIT": "por cruzar a linha de saída dos boxes",
    "PIT LANE INFRINGEMENT": "por infração nos boxes",
    "CAR SAFETY LIGHTS": "por problema nas luzes de segurança do carro",
}

PENALTY = re.compile(
    r"(?:(\d+) SECOND TIME|(DRIVE[ -]THROUGH)|(STOP[ -]AND[ -]GO)) PENALTY"
    r" FOR CAR \d+ \((\w+)\)(?:\s*-\s*(.*))?"
)
COLLISION = re.compile(r"^TURN (\d+) INCIDENT INVOLVING CARS? (.+?) NOTED - CAUSING A COLL")
STATES = {"sc": "safety car", "vsc": "safety car virtual", "vermelha": "bandeira vermelha"}
MIN_GPS_FOR_RATING = 5
MAX_GP_BYTES = 350_000
RESTART_PIT_TO_LINE = 5  # seconds from pit entry to the line, with the lane ahead of it


@lru_cache(maxsize=1)
def _editorial() -> dict:
    path = Path(__file__).with_name("editorial.json")
    return json.loads(path.read_text(encoding="utf-8"))["gps"] if path.exists() else {}


def _rows(con: duckdb.DuckDBPyConnection, sql: str, params: list | None = None) -> list[dict]:
    cursor = con.execute(sql, params or [])
    names = [d[0] for d in cursor.description]
    return [
        {
            k: None if isinstance(v, float) and not math.isfinite(v) else v
            for k, v in zip(names, row, strict=True)
        }
        for row in cursor.fetchall()
    ]


def _r(value: float | None, digits: int = 3) -> float | None:
    return None if value is None else round(value, digits)


def _comma(value: float, digits: int = 0) -> str:
    return f"{value:.{digits}f}".replace(".", ",")


def _join(names: list[str]) -> str:
    names = list(dict.fromkeys(names))
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} e {names[-1]}"


def reason(text: str | None) -> str:
    """Portuguese for an infringement; unknown ones say nothing, never English."""
    text = (text or "").strip()
    for key in sorted(REASONS, key=len, reverse=True):
        if text.startswith(key):
            return " " + REASONS[key]
    return ""


# --- Rating -----------------------------------------------------------------

RATING_SQL = """
WITH g AS (
    SELECT session_slug, gp, lap_number, neutralisation IN ('green', 'yellow') AND lap_number > 1
           AS free
    FROM gold_track_state JOIN c_events USING (session_slug) WHERE session_code = 'R'
), t AS (
    SELECT session_slug, count(*) FILTER (is_on_track) AS swaps,
           count(DISTINCT lap_number) FILTER (is_on_track AND position_taken = 1) AS lead
    FROM c_changes JOIN g USING (session_slug, lap_number) WHERE free GROUP BY 1
), d AS (
    SELECT session_slug, lap_number, min(session_time_seconds) FILTER (position = 2)
           - min(session_time_seconds) FILTER (position = 1) AS gap
    FROM c_laps WHERE session_code = 'R' GROUP BY 1, 2
), c AS (
    SELECT session_slug, count(*) AS laps, avg((gap < 1)::INT) AS close
    FROM d JOIN g USING (session_slug, lap_number) WHERE free GROUP BY 1
), r AS (
    SELECT session_slug, max(grid_position - finishing_order) AS climb,
           min(behind_seconds) FILTER (finishing_order = 2) AS margin
    FROM c_results WHERE session_code = 'R' AND finishing_order <= 10 GROUP BY 1
), b AS (
    SELECT e.gp, swaps / laps AS swaps, lead, close, climb,
           CASE WHEN EXISTS (SELECT 1 FROM c_track k WHERE k.session_slug = e.session_slug
                             AND k.estado IN ('sc', 'vsc') AND k.ate >= e.race_laps)
                THEN 1e6 ELSE coalesce(margin, 1e6) END AS margin
    FROM c_events e JOIN c USING (session_slug) LEFT JOIN t USING (session_slug)
    JOIN r USING (session_slug)
), p AS (
    SELECT gp, percent_rank() OVER (ORDER BY swaps) AS trocas,
           percent_rank() OVER (ORDER BY lead) AS lideranca,
           percent_rank() OVER (ORDER BY close) AS disputa,
           percent_rank() OVER (ORDER BY climb) AS recuperacao,
           percent_rank() OVER (ORDER BY margin DESC) AS chegada
    FROM b
)
SELECT *, round(2 * (trocas + lideranca + disputa + recuperacao + chegada), 1) AS nota FROM p
"""


def ratings(con: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    """{gp: {nota, componentes}}: METRICAS.md 3.6, percentiles among the GPs held."""
    rows = _rows(con, RATING_SQL)
    if len(rows) < MIN_GPS_FOR_RATING:
        return {}
    return {
        row.pop("gp"): {"nota": row.pop("nota"), "componentes": {k: _r(v) for k, v in row.items()}}
        for row in rows
    }


# --- Race and sprint --------------------------------------------------------


class Session:
    """Everything needed about one race or sprint, read once."""

    def __init__(self, con: duckdb.DuckDBPyConnection, event: dict):
        self.event = event
        self.slug = event["session_slug"]
        self.is_sprint = event["session_code"] == "S"
        arg = [self.slug]
        self.results = _rows(
            con, "SELECT * FROM c_results WHERE session_slug = ? ORDER BY finishing_order", arg
        )
        self.laps: dict[str, list[dict]] = defaultdict(list)
        self.invented: dict[str, dict] = {}
        for lap in _rows(
            con, "SELECT * FROM c_laps WHERE session_slug = ? ORDER BY cod, lap_number", arg
        ):
            if lap["is_reconstructed"]:
                self.invented[lap["cod"]] = lap
            else:
                self.laps[lap["cod"]].append(lap)
        self.visits: dict[str, list[dict]] = defaultdict(list)
        for v in _rows(
            con, "SELECT * FROM c_pit_visits WHERE session_slug = ? ORDER BY cod, t_in", arg
        ):
            self.visits[v["cod"]].append(v)
        self.track = _rows(
            con, "SELECT * FROM c_track WHERE session_slug = ? ORDER BY de, estado", arg
        )
        self.changes = _rows(
            con,
            "SELECT lower(passer) AS de, lower(passed) AS para, lap_number AS volta,"
            " position_taken AS pos FROM c_changes WHERE session_slug = ? AND is_on_track"
            " ORDER BY lap_number, position_taken, passer, passed",
            arg,
        )
        self.pace = {
            p["cod"]: p for p in _rows(con, "SELECT * FROM c_pace WHERE session_slug = ?", arg)
        }
        self.messages = _rows(
            con,
            "SELECT upper(message) AS text, t, leader_lap FROM c_messages"
            " WHERE session_slug = ? ORDER BY t",
            arg,
        )
        self.fastest = _rows(
            con, "SELECT * FROM gold_fastest_lap WHERE session_slug = ?", arg
        )
        self.total = event["race_laps"] or event["last_data_lap"]
        self.names = {r["cod"]: clean.driver_name(r["driver_name"])[1] for r in self.results}
        self.by_cod = {r["cod"]: r for r in self.results}
        self.cuts = self._cuts()
        self.f1, self.f2 = self._fractions(con)
        self.replay = {cod: self._car(cod) for cod in self.by_cod if self._ran(cod)}

    def _ran(self, cod: str) -> bool:
        return cod in self.laps or cod in self.invented

    def _fractions(self, con: duckdb.DuckDBPyConnection) -> tuple[float, float]:
        row = con.execute(
            "SELECT median(sector1_seconds / lap_time_seconds),"
            " median((sector1_seconds + sector2_seconds) / lap_time_seconds) FROM c_laps"
            " WHERE session_slug = ? AND is_representative AND sector1_seconds IS NOT NULL"
            " AND sector2_seconds IS NOT NULL",
            [self.slug],
        ).fetchone()
        return (row[0] or 1 / 3, row[1] or 2 / 3)

    def _cuts(self) -> list[dict]:
        """Clock intervals the replay skips: from the field parked to pit exit."""
        cuts = []
        for spell in self.track:
            if spell["estado"] != "vermelha" or spell["t_ate"] is None:
                continue
            entries = [
                v["t_in"]
                for visits in self.visits.values()
                for v in visits
                if v["t_out"] and spell["t_de"] <= v["t_in"] < spell["t_ate"]
            ]
            start = max(entries, default=spell["t_de"]) + 5
            end = spell["t_ate"] - 10
            if end > start:
                minutes = round((spell["t_ate"] - spell["t_de"]) / 60)
                cuts.append({"de": start, "ate": end, "min": minutes})
        return cuts

    def _edge(self, t: float) -> float:
        for cut in self.cuts:
            if cut["de"] < t < cut["ate"]:
                return cut["de"]
        return t

    def running(self, t: float) -> float:
        """Session clock with the stopped time taken out."""
        return t - sum(max(0, min(t, c["ate"]) - c["de"]) for c in self.cuts)

    def _car(self, cod: str) -> dict:
        ends, firsts, seconds, starts = [], [], [], {}
        previous = None
        carried = None  # start of this lap, when a red flag was served inside the last one
        laps = self.laps.get(cod, [])
        for i, lap in enumerate(laps):
            n, start, end = lap["lap_number"], lap["lap_start_seconds"], lap["session_time_seconds"]
            if carried is not None:
                start, carried = carried, None
                starts[n] = start
            elif previous is not None and start - previous > 5:
                starts[n] = start
            s1 = lap["sector1_seconds"]
            s2 = lap["sector2_seconds"]
            for cut in self.cuts:
                if not (start <= cut["de"] and end >= cut["ate"]):
                    continue
                if lap["pit_in_seconds"] and lap["pit_in_seconds"] <= cut["de"]:
                    carried = end
                    end = min(lap["pit_in_seconds"] + RESTART_PIT_TO_LINE, cut["de"])
                else:
                    start = lap["pit_out_seconds"] or cut["ate"]
                    starts[n] = start
                    s1 = s2 = None
            end = self._edge(end)
            # Without its own sectors a lap is split where laps here usually split.
            a = start + (s1 if s1 is not None else self.f1 * (end - start))
            if s1 is not None and s2 is not None:
                b = a + s2
            else:
                b = end - lap["sector3_seconds"] if s2 is not None and lap["sector3_seconds"] \
                    else start + self.f2 * (end - start)
            if not start < a < b < end:
                a, b = start + self.f1 * (end - start), start + self.f2 * (end - start)
            firsts.append(a)
            seconds.append(b)
            ends.append(end)
            previous = lap["session_time_seconds"]
            if i + 1 < len(laps) and laps[i + 1]["lap_number"] != n + 1:
                raise ValueError(f"{self.slug}: {cod} skips lap {n + 1}")
        visits = self.visits.get(cod, [])
        return {
            "fim": ends,
            "s1": firsts,
            "s2": seconds,
            "ini": starts,
            "box": [
                [self._edge(v["t_in"]), v["t_out"]] for v in visits if v["kind"] != "largada_box"
            ],
            "boxNaLargada": next(
                (v["t_out"] for v in visits if v["kind"] == "largada_box"), None
            ),
            "abandono": self._retired(cod, ends),
            "garagem": [[v["t_in"], v["t_out"]] for v in visits if v["kind"] == "garagem"],
        }

    def _retired(self, cod: str, ends: list[float]) -> dict | None:
        result = self.by_cod[cod]
        if result["estado"] != "abandonou":
            return None
        done = len(ends)
        if self.event["is_partial"] and done >= self.event["last_data_lap"] - 1:
            return None  # retired after the timing data ends
        last_visit = (self.visits.get(cod) or [None])[-1]
        if last_visit and last_visit["t_out"] is None:
            t = self._edge(last_visit["t_in"])
            # An entry logged after the line still belongs to the lap just completed.
            return {"volta": last_visit["lap_number"], "t": t}
        start = ends[-1] if ends else self.event["t0"]
        usual = [
            x["lap_time_seconds"]
            for laps in self.laps.values()
            for x in laps
            if x["lap_time_seconds"] and x["is_representative"]
        ]
        lap = ends[-1] - ends[-2] if done > 1 else sorted(usual)[len(usual) // 2]
        lap = min(lap, 2 * sorted(usual)[len(usual) // 2])
        invented = self.invented.get(cod)
        stop = start + 0.6 * lap
        if invented and invented["session_time_seconds"] > start:
            stop = min(stop, invented["session_time_seconds"])
        return {"volta": done + 1, "t": self._edge(stop)}

    # -- per car, per lap

    def stints(self, cod: str) -> list[dict]:
        laps = self.laps.get(cod, [])
        known: dict[int, Counter] = defaultdict(Counter)
        for lap in laps:
            if lap["compound"]:
                known[lap["stint"]][lap["compound"]] += 1
        same = {
            v["lap_number"] + 1
            for v in self.visits.get(cod, [])
            if v["kind"] in ("passagem", "penalidade")
        }
        out: list[dict] = []
        previous = None
        for lap in laps:
            n = lap["lap_number"]
            tyre = lap["compound"]
            if tyre is None and known[lap["stint"]]:
                tyre = known[lap["stint"]].most_common(1)[0][0]
            new = lap["stint"] != previous and n not in same
            if not out or new or tyre != out[-1]["pneu"]:
                age = lap["tyre_life"]
                out.append({
                    "pneu": tyre, "de": n, "ate": n,
                    "idade": int(age) if age is not None else None,
                    "novo": lap["fresh_tyre"] if tyre else None,
                })
            out[-1]["ate"] = n
            previous = lap["stint"]
        return out

    def stops(self, cod: str) -> list[dict]:
        return [
            {
                "volta": v["lap_number"],
                "segundos": _r(v["seconds"]),
                "estado": v["state"],
                "ignorada": v["kind"] not in ("parada", "garagem"),
                "tipo": v["kind"],
                "pneu": v["compound_after"],
            }
            for v in self.visits.get(cod, [])
            if v["kind"] not in ("abandono", "largada_box")
        ]

    def times(self, cod: str) -> list[float | None]:
        out = []
        for lap in self.laps.get(cod, []):
            value = lap["lap_time_seconds"]
            start, end = lap["lap_start_seconds"], lap["session_time_seconds"]
            if any(start <= c["ate"] and end >= c["de"] for c in self.cuts):
                value = None
            elif value is None and lap["lap_number"] == 1:
                # The feed never times lap 1 of a sprint; its start is 0.25 s early.
                value = lap["elapsed_seconds"] - 0.25
            out.append(_r(value))
        return out

    def drivers(self) -> dict[str, dict]:
        leader: dict[int, float] = {}
        for cod, car in self.replay.items():
            for lap, end in zip(self.laps.get(cod, []), car["fim"], strict=True):
                if lap["position"] == 1:
                    leader[lap["lap_number"]] = self.running(end)
        out = {}
        for cod, car in self.replay.items():
            laps = self.laps.get(cod, [])
            out[cod] = {
                "equipe": self.by_cod[cod]["equipe"],
                "tempo": self.times(cod),
                "pos": [lap["position"] for lap in laps],
                "gap": [
                    _r(max(0, self.running(end) - leader[lap["lap_number"]]))
                    if lap["lap_number"] in leader else None
                    for lap, end in zip(laps, car["fim"], strict=True)
                ],
                "limpa": [int(lap["clean_race_lap"]) for lap in laps],
                "stints": self.stints(cod),
                "paradas": self.stops(cod),
            }
        return out

    def leaders(self) -> list[dict]:
        first = {
            lap["lap_number"]: cod
            for cod, laps in self.laps.items() for lap in laps if lap["position"] == 1
        }
        out: list[dict] = []
        for n in sorted(first):
            if out and out[-1]["cod"] == first[n]:
                out[-1]["ate"] = n
            else:
                out.append({"cod": first[n], "de": n, "ate": n})
        return out

    def result(self) -> list[dict]:
        winner = self.results[0]["race_seconds"] if self.results else None
        out = []
        for r in self.results:
            cod = r["cod"]
            best = [
                (lap["lap_time_seconds"], lap["lap_number"])
                for lap in self.laps.get(cod, [])
                if lap["lap_time_seconds"] and not lap["is_deleted"]
            ]
            best_time, best_lap = min(best, default=(None, None))
            pace = self.pace.get(cod, {})
            behind = r["behind_seconds"]
            finished = r["estado"] == "terminou"
            out.append({
                "cod": cod,
                "equipe": r["equipe"],
                "pos": r["finishing_order"] if r["estado"] in ("terminou", "abandonou") else None,
                "classificado": r["is_classified"],
                "status": r["estado"],
                "grid": r["grid_position"],
                "largouDoBox": r["pit_lane_start"],
                "pontos": r["points"],
                "tempo": _r(winner + (behind or 0))
                if finished and winner and (behind is not None or r is self.results[0]) else None,
                "atras": _r(behind) if r is not self.results[0] else 0,
                "voltasAtras": r["laps_down"] if finished else None,
                "voltas": r["laps_completed"],
                "naLinha": r["line_position"],
                "punicao": _r(r["penalty_seconds"]),
                "melhorVolta": _r(best_time),
                "melhorVoltaN": best_lap,
                "paradas": sum(not s["ignorada"] for s in self.stops(cod)),
                "ritmo": _r(pace.get("behind_seconds")),
                "posRitmo": pace.get("pace_position"),
            })
        return out

    # -- undercuts

    def undercuts(self) -> list[dict]:
        """Pairs within 3.5 s that stopped 1 to 5 laps apart under green."""
        ends = {
            (cod, lap["lap_number"]): lap["session_time_seconds"]
            for cod, laps in self.laps.items() for lap in laps
        }
        stops = [
            (cod, v["lap_number"])
            for cod, visits in self.visits.items() for v in visits
            if v["kind"] == "parada" and v["state"] == "verde"
        ]
        out = []
        for a, lap_a in stops:
            for b, lap_b in stops:
                if a == b or not lap_a < lap_b <= lap_a + 5:
                    continue
                if any(k["de"] <= lap_b + 1 and k["ate"] >= lap_a for k in self.track):
                    continue
                keys = [(a, lap_a - 1), (b, lap_a - 1), (a, lap_b + 1), (b, lap_b + 1)]
                if not all(k in ends for k in keys):
                    continue
                before = ends[keys[0]] - ends[keys[1]]
                after = ends[keys[2]] - ends[keys[3]]
                if abs(before) > 3.5 or before == 0:
                    continue
                early = before > 0  # the car behind stopped first
                out.append({
                    "tipo": "undercut" if early else "overcut",
                    "cod": a if early else b,
                    "rival": b if early else a,
                    "volta": lap_a if early else lap_b,
                    "ganhou": after < 0 if early else after > 0,
                })
        return sorted(out, key=lambda u: (u["volta"], u["cod"]))

    # -- moments

    def moments(self, leaders: list[dict], limit: int = 12) -> list[dict]:
        found: list[tuple[int, dict]] = []

        def add(weight: int, lap: int, kind: str, cods: list[str], text: str) -> None:
            cods = list(dict.fromkeys(cods))
            found.append((weight, {"volta": lap, "tipo": kind, "cods": cods, "texto": text}))

        self._start_moment(add, leaders)
        self._leader_moments(add, leaders)
        self._track_moments(add)
        self._retirement_moments(add)
        self._penalty_moments(add)
        best = sorted(found, key=lambda f: -f[0])[:limit]
        if len(best) < 6:
            self._collision_moments(add)
            best = sorted(found, key=lambda f: -f[0])[:6]
        return [m for _, m in sorted(best, key=lambda f: (f[1]["volta"], -f[0]))]

    def _start_moment(self, add, leaders: list[dict]) -> None:
        if not leaders or leaders[0]["de"] != 1:
            return
        cod = leaders[0]["cod"]
        grid = self.by_cod[cod]["grid_position"]
        name = self.names[cod]
        if grid == 1:
            add(55, 1, "largada", [cod], f"{name} larga em 1º e mantém a ponta.")
        elif grid:
            add(85, 1, "largada", [cod], f"{name} larga em {grid}º e assume a ponta na 1ª volta.")

    def _leader_moments(self, add, leaders: list[dict]) -> None:
        passes = {(c["volta"], c["de"], c["para"]) for c in self.changes if c["pos"] == 1}
        led: set[str] = set()
        for before, now in zip(leaders, leaders[1:], strict=False):
            old, new, lap = before["cod"], now["cod"], now["de"]
            a, b = self.names[new], self.names[old]
            led.add(old)
            takes = "retoma" if new in led else "assume"
            length = now["ate"] - now["de"] + 1
            pits = {
                v["lap_number"] for v in self.visits.get(old, [])
                if v["kind"] in ("parada", "penalidade", "garagem", "vermelha")
            }
            gone = self.by_cod[old]["estado"] == "abandonou" and len(self.laps[old]) < lap
            if (lap, new, old) in passes:
                add(80, lap, "lider", [new, old], f"{a} passa {b} na pista e {takes} a ponta.")
            elif gone:
                add(70, lap, "lider", [new, old], f"{a} herda a ponta com o abandono de {b}.")
            elif pits & {lap, lap - 1}:
                add(62 if length > 5 else 25, lap, "lider", [new, old],
                    f"{b} para nos boxes e {a} {takes} a ponta.")
            else:
                add(60 if length > 5 else 25, lap, "lider", [new, old],
                    f"{a} {takes} a ponta, que era de {b}.")

    def _track_moments(self, add) -> None:
        for spell in self.track:
            kind, a, b = spell["estado"], spell["de"], spell["ate"]
            if kind == "vermelha":
                cut = next((c for c in self.cuts if c["de"] > spell["t_de"]), None)
                pause = f" e fica parada por {cut['min']} min" if cut else ""
                add(100, a, kind, [], f"Bandeira vermelha: a corrida é interrompida{pause}.")
            elif kind == "chuva":
                if a == 1 and b >= self.event["last_data_lap"]:
                    add(90, 1, kind, [], "Corrida inteira com pista molhada.")
                elif a <= 1:
                    add(90, 1, kind, [], f"Largada com pista molhada, que seca na volta {b + 1}.")
                elif b >= self.event["last_data_lap"]:
                    add(90, a, kind, [], "A chuva volta e a pista fica molhada até o fim.")
                else:
                    add(90, a, kind, [], f"Pista molhada até a volta {b}.")
            elif kind in ("sc", "vsc"):
                name = STATES[kind].capitalize()
                if b >= self.total:
                    text = f"{name} entra e fica até a bandeirada."
                elif a == b:
                    text = f"{name} por menos de uma volta."
                else:
                    text = f"{name} até a volta {b}."
                add(75 if kind == "sc" else 58, a, kind, [], text)

    def _retirement_moments(self, add) -> None:
        by_lap: dict[int, list[str]] = defaultdict(list)
        for cod, car in self.replay.items():
            if car["abandono"]:
                by_lap[car["abandono"]["volta"]].append(cod)
            elif self.by_cod[cod]["estado"] == "abandonou":
                by_lap[self.by_cod[cod]["laps_completed"] + 1].append(cod)
        for lap, cods in by_lap.items():
            places = {}
            for cod in cods:
                laps = [x for x in self.laps.get(cod, []) if x["lap_number"] < max(lap, 2)]
                places[cod] = laps[-1]["position"] if laps else None
            best = min((p for p in places.values() if p), default=99)
            weight = 88 if best <= 3 else 64 if best <= 10 or lap == 1 else 40
            if len(cods) == 1:
                cod, name = cods[0], self.names[cods[0]]
                place = places[cod]
                if lap == 1:
                    text = f"{name} abandona na 1ª volta."
                elif place == 1:
                    text = f"{name} abandona quando liderava."
                elif place:
                    text = f"{name} abandona quando era {place}º."
                else:
                    text = f"{name} abandona."
            else:
                text = f"{_join([self.names[c] for c in cods])} abandonam."
            add(weight, lap, "abandono", cods, text)

    def _penalty_moments(self, add) -> None:
        grouped: list[tuple[str, str, dict]] = []
        latest: dict[tuple[str, str], dict] = {}
        for m in self.messages:
            match = PENALTY.search(m["text"])
            if not match or "SERVED" in m["text"]:
                continue
            secs, through, _, code, why = match.groups()
            cod = code.lower()
            if cod not in self.by_cod:
                continue
            what = f"{secs} s de punição" if secs else (
                "um drive-through" if through else "um stop-and-go")
            key = (what, reason(why))
            # The same offence soon after is one story; much later it is another.
            if key in latest and m["leader_lap"] - latest[key]["laps"][-1] > 5:
                del latest[key]
            if key not in latest:
                latest[key] = {"laps": [], "cods": [], "drive": not secs}
                grouped.append((*key, latest[key]))
            entry = latest[key]
            entry["laps"].append(m["leader_lap"])
            entry["cods"].append(cod)
        for what, why, entry in grouped:
            cods = list(dict.fromkeys(entry["cods"]))
            times = len(entry["cods"])
            names = _join([self.names[c] for c in cods])
            top = min(self.by_cod[c]["finishing_order"] for c in cods)
            weight = 60 if entry["drive"] else 52 if top <= 10 else 35
            if len(cods) > 1:
                text = f"{names} recebem {what}{why}."
            elif times > 1:
                text = f"{names} recebe {times} vezes {what}{why}."
            else:
                text = f"{names} recebe {what}{why}."
            if entry["laps"][-1] != entry["laps"][0]:
                text = text[:-1] + f" (até a volta {entry['laps'][-1]})."
            add(weight, entry["laps"][0], "punicao", cods, text)
        for r in self.results:
            if r["estado"] == "desclassificado":
                add(70, self.total, "punicao", [r["cod"]],
                    f"{self.names[r['cod']]} é desclassificado.")
            line, final = r["line_position"], r["finishing_order"]
            if r["penalty_seconds"] and line and final > line:
                secs = _comma(round(r["penalty_seconds"]))
                add(92 if line <= 10 else 38, self.total, "punicao", [r["cod"]],
                    f"{self.names[r['cod']]} cruza a linha em {line}º e cai para {final}º "
                    f"com {secs} s de punição somados ao tempo.")

    def _collision_moments(self, add) -> None:
        seen = set()
        for m in self.messages:
            match = COLLISION.match(m["text"])
            if not match:
                continue
            cods = [c.lower() for c in re.findall(r"\((\w{3})\)", match[2])]
            cods = [c for c in cods if c in self.names]
            key = (m["leader_lap"], tuple(sorted(cods)))
            if len(cods) < 2 or key in seen:
                continue
            seen.add(key)
            add(20, m["leader_lap"], "incidente", cods,
                f"Toque entre {_join([self.names[c] for c in cods])} na curva {match[1]}.")

    # -- whole session

    def build(self) -> dict:
        leaders = self.leaders()
        fastest = self.fastest[0] if self.fastest else None
        partial = self.event["is_partial"]
        cars = {}
        for cod, car in self.replay.items():
            cars[cod] = {
                "fim": [_r(t) for t in car["fim"]],
                "s1": [_r(t) for t in car["s1"]],
                "s2": [_r(t) for t in car["s2"]],
                "ini": {str(n): _r(t) for n, t in car["ini"].items()},
                "box": [[_r(a), _r(b)] for a, b in car["box"]],
                "boxNaLargada": car["boxNaLargada"] is not None,
                "saidaDoBox": _r(car["boxNaLargada"]),
                "abandono": car["abandono"]
                and {"volta": car["abandono"]["volta"], "t": _r(car["abandono"]["t"])},
                "garagem": [[_r(a), _r(b)] for a, b in car["garagem"]],
            }
        finals = [t for car in cars.values() for t in car["fim"][-1:]]
        runner = self.results[1] if len(self.results) > 1 else {}
        swaps: Counter = Counter(c["volta"] for c in self.changes)
        laps_seen = self.event["last_data_lap"] or 0
        under_sc = any(
            k["estado"] in ("sc", "vsc") and k["ate"] >= self.total for k in self.track
        )
        return {
            "voltas": self.total,
            "ultimaVoltaDados": laps_seen,
            "parcial": partial,
            "resultado": self.result(),
            "pilotos": self.drivers(),
            "pista": [{"de": k["de"], "ate": k["ate"], "estado": k["estado"]} for k in self.track],
            "lideres": leaders,
            "voltaRapida": fastest and {
                "cod": fastest["driver_code"].lower(),
                "tempo": _r(fastest["lap_time_seconds"]),
                "volta": fastest["lap_number"],
                "pneu": fastest["compound"] if fastest["compound"] in clean.COMPOUNDS else None,
                "parcial": partial,
            },
            "margem": _r(runner.get("behind_seconds")),
            "margemSobSC": None if partial else under_sc,
            "trocas": {
                "total": len(self.changes),
                "porVolta": _r(len(self.changes) / laps_seen) if laps_seen else None,
                "serie": [swaps.get(n, 0) for n in range(1, laps_seen + 1)],
                "pares": self.changes,
            },
            "undercuts": self.undercuts(),
            "momentos": self.moments(leaders, 8 if self.is_sprint else 12),
            "replay": {
                "t0": _r(self.event["t0"]),
                "fim": max(finals, default=None),
                "f1": _r(self.f1, 4),
                "f2": _r(self.f2, 4),
                "cortes": [
                    {"de": _r(c["de"]), "ate": _r(c["ate"]), "min": c["min"]} for c in self.cuts
                ],
                "pilotos": cars,
            },
        }


# --- Qualifying -------------------------------------------------------------


def _quali(con: duckdb.DuckDBPyConnection, slug: str) -> dict | None:
    rows = _rows(
        con, "SELECT * FROM c_quali WHERE session_slug = ? ORDER BY qualifying_position", [slug]
    )
    if not rows:
        return None
    laps = _rows(
        con,
        "SELECT l.*, g.segment_number FROM c_laps l LEFT JOIN gold_qualifying_segments g"
        " USING (session_slug, driver_code, lap_number) WHERE l.session_slug = ?"
        " ORDER BY l.session_time_seconds",
        [slug],
    )
    names = {r["cod"]: clean.driver_name(r["driver_name"])[1] for r in rows}
    t0 = min((lap["lap_start_seconds"] for lap in laps), default=0)
    traps = sorted(lap["speed_trap_kph"] for lap in laps if lap["speed_trap_kph"])
    usual_trap = traps[len(traps) // 2] if traps else 0
    sectors = ("sector1_seconds", "sector2_seconds", "sector3_seconds")
    valid = [lap for lap in laps if not lap["is_deleted"] and lap["lap_time_seconds"]]
    result = []
    # Ten cars reach Q3 and the rest leave in two equal groups. Judged by place,
    # not by which times exist: a car can reach a segment and never set one.
    second = 10 + math.ceil((len(rows) - 10) / 2)
    for r in rows:
        place = r["qualifying_position"] or len(rows)
        mine = [lap for lap in valid if lap["cod"] == r["cod"]]
        last = r["reached_segment"]
        in_last = [lap for lap in mine if lap["segment_number"] == last] or mine
        best = min(in_last, key=lambda lap: lap["lap_time_seconds"], default=None)
        parts = [min((lap[s] for lap in in_last if lap[s]), default=None) for s in sectors]
        ideal = sum(parts) if all(parts) else None
        official = r["best_seconds"]
        if ideal and official:
            ideal = min(ideal, official)
        trap = best and best["speed_trap_kph"]
        result.append({
            "cod": r["cod"],
            "equipe": r["equipe"],
            "pos": r["qualifying_position"],
            "q1": _r(r["q1_seconds"]),
            "q2": _r(r["q2_seconds"]),
            "q3": _r(r["q3_seconds"]),
            "melhor": _r(official),
            "atras": _r(r["gap_to_pole_seconds"]),
            "caiuEm": None if place <= 10 else 2 if place <= second else 1,
            "gridReal": r["real_grid"],
            "pneu": best["compound"] if best else None,
            "setores": [_r(best[s]) for s in sectors] if best else [None] * 3,
            # A broken trap reading (cool-down speed) says nothing about the car.
            "vmax": trap if trap and trap > 0.85 * usual_trap else None,
            "ideal": _r(ideal),
        })
    best_sectors = []
    for s in sectors:
        lap = min((x for x in valid if x[s]), key=lambda x: x[s], default=None)
        best_sectors.append(lap and {"cod": lap["cod"], "tempo": _r(lap[s])})
    cut = {}
    for segment, key in ((1, "q1"), (2, "q2")):
        through = [
            r for r in result
            if r[key] and (r["caiuEm"] is None or r["caiuEm"] > segment)
        ]
        out = [r for r in result if r["caiuEm"] == segment and r[key]]
        if through and out:
            safe = max(through, key=lambda r: r[key])
            first_out = min(out, key=lambda r: r[key])
            cut[key] = {
                "cod": first_out["cod"],
                "margem": _r(first_out[key] - safe[key]),
                "salvo": safe["cod"],
            }
        else:
            cut[key] = None
    fastest = min((lap["lap_time_seconds"] for lap in valid), default=0)
    wet = rows[0]["is_wet_session"]
    evolution = [
        {
            "cod": lap["cod"],
            "t": _r(lap["session_time_seconds"] - t0, 1),
            "tempo": _r(lap["lap_time_seconds"]),
            "fase": lap["segment_number"],
            "valida": not lap["is_deleted"],
        }
        for lap in laps
        if lap["lap_time_seconds"] and lap["lap_time_seconds"] < fastest * (1.15 if wet else 1.07)
    ]
    return {
        "molhada": wet,
        "resultado": result,
        "melhoresSetores": best_sectors,
        "corte": cut,
        "evolucao": evolution,
        "nota": _quali_note(result, names, wet),
    }


def _quali_note(result: list[dict], names: dict[str, str], wet: bool) -> str | None:
    notes = []
    pole = result[0]
    if wet:
        notes.append("Classificação com pista molhada.")
    if pole["gridReal"] and pole["gridReal"] != 1:
        notes.append(
            f"{names[pole['cod']]} fez o melhor tempo, mas largou em {pole['gridReal']}º."
        )
    elif pole["gridReal"] is None:
        notes.append(f"{names[pole['cod']]} fez o melhor tempo.")
    finalists = [r for r in result if r["q3"] and r["ideal"]]
    if finalists:
        ideal = min(finalists, key=lambda r: r["ideal"])
        if ideal is not pole and ideal["ideal"] < (pole["ideal"] or 0):
            lost = _comma(ideal["melhor"] - ideal["ideal"], 3)
            notes.append(
                f"{names[ideal['cod']]} teria a pole se juntasse seus melhores setores: "
                f"deixou {lost} s na pista."
            )
    return " ".join(notes) or None


# --- The whole weekend ------------------------------------------------------


def _weather(con: duckdb.DuckDBPyConnection, session: Session) -> dict:
    ends = [car["fim"][-1] for car in session.replay.values() if car["fim"]]
    air, track = con.execute(
        "SELECT avg(air_temp_c), avg(track_temp_c) FILTER (NOT track_temp_sensor_failed)"
        " FROM silver_weather WHERE session_slug = ? AND session_time_seconds BETWEEN ? AND ?",
        [session.slug, session.event["t0"], max(ends, default=0)],
    ).fetchone()
    rain = [[k["de"], k["ate"]] for k in session.track if k["estado"] == "chuva"]
    parts = []
    if air is not None:
        parts.append(f"{_comma(air)} °C no ar")
    if track is not None:
        parts.append(f"{_comma(track)} °C no asfalto")
    text = " e ".join(parts)
    if rain:
        spells = [f"da volta {a} à {b}" if a != b else f"na volta {a}" for a, b in rain]
        text += f"{', ' if text else ''}pista molhada {_join(spells)}"
    elif text:
        text += ", pista seca"
    text = text[:1].upper() + text[1:]
    return {"ar": _r(air, 1), "pista": _r(track, 1), "chuva": rain, "frase": text + "."}


def build(con: duckdb.DuckDBPyConnection, gp: str) -> dict:
    """The ``gp-<gp>`` object. Sessions the database lacks come out as null."""
    events = {
        e["session_code"]: e for e in _rows(con, "SELECT * FROM c_events WHERE gp = ?", [gp])
    }
    if not events:
        raise KeyError(f"no session of {gp!r} in the database")
    sessions = {code: Session(con, events[code]) for code in ("R", "S") if code in events}
    race = sessions.get("R")
    event = events.get("R") or next(iter(events.values()))
    notices = list(NOTICES.get(gp, []))
    if event["is_partial"]:
        notices.append(
            f"A cronometragem só vai até a volta {event['last_data_lap']} de "
            f"{event['race_laps']}. O resultado final é o oficial."
        )
    text = _editorial().get(gp, {})
    rating = ratings(con).get(gp, {})
    circuit = circuits.build().get(gp, {})
    return {
        "gp": gp,
        "etapa": event["round_number"],
        "nome": event["nome"],
        "nomeCurto": event["nome_curto"],
        "oficial": event["oficial"],
        "data": event["data"].isoformat()[:10] if event["data"] else None,
        "cidade": event["cidade"],
        "pais": event["pais"],
        "circuito": circuit.get("nome"),
        "km": circuit.get("km"),
        "voltas": event["race_laps"],
        "ultimaVoltaDados": event["last_data_lap"],
        "avisos": notices,
        "manchete": text.get("manchete"),
        "momento": text.get("momento"),
        "voltaMomento": text.get("volta"),
        "nota": rating.get("nota"),
        "componentes": rating.get("componentes"),
        "clima": _weather(con, race) if race else None,
        "corrida": race.build() if race else None,
        "sprint": sessions["S"].build() if "S" in sessions else None,
        "quali": _quali(con, events["Q"]["session_slug"]) if "Q" in events else None,
    }


# --- Checks -----------------------------------------------------------------


def _nan_paths(value, path: str = "") -> list[str]:
    if isinstance(value, float) and not math.isfinite(value):
        return [path]
    if isinstance(value, dict):
        return [p for k, v in value.items() for p in _nan_paths(v, f"{path}.{k}")]
    if isinstance(value, (list, tuple)):
        return [p for i, v in enumerate(value) for p in _nan_paths(v, f"{path}[{i}]")]
    return []


def problems(gp: dict) -> list[str]:
    """What is wrong with one built GP. Empty when every invariant holds."""
    found = [f"NaN at {p}" for p in _nan_paths(gp)]
    for kind in ("corrida", "sprint"):
        session = gp[kind]
        if not session:
            continue
        where = f"{gp['gp']}/{kind}"
        cars, replay = session["pilotos"], session["replay"]["pilotos"]
        t0 = session["replay"]["t0"]
        per_lap: dict[int, list] = defaultdict(list)
        for cod, car in replay.items():
            clock = t0
            for i, end in enumerate(car["fim"]):
                start = car["ini"].get(str(i + 1), clock)
                if not clock - 0.001 <= start < car["s1"][i] < car["s2"][i] < end:
                    found.append(f"{where}: {cod} clock goes back on lap {i + 1}")
                clock = end
                position = cars[cod]["pos"][i]
                if position:
                    per_lap[i + 1].append((end, position, cod))
            out = car["abandono"]
            if out and out["t"] < (car["fim"][-2] if len(car["fim"]) > 1 else t0):
                found.append(f"{where}: {cod} retires before the last lap completed")
            for a, b in car["box"]:
                if b is not None and b <= a:
                    found.append(f"{where}: {cod} leaves the pits before entering")
            lengths = {len(cars[cod][k]) for k in ("tempo", "pos", "gap", "limpa")}
            lengths |= {len(car[k]) for k in ("fim", "s1", "s2")}
            if len(lengths) != 1:
                found.append(f"{where}: {cod} has arrays of different lengths")
            laps = [
                n for s in cars[cod]["stints"] for n in range(s["de"], s["ate"] + 1)
            ]
            if laps != list(range(1, len(car["fim"]) + 1)):
                found.append(f"{where}: {cod} stints do not cover its laps")
        cut_laps = {k["de"] + d for k in session["pista"] if k["estado"] == "vermelha"
                    for d in (-1, 0, 1)}
        for lap, order in per_lap.items():
            positions = [p for _, p, _ in sorted(order)]
            if lap not in cut_laps and positions != sorted(positions):
                found.append(f"{where}: replay order differs from the positions on lap {lap}")
        crossed = [r for r in session["resultado"] if r["naLinha"]]
        crossed.sort(key=lambda r: r["naLinha"])
        key = {c: (-len(car["fim"]), car["fim"][-1]) for c, car in replay.items() if car["fim"]}
        if [r["cod"] for r in crossed] != sorted((r["cod"] for r in crossed), key=key.get):
            found.append(f"{where}: finish order on the road does not match the replay")
        led = [n for s in session["lideres"] for n in range(s["de"], s["ate"] + 1)]
        if led != list(range(1, session["ultimaVoltaDados"] + 1)):
            found.append(f"{where}: some lap has no leader")
        for m in session["momentos"]:
            if re.search(r"\b(PENALTY|THE|INFRINGEMENT|CAR \d)\b", m["texto"].upper()):
                found.append(f"{where}: English in a moment: {m['texto']}")
    return found


def main(argv: list[str]) -> int:
    con = clean.open_clean(argv[0])
    folder = Path(argv[1])
    gps = [r[0] for r in con.execute(
        "SELECT gp FROM c_events GROUP BY gp ORDER BY min(round_number)").fetchall()]
    wrong = []
    for gp in gps:
        data = build(con, gp)
        size = clean.write_js(folder / f"gp-{gp}.js", f"gp-{gp}", data)
        wrong += problems(data)
        if size > MAX_GP_BYTES:
            wrong.append(f"{gp}: {size} bytes")
        print(f"{gp}: {size / 1000:.0f} KB")
    print(f"circuitos: {clean.write_js(folder / 'circuitos.js', 'circuitos', circuits.build())}")
    # Races plus sprints must add up to the championship table.
    wrong += [
        f"{cod}: {ours} points here, {table} in the standings"
        for cod, ours, table in con.execute(
            "SELECT driver_code, sum(points), any_value(total_points) FROM c_results"
            " JOIN (SELECT driver_code, total_points FROM gold_season_driver_standings"
            "       QUALIFY row_number() OVER (PARTITION BY driver_code"
            "                                  ORDER BY round_number DESC) = 1)"
            " USING (driver_code) GROUP BY 1 HAVING sum(points) <> any_value(total_points)"
        ).fetchall()
    ]
    print("\n".join(wrong) or "all checks passed")
    return int(bool(wrong))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

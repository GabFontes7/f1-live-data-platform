"""Season-level pages of the static site: ``base``, ``temporada`` and ``corridas``.

``Season`` reads the corrected tables of ``clean.open_clean`` once and keeps
what every exporter needs (results by driver and round, standings with the
countback rule, laps led, points lost). ``export_drivers`` and ``export_teams``
build on the same object, so one number never has two definitions.

Every per-round list has one item per round held, in calendar order. Sentences
are assembled from the numbers by plain rules: a claim is only written when the
data in hand supports it.
"""

from __future__ import annotations

import json
import statistics
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from datetime import date
from functools import cached_property
from pathlib import Path

import duckdb

from f1platform.site import export_gp
from f1platform.site.clean import gp_name, team_slug

EDITORIAL_PATH = Path(__file__).with_name("editorial.json")

RACE_POINTS = (25, 18, 15, 12, 10, 8, 6, 4, 2, 1)
# Most a driver, or a team, can still take from one race and from one sprint.
MAX_DRIVER, MAX_DRIVER_SPRINT = 25, 8
MAX_TEAM, MAX_TEAM_SPRINT = 25 + 18, 8 + 7

# A race with more of its laps than this on wet tyres stays out of pace averages.
WET_RACE_SHARE = 0.25
RESTART_WINDOW = 4  # laps after a safety car or red flag that count as "restart"
STOP_BEFORE, STOP_AFTER = 1, 3  # laps around a stop, to price it in positions

# Names as printed on screen; the timing feed drops accents.
SURNAMES = {"HUL": "Hülkenberg", "PER": "Pérez", "CAM": "Câmara"}
TEAM_NAMES = {"redbullracing": "Red Bull", "haasf1team": "Haas"}

# The source leaves country_code empty for every driver of 2026.
COUNTRY_OF = {
    "ALB": "Tailândia", "ALO": "Espanha", "ANT": "Itália", "BEA": "Reino Unido",
    "BOR": "Brasil", "BOT": "Finlândia", "CAM": "Brasil", "COL": "Argentina",
    "GAS": "França", "HAD": "França", "HAM": "Reino Unido", "HIR": "Japão",
    "HUL": "Alemanha", "LAW": "Nova Zelândia", "LEC": "Mônaco", "LIN": "Reino Unido",
    "NOR": "Reino Unido", "OCO": "França", "PER": "México", "PIA": "Austrália",
    "RUS": "Reino Unido", "SAI": "Espanha", "STR": "Canadá", "TSU": "Japão",
    "VER": "Holanda",
}  # fmt: skip

# The four parts of 2026 (METRICAS.md, season page). An editorial cut, not a computed one.
PHASES = (
    ("Só dá Mercedes", 1, 6),
    ("Cinco etapas, cinco vencedores", 7, 11),
    ("A folga aumenta", 12, 15),
    ("A reação de Verstappen", 16, 23),
)


# ---------------------------------------------------------------- language


def num(value: float, places: int = 0) -> str:
    """1234.5 -> '1.234,5'."""
    text = f"{value:,.{places}f}"
    return text.replace(",", "_").replace(".", ",").replace("_", ".")


def points(value: float) -> str:
    whole = float(value).is_integer()
    return f"{num(value, 0 if whole else 1)} {'ponto' if value == 1 else 'pontos'}"


def count(n: int, one: str, many: str) -> str:
    return f"{num(n)} {one if n == 1 else many}"


def place(n: int) -> str:
    return f"{n}º"


def words(n: int) -> str:
    """Small counts written out, to open a sentence (masculine)."""
    return dict(enumerate(("Um", "Dois", "Três", "Quatro", "Cinco", "Seis"), 1)).get(n, num(n))


def join(items: Iterable[str]) -> str:
    items = list(items)
    return " e ".join(items) if len(items) < 3 else ", ".join(items[:-1]) + " e " + items[-1]


def at_gp(gp: str) -> str:
    """'no Japão', 'em Miami', 'na Bélgica', from the article in the event name."""
    article, _, rest = gp_name(gp).removeprefix("GP ").partition(" ")
    return f"{ {'da': 'na', 'do': 'no', 'dos': 'nos', 'das': 'nas'}.get(article, 'em')} {rest}"


# ---------------------------------------------------------------- helpers


def rows(con: duckdb.DuckDBPyConnection, sql: str, args: list | None = None) -> list[dict]:
    cursor = con.execute(sql, args or [])
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row, strict=True)) for row in cursor.fetchall()]


def r3(value: float | None) -> float | None:
    return None if value is None else round(value, 3)


def r5(value: float | None) -> float | None:
    return None if value is None else round(value, 5)


def mean(values: Iterable[float | None]) -> float | None:
    kept = [v for v in values if v is not None]
    return statistics.fmean(kept) if kept else None


def median(values: Iterable[float | None]) -> float | None:
    kept = [v for v in values if v is not None]
    return statistics.median(kept) if kept else None


def running(values: Iterable[float]) -> list[float]:
    total, out = 0.0, []
    for value in values:
        total += value
        out.append(total)
    return out


def spearman(pairs: list[tuple[float, float]]) -> float | None:
    """Rank correlation; positions inside one race never tie."""
    if len(pairs) < 5:
        return None

    def ranks(values: list[float]) -> list[float]:
        ordered = sorted(values)
        return [ordered.index(v) + (ordered.count(v) - 1) / 2 for v in values]

    a, b = (ranks([p[k] for p in pairs]) for k in (0, 1))
    return statistics.correlation(a, b) if len(set(a)) > 1 and len(set(b)) > 1 else None


class Season:
    """Everything the season, driver and team pages share."""

    def __init__(self, con: duckdb.DuckDBPyConnection, lengths: dict[str, float] | None = None):
        self.con = con
        self.lengths = lengths or {}  # gp -> km
        self.events = rows(
            con,
            "SELECT * FROM c_events WHERE session_code = 'R' ORDER BY round_number, data",
        )
        self.n = len(self.events)
        self.index = {e["gp"]: i for i, e in enumerate(self.events)}
        self.rounds = [e["round_number"] for e in self.events]
        self.race = self._by_round("SELECT * FROM c_results WHERE session_code = 'R'")
        self.sprint = self._by_round("SELECT * FROM c_results WHERE session_code = 'S'")
        self.quali = self._by_round("SELECT * FROM c_quali")
        self.pace = self._by_round("SELECT * FROM c_pace WHERE session_code = 'R'")
        editorial = json.loads(EDITORIAL_PATH.read_text(encoding="utf-8"))
        # The texts are about 2026: they must not leak into another season.
        year = self.events[0]["data"].year if self.events else None
        self.year = year
        self.editorial = editorial if year == 2026 else {"capitulos": [], "gps": {}}

    def _by_round(self, sql: str) -> dict[tuple[str, int], dict]:
        """Rows by (driver, round), always in calendar order: tables have no order."""
        found = {
            (row["cod"], self.index[row["gp"]]): row
            for row in rows(self.con, sql)
            if row["gp"] in self.index
        }
        return dict(sorted(found.items(), key=lambda item: (item[0][1], item[0][0])))

    # ------------------------------------------------ who drove where

    @cached_property
    def codes(self) -> list[str]:
        """Every driver with a race or sprint entry."""
        return sorted({cod for cod, _ in [*self.race, *self.sprint]})

    @cached_property
    def teams(self) -> list[str]:
        return sorted({row["equipe"] for row in [*self.race.values(), *self.sprint.values()]})

    @cached_property
    def team_names(self) -> dict[str, str]:
        names = {team_slug(r["team_name"]): r["team_name"] for r in self.race.values()}
        return {slug: TEAM_NAMES.get(slug, name) for slug, name in names.items()}

    def entry(self, cod: str, i: int) -> dict | None:
        """Race entry, or the sprint one when the car never reached the race."""
        return self.race.get((cod, i)) or self.sprint.get((cod, i))

    def team_of(self, cod: str, i: int) -> str | None:
        row = self.entry(cod, i)
        return row["equipe"] if row else None

    @cached_property
    def driver_teams(self) -> dict[str, list[str]]:
        """Teams in order of appearance."""
        return {
            cod: list(dict.fromkeys(t for i in range(self.n) if (t := self.team_of(cod, i))))
            for cod in self.codes
        }

    @cached_property
    def last_team(self) -> dict[str, str]:
        return {
            cod: next(t for i in reversed(range(self.n)) if (t := self.team_of(cod, i)))
            for cod in self.codes
        }

    @cached_property
    def names(self) -> dict[str, tuple[str, str]]:
        found = {}
        for (cod, _), row in [*self.race.items(), *self.sprint.items()]:
            first, _, last = row["driver_name"].partition(" ")
            found.setdefault(cod, (first, SURNAMES.get(cod.upper(), last or first)))
        return found

    def surname(self, cod: str) -> str:
        return self.names[cod][1]

    def team_name(self, slug: str) -> str:
        return self.team_names.get(slug, slug)

    def mates(self, cod: str, i: int) -> list[str]:
        """Drivers entered in the same team's other car in the race of round ``i``."""
        row = self.race.get((cod, i))
        if not row:
            return []
        return [
            other for (other, k), o in self.race.items()
            if k == i and other != cod and o["equipe"] == row["equipe"]
        ]

    # ------------------------------------------------ points

    def gp_points(self, cod: str, i: int) -> float:
        return (self.race.get((cod, i)) or {}).get("points") or 0

    def sprint_points(self, cod: str, i: int) -> float:
        return (self.sprint.get((cod, i)) or {}).get("points") or 0

    @cached_property
    def round_points(self) -> dict[str, list[float]]:
        return {
            cod: [self.gp_points(cod, i) + self.sprint_points(cod, i) for i in range(self.n)]
            for cod in self.codes
        }

    @cached_property
    def team_driver_points(self) -> dict[tuple[str, str], list[float]]:
        """(team, driver) -> points per round scored in that team's car."""
        out: dict[tuple[str, str], list[float]] = {}
        for source in (self.race, self.sprint):
            for (cod, i), row in source.items():
                out.setdefault((row["equipe"], cod), [0] * self.n)[i] += row["points"] or 0
        return out

    @cached_property
    def team_points(self) -> dict[str, list[float]]:
        return {
            team: [
                sum(v[i] for (t, _), v in self.team_driver_points.items() if t == team)
                for i in range(self.n)
            ]
            for team in self.teams
        }

    def _standings(self, scores: dict[str, list[float]], owner: Callable) -> dict[str, list]:
        """Position after each round; ties go to the countback of race results.

        Sprints give points but do not count in the countback. ``None`` before a
        first entry. Equal on everything means the same position.
        """
        totals = {who: running(values) for who, values in scores.items()}
        best: dict[str, Counter] = defaultdict(Counter)
        seen: set[str] = set()
        table: dict[str, list] = {who: [] for who in scores}
        for i in range(self.n):
            for source in (self.race, self.sprint):
                for (cod, k), row in source.items():
                    if k == i:
                        seen.add(owner(cod, row))
            for (cod, k), row in self.race.items():
                if k == i and row["finishing_position"]:
                    best[owner(cod, row)][row["finishing_position"]] += 1
            keys = {
                who: (-totals[who][i], *(-best[who][p] for p in range(1, 31))) for who in seen
            }
            for who in scores:
                rank = 1 + sum(o < keys[who] for o in keys.values()) if who in seen else None
                table[who].append(rank)
        return table

    @cached_property
    def positions(self) -> dict[str, list[int | None]]:
        return self._standings(self.round_points, lambda cod, row: cod)

    @cached_property
    def team_positions(self) -> dict[str, list[int | None]]:
        return self._standings(self.team_points, lambda cod, row: row["equipe"])

    @cached_property
    def ranking(self) -> list[str]:
        return sorted(self.codes, key=lambda c: (self.positions[c][-1], c))

    @cached_property
    def team_ranking(self) -> list[str]:
        return sorted(self.teams, key=lambda t: (self.team_positions[t][-1], t))

    def clinch(self, totals: dict[str, list[float]], per_race: int, per_sprint: int) -> dict | None:
        """First round after which nobody could reach the leader any more."""
        if len(totals) < 2:
            return None
        sums = {who: running(values) for who, values in totals.items()}
        for i in range(self.n):
            ordered = sorted(sums, key=lambda w: -sums[w][i])
            lead = sums[ordered[0]][i] - sums[ordered[1]][i]
            left = self.n - 1 - i
            to_play = per_race * left + per_sprint * sum(
                bool(e["has_sprint"]) for e in self.events[i + 1 :]
            )
            if lead > to_play:
                return {
                    "i": i, "quem": ordered[0], "vice": ordered[1], "vantagem": lead,
                    "emJogo": to_play, "restantes": left,
                }  # fmt: skip
        return None

    @cached_property
    def driver_clinch(self) -> dict | None:
        return self.clinch(self.round_points, MAX_DRIVER, MAX_DRIVER_SPRINT)

    @cached_property
    def team_clinch(self) -> dict | None:
        return self.clinch(self.team_points, MAX_TEAM, MAX_TEAM_SPRINT)

    # ------------------------------------------------ results

    def tally(self, keep: Callable[[str, dict], bool]) -> dict:
        """Wins, podiums, poles and so on over the entries ``keep`` accepts."""
        race = [(cod, i, r) for (cod, i), r in self.race.items() if keep(cod, r)]
        return {
            "vitorias": sum(r["finishing_order"] == 1 for _, _, r in race),
            "podios": sum(r["finishing_order"] <= 3 for _, _, r in race),
            "poles": sum(self.pole.get(i) == cod for cod, i, _ in race),
            "voltasRapidas": sum(
                (self.fastest.get(i) or {}).get("cod") == cod for cod, i, _ in race
            ),
            "voltasLideradas": sum(self.led.get((cod, i), 0) for cod, i, _ in race),
            "corridas": sum(r["estado"] != "nao_largou" for _, _, r in race),
            "abandonos": sum(r["estado"] == "abandonou" for _, _, r in race),
            "naoLargou": sum(r["estado"] == "nao_largou" for _, _, r in race),
        }

    @cached_property
    def driver_tally(self) -> dict[str, dict]:
        return {c: self.tally(lambda cod, r, c=c: cod == c) for c in self.codes}

    @cached_property
    def team_tally(self) -> dict[str, dict]:
        return {t: self.tally(lambda cod, r, t=t: r["equipe"] == t) for t in self.teams}

    @cached_property
    def winner(self) -> dict[int, str]:
        return {i: cod for (cod, i), r in self.race.items() if r["finishing_order"] == 1}

    @cached_property
    def pole(self) -> dict[int, str]:
        """Fastest in qualifying, whatever the grid became after penalties."""
        return {i: cod for (cod, i), q in self.quali.items() if q["qualifying_position"] == 1}

    @cached_property
    def fastest(self) -> dict[int, dict]:
        found = rows(
            self.con,
            "SELECT e.gp, lower(f.driver_code) AS cod, f.lap_time_seconds AS tempo,"
            " f.lap_number AS volta FROM gold_fastest_lap f JOIN c_events e USING (session_slug)"
            " WHERE e.session_code = 'R'",
        )
        return {self.index[r["gp"]]: r for r in found if r["gp"] in self.index}

    # ------------------------------------------------ laps

    @cached_property
    def lap_positions(self) -> dict[tuple[str, int], dict[int, int]]:
        """(driver, round) -> {lap: position}, real laps only."""
        out: dict[tuple[str, int], dict[int, int]] = defaultdict(dict)
        for r in rows(
            self.con,
            "SELECT gp, cod, lap_number, position FROM c_laps WHERE session_code = 'R'"
            " AND position IS NOT NULL AND NOT is_reconstructed ORDER BY lap_number",
        ):
            if r["gp"] in self.index:
                out[r["cod"], self.index[r["gp"]]][r["lap_number"]] = r["position"]
        return dict(out)

    @cached_property
    def leaders(self) -> dict[int, list[tuple[int, str]]]:
        """Round -> [(lap, leader)]."""
        out: dict[int, list[tuple[int, str]]] = {i: [] for i in range(self.n)}
        for (cod, i), laps in self.lap_positions.items():
            out[i] += [(lap, cod) for lap, position in laps.items() if position == 1]
        return {i: sorted(v) for i, v in out.items()}

    @cached_property
    def led(self) -> dict[tuple[str, int], int]:
        return Counter((cod, i) for i, laps in self.leaders.items() for _, cod in laps)

    def lead_changes(self, i: int) -> int:
        order = [cod for _, cod in self.leaders[i]]
        return sum(a != b for a, b in zip(order, order[1:], strict=False))

    @cached_property
    def track(self) -> dict[int, list[dict]]:
        out: dict[int, list[dict]] = {i: [] for i in range(self.n)}
        for r in rows(
            self.con,
            "SELECT gp, estado, de, ate FROM c_track WHERE session_code = 'R' ORDER BY de",
        ):
            if r["gp"] in self.index:
                out[self.index[r["gp"]]].append(r)
        return out

    def spells(self, i: int, state: str) -> int:
        return sum(s["estado"] == state for s in self.track[i])

    def ended_neutralised(self, i: int) -> bool:
        """The winning margin was not raced for: the flag fell under SC or VSC."""
        event = self.events[i]
        return not event["is_partial"] and any(
            s["estado"] in ("sc", "vsc") and s["ate"] >= event["race_laps"] for s in self.track[i]
        )

    @cached_property
    def margin(self) -> dict[int, float | None]:
        out: dict[int, float | None] = dict.fromkeys(range(self.n))
        for (_, i), r in self.race.items():
            if r["finishing_order"] == 2:
                out[i] = r["behind_seconds"]
        return out

    @cached_property
    def losses(self) -> dict[tuple[str, int], dict]:
        """Points of the best position held in the last two laps before retiring.

        "What was in hand", not what would have happened. Retiring within two
        laps does not count: the position then is still the start's.
        """
        out = {}
        for (cod, i), r in self.race.items():
            if r["estado"] != "abandonou":
                continue
            laps = self.lap_positions.get((cod, i), {})
            done = sorted(lap for lap in laps if lap <= (r["laps_completed"] or 0))
            early = (r["laps_completed"] or 0) < 2 or not done
            position = None if early else min(laps[lap] for lap in done[-2:])
            worth = RACE_POINTS[position - 1] if position and position <= 10 else 0
            out[cod, i] = {
                "gp": self.events[i]["gp"], "etapa": self.rounds[i],
                "volta": (r["laps_completed"] or 0) + 1,
                "pos": position, "pontos": max(0, worth - (r["points"] or 0)),
                "primeirasVoltas": early, "cod": cod, "equipe": r["equipe"],
                # The last known position is older than the retirement (Mexico).
                "parcial": bool(done and done[-1] < (r["laps_completed"] or 0)),
            }  # fmt: skip
        return out

    # ------------------------------------------------ conditions and pace

    @cached_property
    def wet_rounds(self) -> set[int]:
        """Indexes kept out of pace averages: wet qualifying, or a mostly wet race."""
        wet = {i for (_, i), q in self.quali.items() if q["is_wet_session"]}
        for r in rows(
            self.con,
            "SELECT e.gp, avg(t.is_wet_track::INT) AS share FROM gold_track_state t"
            " JOIN c_events e USING (session_slug) WHERE e.session_code = 'R' GROUP BY 1",
        ):
            if r["gp"] in self.index and (r["share"] or 0) > WET_RACE_SHARE:
                wet.add(self.index[r["gp"]])
        return wet

    def rained(self, i: int) -> bool:
        """Any part of the race, or qualifying, ran on wet tyres."""
        return i in self.wet_rounds or self.spells(i, "chuva") > 0

    def dry(self, values: list[float | None]) -> list[float | None]:
        return [None if i in self.wet_rounds else v for i, v in enumerate(values)]

    @cached_property
    def team_pace(self) -> dict[str, dict[str, list[float | None]]]:
        """Gap to the best team per round, as a fraction, from gold_season_team_pace."""
        out = {t: {"quali": [None] * self.n, "corrida": [None] * self.n} for t in self.teams}
        for r in rows(self.con, "SELECT * FROM gold_season_team_pace"):
            slug, number = team_slug(r["team_name"]), r["round_number"]
            if slug in out and number in self.rounds:
                i = self.rounds.index(number)
                for key, column in (("quali", "quali_gap_pct"), ("corrida", "race_gap_pct")):
                    if r[column] is not None:
                        out[slug][key][i] = r5(r[column] / 100)
        return out

    @cached_property
    def speed_class(self) -> dict[int, str | None]:
        """Thirds of the calendar by average speed of the pole lap.

        A wet qualifying says nothing about the track, so it lands in the middle.
        """
        speed = {}
        for i, cod in self.pole.items():
            km, best = self.lengths.get(self.events[i]["gp"]), self.quali[cod, i]["best_seconds"]
            if km and best and i not in self.wet_rounds:
                speed[i] = km / best * 3600
        ordered = sorted(speed, key=speed.get)
        third = len(ordered) / 3
        out: dict[int, str | None] = {
            i: "media" if self.lengths.get(e["gp"]) else None for i, e in enumerate(self.events)
        }
        for rank, i in enumerate(ordered):
            if len(ordered) >= 3:
                out[i] = "lenta" if rank < third else "rapida" if rank >= 2 * third else "media"
        return out

    @cached_property
    def movement(self) -> dict[int, dict]:
        """Movement score and its parts, from the module that owns the rule."""
        found = export_gp.ratings(self.con)
        return {self.index[gp]: score for gp, score in found.items() if gp in self.index}

    def headline(self, i: int) -> str | None:
        return (self.editorial["gps"].get(self.events[i]["gp"]) or {}).get("manchete")

    @cached_property
    def phases(self) -> list[tuple[str, list[int]]]:
        """(name, indexes) of the parts of the season that already have a race."""
        parts = PHASES if self.year == 2026 else (("Temporada", 1, max(self.rounds, default=1)),)
        found = [
            (name, [i for i, r in enumerate(self.rounds) if a <= r <= b]) for name, a, b in parts
        ]
        return [(name, idx) for name, idx in found if idx]

    def by_phase(self, values: list[float]) -> list[float]:
        return [sum(values[i] for i in idx) for _, idx in self.phases]


# ---------------------------------------------------------------- base


def build_base(season: Season) -> dict:
    numbers = {
        r["cod"]: int(r["driver_number"])
        for r in rows(
            season.con,
            "SELECT lower(driver_code) AS cod, any_value(driver_number) AS driver_number"
            " FROM silver_results GROUP BY 1",
        )
        if (r["driver_number"] or "").isdigit()
    }
    return {
        "ano": season.year,
        "atualizado": max((e["data"] for e in season.events), default=None),
        "gerado": date.today(),
        "equipes": {
            t: {
                "nome": season.team_name(t),
                "pontos": sum(season.team_points[t]),
                "pos": season.team_positions[t][-1],
            }
            for t in season.team_ranking
        },
        "pilotos": {
            c: {
                "nome": season.names[c][0], "sobrenome": season.names[c][1],
                "numero": numbers.get(c), "equipe": season.last_team[c],
                "equipes": season.driver_teams[c], "pontos": sum(season.round_points[c]),
                "pos": season.positions[c][-1], "pais": COUNTRY_OF.get(c.upper()),
            }
            for c in season.ranking
        },
        "gps": [
            {
                "gp": e["gp"], "etapa": e["round_number"], "nome": e["nome"],
                "nomeCurto": e["nome_curto"], "pais": e["pais"], "cidade": e["cidade"],
                "data": e["data"], "sprint": bool(e["has_sprint"]),
                "vencedor": season.winner.get(i),
                "equipeVencedora": season.team_of(season.winner[i], i)
                if i in season.winner else None,
                "pole": season.pole.get(i), "molhada": season.rained(i),
            }
            for i, e in enumerate(season.events)
        ],
    }  # fmt: skip


# ---------------------------------------------------------------- temporada


def _champion(season: Season, clinch: dict | None, ranking: list[str], scores: dict) -> dict:
    first = ranking[0]
    total = sum(scores[first])
    second = sum(scores[ranking[1]]) if len(ranking) > 1 else 0
    done = clinch and clinch["quem"] == first
    i = clinch["i"] if done else None
    return {
        "pontos": total,
        "vantagem": total - second,
        "vice": ranking[1] if len(ranking) > 1 else None,
        "gpTitulo": season.events[i]["gp"] if done else None,
        "etapaTitulo": season.rounds[i] if done else None,
        "vantagemNoTitulo": clinch["vantagem"] if done else None,
        "emJogoNoTitulo": clinch["emJogo"] if done else None,
    }


def _records(season: Season) -> list[dict]:
    out: list[dict] = []

    def add(title: str, value: str, number: float, detail: str, cod=None, i=None, unit="") -> None:
        out.append({
            "titulo": title, "valor": value, "numero": r3(number), "unidade": unit,
            "cod": cod, "gp": None if i is None else season.events[i]["gp"], "detalhe": detail,
        })  # fmt: skip

    who, gp = season.surname, lambda i: at_gp(season.events[i]["gp"])

    streak = max(
        (
            (b - a + 1, a, b, season.winner[a])
            for a in season.winner
            for b in range(a, season.n)
            if all(season.winner.get(k) == season.winner[a] for k in range(a, b + 1))
        ),
        default=None,
    )
    if streak and streak[0] > 1:
        size, a, b, cod = streak
        add("Maior série de vitórias", num(size), size,
            f"{who(cod)} venceu todas da etapa {season.rounds[a]} "
            f"({season.events[a]['nome_curto']}) à {season.rounds[b]} "
            f"({season.events[b]['nome_curto']}).",
            cod, b, "vitórias")  # fmt: skip

    gains = [
        (r["grid_position"] - r["finishing_order"], -r["finishing_order"], cod, i)
        for (cod, i), r in season.race.items()
        if r["grid_position"] and r["estado"] == "terminou" and r["finishing_order"] <= 10
    ]
    if gains and max(gains)[0] > 0:
        gain, finish, cod, i = max(gains)
        add("Maior recuperação", f"+{gain}", gain,
            f"{who(cod)} largou em {place(gain - finish)} e chegou em {place(-finish)} {gp(i)}.",
            cod, i, "posições")  # fmt: skip

    deep = [
        (season.race[cod, i]["grid_position"], cod, i)
        for i, cod in season.winner.items() if season.race[cod, i]["grid_position"]
    ]  # fmt: skip
    if deep and max(deep)[0] > 3:
        grid, cod, i = max(deep)
        add("Vitória vinda de mais longe", place(grid), grid,
            f"{who(cod)} largou em {place(grid)} e venceu {gp(i)}.", cod, i, "no grid")

    raced = [
        (m, i) for i, m in season.margin.items()
        if m is not None and i in season.winner and not season.ended_neutralised(i)
    ]  # fmt: skip
    if raced:
        for title, (margin, i), places in (
            ("Menor margem de vitória", min(raced), 3), ("Maior margem de vitória", max(raced), 1),
        ):  # fmt: skip
            cod = season.winner[i]
            add(title, f"{num(margin, places)} s", margin, f"{who(cod)} venceu {gp(i)}.",
                cod, i, "s")

    led = Counter()
    for (cod, _), laps in season.led.items():
        led[cod] += laps
    if led:
        cod, laps = max(led.items(), key=lambda x: (x[1], x[0]))
        share = laps / sum(led.values())
        add("Mais voltas na liderança", num(laps), laps,
            f"{who(cod)} liderou {num(100 * share)}% das voltas com cronometragem no ano.",
            cod, None, "voltas")  # fmt: skip

    poles = Counter(season.pole.values())
    if poles:
        cod, n = max(poles.items(), key=lambda x: (x[1], x[0]))
        if sum(v == n for v in poles.values()) == 1:
            won = sum(season.winner.get(i) == c for i, c in season.pole.items() if c == cod)
            add("Mais poles", num(n), n,
                f"{who(cod)} foi à pole {n} vezes e venceu {won} dessas corridas.",
                cod, None, "poles")

    changes = {i: season.lead_changes(i) for i in range(season.n)}
    if changes and max(changes.values()) > 0:
        i = max(changes, key=changes.get)
        add("Mais trocas de líder", num(changes[i]), changes[i],
            f"A ponta mudou de mãos {changes[i]} vezes {gp(i)}.", None, i, "trocas")

    slams = [
        (i, cod) for i, cod in season.winner.items()
        if season.pole.get(i) == cod and (season.fastest.get(i) or {}).get("cod") == cod
        and not season.events[i]["is_partial"]
        and season.led.get((cod, i), 0) == season.events[i]["race_laps"]
    ]  # fmt: skip
    if slams:
        add("Domínio completo", num(len(slams)), len(slams),
            "Pole, vitória, volta mais rápida e todas as voltas na liderança: "
            + join(f"{who(cod)} {gp(i)}" for i, cod in slams) + ".",
            slams[0][1] if len(slams) == 1 else None, slams[0][0] if len(slams) == 1 else None,
            "vez" if len(slams) == 1 else "vezes")  # fmt: skip
    return out


# ------------------------------------------------ achados (ANALISE.md, part B, 1 to 8)
#
# Each function returns None when the season in hand does not support the claim.
# Nothing is typed in: numbers and names come from the same tables as the pages.


def _finding(title: str, text: str, value: float, unit: str, caveat: str, **extra) -> dict:
    return {"titulo": title, "texto": text, "valor": value, "unidade": unit,
            "ressalva": caveat, **extra}  # fmt: skip


def partial_events(s: Season) -> dict[str, int]:
    """Short name -> last lap held, for races whose timing data stops early."""
    return {e["nome_curto"]: e["last_data_lap"] for e in s.events if e["is_partial"]}


def _find_second_half(s: Season) -> dict | None:
    half = s.n // 2
    champion = s.ranking[0]
    late = {c: sum(v[half:]) for c, v in s.round_points.items()}
    best = max(late, key=late.get)
    if half < 3 or best == champion or late[best] <= late[champion]:
        return None
    before, was = sum(s.round_points[best][:half]), s.positions[best][half - 1]
    name, other = s.surname(best), s.surname(champion)
    return _finding(
        f"{name} somou mais que {other} na segunda metade",
        f"Da etapa {s.rounds[half]} em diante, {name} fez {points(late[best])} e {other}, "
        f"{num(late[champion])}. Até a etapa {s.rounds[half - 1]}, {name} tinha "
        f"{points(before)} e estava em {place(was)} no campeonato.",
        late[best], "pontos na segunda metade",
        "O corte é o meio do calendário. Com outro corte, a diferença muda.",
        cod=best,
    )  # fmt: skip


def _find_clinch(s: Season) -> dict | None:
    c = s.driver_clinch
    if not c or not c["restantes"] or c["i"] == 0:
        return None
    sums = {w: running(v)[c["i"] - 1] for w, v in s.round_points.items()}
    top = sorted(sums.values(), reverse=True)
    name = s.surname(c["quem"])
    return _finding(
        f"O título saiu com {count(c['restantes'], 'etapa', 'etapas')} de sobra",
        f"{name} chegou à etapa {s.rounds[c['i']]} com {points(top[0] - top[1])} de vantagem. "
        f"Saiu dela com {num(c['vantagem'])}, e só havia {num(c['emJogo'])} em jogo.",
        c["restantes"], "etapas de sobra",
        "Conta o máximo que ainda se podia somar em corridas e sprints.",
        cod=c["quem"], gp=s.events[c["i"]]["gp"],
    )  # fmt: skip


def _find_short_lead(s: Season) -> dict | None:
    wins = [
        (s.led.get((cod, i), 0), i, cod)
        for i, cod in s.winner.items() if not s.events[i]["is_partial"]
    ]  # fmt: skip
    if len(wins) < 3:
        return None
    laps, i, cod = min(wins)
    total = s.events[i]["race_laps"]
    if not laps or laps > total / 4:
        return None
    names = list(dict.fromkeys(c for _, c in s.leaders[i]))
    others = [s.surname(c) for c in names if c != cod]
    return _finding(
        f"{s.surname(cod)} venceu {at_gp(s.events[i]['gp'])} liderando só "
        + count(laps, "volta", "voltas"),
        f"Das {total} voltas, {s.surname(cod)} liderou {laps}. Nas outras, a ponta ficou com "
        f"{join(others)}.",
        laps, "volta na liderança" if laps == 1 else "voltas na liderança",
        "Liderança contada no fim de cada volta." + "".join(
            f" {gp} fica fora: faltam as voltas finais." for gp in partial_events(s)
        ),
        cod=cod, gp=s.events[i]["gp"],
    )  # fmt: skip


def _find_laps_per_win(s: Season) -> dict | None:
    table = [
        (t["voltasLideradas"] / t["vitorias"], cod, t)
        for cod, t in s.driver_tally.items() if t["vitorias"] >= 2
    ]  # fmt: skip
    if len(table) < 2:
        return None
    table.sort(reverse=True)
    (high, a, ta), (low, b, tb) = table[0], table[-1]
    return _finding(
        f"{s.surname(a)} liderou muito e venceu pouco",
        f"Foram {num(ta['voltasLideradas'])} voltas na ponta para {ta['vitorias']} vitórias, "
        f"{num(high)} por vitória. {s.surname(b)} precisou de {num(low)}: "
        f"{num(tb['voltasLideradas'])} voltas e {tb['vitorias']} vitórias.",
        round(high), "voltas lideradas por vitória",
        "Entre quem venceu ao menos duas vezes. "
        + " ".join(
            f"{gp}: só há voltas até a {lap}." for gp, lap in partial_events(s).items()
        ),
        cod=a, parcial=any(e["is_partial"] for e in s.events),
    )  # fmt: skip


def q3_step(s: Season) -> dict[str, list[float]]:
    """Team -> per entry, change from Q2 to Q3 against the session's typical one.

    Fractions; negative means the team found more than the others.
    """
    out: dict[str, list[float]] = defaultdict(list)
    for i in range(s.n):
        if i in s.wet_rounds:
            continue
        steps = [
            (q["equipe"], q["q3_seconds"] / q["q2_seconds"] - 1)
            for (_, k), q in s.quali.items() if k == i and q["q2_seconds"] and q["q3_seconds"]
        ]  # fmt: skip
        if steps:
            typical = statistics.median(v for _, v in steps)
            for team, value in steps:
                out[team].append(value - typical)
    return out


def _find_q3(s: Season) -> dict | None:
    steps = {t: v for t, v in q3_step(s).items() if len(v) >= 15}
    if len(steps) < 2:
        return None
    ordered = sorted(steps, key=lambda t: mean(steps[t]))
    team, second = ordered[:2]
    gain, better = -100 * mean(steps[team]), sum(v < 0 for v in steps[team])
    if gain < 0.1:
        return None
    return _finding(
        f"A {s.team_name(team)} guarda desempenho para o Q3",
        f"Do Q2 para o Q3, a {s.team_name(team)} melhora {num(gain, 2)} ponto percentual a mais "
        f"que o carro típico, em {better} de {len(steps[team])} tentativas. A segunda nessa "
        f"conta, a {s.team_name(second)}, melhora {num(-100 * mean(steps[second]), 2)}.",
        round(gain, 2), "ponto percentual",
        "Mostra o padrão, não a causa: pode ser motor, pneu ou combustível.", equipe=team,
    )  # fmt: skip


def _find_second_on_grid(s: Season) -> dict | None:
    change: dict[int, list[int]] = {2: [], 3: []}
    held = starts = 0
    for (cod, i), r in s.race.items():
        first = s.lap_positions.get((cod, i), {}).get(1)
        grid = r["grid_position"]
        if first is None or r["pit_lane_start"] or not grid:
            continue
        if grid in change:
            change[grid].append(grid - first)
        if grid == 1:
            starts += 1
            held += first == 1
    if min(len(v) for v in change.values()) < 10:
        return None
    second, third = mean(change[2]), mean(change[3])
    if second >= 0 or third <= second:
        return None
    verb = "ganha" if third > 0 else "perde"
    return _finding(
        "Na primeira volta, sair em 3º rende mais que sair em 2º",
        f"Na primeira volta, quem sai em 2º perde {num(-second, 1)} posição em média, e quem sai "
        f"em 3º {verb} {num(abs(third), 1)}. Quem larga em 1º fecha a volta na frente em {held} "
        f"de {starts} corridas.",
        round(second, 1), "posição na 1ª volta",
        f"São só {len(change[2])} largadas em 2º e {len(change[3])} em 3º: "
        "a margem de erro é grande.",
    )  # fmt: skip


def _find_stop_price(s: Season) -> dict | None:
    prices: dict[str, list[int]] = defaultdict(list)
    for r in rows(
        s.con, "SELECT gp, cod, lap_number, state FROM c_stops WHERE session_code = 'R'"
    ):
        laps = s.lap_positions.get((r["cod"], s.index[r["gp"]]), {})
        before, after = (
            laps.get(r["lap_number"] - STOP_BEFORE), laps.get(r["lap_number"] + STOP_AFTER)
        )  # fmt: skip
        if before and after:
            prices[r["state"]].append(after - before)
    if min(len(prices[k]) for k in ("verde", "sc", "vsc")) < 20:
        return None
    green, vsc, sc = (mean(prices[k]) for k in ("verde", "vsc", "sc"))
    if not green > vsc > sc:
        return None
    return _finding(
        "O safety car quase zera o preço da parada",
        f"Três voltas depois de parar, o carro está em média {num(green, 1)} posições atrás de "
        f"onde estava, com bandeira verde. Sob safety car virtual a perda cai para "
        f"{num(vsc, 1)}, e sob safety car para {num(sc, 1)}.",
        round(green, 1), "posições perdidas na parada em bandeira verde",
        f"São {len(prices['verde'])} paradas em bandeira verde, {len(prices['vsc'])} sob safety "
        f"car virtual e {len(prices['sc'])} sob safety car. Em bandeira verde, parte da perda "
        "volta quando os rivais param.",
        comparacao={"verde": round(green, 1), "vsc": round(vsc, 1), "sc": round(sc, 1)},
    )  # fmt: skip


def _find_restarts(s: Season) -> dict | None:
    swaps: Counter = Counter()
    for r in rows(
        s.con,
        "SELECT gp, lap_number, count(*) AS n FROM c_changes"
        " WHERE session_code = 'R' AND is_on_track GROUP BY ALL",
    ):
        swaps[s.index[r["gp"]], r["lap_number"]] = r["n"]
    after, normal, races = [], [], [0, 0]
    for i, event in enumerate(s.events):
        blocked, hot = set(), set()
        for spell in s.track[i]:
            if spell["estado"] == "chuva":
                continue
            blocked |= set(range(spell["de"], spell["ate"] + 1))
            if spell["estado"] in ("sc", "vermelha"):
                hot |= set(range(spell["ate"] + 1, spell["ate"] + 1 + RESTART_WINDOW))
        laps = [lap for lap in range(6, (event["last_data_lap"] or 0) + 1) if lap not in blocked]
        a = [swaps[i, lap] for lap in laps if lap in hot]
        b = [swaps[i, lap] for lap in laps if lap not in hot]
        after += a
        normal += b
        if a and b:
            races[1] += 1
            races[0] += mean(a) > mean(b)
    if len(after) < 12 or not mean(normal) or mean(after) < 2 * mean(normal):
        return None
    ratio = mean(after) / mean(normal)
    return _finding(
        "É na relargada que as posições mudam",
        f"Nas quatro voltas depois de um safety car ou de uma bandeira vermelha há "
        f"{num(mean(after), 1)} trocas de posição em pista por volta. No resto da corrida, "
        f"{num(mean(normal), 1)}. Isso se repetiu em {races[0]} de {races[1]} corridas.",
        round(ratio, 1), "vezes mais trocas em pista",
        f"São {len(after)} voltas de relargada, contadas a partir da 6ª volta. O tamanho do "
        "efeito varia muito de pista para pista.",
    )  # fmt: skip


FINDINGS = (
    _find_second_half, _find_clinch, _find_short_lead, _find_laps_per_win,
    _find_q3, _find_second_on_grid, _find_stop_price, _find_restarts,
)  # fmt: skip


def build_temporada(season: Season) -> dict:
    s = season
    pace = s.team_pace

    def line(who: str, scores: dict, positions: dict, tally: dict) -> dict:
        return {
            "pos": positions[who][-1], "pontos": sum(scores[who]), **tally[who],
            "fases": s.by_phase(scores[who]), "porEtapa": running(scores[who]),
            "pontosEtapa": scores[who], "posEtapa": positions[who],
        }  # fmt: skip

    drivers = [
        {
            "cod": c, "equipe": s.last_team[c],
            **line(c, s.round_points, s.positions, s.driver_tally),
            "statusEtapa": [
                s.race[c, i]["estado"] if (c, i) in s.race else "ausente" for i in range(s.n)
            ],
        }
        for c in s.ranking
    ]  # fmt: skip
    constructors = [
        {
            "equipe": t, **line(t, s.team_points, s.team_positions, s.team_tally),
            "porPiloto": sorted(
                ({"cod": c, "pontos": sum(v)}
                 for (team, c), v in s.team_driver_points.items() if team == t),
                key=lambda x: (-x["pontos"], x["cod"]),
            ),
        }
        for t in s.team_ranking
    ]  # fmt: skip
    lost: dict[str, dict] = {}
    for (cod, _), case in sorted(s.losses.items(), key=lambda x: x[0][1]):
        item = lost.setdefault(
            cod, {"cod": cod, "equipe": case["equipe"], "pontos": 0, "casos": []}
        )
        item["pontos"] += case["pontos"]
        item["casos"].append({k: v for k, v in case.items() if k != "cod"})
    champion, team = s.ranking[0], s.team_ranking[0]
    keys = ("vitorias", "podios", "poles", "voltasLideradas")
    return {
        "campeao": {
            "cod": champion, "equipe": s.last_team[champion],
            **{k: s.driver_tally[champion][k] for k in keys},
            **_champion(s, s.driver_clinch, s.ranking, s.round_points),
        },
        "campea": {
            "equipe": team, **{k: s.team_tally[team][k] for k in keys},
            **_champion(s, s.team_clinch, s.team_ranking, s.team_points),
        },
        "capitulos": s.editorial["capitulos"],
        "classificacao": drivers,
        "construtores": constructors,
        "fases": [
            {"nome": name, "etapas": [s.rounds[idx[0]], s.rounds[idx[-1]]]}
            for name, idx in s.phases
        ],
        "etapas": [
            {
                "gp": e["gp"], "etapa": e["round_number"], "vencedor": s.winner.get(i),
                "pole": s.pole.get(i), "voltaRapida": (s.fastest.get(i) or {}).get("cod"),
                "voltaRapidaTempo": r3((s.fastest.get(i) or {}).get("tempo")),
                "margem": r3(s.margin[i]),
                "margemSobSC": None if e["is_partial"] else s.ended_neutralised(i),
                **s.movement.get(i, {"nota": None, "componentes": None}),
                "sc": s.spells(i, "sc"), "vsc": s.spells(i, "vsc"),
                "vermelha": s.spells(i, "vermelha"), "molhada": s.rained(i),
                "manchete": s.headline(i), "parcial": bool(e["is_partial"]),
            }
            for i, e in enumerate(s.events)
        ],
        "ritmo": pace,
        "molhadas": [s.rounds[i] for i in sorted(s.wet_rounds)],
        "perdidos": sorted(lost.values(), key=lambda x: (-x["pontos"], x["cod"])),
        "lideranca": sorted(
            (
                {
                    "cod": c, "voltas": t["voltasLideradas"], "vitorias": t["vitorias"],
                    "porVitoria": round(t["voltasLideradas"] / t["vitorias"], 1)
                    if t["vitorias"] else None,
                }
                for c, t in s.driver_tally.items() if t["voltasLideradas"] or t["vitorias"]
            ),
            key=lambda x: (-x["voltas"], x["cod"]),
        ),
        "liderancaParcial": any(e["is_partial"] for e in s.events),
        "recordes": _records(s),
        "achados": [found for build in FINDINGS if (found := build(s))],
    }  # fmt: skip


# ---------------------------------------------------------------- corridas


def build_corridas(season: Season) -> list[dict]:
    s = season
    swaps = {
        s.index[r["gp"]]: r["n"]
        for r in rows(
            s.con,
            "SELECT gp, count(*) AS n FROM c_changes"
            " WHERE session_code = 'R' AND is_on_track GROUP BY 1",
        )
    }
    out = []
    for i, e in enumerate(s.events):
        race = {cod: r for (cod, k), r in s.race.items() if k == i}
        order = sorted(race, key=lambda c: race[c]["finishing_order"])
        climbs = [
            (r["grid_position"] - r["finishing_order"], -r["finishing_order"], cod)
            for cod, r in race.items()
            if r["grid_position"] and r["finishing_order"] <= 10 and r["estado"] == "terminou"
        ]
        best = max(climbs, default=(0, 0, None))
        out.append({
            "gp": e["gp"], "etapa": e["round_number"], "nome": e["nome"],
            "nomeCurto": e["nome_curto"], "pais": e["pais"], "cidade": e["cidade"],
            "data": e["data"], "vencedor": s.winner.get(i), "podio": order[:3],
            "pole": s.pole.get(i), "manchete": s.headline(i),
            "nota": s.movement.get(i, {}).get("nota"),
            "trocasPorVolta": r3(swaps.get(i, 0) / e["last_data_lap"])
            if e["last_data_lap"] else None,
            "trocasLider": s.lead_changes(i), "sc": s.spells(i, "sc"), "vsc": s.spells(i, "vsc"),
            "vermelha": s.spells(i, "vermelha"), "molhada": s.rained(i),
            "sprint": bool(e["has_sprint"]), "km": s.lengths.get(e["gp"]),
            "velocidade": s.speed_class[i], "margem": r3(s.margin[i]),
            "margemSobSC": None if e["is_partial"] else s.ended_neutralised(i),
            "correlGrid": r3(spearman([
                (r["grid_position"], r["finishing_order"]) for r in race.values()
                if r["grid_position"] and r["estado"] == "terminou"
            ])),
            "recuperacao": {
                "cod": best[2], "de": race[best[2]]["grid_position"],
                "para": race[best[2]]["finishing_order"],
            } if best[0] > 0 else None,
            "voltas": e["race_laps"], "ultimaVoltaDados": e["last_data_lap"],
            "parcial": bool(e["is_partial"]),
        })  # fmt: skip
    return out

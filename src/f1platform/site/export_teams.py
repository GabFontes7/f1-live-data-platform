"""Team pages of the static site: ``equipes`` and ``equipe-<slug>``."""

from __future__ import annotations

import statistics
from collections import defaultdict
from functools import cache

import numpy as np

from f1platform.site.export_season import (
    Season,
    at_gp,
    count,
    join,
    mean,
    num,
    place,
    points,
    q3_step,
    r3,
    r5,
    rows,
    running,
)

BOOTSTRAP = 2_000
MIN_STOPS = 5
MIN_Q3 = 5
# Points of a percent between qualifying and race pace below which a team is "even".
EVEN_PCT = 0.15


def _half_means(season: Season, values: list[float | None]) -> list[float | None]:
    half = season.n // 2
    return [r5(mean(values[:half])), r5(mean(values[half:]))]


@cache
def saturday_sunday(season: Season) -> dict[str, dict]:
    """Qualifying gap minus race gap, against the round's typical team.

    Fraction of a lap. Positive: the car is relatively better in the race.
    The interval resamples rounds with a fixed seed.
    """
    centred: dict[str, list[float]] = defaultdict(list)
    for i in range(season.n):
        if i in season.wet_rounds:
            continue
        gaps = {
            t: p["quali"][i] - p["corrida"][i]
            for t, p in season.team_pace.items()
            if p["quali"][i] is not None and p["corrida"][i] is not None
        }
        if gaps:
            typical = statistics.median(gaps.values())
            for team, value in gaps.items():
                centred[team].append(value - typical)
    out = {}
    rng = np.random.default_rng(2026)
    for team in season.teams:
        values = np.array(centred.get(team, []))
        interval = None
        if len(values) >= 5:
            draws = rng.choice(values, (BOOTSTRAP, len(values))).mean(axis=1)
            interval = [r5(float(v)) for v in np.quantile(draws, (0.025, 0.975))]
        out[team] = {
            "valor": r5(float(values.mean())) if len(values) else None,
            "intervalo": interval, "n": len(values),
        }  # fmt: skip
    return out


@cache
def top_speeds(season: Season) -> dict[str, dict]:
    """Speed trap on each driver's best qualifying lap: against the field, and raw."""
    found: dict[str, list[tuple[float, float]]] = defaultdict(list)
    for r in rows(
        season.con,
        """
        WITH best AS (
            SELECT gp, session_slug, equipe, speed_trap_kph AS v FROM c_laps
            WHERE session_code = 'Q' AND lap_time_seconds IS NOT NULL
              AND NOT coalesce(is_deleted, FALSE)
            QUALIFY row_number() OVER (PARTITION BY session_slug, driver_code
                                       ORDER BY lap_time_seconds, lap_number) = 1
        )
        SELECT gp, equipe, v, v - median(v) OVER (PARTITION BY session_slug) AS d
        FROM best WHERE v IS NOT NULL
        """,
    ):
        if r["gp"] in season.index and season.index[r["gp"]] not in season.wet_rounds:
            found[r["equipe"]].append((r["d"], r["v"]))
    return {
        team: {
            "relativa": r3(statistics.median(d for d, _ in v)),
            "mediana": r3(statistics.median(x for _, x in v)), "n": len(v),
        }
        for team, v in found.items()
    }  # fmt: skip


@cache
def pit_stops(season: Season) -> dict[str, dict]:
    """Time in the pit lane against the round's median, green-flag stops only.

    It measures the whole trip, not the mechanics' work on the wheels.
    """
    found: dict[str, list[float]] = defaultdict(list)
    for r in rows(
        season.con,
        "SELECT equipe, seconds - median(seconds) OVER (PARTITION BY session_slug) AS d"
        " FROM c_stops WHERE session_code = 'R' AND state = 'verde' AND NOT is_impossible",
    ):
        found[r["equipe"]].append(r["d"])
    out = {}
    for team in season.teams:
        values = found.get(team, [])
        enough = len(values) >= MIN_STOPS
        cuts = np.quantile(values, (0.25, 0.5, 0.75)).tolist() if enough else [None] * 3
        out[team] = {
            "mediana": r3(cuts[1]), "p25": r3(cuts[0]), "p75": r3(cuts[2]), "n": len(values),
        }  # fmt: skip
    return out


def _drivers(season: Season, team: str) -> list[dict]:
    found = [
        {
            "cod": cod, "pontos": sum(values),
            "etapas": [season.rounds[i] for i in range(season.n) if season.team_of(cod, i) == team],
        }
        for (t, cod), values in season.team_driver_points.items() if t == team
    ]  # fmt: skip
    return sorted(found, key=lambda x: (-x["pontos"], -len(x["etapas"]), x["cod"]))


def _lost(season: Season, team: str) -> float:
    return sum(c["pontos"] for c in season.losses.values() if c["equipe"] == team)


def _by_speed(season: Season, team: str) -> dict[str, dict | None]:
    """Mean pace gaps per third of the calendar, and how many rounds are behind each."""
    out = {}
    for kind in ("lenta", "media", "rapida"):
        idx = [i for i, c in season.speed_class.items() if c == kind and i not in season.wet_rounds]
        pace = season.team_pace[team]
        out[kind] = {
            "quali": r5(mean(pace["quali"][i] for i in idx)),
            "corrida": r5(mean(pace["corrida"][i] for i in idx)), "n": len(idx),
        } if idx else None  # fmt: skip
    return out


def _cars(season: Season, team: str, i: int) -> list[dict]:
    return sorted(
        (r for (_, k), r in season.race.items() if k == i and r["equipe"] == team),
        key=lambda r: r["finishing_order"],
    )


def _weekend(season: Season, team: str, i: int) -> dict:
    """One round in a sentence or two: where each car ended and what it was worth."""
    cars, total = _cars(season, team, i), season.team_points[team][i]
    done = [r for r in cars if r["estado"] == "terminou"]
    name = {r["cod"]: season.surname(r["cod"]) for r in cars}
    parts = [f"{name[r['cod']]} em {place(r['finishing_order'])}" for r in done]
    if [r["finishing_order"] for r in done] == [1, 2]:
        text = f"Dobradinha: {join(parts)}."
    elif parts:
        text = f"{join(parts)}."
    else:
        text = "Nenhum carro chegou ao fim."
    out = [name[r["cod"]] for r in cars if r["estado"] == "abandonou"]
    absent = [name[r["cod"]] for r in cars if r["estado"] == "nao_largou"]
    if out and done:
        text += f" {join(out)} {'abandonou' if len(out) == 1 else 'abandonaram'}."
    if absent:
        text += f" {join(absent)} não {'largou' if len(absent) == 1 else 'largaram'}."
    sprint = any(season.sprint_points(cod, i) for cod in name)
    text += (
        f" A etapa rendeu {points(total)}{', contando a sprint' if sprint else ''}."
        if total else " A etapa não rendeu pontos."
    )  # fmt: skip
    return {
        "gp": season.events[i]["gp"], "etapa": season.rounds[i], "pontos": total, "texto": text,
    }  # fmt: skip


def _best_and_worst(season: Season, team: str) -> tuple[dict | None, dict | None]:
    idx = [i for i in range(season.n) if _cars(season, team, i)]
    if not idx:
        return None, None

    def order(i: int) -> tuple:
        cars = _cars(season, team, i)
        finished = [r["finishing_order"] for r in cars if r["estado"] == "terminou"]
        # Missing cars weigh as last place, so two broken cars are the worst round.
        places = sorted([*finished, *[23] * (2 - len(finished))])
        return -sum(places), -places[0]

    def race_points(i: int) -> float:
        return sum(r["points"] or 0 for r in _cars(season, team, i))

    best = max(idx, key=lambda i: (season.team_points[team][i], order(i)))
    worst = min(idx, key=lambda i: (race_points(i), order(i)))
    return _weekend(season, team, best), (
        _weekend(season, team, worst) if worst != best else None
    )


def _phrase(season: Season, team: str) -> str:
    tally, total = season.team_tally[team], sum(season.team_points[team])
    spot = season.team_positions[team][-1]
    trophies = join(
        count(tally[key], one, many)
        for key, one, many in (
            ("vitorias", "vitória", "vitórias"), ("podios", "pódio", "pódios"),
            ("poles", "pole", "poles"),
        )
        if tally[key]
    )  # fmt: skip
    clinch = season.team_clinch
    if clinch and clinch["quem"] == team:
        i = clinch["i"]
        first = (
            f"Campeã na etapa {season.rounds[i]}, {at_gp(season.events[i]['gp'])}, com "
            f"{points(total)} no fim do ano" + (f": {trophies}." if trophies else ".")
        )
    elif trophies:
        first = f"{place(spot)} lugar entre as equipes, com {points(total)}: {trophies}."
    elif total:
        first = f"{place(spot)} lugar entre as equipes, com {points(total)} e nenhum pódio."
    else:
        first = f"{place(spot)} lugar entre as equipes, sem pontuar em {season.n} etapas."
    more: list[tuple[float, str]] = []
    early, late = _half_means(season, season.dry(season.team_pace[team]["corrida"]))
    if early is not None and late is not None and season.n >= 10:
        change = 100 * (early - late)
        if abs(change) >= 0.3:
            verb = "caiu" if change > 0 else "subiu"
            more.append((
                40 + 10 * abs(change),
                f"O atraso no ritmo de corrida {verb} de {num(100 * early, 1)}% para "
                f"{num(100 * late, 1)}% entre a primeira e a segunda metade do ano.",
            ))
    habit = saturday_sunday(season)[team]
    if habit["intervalo"] and abs(100 * habit["valor"]) >= EVEN_PCT and (
        habit["intervalo"][0] * habit["intervalo"][1] > 0
    ):
        better, worse = ("na corrida", "na classificação") if habit["valor"] > 0 else (
            "na classificação", "na corrida"
        )
        more.append((50, f"Em relação às rivais, o carro rendeu mais {better} do que {worse}."))
    lost = _lost(season, team)
    if lost >= 20:
        more.append((45 + lost / 10, f"Abandonos em posição de pontuar custaram {points(lost)}."))
    if tally["abandonos"] >= 10:
        more.append((60, f"Foram {tally['abandonos']} abandonos, somando os dois carros."))
    more.sort(key=lambda x: -x[0])
    return " ".join([first, *(text for _, text in more[:2])])


def build_equipes(season: Season) -> dict:
    s = season
    speeds, stops, habits = top_speeds(s), pit_stops(s), saturday_sunday(s)
    listing = []
    for t in s.team_ranking:
        pace, tally = s.team_pace[t], s.team_tally[t]
        listing.append({
            "equipe": t, "pos": s.team_positions[t][-1], "pontos": sum(s.team_points[t]),
            "vitorias": tally["vitorias"], "podios": tally["podios"], "poles": tally["poles"],
            "pilotos": [{k: d[k] for k in ("cod", "pontos")} for d in _drivers(s, t)],
            "qualiMedio": r5(mean(s.dry(pace["quali"]))),
            "corridaMedio": r5(mean(s.dry(pace["corrida"]))),
            "sabadoDomingo": habits[t]["valor"],
            "sabadoDomingoIntervalo": habits[t]["intervalo"],
            "vmax": (speeds.get(t) or {}).get("relativa"),
            "vmaxMediana": (speeds.get(t) or {}).get("mediana"),
            "abandonos": tally["abandonos"], "perdidos": _lost(s, t), "boxe": stops[t],
        })  # fmt: skip
    return {
        "lista": listing, "ritmo": s.team_pace,
        "molhadas": [s.rounds[i] for i in sorted(s.wet_rounds)],
    }  # fmt: skip


def build_equipe(season: Season, team: str) -> dict:
    s = season
    pace, tally = s.team_pace[team], s.team_tally[team]
    steps = q3_step(s).get(team, [])
    best, worst = _best_and_worst(s, team)
    half = s.n // 2
    return {
        "equipe": team, "nome": s.team_name(team), "frase": _phrase(s, team),
        "totais": {
            "pontos": sum(s.team_points[team]), "pos": s.team_positions[team][-1], **tally,
            "perdidos": _lost(s, team),
        },
        "pontosEtapa": s.team_points[team], "porEtapa": running(s.team_points[team]),
        "posEtapa": s.team_positions[team],
        "pilotos": _drivers(s, team),
        "ritmo": {
            **pace,
            "metades": {
                "quali": _half_means(s, s.dry(pace["quali"])),
                "corrida": _half_means(s, s.dry(pace["corrida"])),
                "etapas": [[s.rounds[0], s.rounds[half - 1]], [s.rounds[half], s.rounds[-1]]]
                if half else None,
            },
            "molhadas": [s.rounds[i] for i in sorted(s.wet_rounds)],
        },
        "porVelocidade": _by_speed(s, team),
        "sabadoDomingo": saturday_sunday(s)[team],
        "q3Extra": r5(mean(steps)) if len(steps) >= MIN_Q3 else None,
        "q3ExtraN": [sum(v < 0 for v in steps), len(steps)],
        "vmax": top_speeds(s).get(team),
        "abandonos": [
            {k: case[k] for k in
             ("gp", "etapa", "cod", "volta", "pos", "pontos", "primeirasVoltas", "parcial")}
            for (_, _), case in sorted(s.losses.items(), key=lambda x: (x[0][1], x[0][0]))
            if case["equipe"] == team
        ],
        "boxe": pit_stops(s)[team],
        "melhorFim": best, "piorFim": worst,
    }  # fmt: skip



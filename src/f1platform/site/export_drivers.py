"""Driver pages of the static site: ``pilotos``, ``piloto-<cod>`` and ``ano-<cod>``.

All sentences come from rules over the numbers of ``Season``. They never use a
gendered word for a driver, they alternate wording by round so a page of 23 of
them does not read like a form, and a claim is only made when it holds.
"""

from __future__ import annotations

import statistics
from collections.abc import Callable
from functools import cache

from f1platform.site.export_season import (
    Season,
    at_gp,
    count,
    join,
    mean,
    median,
    num,
    place,
    points,
    r3,
    r5,
    rows,
    running,
    words,
)

PROFILE_MIN_RACES = 10
BROKEN_LAP = 2.5  # seconds between team-mates: beyond it one lap was spoilt, not slow
RAN = ("terminou", "abandonou", "desclassificado")


# ---------------------------------------------------------------- comparisons


def quali_gap(season: Season, a: str, b: str, i: int) -> float | None:
    """a minus b, seconds, in the last part of qualifying where both set a time.

    Comparing best laps would pit a Q3 lap against a Q1 lap on a greener track.
    """
    qa, qb = season.quali.get((a, i)), season.quali.get((b, i))
    if qa and qb:
        for part in ("q3_seconds", "q2_seconds", "q1_seconds"):
            if qa[part] and qb[part]:
                return qa[part] - qb[part]
    return None


def quali_duel(season: Season, a: str, b: str, i: int) -> int:
    """1 when ``a`` qualified ahead, -1 behind, 0 when neither set a time.

    Setting a time beats not setting one (ANALISE.md, rule 21).
    """
    qa, qb = season.quali.get((a, i)), season.quali.get((b, i))
    if not qa or not qb:
        return 0
    timed = [bool(q["best_seconds"]) for q in (qa, qb)]
    if timed[0] != timed[1]:
        return 1 if timed[0] else -1
    pa, pb = qa["qualifying_position"], qb["qualifying_position"]
    if not timed[0] or not pa or not pb:
        return 0
    return 1 if pa < pb else -1


def race_duel(season: Season, a: str, b: str, i: int) -> int:
    """Only when both reached the flag: a broken car is not a lost duel."""
    ra, rb = season.race.get((a, i)), season.race.get((b, i))
    if not ra or not rb or ra["estado"] != "terminou" or rb["estado"] != "terminou":
        return 0
    return 1 if ra["finishing_order"] < rb["finishing_order"] else -1


def pace_gap(season: Season, a: str, b: str, i: int) -> float | None:
    pa, pb = season.pace.get((a, i)), season.pace.get((b, i))
    return pa["pace_seconds"] - pb["pace_seconds"] if pa and pb else None


def duels(season: Season, cod: str) -> list[dict]:
    """One entry per team-mate, in order of appearance."""
    shared: dict[tuple[str, str], list[int]] = {}
    for i in range(season.n):
        for mate in season.mates(cod, i):
            shared.setdefault((mate, season.team_of(cod, i)), []).append(i)
    out = []
    for (mate, team), idx in shared.items():
        quali = [quali_duel(season, cod, mate, i) for i in idx]
        race = [race_duel(season, cod, mate, i) for i in idx]
        dry = [i for i in idx if i not in season.wet_rounds]
        out.append({
            "rival": mate, "equipe": team,
            "etapas": [season.rounds[idx[0]], season.rounds[idx[-1]]],
            "rodadas": [season.rounds[i] for i in idx],
            "quali": [quali.count(1), quali.count(-1)],
            "corrida": [race.count(1), race.count(-1)],
            # Seconds per lap; negative means this driver was quicker.
            "ritmo": r3(median(pace_gap(season, cod, mate, i) for i in dry)),
            "ritmoN": sum(pace_gap(season, cod, mate, i) is not None for i in dry),
            "qualiDif": r3(median(quali_gap(season, cod, mate, i) for i in dry)),
            "pontos": [sum(season.round_points[c][i] for i in idx) for c in (cod, mate)],
        })  # fmt: skip
    return out


# ---------------------------------------------------------------- profile


def _dry_mean(season: Season, cod: str, value: Callable[[int], float | None]) -> tuple:
    found = [
        v for i in range(season.n) if i not in season.wet_rounds and (v := value(i)) is not None
    ]
    return (statistics.fmean(found) if found else None), len(found)


def pole_gap(season: Season, cod: str, i: int) -> float | None:
    """Fraction of a lap behind pole, best lap against best lap."""
    mine = (season.quali.get((cod, i)) or {}).get("best_seconds")
    pole = season.quali[season.pole[i], i]["best_seconds"] if i in season.pole else None
    return mine / pole - 1 if mine and pole else None


def _against_mate(season: Season, cod: str, i: int, key: str) -> float | None:
    for mate in season.mates(cod, i):
        if key == "corrida":
            gap, base = pace_gap(season, cod, mate, i), season.pace.get((mate, i))
            if gap is not None:
                return gap / base["pace_seconds"]
        else:
            gap, base = quali_gap(season, cod, mate, i), season.quali.get((mate, i))
            if gap is not None and base["best_seconds"]:
                return gap / base["best_seconds"]
    return None


# Only what repeats: rank correlation between the odd and the even rounds of 2026 is
# 0.96, 0.99, 0.97, 0.52 and 0.62. Consistency (0.16), starts (0.16), result against
# pace (0.13) and retirements (0.38) do not, so they are not a driver's trait.
PROFILE = (
    ("quali", "Ritmo na classificação", "Atraso médio para a pole", "fracao",
     lambda s, c, i: pole_gap(s, c, i)),
    ("corrida", "Ritmo na corrida", "Atraso médio para o ritmo mais forte da etapa", "fracao",
     lambda s, c, i: (s.pace.get((c, i)) or {}).get("behind_fraction")),
    ("chegada", "Resultado quando termina", "Posição média de chegada", "posicao",
     lambda s, c, i: s.race[c, i]["finishing_order"]
     if (c, i) in s.race and s.race[c, i]["estado"] == "terminou" else None),
    ("qualiCompanheiro", "Classificação contra o carro ao lado",
     "Diferença média para quem divide a equipe", "fracao",
     lambda s, c, i: _against_mate(s, c, i, "quali")),
    ("ritmoCompanheiro", "Corrida contra o carro ao lado",
     "Diferença média de ritmo para quem divide a equipe", "fracao",
     lambda s, c, i: _against_mate(s, c, i, "corrida")),
)  # fmt: skip


@cache
def _profiles(season: Season) -> dict[str, dict]:
    regulars = [
        c for c in season.codes if season.driver_tally[c]["corridas"] >= PROFILE_MIN_RACES
    ]
    out: dict[str, dict] = {c: {} for c in season.codes}
    for key, title, label, unit, value in PROFILE:
        table = {c: _dry_mean(season, c, lambda i, c=c, v=value: v(season, c, i)) for c in regulars}
        kept = {c: v for c, (v, n) in table.items() if v is not None and n >= 5}
        for c, v in kept.items():
            # Lower is better in all of them, so 1 is the best of the group.
            worse = sum(o > v for o in kept.values())
            out[c][key] = {
                "percentil": r3(worse / (len(kept) - 1)) if len(kept) > 1 else None,
                "valor": r5(v), "unidade": unit, "nome": title, "rotulo": label,
                "n": table[c][1], "entre": len(kept),
            }  # fmt: skip
    return out


# ---------------------------------------------------------------- weekends


def _weekend(season: Season, cod: str, i: int) -> dict:
    """The facts of one round, before any wording."""
    race, sprint = season.race.get((cod, i)), season.sprint.get((cod, i))
    quali = season.quali.get((cod, i)) or {}
    laps = season.lap_positions.get((cod, i), {})
    pace = season.pace.get((cod, i)) or {}
    mates = season.mates(cod, i)
    mate = mates[0] if mates else None
    state = race["estado"] if race else "ausente"
    ran = state in RAN
    finish = race["finishing_position"] if race else None
    return {
        "gp": season.events[i]["gp"], "etapa": season.rounds[i], "correu": ran,
        "equipe": season.team_of(cod, i),
        "posQuali": quali.get("qualifying_position"),
        "atrasPole": r5(pole_gap(season, cod, i)),
        "atrasPoleS": r3(quali.get("gap_to_pole_seconds")),
        "grid": race["grid_position"] if race else None,
        "largouDoBox": bool(race and race["pit_lane_start"]),
        "volta1": laps.get(1), "chegada": finish,
        "ordem": race["finishing_order"] if race else None,
        "naLinha": race["line_position"] if race else None,
        "punicao": r3(race["penalty_seconds"]) if race else None,
        "status": state,
        "pontosGP": season.gp_points(cod, i), "pontosSprint": season.sprint_points(cod, i),
        "sprintPos": sprint["finishing_position"] if sprint else None,
        "total": running(season.round_points[cod])[i], "posCampeonato": season.positions[cod][i],
        "ritmoAtras": r5(pace.get("behind_fraction")),
        "ritmoAtrasS": r3(pace.get("behind_seconds")), "posRitmo": pace.get("pace_position"),
        "atrasCompanheiroQuali": r3(quali_gap(season, cod, mate, i)) if mate else None,
        "atrasCompanheiroRitmo": r3(pace_gap(season, cod, mate, i)) if mate else None,
        "companheiro": mate, "liderou": season.led.get((cod, i), 0),
        "paradas": _stops(season).get((cod, i), 0) if ran else None,
        "voltas": race["laps_completed"] if race else None,
        "pontosPerdidos": (season.losses.get((cod, i)) or {}).get("pontos", 0),
        "molhada": season.rained(i), "parcial": bool(season.events[i]["is_partial"]),
    }  # fmt: skip


@cache
def _stops(season: Season) -> dict[tuple[str, int], int]:
    return {
        (r["cod"], season.index[r["gp"]]): r["n"]
        for r in rows(
            season.con,
            # A long repair in the garage is a stop too, as on the race page.
            "SELECT gp, cod, count(*) AS n FROM c_pit_visits WHERE session_code = 'R'"
            " AND kind IN ('parada', 'garagem') GROUP BY ALL",
        )
    }


# ---------------------------------------------------------------- wording


def _pick(seed: int, *options: str) -> str:
    return options[seed % len(options)]


def _start_phrase(w: dict, seed: int) -> str:
    """How the race began, to follow a verb: 'largando em 5º'."""
    if w["largouDoBox"]:
        return "largando dos boxes"
    if w["grid"] == 1:
        return _pick(seed, "largando na frente", "saindo da primeira posição")
    if not w["grid"]:
        return ""
    return _pick(seed, f"largando em {place(w['grid'])}", f"saindo do {place(w['grid'])} lugar")


def _main_sentence(season: Season, w: dict, i: int, seed: int) -> str:
    state, start = w["status"], _start_phrase(w, seed)
    if state == "ausente":
        return _pick(seed, "Não participou desta etapa.", "Ficou fora desta etapa.")
    if state == "nao_largou":
        spot = f"Tinha o {place(w['grid'])} lugar no grid, mas não" if w["grid"] else "Não"
        return f"{spot} largou para a corrida."
    if state == "desclassificado":
        return "Terminou a corrida, mas perdeu o resultado por desclassificação."
    if state == "abandonou":
        lost = season.losses.get((w["cod"], i)) or {}
        if not w["voltas"]:
            text = f"Abandonou ainda na primeira volta, {start}" if start else (
                "Abandonou ainda na primeira volta"
            )
        else:
            where = ""
            if lost.get("pos") and not lost["parcial"]:
                where = ", quando estava na liderança" if lost["pos"] == 1 else (
                    f", quando estava em {place(lost['pos'])}"
                )
            elif lost.get("primeirasVoltas") and start:
                where = f", {start}"
            text = _pick(
                seed,
                f"Abandonou na volta {w['voltas'] + 1}{where}",
                f"A corrida acabou na volta {w['voltas'] + 1}, com abandono{where}",
            )
        if w["pontosPerdidos"]:
            verb = "escapou" if w["pontosPerdidos"] == 1 else "escaparam"
            text += f": {verb} {points(w['pontosPerdidos'])}"
        elif w["chegada"]:
            text += f". Pela distância percorrida, ficou com o {place(w['chegada'])} lugar"
        return text + "."
    finish, gain = w["ordem"], (w["grid"] or w["ordem"]) - w["ordem"]
    comma = f", {start}" if start else ""
    if finish == 1:
        led = w["liderou"]
        extra = ""
        whole = not w["parcial"] and led == w["voltas"]
        if whole:
            extra = " e liderando todas as voltas"
        elif led and not w["parcial"]:
            extra = f", com {count(led, 'volta', 'voltas')} na liderança"
        return _pick(seed, f"Venceu {start}{extra}.", f"Vitória {start}{extra}.")
    if finish <= 3 and gain == 0:
        return _pick(
            seed,
            f"Pódio em {place(finish)}, a mesma posição do grid.",
            f"Largou em {place(finish)} e levou a posição até o pódio.",
        )
    if finish <= 3:
        return _pick(
            seed,
            f"Pódio em {place(finish)}{comma}.",
            f"Chegou em {place(finish)}{comma}, e foi ao pódio.",
            f"Subiu ao pódio com o {place(finish)} lugar{comma}.",
        )
    if w["largouDoBox"]:
        return f"Largou dos boxes e chegou em {place(finish)}."
    if not w["grid"]:
        return f"Chegou em {place(finish)}."
    if gain >= 3:
        return _pick(
            seed,
            f"Recuperou {gain} posições: do {place(w['grid'])} no grid ao {place(finish)} lugar.",
            f"Largou em {place(w['grid'])} e escalou até o {place(finish)} lugar.",
            f"Ganhou {gain} posições em relação ao grid e chegou em {place(finish)}.",
        )
    if gain <= -3:
        return _pick(
            seed,
            f"Largou em {place(w['grid'])} e caiu para {place(finish)}.",
            f"Perdeu {-gain} posições em relação ao grid e terminou em {place(finish)}.",
            f"Do {place(w['grid'])} lugar no grid ao {place(finish)} na chegada.",
        )
    if gain == 0:
        return _pick(
            seed,
            f"Largou e chegou em {place(finish)}.",
            f"Manteve na chegada o {place(finish)} lugar do grid.",
            f"Terminou onde largou, em {place(finish)}.",
        )
    return _pick(
        seed,
        f"Largou em {place(w['grid'])} e chegou em {place(finish)}.",
        f"Chegou em {place(finish)}{comma}.",
        f"Terminou em {place(finish)}, depois de largar em {place(w['grid'])}.",
    )


def _gained_by_penalties(season: Season, w: dict, i: int) -> bool:
    """Classified higher than across the line, because a penalised car dropped behind."""
    line, final = w["naLinha"], w["ordem"]
    return bool(line and final and line > final and not w["punicao"]) and any(
        r["penalty_seconds"] and r["line_position"] and r["line_position"] < line
        and r["finishing_order"] > final
        for (_, k), r in season.race.items() if k == i
    )  # fmt: skip


def _extras(season: Season, w: dict, i: int, seed: int, before: int | None) -> list[str]:
    """Second-line facts with a weight, best first."""
    found: list[tuple[float, str]] = []
    done = w["status"] == "terminou"
    now = w["posCampeonato"]
    clinch = season.driver_clinch
    if clinch and clinch["i"] == i and clinch["quem"] == w["cod"]:
        found.append((100, "Foi o resultado que garantiu o título."))
    elif now and before and w["total"]:
        if now == 1 and before > 1:
            found.append((90, "Assumiu a liderança do campeonato."))
        elif before == 1 and now > 1:
            found.append((85, f"Perdeu a liderança do campeonato e passou a {place(now)}."))
        elif before - now >= 2 or (now < before <= 6):
            found.append((
                45,
                _pick(seed, f"Subiu de {place(before)} para {place(now)} no campeonato.",
                      f"No campeonato, passou de {place(before)} a {place(now)}."),
            ))  # fmt: skip
        elif now - before >= 2 or (before < now <= 6):
            found.append((44, f"Caiu de {place(before)} para {place(now)} no campeonato."))
    if done and w["punicao"] and w["naLinha"] and w["chegada"] and w["naLinha"] < w["chegada"]:
        found.append((
            80,
            f"Cruzou a linha em {place(w['naLinha'])}, mas {num(w['punicao'])} s de punição "
            f"custaram {count(w['chegada'] - w['naLinha'], 'posição', 'posições')}.",
        ))  # fmt: skip
    elif done and _gained_by_penalties(season, w, i):
        found.append((
            50, f"Cruzou a linha em {place(w['naLinha'])} e subiu com punições a outros carros."
        ))
    if w["posQuali"] == 1 and w["grid"] and w["grid"] > 1:
        found.append((75, "Tinha feito a pole na classificação, mas a perdeu na formação do grid."))
    elif w["posQuali"] and w["grid"] and w["grid"] - w["posQuali"] >= 5 and (
        w["status"] in RAN and not w["largouDoBox"]
    ):
        found.append((
            55,
            f"Na classificação tinha feito o {place(w['posQuali'])} tempo, antes de perder "
            "lugares no grid.",
        ))
    if w["sprintPos"] and w["pontosSprint"]:
        text = "Venceu a sprint" if w["sprintPos"] == 1 else f"Na sprint, {place(w['sprintPos'])}"
        found.append((60 if w["sprintPos"] == 1 else 35, f"{text}: {points(w['pontosSprint'])}."))
    if w["liderou"] and w["ordem"] != 1:
        laps = count(w["liderou"], "volta", "voltas")
        found.append((58, f"Liderou {laps} da corrida."))
    if w["volta1"] and w["grid"] and not w["largouDoBox"] and w["status"] in RAN:
        jump = w["grid"] - w["volta1"]
        if abs(jump) >= 4:
            verb = "Ganhou" if jump > 0 else "Perdeu"
            found.append((40 + abs(jump), f"{verb} {abs(jump)} posições só na primeira volta."))
    if done and w["posRitmo"]:
        slack = w["ordem"] - w["posRitmo"]
        climbed = (w["grid"] or w["ordem"]) - w["ordem"]
        # Next to a big climb or drop these two would read as a contradiction.
        if slack >= 4 and climbed < 3:
            pace = "melhor ritmo" if w["posRitmo"] == 1 else f"{place(w['posRitmo'])} ritmo"
            found.append((42 + slack, _pick(
                seed,
                f"Teve o {pace} da corrida, mas o resultado não acompanhou.",
                f"Pelo {pace} da corrida, dava para chegar mais à frente.",
            )))  # fmt: skip
        elif slack <= -4 and climbed > -3:
            found.append((42 - slack, _pick(
                seed,
                f"Chegou bem à frente do próprio ritmo, que foi o {place(w['posRitmo'])}.",
                f"Foi só o {place(w['posRitmo'])} ritmo da corrida, e mesmo assim rendeu mais.",
            )))  # fmt: skip
    mate = w["companheiro"]
    if mate and w["status"] in RAN:
        name, gap = season.surname(mate), w["atrasCompanheiroQuali"]
        if gap is not None and 0.3 <= abs(gap) <= BROKEN_LAP and i not in season.wet_rounds:
            side = "mais rápido" if gap < 0 else "mais lento"
            found.append((
                30 + min(9, 10 * abs(gap)),
                f"Na classificação, o tempo foi {num(abs(gap), 3)} s {side} que o de {name}.",
            ))
        other = season.race.get((mate, i))
        if done and other and other["estado"] == "terminou":
            ahead = other["finishing_order"] - w["ordem"]
            side = "à frente" if ahead > 0 else "atrás"
            many = count(abs(ahead), "posição", "posições")
            found.append((
                20 + min(9, abs(ahead)),
                f"Ficou {many} {side} de {name} na chegada."
                if seed % 2 else f"Na equipe, terminou {many} {side} de {name}.",
            ))
    return [text for _, text in sorted(found, key=lambda x: -x[0])]


def _round_text(season: Season, w: dict, i: int, before: int | None) -> str:
    seed = i + sum(map(ord, w["cod"]))
    main = _main_sentence(season, w, i, seed)
    if w["status"] == "ausente":
        return main
    room = 2 if w["status"] in ("nao_largou", "desclassificado") else 3
    said = [main]
    for text in _extras(season, w, i, seed, before):
        # Two sentences in a row that open alike read like a form.
        if len(said) < room and not any(_opening(text) == _opening(s) for s in said):
            said.append(text)
    return " ".join(said)


def _opening(text: str) -> str:
    first, second = [*text.replace(",", "").split(), "", ""][:2]
    return first if len(first) > 3 else f"{first} {second}"


@cache
def weekends(season: Season, cod: str) -> list[dict]:
    out = []
    for i in range(season.n):
        w = {"cod": cod, **_weekend(season, cod, i)}
        before = season.positions[cod][i - 1] if i else None
        w["texto"] = _round_text(season, w, i, before)
        out.append(w)
    return out


# ---------------------------------------------------------------- streaks


def _longest(flags: list[bool]) -> tuple[int, int, int]:
    """(length, first, last) of the longest run of True; the latest on a tie."""
    best, start = (0, 0, 0), None
    for k, flag in enumerate([*flags, False]):
        if flag and start is None:
            start = k
        elif not flag and start is not None:
            best = max(best, (k - start, start, k - 1))
            start = None
    return best


def streaks(season: Season, cod: str) -> list[dict]:
    """Up to four runs worth telling, over the races this driver was entered in."""
    entered = [w for w in weekends(season, cod) if w["status"] != "ausente"]
    if not entered:
        return []
    everything, out = entered, []

    started = [w for w in entered if w["correu"]]

    def add(
        title: str, least: int, test: Callable[[dict], bool], text: str, pool: list | None = None
    ) -> None:
        entered = everything if pool is None else pool
        size, a, b = _longest([test(w) for w in entered])
        if size >= least:
            first, last = entered[a]["etapa"], entered[b]["etapa"]
            span = f"nas etapas {first} e {last}" if size == 2 else f"da etapa {first} à {last}"
            if last - first + 1 > size:
                span += ", sem contar as que não disputou"
            out.append({
                "titulo": title, "texto": text.format(n=size, span=span), "n": size,
                "etapas": [first, last],
            })  # fmt: skip

    def ended(w: dict) -> bool:
        return w["status"] == "terminou"

    add("Vitórias em série", 2, lambda w: w["ordem"] == 1 and ended(w),
        "{n} vitórias seguidas, {span}.")  # fmt: skip
    add("Pódio atrás de pódio", 3, lambda w: ended(w) and w["ordem"] <= 3,
        "{n} corridas seguidas no pódio, {span}.")  # fmt: skip
    add("Sempre nos pontos", 3, lambda w: w["pontosGP"] > 0,
        "Pontuou em {n} corridas seguidas, {span}.")  # fmt: skip
    solo = {w["companheiro"] for w in entered if w["companheiro"]}
    versus = season.surname(next(iter(solo))) if len(solo) == 1 else "quem dividia a equipe"
    add("Na frente aos sábados", 4,
        lambda w: bool(w["companheiro"])
        and quali_duel(season, cod, w["companheiro"], season.rounds.index(w["etapa"])) == 1,
        "Superou " + versus + " em {n} classificações seguidas, {span}.")  # fmt: skip
    add("Abandonos em sequência", 2, lambda w: w["status"] == "abandonou",
        "{n} corridas seguidas sem ver a bandeirada, {span}.", started)  # fmt: skip
    add("Jejum de pontos", 5, lambda w: w["pontosGP"] == 0,
        "{n} corridas seguidas sem pontuar, {span}.", started)  # fmt: skip
    return out[:4]


# ---------------------------------------------------------------- best and worst weekend


def _ref(w: dict, text: str) -> dict:
    return {
        "gp": w["gp"], "etapa": w["etapa"], "grid": w["grid"], "chegada": w["chegada"],
        "status": w["status"], "pontos": w["pontosGP"] + w["pontosSprint"], "texto": text,
    }  # fmt: skip


def best_weekend(season: Season, cod: str) -> dict | None:
    done = [w for w in weekends(season, cod) if w["status"] == "terminou"]
    if not done:
        return None
    w = max(done, key=lambda w: (
        -w["ordem"], (climb := (w["grid"] or w["ordem"]) - w["ordem"]) >= 10,
        w["pontosSprint"], climb, w["etapa"],
    ))  # fmt: skip
    return _ref(w, w["texto"])


def worst_weekend(season: Season, cod: str) -> dict | None:
    """Most points lost to a retirement; then a failed start; then the worst drop."""
    entered = [w for w in weekends(season, cod) if w["status"] != "ausente"]
    if len(entered) < 2:
        return None
    lost = max(entered, key=lambda w: w["pontosPerdidos"])
    if lost["pontosPerdidos"]:
        return _ref(lost, lost["texto"])
    front = [
        w for w in entered
        if w["status"] != "terminou" and (w["grid"] or 99) <= 10 and not w["pontosSprint"]
    ]  # fmt: skip
    if front:
        w = min(front, key=lambda w: w["grid"])
        return _ref(w, w["texto"])
    best = best_weekend(season, cod)
    done = [
        w for w in entered
        if w["status"] == "terminou" and (not best or w["etapa"] != best["etapa"])
    ]  # fmt: skip
    if done:
        w = max(done, key=lambda w: (w["ordem"] - (w["grid"] or w["ordem"]), w["ordem"]))
    else:
        w = min(entered, key=lambda w: (w["voltas"] or 0, w["etapa"]))
    return _ref(w, w["texto"])


# ---------------------------------------------------------------- pages


def _phrase(season: Season, cod: str, totals: dict, fights: list[dict]) -> str:
    """One paragraph that sums the year up."""
    t, position = totals, place(totals["pos"])
    trophies = [
        count(t[key], one, many)
        for key, one, many in (
            ("vitorias", "vitória", "vitórias"), ("podios", "pódio", "pódios"),
            ("poles", "pole", "poles"),
        )
        if t[key]
    ]  # fmt: skip
    clinch = season.driver_clinch
    if clinch and clinch["quem"] == cod:
        first = (
            f"Título garantido na etapa {season.rounds[clinch['i']]}, "
            f"{at_gp(season.events[clinch['i']]['gp'])}, e ano fechado com "
            f"{points(t['pontos'])}, {join(trophies)}."
        )
    elif trophies:
        first = f"{position} no campeonato com {points(t['pontos'])}: {join(trophies)}."
    elif t["pontos"]:
        scored = sum(v > 0 for v in season.round_points[cod])
        first = (
            f"{position} no campeonato: {points(t['pontos'])}, "
            f"em {count(scored, 'etapa', 'etapas diferentes')}."
        )
    else:
        races = count(t["corridas"], "corrida", "corridas")
        best = f", com um {place(t['melhor'])} lugar como melhor resultado" if t["melhor"] else ""
        first = f"{position} no campeonato: {races} sem pontuar{best}."
    more: list[tuple[float, str]] = []
    if season.n >= 10 and t["pontos"] >= 20 and t["corridas"] >= 15:
        half = season.n // 2
        late = {c: sum(v[half:]) for c, v in season.round_points.items()}
        early = {c: sum(v[:half]) for c, v in season.round_points.items()}
        ranks = [1 + sum(o > v[cod] for o in v.values()) for v in (early, late)]
        if ranks[0] - ranks[1] >= 2 or (ranks[1] == 1 and ranks[0] > 1):
            more.append((60, f"Da etapa {season.rounds[half]} em diante fez a "
                         f"{ranks[1]}ª maior pontuação do grid; até ali, era a {ranks[0]}ª."
                         if ranks[1] > 1 else
                         f"Da etapa {season.rounds[half]} em diante, ninguém fez mais pontos."))
        elif ranks[1] - ranks[0] >= 2:
            more.append((55, f"Rendeu mais no começo: a pontuação foi a {ranks[0]}ª do grid até a "
                         f"etapa {season.rounds[half - 1]} e a {ranks[1]}ª depois."))  # fmt: skip
    costs = [c["pontos"] for (who, _), c in season.losses.items() if who == cod and c["pontos"]]
    if sum(costs) >= 15:
        what = f"{words(len(costs))} {'abandono' if len(costs) == 1 else 'abandonos'}"
        verb = "custou" if len(costs) == 1 else "custaram"
        more.append((50, f"{what} em posição de pontuar {verb} {points(sum(costs))}."))
    if t["abandonos"] >= 6:
        more.append((58, f"Foram {t['abandonos']} abandonos em {t['corridas']} corridas."))
    if fights:
        main = max(fights, key=lambda d: len(d["rodadas"]))
        a, b = main["quali"]
        name = season.surname(main["rival"])
        if a + b >= 3 and a != b:
            more.append((40 + abs(a - b),
                         f"Nas classificações, {a} a {b} contra {name}." if a > b
                         else f"Nas classificações, {name} levou a melhor por {b} a {a}."))
    teams = season.driver_teams[cod]
    if len(teams) > 1:
        more.append((90, f"Correu por {join(season.team_name(x) for x in teams)}."))
    more.sort(key=lambda x: -x[0])
    return " ".join([first, *(text for _, text in more[:2])])


def driver_totals(season: Season, cod: str) -> dict:
    race = [r for (c, _), r in season.race.items() if c == cod]
    done = [r["finishing_order"] for r in race if r["estado"] == "terminou"]
    started = [r for r in race if r["estado"] != "nao_largou"]
    tally = season.driver_tally[cod]
    return {
        "pontos": sum(season.round_points[cod]),
        "pontosGP": sum(season.gp_points(cod, i) for i in range(season.n)),
        "pontosSprint": sum(season.sprint_points(cod, i) for i in range(season.n)),
        "pos": season.positions[cod][-1], **tally,
        "melhor": min((r["finishing_position"] for r in race if r["finishing_position"]),
                      default=None),
        "melhorVezes": sum(
            r["finishing_position"] == min(done) for r in race if r["finishing_position"]
        ) if done else 0,
        "mediaGrid": r3(mean(r["grid_position"] for r in started)),
        "mediaChegada": r3(mean(done)),
    }  # fmt: skip


def build_piloto(season: Season, cod: str) -> dict:
    race = {i: r for (c, i), r in season.race.items() if c == cod}
    totals = driver_totals(season, cod)
    fights = duels(season, cod)
    paced = [
        (i, season.pace[cod, i]["pace_position"], r["finishing_order"])
        for i, r in sorted(race.items())
        if r["estado"] == "terminou" and (cod, i) in season.pace and i not in season.wet_rounds
    ]
    poles = [i for i, c in season.pole.items() if c == cod]
    started = [r for r in race.values() if r["estado"] != "nao_largou"]
    front = [r for r in started if r["grid_position"] and r["grid_position"] <= 3]
    first = [r for r in started if r["grid_position"] == 1]
    lost = [
        {k: v for k, v in case.items() if k != "cod"}
        for (c, _), case in sorted(season.losses.items(), key=lambda x: x[0][1]) if c == cod
    ]  # fmt: skip
    return {
        "cod": cod, "equipe": season.last_team[cod], "equipes": season.driver_teams[cod],
        "totais": totals,
        "frase": _phrase(season, cod, totals, fights),
        "pontosEtapa": season.round_points[cod],
        "duelos": fights,
        "etapas": [
            {k: w[k] for k in
             ("gp", "etapa", "grid", "chegada", "ordem", "status", "largouDoBox", "equipe")}
            for w in weekends(season, cod)
        ],
        "ritmoResultado": {
            "ritmoMedio": r3(mean(p for _, p, _ in paced)),
            "chegadaMedia": r3(mean(f for _, _, f in paced)), "n": len(paced),
            "etapas": [
                {"gp": season.events[i]["gp"], "etapa": season.rounds[i], "posRitmo": p,
                 "chegada": f}
                for i, p, f in paced
            ],
        },
        "conversao": {
            "poles": len(poles), "poleVitoria": sum(season.winner.get(i) == cod for i in poles),
            "primeiroGrid": len(first),
            "primeiroGridVitoria": sum(r["finishing_order"] == 1 for r in first),
            "top3Grid": len(front), "top3Podio": sum(r["finishing_order"] <= 3 for r in front),
            "podioDeTras": sum(
                r["finishing_order"] <= 3 and not (r["grid_position"] and r["grid_position"] <= 3)
                for r in started
            ),
        },
        "perdidos": {"pontos": sum(c["pontos"] for c in lost), "casos": lost},
        "melhorFim": best_weekend(season, cod), "piorFim": worst_weekend(season, cod),
        "perfil": _profiles(season)[cod],
    }  # fmt: skip


def build_ano(season: Season, cod: str) -> dict:
    parts = season.by_phase(season.round_points[cod])
    return {
        "cod": cod, "equipe": season.last_team[cod],
        "etapas": [{k: v for k, v in w.items() if k != "cod"} for w in weekends(season, cod)],
        "fases": [
            {"nome": name, "etapas": [season.rounds[idx[0]], season.rounds[idx[-1]]],
             "pontos": total}
            for (name, idx), total in zip(season.phases, parts, strict=True)
        ],
        "sequencias": streaks(season, cod),
    }  # fmt: skip


def build_pilotos(season: Season) -> list[dict]:
    keys = ("vitorias", "podios", "poles", "voltasLideradas", "abandonos", "corridas")
    return [
        {
            "cod": c, "equipe": season.last_team[c], "equipes": season.driver_teams[c],
            "pos": season.positions[c][-1], "pontos": sum(season.round_points[c]),
            **{k: season.driver_tally[c][k] for k in keys},
            "melhor": driver_totals(season, c)["melhor"],
            "porEtapa": running(season.round_points[c]),
        }
        for c in season.ranking
    ]  # fmt: skip

"""Season, driver and team pages: rules on made-up tables, and a two-race season.

The two committed race weekends (Mexico, round 19, and Sao Paulo, given round 20
here) make a real season of two rounds. What two races cannot show, such as ties,
clinching and streaks, runs on a small stand-in for the corrected tables.
"""

from __future__ import annotations

import json
import re
import shutil
from datetime import date
from pathlib import Path

import pytest

from f1platform import season as gold_season
from f1platform import warehouse
from f1platform.site import clean, export_drivers, export_teams
from f1platform.site.clean import jsonable
from f1platform.site.export_season import (
    Season,
    at_gp,
    build_base,
    build_corridas,
    build_temporada,
    join,
    num,
    points,
    spearman,
)

FIXTURES = Path("tests/fixtures")
REAL_DB = Path("data/warehouse.duckdb")


# ---------------------------------------------------------------- two real rounds


@pytest.fixture(scope="module")
def two_rounds(tmp_path_factory):
    folder = tmp_path_factory.mktemp("season")
    bronze = folder / "bronze"
    shutil.copytree(FIXTURES, bronze)
    for code in ("q", "r"):
        session = f"2026-sao-paulo-grand-prix-{code}"
        event = {
            "slug": session, "session_code": code.upper(), "RoundNumber": 20,
            "EventName": "São Paulo Grand Prix", "OfficialEventName": "SAO PAULO 2026",
            "Country": "Brazil", "Location": "São Paulo", "EventFormat": "conventional",
            "EventDate": "2026-11-08",
        }  # fmt: skip
        (bronze / session / "event.json").write_text(json.dumps(event), encoding="utf-8")
    db = folder / "w.duckdb"
    for session in sorted(p.name for p in bronze.iterdir()):
        warehouse.build(session, bronze, db)
    gold_season.build(db)
    con = clean.open_clean(db)
    yield Season(con, {"mexico-city": 4.304, "sao-paulo": 4.309})
    con.close()


def test_points_add_up_to_the_race_scale(two_rounds):
    page = build_temporada(two_rounds)

    for table in ("classificacao", "construtores"):
        assert sum(r["pontos"] for r in page[table]) == 2 * 101
        assert sum(r["vitorias"] for r in page[table]) == 2
        assert sum(r["podios"] for r in page[table]) == 6
        assert all(len(r["porEtapa"]) == 2 for r in page[table])


def test_a_race_without_its_ending_is_marked(two_rounds):
    mexico, sao_paulo = build_corridas(two_rounds)

    assert (mexico["parcial"], mexico["ultimaVoltaDados"], mexico["voltas"]) == (True, 56, 71)
    assert mexico["margem"] == 0.799
    assert sao_paulo["podio"] == ["nor", "ver", "had"]
    assert sao_paulo["recuperacao"] == {"cod": "ver", "de": 21, "para": 2}


def test_wet_qualifying_stays_out_of_pace_averages(two_rounds):
    assert build_temporada(two_rounds)["molhadas"] == [20]
    assert two_rounds.dry([0.1, 0.2]) == [0.1, None]


def test_every_page_is_plain_json(two_rounds):
    s = two_rounds
    built = [build_base(s), build_temporada(s), build_corridas(s), export_drivers.build_pilotos(s),
             export_teams.build_equipes(s)]
    built += [export_drivers.build_piloto(s, c) for c in s.codes]
    built += [export_drivers.build_ano(s, c) for c in s.codes]
    built += [export_teams.build_equipe(s, t) for t in s.teams]

    json.dumps(jsonable(built), allow_nan=False)


def test_a_driver_page_agrees_with_its_season_page(two_rounds):
    for cod in two_rounds.codes:
        page = export_drivers.build_piloto(two_rounds, cod)
        year = export_drivers.build_ano(two_rounds, cod)
        earned = sum(w["pontosGP"] + w["pontosSprint"] for w in year["etapas"])

        assert earned == page["totais"]["pontos"] == year["etapas"][-1]["total"]


def test_sentences_say_what_happened(two_rounds):
    rounds = {c: export_drivers.build_ano(two_rounds, c)["etapas"] for c in ("ver", "bot", "nor")}

    assert "21º" in rounds["ver"][1]["texto"] and "2º" in rounds["ver"][1]["texto"]
    assert rounds["bot"][1]["status"] == "nao_largou"
    assert "não largou" in rounds["bot"][1]["texto"]
    assert re.match(r"Venceu|Vitória", rounds["nor"][1]["texto"])


# ---------------------------------------------------------------- made-up seasons


class Table:
    """Just enough of a DuckDB connection for ``Season``: canned c_* tables."""

    def __init__(self, races: list[dict], sprints: set[int] = frozenset()):
        self.tables = {"c_events": [], "R": [], "S": []}
        for n, race in enumerate(races, 1):
            gp = f"gp{n}"
            self.tables["c_events"].append({
                "gp": gp, "round_number": n, "data": date(2031, 1, n), "nome": f"GP de {gp}",
                "nome_curto": gp, "has_sprint": n in sprints, "is_partial": False,
                "race_laps": 10, "last_data_lap": 10, "pais": "X", "cidade": "Y",
            })  # fmt: skip
            for place, cod in enumerate(race["order"], 1):
                self.tables["R"].append(self.row(gp, cod, place, race))
        self.description = []

    @staticmethod
    def row(gp: str, cod: str, place: int, race: dict) -> dict:
        out = cod in race.get("out", ())
        scale = race.get("points", [25, 18, 15, 12])
        return {
            "gp": gp, "cod": cod, "driver_name": f"Nome {cod.title()}", "team_name": cod[0] * 3,
            "equipe": cod[0] * 3, "finishing_order": place,
            "finishing_position": None if out else place, "grid_position": place,
            "estado": "abandonou" if out else "terminou",
            "points": 0 if out else scale[place - 1], "laps_completed": 10,
            "pit_lane_start": False, "line_position": place, "penalty_seconds": None,
            "behind_seconds": 1.0 * place,
        }  # fmt: skip

    def execute(self, sql: str, args=None):
        if "FROM c_results" in sql:
            self.found = self.tables["R" if "'R'" in sql else "S"]
        else:
            self.found = self.tables["c_events"] if "FROM c_events" in sql else []
        self.description = [(k,) for k in self.found[0]] if self.found else []
        return self

    def fetchall(self):
        return [tuple(r.values()) for r in self.found]


def test_a_tie_goes_to_the_best_single_result():
    # b1 and c1 both end on 20: one win-less second place beats two thirds.
    season = Season(Table([
        {"order": ["a1", "b1", "c1"], "points": [25, 20, 10]},
        {"order": ["a1", "d1", "c1", "b1"], "points": [25, 18, 10, 0]},
    ]))  # fmt: skip

    assert [season.positions[c][-1] for c in ("a1", "b1", "c1", "d1")] == [1, 2, 3, 4]


def test_drivers_without_points_are_ranked_by_their_places():
    season = Season(Table([
        {"order": ["a1", "b1", "c1", "d1"], "points": [25, 0, 0, 0]},
        {"order": ["a1", "c1", "d1", "b1"], "points": [25, 0, 0, 0], "out": ["b1"]},
    ]))  # fmt: skip

    # b1 and c1 have a second place each; c1 also has a third.
    assert season.ranking == ["a1", "c1", "b1", "d1"]


def test_nobody_is_ranked_before_a_first_race():
    season = Season(Table([{"order": ["a1", "b1"]}, {"order": ["a1", "b1", "c1"]}]))

    assert season.positions["c1"] == [None, 3]


def test_the_title_is_settled_only_when_the_lead_cannot_be_reached():
    races = [{"order": ["a1", "b1"], "points": [25, 0]}] * 4
    plain, sprint = Season(Table(races)), Season(Table(races, sprints={4}))

    # After round 3 the lead is 75 with 25 to play; after round 2, 50 with 50.
    assert plain.driver_clinch["i"] == 2
    assert plain.driver_clinch["emJogo"] == 25
    assert sprint.driver_clinch["emJogo"] == 33


def test_a_broken_car_is_not_a_lost_duel():
    season = Season(Table([
        {"order": ["a1", "a2"]}, {"order": ["a1", "a2"], "out": ["a2"]}, {"order": ["a2", "a1"]},
    ]))  # fmt: skip

    assert export_drivers.duels(season, "a1")[0]["corrida"] == [1, 1]


def test_streaks_need_consecutive_races():
    orders = [["a1", "b1"], ["b1", "a1"], ["a1", "b1"], ["a1", "b1"], ["a1", "b1"]]
    season = Season(Table([{"order": o} for o in orders]))

    wins = export_drivers.streaks(season, "a1")[0]

    assert (wins["n"], wins["etapas"]) == (3, [3, 5])
    assert wins["texto"] == "3 vitórias seguidas, da etapa 3 à 5."


# ---------------------------------------------------------------- small helpers


def test_portuguese_helpers():
    assert num(1234.5, 1) == "1.234,5"
    assert (points(1), points(2.0), points(12.5)) == ("1 ponto", "2 pontos", "12,5 pontos")
    assert join(["a"]) == "a" and join(["a", "b", "c"]) == "a, b e c"
    assert [at_gp(g) for g in ("japanese", "belgian", "miami", "united-states")] == [
        "no Japão", "na Bélgica", "em Miami", "nos Estados Unidos",
    ]  # fmt: skip


def test_spearman():
    assert spearman([(i, i) for i in range(6)]) == pytest.approx(1)
    assert spearman([(i, -i) for i in range(6)]) == pytest.approx(-1)
    assert spearman([(1, 1)]) is None


# ---------------------------------------------------------------- the real season


@pytest.fixture(scope="module")
def real():
    if not REAL_DB.is_file():
        pytest.skip("no real warehouse on this machine")
    con = clean.open_clean(REAL_DB)
    season = Season(con)
    if season.n != 23 or season.year != 2026:
        con.close()
        pytest.skip("the local warehouse is not the full 2026 season")
    yield season
    con.close()


def test_real_totals(real):
    page = build_temporada(real)

    for table in ("classificacao", "construtores"):
        rows = page[table]
        assert sum(r["pontos"] for r in rows) == 2539
        assert [sum(r[k] for r in rows) for k in ("vitorias", "podios", "poles")] == [23, 69, 23]
    assert (len(page["classificacao"]), len(page["construtores"])) == (25, 11)


def test_real_final_table(real):
    assert real.ranking == [
        "ant", "ver", "rus", "nor", "ham", "lec", "pia", "had", "law", "gas", "lin", "col",
        "bea", "bor", "hul", "sai", "oco", "alo", "alb", "tsu", "hir", "str", "bot", "per", "cam",
    ]  # fmt: skip
    assert real.driver_teams["law"] == ["racingbulls", "redbullracing"]
    assert real.last_team["law"] == "racingbulls"
    assert real.events[real.driver_clinch["i"]]["gp"] == "mexico-city"
    assert real.events[real.team_clinch["i"]]["gp"] == "sao-paulo"


def test_real_findings_are_all_supported(real):
    assert len(build_temporada(real)["achados"]) == 8


def test_real_texts_follow_the_house_rules(real):
    texts = [
        w["texto"] for c in real.codes for w in export_drivers.build_ano(real, c)["etapas"]
    ]
    texts += [export_drivers.build_piloto(real, c)["frase"] for c in real.codes]
    texts += [export_teams.build_equipe(real, t)["frase"] for t in real.teams]

    for text in texts:
        assert text.endswith(".") and ".." not in text and "None" not in text
        assert not re.search(r"[—–]|\b(o|do|ao|pelo) piloto\b|companheiro|\bele\b", text), text

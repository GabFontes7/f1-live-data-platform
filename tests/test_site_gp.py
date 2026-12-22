"""The per-GP export for the site, on the two committed race weekends.

Mexico is the awkward one (red flag, timing data that stops 15 laps early);
Sao Paulo is the wet one. The same ``problems()`` checks run over the whole
season when the real warehouse is exported.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

import pytest

from f1platform import warehouse
from f1platform.site import circuits, clean, export_gp

FIXTURES = Path("tests/fixtures")
WEEKENDS = ["mexico-city", "sao-paulo"]
POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    path = tmp_path_factory.mktemp("site") / "w.duckdb"
    for session in sorted(p.name for p in FIXTURES.iterdir() if p.is_dir()):
        warehouse.build(session, FIXTURES, path)
    return path


@pytest.fixture(scope="module")
def con(db_path):
    connection = clean.open_clean(db_path)
    yield connection
    connection.close()


@pytest.fixture(scope="module")
def gps(con):
    return {gp: export_gp.build(con, gp) for gp in WEEKENDS}


@pytest.mark.parametrize("gp", WEEKENDS)
def test_every_invariant_holds(gps, gp):
    assert export_gp.problems(gps[gp]) == []


@pytest.mark.parametrize("gp", WEEKENDS)
def test_the_file_is_small_and_plain_json(gps, gp, tmp_path):
    path = tmp_path / "gp.js"
    size = clean.write_js(path, f"gp-{gp}", gps[gp])
    text = path.read_text(encoding="utf-8")
    body = json.loads(text[text.index("]=") + 2 : text.rindex(";")])

    assert size < export_gp.MAX_GP_BYTES
    assert "NaN" not in text
    assert body["corrida"]["resultado"][0]["pos"] == 1


@pytest.mark.parametrize("gp", WEEKENDS)
def test_points_follow_the_official_order(gps, gp):
    top = gps[gp]["corrida"]["resultado"][:10]

    assert [r["pontos"] for r in top] == POINTS


def test_the_replay_ends_in_the_order_across_the_line(gps):
    race = gps["sao-paulo"]["corrida"]
    cars = race["replay"]["pilotos"]
    full = [c for c in cars if len(cars[c]["fim"]) == race["voltas"]]
    order = sorted(full, key=lambda c: cars[c]["fim"][-1])
    line = {r["cod"]: r["naLinha"] for r in race["resultado"]}

    assert [line[c] for c in order] == list(range(1, len(order) + 1))


def test_mexico_says_its_timing_data_is_partial(gps):
    race = gps["mexico-city"]["corrida"]

    assert (race["parcial"], race["ultimaVoltaDados"], race["voltas"]) == (True, 56, 71)
    assert race["margemSobSC"] is None
    assert all(r["naLinha"] is None and r["punicao"] is None for r in race["resultado"])
    assert any("volta 56 de 71" in text for text in gps["mexico-city"]["avisos"])


def test_the_red_flag_is_cut_out_of_the_replay_clock(gps):
    race = gps["mexico-city"]["corrida"]
    (cut,) = race["replay"]["cortes"]

    assert cut["ate"] - cut["de"] > 1800
    # Nobody drives a lap through the stoppage, and no gap includes it.
    for cod, car in race["pilotos"].items():
        assert all(t is None or t < 600 for t in car["tempo"]), cod
        assert all(g is None or g < 900 for g in car["gap"]), cod


def test_sao_paulo_is_wet_at_both_ends(gps):
    spells = [
        (k["de"], k["ate"]) for k in gps["sao-paulo"]["corrida"]["pista"]
        if k["estado"] == "chuva"
    ]

    assert spells[0][0] == 1
    assert spells[-1][1] == 71
    assert gps["sao-paulo"]["quali"]["molhada"]


def test_missing_sprint_and_missing_event_file_are_not_errors(gps):
    assert gps["sao-paulo"]["sprint"] is None
    assert gps["sao-paulo"]["nome"] == "GP de São Paulo"


def test_red_flag_visits_are_not_pit_stops(con):
    kinds = con.execute(
        "SELECT DISTINCT kind FROM c_stops UNION SELECT DISTINCT kind FROM c_pit_visits"
        " WHERE seconds > 600 AND session_slug LIKE '%mexico%'"
    ).fetchall()

    assert {k for (k,) in kinds} == {"parada", "vermelha"}


def test_a_clock_fix_moves_the_car_and_recounts_the_order(db_path, monkeypatch):
    slug = "2026-sao-paulo-grand-prix-r"
    monkeypatch.setitem(clean.CLOCK_FIXES, (slug, "VER"), (30.0, "test"))
    fixed = clean.open_clean(db_path)
    winner = fixed.execute(
        "SELECT driver_code FROM c_laps WHERE session_slug = ? AND lap_number = 71"
        " AND position = 1", [slug]
    ).fetchone()
    fixed.close()

    assert winner == ("VER",), "he finished 14.6 s behind, so 30 s puts him in front"


def test_qualifying_splits_by_place(gps):
    for gp in WEEKENDS:
        rows = gps[gp]["quali"]["resultado"]
        assert sum(r["caiuEm"] is None for r in rows) == 10
        assert all(cut is None or cut["margem"] >= 0 for cut in gps[gp]["quali"]["corte"].values())


def test_every_penalty_reason_is_translated(con):
    for (text,) in con.execute("SELECT upper(message) FROM c_messages").fetchall():
        match = export_gp.PENALTY.search(text)
        why = match and re.sub(r"\s*\(.*", "", match[5] or "")
        if why:
            assert export_gp.reason(why), f"no Portuguese for {why!r}"


def test_an_unknown_reason_is_left_out_rather_than_shown_in_english():
    assert export_gp.reason("SOMETHING NEW IN 2027") == ""
    assert export_gp.reason("FALSE START - OUT OF POSITION (15:03)").endswith("fora da posição")


def test_slugs():
    assert clean.gp_slug("2026-sao-paulo-grand-prix-r") == "sao-paulo"
    assert clean.team_slug("Haas F1 Team") == "haasf1team"
    assert clean.gp_name("somewhere-new") == "GP de Somewhere New"


def test_missing_values_become_null():
    assert clean.jsonable({"a": [math.nan, 1.0, None]}) == {"a": [None, 1, None]}


def test_circuits_are_closed_even_and_run_the_right_way():
    tracks = circuits.build()

    assert set(tracks) == set(circuits.CIRCUITS)
    for gp, track in tracks.items():
        points = track["pts"]
        steps = [math.dist(a, b) for a, b in zip(points, points[1:] + points[:1], strict=True)]
        assert max(steps) < 1.1 * sum(steps) / len(steps), gp
        assert all(0 <= v <= circuits.SIZE for p in points for v in p), gp
        clockwise = circuits._signed_area([tuple(p) for p in points]) > 0
        assert clockwise == (track["sentido"] == "horario"), gp


def test_the_circuit_licence_travels_with_the_data():
    assert "MIT License" in json.loads(circuits.DATA.read_text(encoding="utf-8"))["credit"]

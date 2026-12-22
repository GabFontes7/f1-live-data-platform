"""Tests for the season forecast, on a small made-up championship.

Five teams of two, twelve dry rounds, car pace in team order and the first driver of
each team slightly quicker. CI has no real warehouse, and here the truth is known.
"""

from __future__ import annotations

import json

import duckdb
import numpy as np
import pytest

from f1platform.site import forecast

TEAMS = ["Alfa", "Bravo", "Charlie", "Delta", "Echo"]
DRIVERS = [f"{team[0]}{n}X" for team in TEAMS for n in (1, 2)]
ROUNDS = 12
SIMULATIONS = 400


@pytest.fixture(scope="module")
def connection():
    rng = np.random.default_rng(1)
    con = duckdb.connect()
    con.execute(
        """
        CREATE TABLE silver_event (session_slug VARCHAR, round_number INTEGER);
        CREATE TABLE gold_race_classification (session_slug VARCHAR, driver_code VARCHAR,
            driver_name VARCHAR, team_name VARCHAR, is_classified BOOLEAN,
            finishing_order INTEGER, points DOUBLE);
        CREATE TABLE gold_qualifying_result (session_slug VARCHAR, driver_code VARCHAR,
            best_seconds DOUBLE);
        CREATE TABLE gold_representative_laps (session_slug VARCHAR, driver_code VARCHAR,
            lap_time_seconds DOUBLE, compound VARCHAR, is_representative BOOLEAN);
        CREATE TABLE gold_track_state (session_slug VARCHAR, is_wet_track BOOLEAN);
        """
    )
    pace = np.array([0.6 * (k // 2) + 0.3 * (k % 2) for k in range(len(DRIVERS))])
    for r in range(1, ROUNDS + 1):
        race, quali = f"2026-round-{r}-r", f"2026-round-{r}-q"
        con.execute("INSERT INTO silver_event VALUES (?, ?), (?, ?)", [race, r, quali, r])
        con.execute("INSERT INTO gold_track_state VALUES (?, ?)", [race, r == 5])
        speed = 90 * (1 + (pace + rng.normal(0, 0.15, len(pace))) / 100)
        out = rng.random(len(pace)) < 0.1
        order = np.argsort(np.where(out, 1e3, speed + rng.normal(0, 0.2, len(pace))))
        for place, k in enumerate(order, 1):
            points = forecast.RACE_POINTS[place - 1] if not out[k] else 0
            con.execute(
                "INSERT INTO gold_race_classification VALUES (?, ?, ?, ?, ?, ?, ?)",
                [race, DRIVERS[k], DRIVERS[k], TEAMS[k // 2], not out[k], place, points],
            )
            con.execute(
                "INSERT INTO gold_qualifying_result VALUES (?, ?, ?)", [quali, DRIVERS[k], speed[k]]
            )
            con.execute(
                "INSERT INTO gold_representative_laps "
                "SELECT ?, ?, ?, 'HARD', true FROM range(20)",
                [race, DRIVERS[k], speed[k] + 4],
            )
    yield con
    con.close()


@pytest.fixture(scope="module")
def grid():
    teams = [
        {
            "equipe": team,
            "pilotos": [{"cod": d, "confirmado": True} for d in DRIVERS if d[0] == team[0]],
        }
        for team in TEAMS
    ]
    teams[-1]["pilotos"][1] = {"cod": "NEW", "nome": "Rookie", "confirmado": False}
    return {
        "temporada": 2027,
        "consultado_em": "2026-12-22",
        "fontes": [],
        "regulamento": [],
        "equipes": teams,
        "calendario": [{"etapa": k, "gp": str(k), "sprint": k == 2} for k in range(1, 7)],
    }


@pytest.fixture(scope="module")
def result(connection, grid):
    return forecast.build(connection, grid, simulations=SIMULATIONS)


def test_probabilities_sum_to_one(result):
    for block in result["niveis"] + result["cenarios"]:
        for side in ("pilotos", "equipes"):
            assert sum(block[side]["titulo"]) == pytest.approx(1, abs=1e-3)
            assert sum(block[side]["top3"]) == pytest.approx(3, abs=1e-3)
    for side in ("pilotos", "equipes"):
        for row in result[side]:
            assert sum(row["posicoes"]) == pytest.approx(1, abs=1e-3)
            assert row["p10"] <= row["mediana"] <= row["p90"]
        for row in result["densidade"][side]["linhas"]:
            assert sum(row) == pytest.approx(1, abs=1e-3)


def test_points_handed_out_respect_the_scoring_system(result):
    # Ten cars, so every finisher scores: retirements can only lower the total.
    ceiling = 6 * sum(forecast.RACE_POINTS) + sum(forecast.SPRINT_POINTS)
    total = sum(d["pontos"] for d in result["pilotos"])
    assert 0.6 * ceiling < total <= ceiling
    assert total == pytest.approx(sum(t["pontos"] for t in result["equipes"]), abs=1)


def test_recovers_the_known_order(result):
    best = max(result["pilotos"], key=lambda d: d["titulo"])
    assert best["cod"] == "A1X"
    cars = [t["carro_pct"] for t in result["equipes"]]
    assert cars == sorted(cars, reverse=True)
    first, second = result["pilotos"][0], result["pilotos"][1]
    assert first["decomposicao"]["piloto_pct"] > second["decomposicao"]["piloto_pct"]


def test_bigger_winter_spreads_the_title(result):
    assert [x["nivel"] for x in result["niveis"]] == sorted(x["nivel"] for x in result["niveis"])
    assert sum(x["central"] for x in result["niveis"]) == 1
    favourite = [x["equipes"]["titulo"][0] for x in result["niveis"]]
    assert favourite[0] > favourite[-1]


def test_is_deterministic_and_serialisable(connection, grid, result):
    again = forecast.build(connection, grid, simulations=SIMULATIONS)
    assert json.dumps(again, allow_nan=False) == json.dumps(result, allow_nan=False)
    assert len(result["amostra"]) == forecast.SAMPLE_SEASONS
    assert all(s["campeao"] == s["top6"][0][0] for s in result["amostra"])


def test_wet_race_is_left_out_of_race_pace(connection):
    season = forecast.load(connection)
    assert np.isnan(season.race[4]).all()
    assert np.isfinite(season.quali[4]).any()


def test_validation_only_looks_at_the_past(connection):
    season = forecast.load(connection)
    before = forecast.calibrate(season, 8)
    season.order[8:], season.quali[8:], season.race[8:] = np.nan, 0, 0
    assert forecast.calibrate(season, 8) == before


def test_shipped_grid_is_complete():
    grid = json.loads(forecast.GRID_PATH.read_text(encoding="utf-8"))
    codes = [p["cod"] for t in grid["equipes"] for p in t["pilotos"]]
    assert len(grid["equipes"]) == 11
    assert len(set(codes)) == 22
    assert all(p["fonte"] and p["data"] for t in grid["equipes"] for p in t["pilotos"])
    assert [r["etapa"] for r in grid["calendario"]] == list(range(1, 25))
    assert sum(r["sprint"] for r in grid["calendario"]) == 10

"""Season-wide tables built across every session in the warehouse.

`f1-build` works one session at a time. The tables here read the silver
layer of all sessions together, so they are rebuilt whole after the
sessions are in: `python -m f1platform.season`.

Each table answers one question a single session page cannot:

* ``gold_season_driver_standings`` / ``gold_season_team_standings`` --
  the championship after each round. Points come from the race and, on a
  sprint weekend, the sprint (session code ``S``); a weekend whose sprint
  was not ingested is flagged rather than silently short.
* ``gold_season_team_pace`` -- per round, each team's gap to the fastest
  team over one lap (qualifying) and over a race distance.
* ``gold_season_teammates`` -- the season head-to-head of each pair.
* ``gold_season_pit_stops`` -- every stop's time in the pit lane, set
  against that round's median, because pit lanes differ in length.
* ``gold_season_position_gains`` -- grid, end of lap 1 and finish.
* ``gold_season_reliability`` -- starts, retirements and non-starts.
* ``gold_season_tyre_stints`` -- every race stint with its length and
  degradation.

No rule here is inferred or modelled: every number is arithmetic over
what the timing feed published.
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

import duckdb

LOGGER = logging.getLogger("f1platform.season")

DEFAULT_DB_PATH = Path("data/warehouse.duckdb")

# A green-flag lap that is neither an in- nor an out-lap, not deleted and
# that the feed marks as accurate. Lap 1 is left out: it starts from the grid.
CLEAN_LAP = """
    l.track_status = '1'
    AND NOT coalesce(l.is_in_lap, FALSE)
    AND NOT coalesce(l.is_out_lap, FALSE)
    AND NOT coalesce(l.is_deleted, FALSE)
    AND coalesce(l.is_accurate, FALSE)
    AND l.lap_number > 1
    AND l.lap_time_seconds IS NOT NULL
"""

# A pit lane traversal shorter than this is a timing glitch, longer is a
# repair or a red flag, not a pit stop.
MIN_PIT_LANE_SECONDS = 10
MAX_PIT_LANE_SECONDS = 60

# Fewer clean laps than this in a stint gives a slope that means nothing.
MIN_STINT_LAPS_FOR_SLOPE = 6

EVENTS = """
CREATE OR REPLACE TEMP VIEW season_events AS
SELECT session_slug, round_number, event_name, event_date,
       upper(session_code) AS session_code
FROM silver_event
WHERE round_number IS NOT NULL
"""

DRIVER_STANDINGS = """
CREATE OR REPLACE TABLE gold_season_driver_standings AS
WITH weekends AS (
    SELECT round_number, any_value(event_name) AS event_name,
           bool_or(session_code = 'R') AS has_race,
           bool_or(session_code = 'S') AS has_sprint
    FROM season_events GROUP BY round_number
),
scored AS (
    SELECT e.round_number, r.driver_code, any_value(r.driver_name) AS driver_name,
           -- the team of the race, not the sprint, if they ever differ
           arg_max(r.team_name, e.session_code = 'R') AS team_name,
           sum(r.points) FILTER (WHERE e.session_code = 'R') AS race_points,
           sum(r.points) FILTER (WHERE e.session_code = 'S') AS sprint_points,
           bool_or(e.session_code = 'R' AND r.finishing_order = 1
                   AND r.is_classified) AS won_race
    FROM silver_results r JOIN season_events e USING (session_slug)
    WHERE e.session_code IN ('R', 'S')
    GROUP BY e.round_number, r.driver_code
),
cumulative AS (
    SELECT s.*, w.event_name, w.has_sprint,
           coalesce(race_points, 0) + coalesce(sprint_points, 0) AS round_points,
           sum(coalesce(race_points, 0) + coalesce(sprint_points, 0)) OVER (
               PARTITION BY driver_code ORDER BY s.round_number) AS total_points,
           count(*) FILTER (WHERE won_race) OVER (
               PARTITION BY driver_code ORDER BY s.round_number) AS wins
    FROM scored s JOIN weekends w USING (round_number)
    WHERE w.has_race
)
SELECT round_number, event_name, driver_code, driver_name, team_name,
       race_points, sprint_points, round_points, total_points, wins,
       -- ties broken by wins, as the championship does at its first step
       rank() OVER (PARTITION BY round_number
                    ORDER BY total_points DESC, wins DESC) AS standing,
       has_sprint
FROM cumulative
ORDER BY round_number, standing
"""

TEAM_STANDINGS = """
CREATE OR REPLACE TABLE gold_season_team_standings AS
WITH per_round AS (
    SELECT e.round_number, r.team_name,
           sum(r.points) AS round_points,
           count(*) FILTER (WHERE e.session_code = 'R' AND r.finishing_order = 1
                            AND r.is_classified) AS round_wins
    FROM silver_results r JOIN season_events e USING (session_slug)
    WHERE e.session_code IN ('R', 'S')
    GROUP BY 1, 2
),
cumulative AS (
    SELECT *,
           sum(round_points) OVER (PARTITION BY team_name ORDER BY round_number)
               AS total_points,
           sum(round_wins) OVER (PARTITION BY team_name ORDER BY round_number)
               AS wins
    FROM per_round
)
SELECT round_number, team_name, round_points, total_points, wins,
       rank() OVER (PARTITION BY round_number
                    ORDER BY total_points DESC, wins DESC) AS standing
FROM cumulative
ORDER BY round_number, standing
"""

TEAM_PACE = f"""
CREATE OR REPLACE TABLE gold_season_team_pace AS
WITH quali AS (
    SELECT e.round_number, l.team_name, min(l.lap_time_seconds) AS best_lap
    FROM silver_laps l JOIN season_events e USING (session_slug)
    WHERE e.session_code = 'Q' AND NOT coalesce(l.is_deleted, FALSE)
      AND l.lap_time_seconds IS NOT NULL
    GROUP BY 1, 2
),
race AS (
    SELECT e.round_number, l.team_name,
           median(l.lap_time_seconds) AS median_lap, count(*) AS clean_laps
    FROM silver_laps l JOIN season_events e USING (session_slug)
    WHERE e.session_code = 'R' AND {CLEAN_LAP}
    GROUP BY 1, 2
),
joined AS (
    SELECT round_number, team_name, q.best_lap, r.median_lap, r.clean_laps
    FROM quali q FULL JOIN race r USING (round_number, team_name)
)
SELECT j.round_number, e.event_name, j.team_name,
       j.best_lap AS quali_best_lap_seconds,
       100 * (j.best_lap / min(j.best_lap) OVER w - 1) AS quali_gap_pct,
       j.median_lap AS race_median_lap_seconds,
       100 * (j.median_lap / min(j.median_lap) OVER w - 1) AS race_gap_pct,
       j.clean_laps AS race_clean_laps
FROM joined j
JOIN (SELECT DISTINCT round_number, event_name FROM season_events
      WHERE session_code = 'R') e USING (round_number)
WINDOW w AS (PARTITION BY j.round_number)
ORDER BY j.round_number, race_gap_pct
"""

TEAMMATES = """
CREATE OR REPLACE TABLE gold_season_teammates AS
WITH placed AS (
    SELECT e.session_code, r.session_slug, r.team_name, r.driver_code,
           r.finishing_order, r.is_classified
    FROM silver_results r JOIN season_events e USING (session_slug)
    WHERE e.session_code IN ('Q', 'R')
),
duels AS (
    SELECT a.team_name, a.driver_code, b.driver_code AS teammate_code,
           a.session_code,
           -- a race duel counts only when both finished: a retirement is a
           -- broken car, not a lost duel
           CASE WHEN a.session_code = 'R'
                     AND NOT (a.is_classified AND b.is_classified) THEN NULL
                ELSE a.finishing_order < b.finishing_order END AS ahead
    FROM placed a JOIN placed b
      ON a.session_slug = b.session_slug AND a.team_name = b.team_name
     AND a.driver_code <> b.driver_code
),
scores AS (
    SELECT team_name, driver_code, teammate_code,
           count(*) FILTER (WHERE session_code = 'Q' AND ahead) AS quali_ahead,
           count(*) FILTER (WHERE session_code = 'Q') AS quali_duels,
           count(*) FILTER (WHERE session_code = 'R' AND ahead) AS race_ahead,
           count(*) FILTER (WHERE session_code = 'R' AND ahead IS NOT NULL)
               AS race_duels
    FROM duels GROUP BY 1, 2, 3
),
pace AS (
    SELECT team_name, driver_code, teammate_code,
           median(delta_seconds) AS median_race_pace_delta_seconds,
           count(*) AS comparable_races
    FROM gold_teammate_delta
    WHERE is_comparable
      AND session_slug IN (SELECT session_slug FROM season_events
                           WHERE session_code = 'R')
    GROUP BY 1, 2, 3
)
SELECT s.*, p.median_race_pace_delta_seconds, coalesce(p.comparable_races, 0)
       AS comparable_races
FROM scores s LEFT JOIN pace p USING (team_name, driver_code, teammate_code)
ORDER BY team_name, quali_ahead DESC
"""

PIT_STOPS = f"""
CREATE OR REPLACE TABLE gold_season_pit_stops AS
WITH stops AS (
    SELECT e.round_number, e.event_name, l.session_slug, l.team_name,
           l.driver_code, l.lap_number AS in_lap,
           nxt.compound AS new_compound,
           nxt.pit_out_seconds - l.pit_in_seconds AS pit_lane_seconds
    FROM silver_laps l
    JOIN silver_laps nxt
      ON nxt.session_slug = l.session_slug AND nxt.driver_code = l.driver_code
     AND nxt.lap_number = l.lap_number + 1
    JOIN season_events e ON e.session_slug = l.session_slug
    WHERE e.session_code = 'R'
      AND l.pit_in_seconds IS NOT NULL AND nxt.pit_out_seconds IS NOT NULL
)
SELECT *,
       pit_lane_seconds - median(pit_lane_seconds) OVER (PARTITION BY session_slug)
           AS delta_to_round_median_seconds
FROM stops
WHERE pit_lane_seconds BETWEEN {MIN_PIT_LANE_SECONDS} AND {MAX_PIT_LANE_SECONDS}
ORDER BY round_number, in_lap
"""

POSITION_GAINS = """
CREATE OR REPLACE TABLE gold_season_position_gains AS
SELECT e.round_number, e.event_name, r.driver_code, r.team_name,
       nullif(r.grid_position, 0) AS grid_position,
       lap1.position AS lap1_position,
       CASE WHEN r.is_classified THEN r.finishing_order END AS finish_position,
       nullif(r.grid_position, 0) - lap1.position AS lap1_gain,
       CASE WHEN r.is_classified
            THEN nullif(r.grid_position, 0) - r.finishing_order END AS race_gain
FROM silver_results r
JOIN season_events e USING (session_slug)
LEFT JOIN silver_laps lap1
  ON lap1.session_slug = r.session_slug AND lap1.driver_code = r.driver_code
 AND lap1.lap_number = 1
WHERE e.session_code = 'R'
ORDER BY e.round_number, finish_position NULLS LAST
"""

RELIABILITY = """
CREATE OR REPLACE TABLE gold_season_reliability AS
SELECT r.driver_code, r.team_name,
       count(*) AS entries,
       count(*) FILTER (WHERE r.status <> 'Did not start') AS starts,
       count(*) FILTER (WHERE r.is_classified) AS classified,
       count(*) FILTER (WHERE NOT r.is_classified
                        AND r.status <> 'Did not start') AS retirements,
       count(*) FILTER (WHERE r.status = 'Did not start') AS did_not_start,
       sum(r.laps_completed) AS laps_completed
FROM silver_results r JOIN season_events e USING (session_slug)
WHERE e.session_code = 'R'
GROUP BY 1, 2
ORDER BY retirements DESC, driver_code
"""

TYRE_STINTS = f"""
CREATE OR REPLACE TABLE gold_season_tyre_stints AS
WITH laps AS (
    SELECT e.round_number, e.event_name, l.*,
           {CLEAN_LAP} AS is_clean
    FROM silver_laps l JOIN season_events e USING (session_slug)
    WHERE e.session_code = 'R' AND l.stint IS NOT NULL
)
SELECT round_number, any_value(event_name) AS event_name, session_slug,
       driver_code, any_value(team_name) AS team_name, stint,
       any_value(compound) AS compound,
       bool_and(coalesce(fresh_tyre, FALSE)) AS fresh_tyre,
       min(lap_number) AS first_lap, max(lap_number) AS last_lap,
       count(*) AS laps, max(tyre_life) AS tyre_life_at_end,
       count(*) FILTER (WHERE is_clean) AS clean_laps,
       median(lap_time_seconds) FILTER (WHERE is_clean) AS median_lap_seconds,
       -- seconds lost per lap of tyre age. Fuel burning off makes the car
       -- faster as it goes, so this understates the tyre's real wear; it is
       -- comparable between stints of one race, not an absolute wear rate.
       CASE WHEN count(*) FILTER (WHERE is_clean) >= {MIN_STINT_LAPS_FOR_SLOPE}
            THEN regr_slope(lap_time_seconds, tyre_life) FILTER (WHERE is_clean)
       END AS degradation_seconds_per_lap
FROM laps
GROUP BY round_number, session_slug, driver_code, stint
ORDER BY round_number, driver_code, stint
"""

TABLES = (
    ("gold_season_driver_standings", DRIVER_STANDINGS),
    ("gold_season_team_standings", TEAM_STANDINGS),
    ("gold_season_team_pace", TEAM_PACE),
    ("gold_season_teammates", TEAMMATES),
    ("gold_season_pit_stops", PIT_STOPS),
    ("gold_season_position_gains", POSITION_GAINS),
    ("gold_season_reliability", RELIABILITY),
    ("gold_season_tyre_stints", TYRE_STINTS),
)


def missing_sprints(connection: duckdb.DuckDBPyConnection) -> list[str]:
    """Sprint weekends whose sprint is not in the warehouse.

    Their championship points would be short, so the caller is told.
    """
    return [
        row[0]
        for row in connection.execute(
            "SELECT any_value(event_name) FROM silver_event "
            "WHERE round_number IS NOT NULL GROUP BY round_number "
            "HAVING bool_or(event_format ILIKE 'sprint%') "
            "AND NOT bool_or(upper(session_code) = 'S') ORDER BY 1"
        ).fetchall()
    ]


def duplicated_rounds(connection: duckdb.DuckDBPyConnection) -> list[str]:
    """Rounds with more than one session of the same kind.

    An old slug left behind next to a new one counts a weekend twice.
    """
    return [
        f"{row[0]} {row[1]}: {row[2]}"
        for row in connection.execute(
            "SELECT round_number, upper(session_code), "
            "string_agg(session_slug, ', ' ORDER BY session_slug) "
            "FROM silver_event WHERE round_number IS NOT NULL "
            "GROUP BY 1, 2 HAVING count(*) > 1 ORDER BY 1"
        ).fetchall()
    ]


def build(db_path: Path = DEFAULT_DB_PATH) -> dict[str, int]:
    """Rebuild every season table from the silver layer. Returns row counts."""
    connection = duckdb.connect(str(db_path))
    try:
        has_events = connection.execute(
            "SELECT count(*) FROM duckdb_tables() WHERE table_name = 'silver_event'"
        ).fetchone()[0]
        if not has_events:
            raise ValueError(
                "no session in the warehouse has event.json, so rounds are "
                "unknown -- re-ingest the sessions, then run f1-build"
            )
        duplicates = duplicated_rounds(connection)
        if duplicates:
            raise ValueError(
                "a round has two sessions of the same kind -- forget the stale "
                "slug with f1-build --forget: " + "; ".join(duplicates)
            )
        for name in missing_sprints(connection):
            LOGGER.warning(
                "%s was a sprint weekend but its sprint is not ingested: "
                "its points are short",
                name,
            )
        connection.execute(EVENTS)
        counts = {}
        for table, sql in TABLES:
            connection.execute(sql)
            counts[table] = connection.execute(
                f'SELECT count(*) FROM "{table}"'
            ).fetchone()[0]
            LOGGER.info("%s: %s rows", table, f"{counts[table]:,}")
    finally:
        connection.close()
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="f1-season",
        description="Rebuild the season-wide tables from every session.",
    )
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH)
    args = parser.parse_args(argv)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)-7s %(message)s",
        datefmt="%H:%M:%S",
    )
    try:
        build(args.db)
    except ValueError as error:
        LOGGER.error("%s", error)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Corrected, read-only view of the warehouse for the static site.

``open_clean(db_path)`` returns an in-memory DuckDB connection with the
warehouse attached READ_ONLY as ``wh`` (every ``silver_*`` and ``gold_*``
table is reachable without a prefix through a view) and these temp tables.
All carry ``session_slug`` and, where there is a car, ``driver_code`` (upper
case), ``cod`` (lower case) and ``equipe`` (team slug). Times are seconds on
the session clock. ``gp`` is the short slug (``sao-paulo``), ``session_code``
is ``R``, ``S`` or ``Q``.

c_events    session_slug, gp, session_code, round_number, event_name, nome,
            nome_curto, oficial, pais, cidade, data (race date), race_laps
            (laps of the winner), last_data_lap, is_partial, has_sprint, t0
c_laps      every ``gold_representative_laps`` column (clock and ``position``
            corrected; practice-free, all session codes) + gp, session_code,
            cod, equipe, elapsed_seconds (end minus start, never null),
            is_wet_track, clean_race_lap (representative, lap > 1, slick, dry
            track, inside 107% of the session best; race and sprint only)
c_changes   session_slug, gp, session_code, lap_number, passer, passed,
            position_taken, is_on_track (rebuilt from the corrected order)
c_pit_visits every trip through the pit lane: lap_number (the in lap), t_in,
            t_out (null = never came back), seconds, state (verde, sc, vsc,
            vermelha), compound_before, compound_after, tyre_continues,
            kind: parada | passagem (all cars sent through the pit lane) |
            penalidade (drive-through or stop-and-go) | vermelha | garagem
            (longer than MAX_STOP_SECONDS) | abandono | largada_box
c_stops     c_pit_visits of kind ``parada`` only, plus median_seconds and
            delta_seconds (against the session median without red flags) and
            is_impossible (delta below -5 s in a session with MIN_STOPS
            stops or more: keep as a stop, drop from ranks)
c_results   R and S: driver_name, finishing_order, finishing_position,
            classified_position, is_classified, grid_position (0 -> null; a
            pit-lane start counts as the back of the field, wherever it qualified),
            status (raw), estado (terminou | abandonou | nao_largou |
            desclassificado), points, laps_completed, laps_down,
            race_seconds (winner's scale), behind_seconds, pit_lane_start,
            line_position (order across the line, null when retired or when
            the timing data stops early), penalty_seconds (official gap minus
            measured gap when over 1 s)
c_quali     gold_qualifying_result columns + gp, cod, equipe, real_grid
            (race grid), is_wet_session
c_track     session_slug, gp, session_code, estado (sc | vsc | vermelha |
            chuva), de, ate (leader laps), t_de, t_ate, t_restart. From race
            control; ``chuva`` from what tyres the field was on. For a red
            flag t_ate is the first car leaving the pits again
c_pace      R and S: pace_seconds (median clean lap + FUEL_PER_LAP for each
            lap done), behind_seconds, behind_fraction, pace_position, laps;
            at least MIN_PACE_LAPS clean laps (half of that in a sprint)

Rules are general; what is specific to one session lives in CLOCK_FIXES,
LAP_END_FIXES, START_FIXES and GP_OVERRIDES, each with its reason.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date, datetime
from pathlib import Path

import duckdb

# (session, driver) -> (seconds to subtract, why)
CLOCK_FIXES: dict[tuple[str, str], tuple[float, str]] = {
    ("2026-bahrain-grand-prix-r", "LEC"): (
        19.57,
        "his clock runs 19.57 s late from lap 1: every pit entry and the finish are off by it",
    ),
}

# (session, driver, lap) -> (end of the lap on the session clock, why)
LAP_END_FIXES: dict[tuple[str, str, int], tuple[float, str]] = {
    ("2026-dutch-grand-prix-r", "LIN", 3): (
        5406.6,
        "source ends it one lap late (last of the field); he ran 8th, just ahead of Gasly",
    ),
    ("2026-dutch-grand-prix-r", "LIN", 4): (
        5577.707,
        "source leaves 31.6 s for a next lap timed at 87.335 s; end = next end minus that time",
    ),
}

# session -> (lights out on the session clock, why)
START_FIXES: dict[str, tuple[float, str]] = {
    "2026-bahrain-grand-prix-r": (
        8741.4,
        "published lap 1 start is 19.3 s after the start implied by 21 cars' lap times",
    ),
}

# gp -> event fields the source gets wrong or tells incompletely
GP_OVERRIDES: dict[str, dict[str, str]] = {
    # Moved to Sepang in 2026; the source keeps the original country.
    "bahrain": {"pais": "Malásia", "cidade": "Sepang"},
}

# gp slug -> (name, short name). Slugs outside the 2026 calendar are here so
# a later season does not fall back to English.
GP_NAMES: dict[str, tuple[str, str]] = {
    "australian": ("GP da Austrália", "Austrália"),
    "chinese": ("GP da China", "China"),
    "japanese": ("GP do Japão", "Japão"),
    "miami": ("GP de Miami", "Miami"),
    "canadian": ("GP do Canadá", "Canadá"),
    "monaco": ("GP de Mônaco", "Mônaco"),
    "barcelona": ("GP de Barcelona", "Barcelona"),
    "austrian": ("GP da Áustria", "Áustria"),
    "british": ("GP da Inglaterra", "Inglaterra"),
    "belgian": ("GP da Bélgica", "Bélgica"),
    "hungarian": ("GP da Hungria", "Hungria"),
    "dutch": ("GP da Holanda", "Holanda"),
    "italian": ("GP da Itália", "Itália"),
    "spanish": ("GP da Espanha", "Espanha"),
    "azerbaijan": ("GP do Azerbaijão", "Azerbaijão"),
    "bahrain": ("GP do Bahrein", "Bahrein"),
    "singapore": ("GP de Singapura", "Singapura"),
    "united-states": ("GP dos Estados Unidos", "Estados Unidos"),
    "mexico-city": ("GP da Cidade do México", "México"),
    "sao-paulo": ("GP de São Paulo", "São Paulo"),
    "las-vegas": ("GP de Las Vegas", "Las Vegas"),
    "qatar": ("GP do Catar", "Catar"),
    "abu-dhabi": ("GP de Abu Dhabi", "Abu Dhabi"),
    "saudi-arabian": ("GP da Arábia Saudita", "Arábia Saudita"),
    "emilia-romagna": ("GP da Emilia-Romagna", "Emilia-Romagna"),
    "portuguese": ("GP de Portugal", "Portugal"),
    "turkish": ("GP da Turquia", "Turquia"),
    "french": ("GP da França", "França"),
    "german": ("GP da Alemanha", "Alemanha"),
    "south-african": ("GP da África do Sul", "África do Sul"),
}

COUNTRIES: dict[str, str] = {
    "Australia": "Austrália",
    "China": "China",
    "Japan": "Japão",
    "United States": "Estados Unidos",
    "Canada": "Canadá",
    "Monaco": "Mônaco",
    "Spain": "Espanha",
    "Austria": "Áustria",
    "United Kingdom": "Reino Unido",
    "Belgium": "Bélgica",
    "Hungary": "Hungria",
    "Netherlands": "Holanda",
    "Italy": "Itália",
    "Azerbaijan": "Azerbaijão",
    "Bahrain": "Bahrein",
    "Singapore": "Singapura",
    "Mexico": "México",
    "Brazil": "Brasil",
    "Qatar": "Catar",
    "United Arab Emirates": "Emirados Árabes Unidos",
    "Saudi Arabia": "Arábia Saudita",
    "Malaysia": "Malásia",
    "Portugal": "Portugal",
    "Turkey": "Turquia",
    "Türkiye": "Turquia",
    "France": "França",
    "Germany": "Alemanha",
    "South Africa": "África do Sul",
}

CITIES: dict[str, str] = {
    "Shanghai": "Xangai",
    "Miami Gardens": "Miami",
    "Monte Carlo": "Monte Carlo",
    "Budapest": "Budapeste",
    "Madrid": "Madri",
    "Marina Bay": "Singapura",
    "Mexico City": "Cidade do México",
    "Yas Marina": "Abu Dhabi",
    "Singapore": "Singapura",
}

# The timing feed drops these accents (and spells one of them both ways).
DRIVER_NAMES: dict[str, str] = {
    "Nico Hulkenberg": "Nico Hülkenberg",
    "Sergio Perez": "Sergio Pérez",
    "Rafael Camara": "Rafael Câmara",
}

FUEL_PER_LAP = 0.054
MIN_PACE_LAPS = 20
MAX_STOP_SECONDS = 240
IMPOSSIBLE_DELTA = -5
MIN_STOPS = 10  # below this a session median says nothing
SLICKS = ("SOFT", "MEDIUM", "HARD")
COMPOUNDS = (*SLICKS, "INTERMEDIATE", "WET")


def team_slug(name: str | None) -> str | None:
    """'Red Bull Racing' -> 'redbullracing'."""
    return re.sub(r"[^a-z0-9]", "", name.lower()) if name else None


def gp_slug(session_slug: str) -> str:
    """'2026-sao-paulo-grand-prix-r' -> 'sao-paulo'."""
    return re.sub(r"^\d{4}-|(-grand-prix)?-[a-z0-9]+$", "", session_slug)


def gp_name(gp: str, short: bool = False) -> str:
    fallback = gp.replace("-", " ").title()
    return GP_NAMES.get(gp, (f"GP de {fallback}", fallback))[int(short)]


def driver_name(name: str) -> tuple[str, str]:
    """(first name, surname), accents restored."""
    first, _, last = DRIVER_NAMES.get(name, name).partition(" ")
    return first, last or first


def jsonable(value):
    """Plain JSON types: NaN, NaT and NA become None, numpy scalars unwrap."""
    if value is None or isinstance(value, (str, bool, int)):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return int(value) if value.is_integer() else value
    if isinstance(value, dict):
        return {str(k): jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [jsonable(v) for v in value]
    if hasattr(value, "item"):
        return jsonable(value.item())
    if value != value:  # NaT
        return None
    if isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d")
    return None if str(value) == "<NA>" else str(value)


def write_js(path: str | Path, key: str, obj) -> int:
    """Write ``F1.data[key] = obj`` as a classic script. Returns its bytes."""
    body = json.dumps(jsonable(obj), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    # Safe inside a <script> element, and in engines older than ES2019.
    body = body.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    name = json.dumps(key)
    text = f"(window.F1=window.F1||{{}}).data=F1.data||{{}};F1.data[{name}]={body};\n"
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    data = text.encode("utf-8")
    path.write_bytes(data)
    return len(data)


EVENTS_SQL = """
CREATE TEMP TABLE c_events AS
WITH laps AS (
    SELECT session_slug, max(lap_number) AS last_data_lap,
           min(lap_start_seconds) FILTER (lap_number = 1) AS t0
    FROM silver_laps GROUP BY 1
), sessions AS (
    -- Sessions ingested before event.json existed have no silver_event row.
    SELECT p.session_slug, upper(split_part(p.session_slug, '-', -1)) AS session_code,
           e.round_number, e.event_name, e.official_event_name, e.country, e.location,
           coalesce(e.event_date, p.session_date) AS event_date
    FROM gold_session_profile p LEFT JOIN silver_event e USING (session_slug)
), res AS (
    SELECT session_slug, max(laps_completed) AS race_laps FROM silver_results GROUP BY 1
)
SELECT e.session_slug, gp_slug(e.session_slug) AS gp, e.session_code, e.round_number,
       e.event_name, gp_name(gp_slug(e.session_slug)) AS nome,
       gp_short(gp_slug(e.session_slug)) AS nome_curto, e.official_event_name AS oficial,
       event_field(gp_slug(e.session_slug), 'pais', e.country) AS pais,
       event_field(gp_slug(e.session_slug), 'cidade', e.location) AS cidade,
       e.event_date AS data, r.race_laps, l.last_data_lap,
       coalesce(e.session_code <> 'Q' AND l.last_data_lap < r.race_laps, FALSE) AS is_partial,
       bool_or(e.session_code = 'S') OVER (PARTITION BY gp_slug(e.session_slug)) AS has_sprint,
       coalesce(f.t0, l.t0) AS t0
FROM sessions e
LEFT JOIN laps l USING (session_slug)
LEFT JOIN res r USING (session_slug)
LEFT JOIN fix_start f USING (session_slug)
"""

LAPS_SQL = f"""
CREATE TEMP TABLE c_laps AS
WITH shifted AS (
    SELECT l.* REPLACE (
               coalesce(here.t, l.session_time_seconds - coalesce(f.shift, 0))
                   AS session_time_seconds,
               coalesce(before.t, l.lap_start_seconds - coalesce(f.shift, 0))
                   AS lap_start_seconds,
               l.pit_in_seconds - coalesce(f.shift, 0)       AS pit_in_seconds,
               l.pit_out_seconds - coalesce(f.shift, 0)      AS pit_out_seconds,
               CASE WHEN l.compound IN {COMPOUNDS} THEN l.compound END AS compound
           )
    FROM gold_representative_laps l LEFT JOIN fix_clock f USING (session_slug, driver_code)
    LEFT JOIN fix_lap here ON here.session_slug = l.session_slug
        AND here.driver_code = l.driver_code AND here.lap_number = l.lap_number
    LEFT JOIN fix_lap before ON before.session_slug = l.session_slug
        AND before.driver_code = l.driver_code AND before.lap_number = l.lap_number - 1
), ranked AS (
    SELECT s.* REPLACE (
               CASE WHEN s.position IS NULL THEN NULL
                    WHEN s.session_slug IN (SELECT session_slug FROM fix_clock
                                            UNION SELECT session_slug FROM fix_lap)
                    THEN rank() OVER (PARTITION BY s.session_slug, s.lap_number,
                                      s.position IS NULL ORDER BY s.session_time_seconds)
                    ELSE s.position END::INTEGER AS position,
               CASE WHEN s.lap_number = 1 THEN coalesce(e.t0, s.lap_start_seconds)
                    ELSE s.lap_start_seconds END AS lap_start_seconds
           ),
           e.gp, e.session_code, lower(s.driver_code) AS cod, team_slug(s.team_name) AS equipe,
           min(lap_time_seconds) OVER (PARTITION BY s.session_slug) AS session_best
    FROM shifted s JOIN c_events e USING (session_slug)
)
SELECT r.* EXCLUDE (session_best),
       session_time_seconds - lap_start_seconds AS elapsed_seconds,
       coalesce(t.is_wet_track, FALSE) AS is_wet_track,
       coalesce(session_code IN ('R', 'S') AND is_representative AND NOT is_reconstructed
           AND r.lap_number > 1 AND compound IN {SLICKS} AND NOT coalesce(t.is_wet_track, FALSE)
           AND lap_time_seconds < session_best * 1.07, FALSE) AS clean_race_lap
FROM ranked r LEFT JOIN gold_track_state t USING (session_slug, lap_number)
"""

# The same definition as gold_position_changes, on the corrected order.
CHANGES_SQL = """
CREATE TEMP TABLE c_changes AS
WITH ranked AS (
    SELECT session_slug, gp, session_code, driver_code, lap_number, position,
           is_in_lap OR is_out_lap AS in_pits,
           lag(position)   OVER w AS previous_position,
           lag(lap_number) OVER w AS previous_lap
    FROM c_laps WHERE position IS NOT NULL AND session_code IN ('R', 'S')
    WINDOW w AS (PARTITION BY session_slug, driver_code ORDER BY lap_number)
)
SELECT a.session_slug, a.gp, a.session_code, a.lap_number, a.driver_code AS passer,
       b.driver_code AS passed, b.previous_position::INTEGER AS position_taken,
       NOT (a.in_pits OR b.in_pits) AS is_on_track
FROM ranked a JOIN ranked b
  ON a.session_slug = b.session_slug AND a.lap_number = b.lap_number
WHERE a.previous_lap = a.lap_number - 1 AND b.previous_lap = b.lap_number - 1
  AND a.previous_position > b.previous_position AND a.position < b.position
"""

# Race control messages on the session clock. The offset between wall clock
# and session clock is constant within a session.
MESSAGES_SQL = """
CREATE TEMP TABLE c_messages AS
WITH clock AS (
    SELECT session_slug, median(epoch(lap_start_date) - lap_start_seconds) AS shift
    FROM silver_laps GROUP BY 1
), leader AS (
    SELECT session_slug, lap_number, min(session_time_seconds) AS t
    FROM c_laps WHERE position = 1 GROUP BY 1, 2
), timed AS (
    SELECT m.session_slug, e.gp, e.session_code, m.message, m.message_time,
           epoch(m.message_time) - c.shift AS t, e.last_data_lap
    FROM silver_race_control m JOIN clock c USING (session_slug)
    JOIN c_events e USING (session_slug)
)
SELECT t.* EXCLUDE (last_data_lap),
       least(t.last_data_lap,
             1 + (SELECT count(*) FROM leader l
                  WHERE l.session_slug = t.session_slug AND l.t < t.t))::INTEGER AS leader_lap
FROM timed t WHERE t.t IS NOT NULL
"""

VISITS_SQL = f"""
CREATE TEMP TABLE c_pit_visits AS
WITH trips AS (
    SELECT l.session_slug, l.gp, l.session_code, l.driver_code, l.cod, l.equipe,
           l.lap_number, l.pit_in_seconds AS t_in, n.pit_out_seconds AS t_out,
           n.pit_out_seconds - l.pit_in_seconds AS seconds,
           l.compound AS compound_before, n.compound AS compound_after,
           coalesce(l.compound = n.compound AND n.tyre_life = l.tyre_life + 1, FALSE)
               AS tyre_continues
    FROM c_laps l LEFT JOIN c_laps n
      ON n.session_slug = l.session_slug AND n.driver_code = l.driver_code
     AND n.lap_number = l.lap_number + 1
    WHERE l.pit_in_seconds IS NOT NULL AND l.session_code IN ('R', 'S')
), marked AS (
    SELECT v.*,
        coalesce((SELECT arg_max(k.estado, k.t_de) FROM c_track k
         WHERE k.session_slug = v.session_slug AND k.estado IN ('sc', 'vsc')
           AND v.t_in >= k.t_de AND v.t_in <= coalesce(k.t_ate, 1e9)), 'verde') AS moving_state,
        EXISTS (SELECT 1 FROM c_track k
         WHERE k.session_slug = v.session_slug AND k.estado = 'vermelha'
           AND v.t_in <= coalesce(k.t_restart, k.t_ate, 1e9)
           AND coalesce(v.t_out, v.t_in) >= k.t_de) AS under_red,
        EXISTS (SELECT 1 FROM through t
         WHERE t.session_slug = v.session_slug AND v.t_in >= t.t_de - 5
           AND v.t_in <= coalesce(t.t_ate, 1e9))
            AS sent_through,
        EXISTS (SELECT 1 FROM served p
         WHERE p.session_slug = v.session_slug AND p.driver_code = v.driver_code
           AND v.lap_number = p.lap_number) AS serving,
        median(v.seconds) OVER (PARTITION BY v.session_slug) AS usual
    FROM trips v
)
SELECT * EXCLUDE (moving_state, under_red, sent_through, serving, usual),
       CASE WHEN under_red THEN 'vermelha' ELSE moving_state END AS state,
       CASE WHEN t_out IS NULL THEN 'abandono'
            WHEN under_red THEN 'vermelha'
            WHEN sent_through AND (tyre_continues OR seconds < usual - 3) THEN 'passagem'
            WHEN serving THEN 'penalidade'
            WHEN seconds > {MAX_STOP_SECONDS} THEN 'garagem'
            ELSE 'parada' END AS kind
FROM marked
UNION ALL BY NAME
SELECT session_slug, gp, session_code, driver_code, cod, equipe, 0 AS lap_number,
       lap_start_seconds AS t_in, pit_out_seconds AS t_out,
       pit_out_seconds - lap_start_seconds AS seconds, compound AS compound_before,
       compound AS compound_after, TRUE AS tyre_continues, 'verde' AS state,
       'largada_box' AS kind
FROM c_laps WHERE lap_number = 1 AND pit_out_seconds IS NOT NULL AND session_code IN ('R', 'S')
"""

STOPS_SQL = f"""
CREATE TEMP TABLE c_stops AS
SELECT *, seconds - median_seconds AS delta_seconds,
       coalesce(seconds - median_seconds < {IMPOSSIBLE_DELTA} AND stops >= {MIN_STOPS}, FALSE)
           AS is_impossible
FROM (SELECT *, median(seconds) OVER (PARTITION BY session_slug) AS median_seconds,
             count(*) OVER (PARTITION BY session_slug) AS stops
      FROM c_pit_visits WHERE kind = 'parada')
"""

RESULTS_SQL = """
CREATE TEMP TABLE c_results AS
WITH last_lap AS (
    SELECT session_slug, driver_code, lap_number, session_time_seconds AS t
    FROM c_laps WHERE NOT is_reconstructed AND position IS NOT NULL
    QUALIFY row_number() OVER (PARTITION BY session_slug, driver_code
                               ORDER BY lap_number DESC) = 1
), base AS (
    SELECT c.*, e.gp, e.session_code, e.race_laps, e.is_partial, l.t, l.lap_number AS lap_seen,
           CASE WHEN c.classified_position = 'D' OR c.status = 'Disqualified'
                    THEN 'desclassificado'
                WHEN c.status = 'Did not start' OR c.classified_position = 'W'
                    THEN 'nao_largou'
                WHEN c.status = 'Retired' OR c.classified_position = 'R' THEN 'abandonou'
                ELSE 'terminou' END AS estado
    FROM gold_race_classification c JOIN c_events e USING (session_slug)
    LEFT JOIN last_lap l USING (session_slug, driver_code)
    WHERE e.session_code IN ('R', 'S')
), lined AS (
    SELECT *,
        CASE WHEN estado IN ('terminou', 'desclassificado') AND NOT is_partial AND t IS NOT NULL
             THEN row_number() OVER (
                 PARTITION BY session_slug,
                     estado IN ('terminou', 'desclassificado') AND t IS NOT NULL
                 ORDER BY lap_seen DESC, t) END::INTEGER AS line_position,
        CASE WHEN lap_seen = race_laps
             THEN t - min(t) FILTER (lap_seen = race_laps) OVER (PARTITION BY session_slug)
             END AS gap_on_road,
        first_value(t) OVER (PARTITION BY session_slug ORDER BY finishing_order) AS winner_t,
        count(*) FILTER (estado <> 'nao_largou') OVER (PARTITION BY session_slug) AS starters,
        EXISTS (SELECT 1 FROM c_pit_visits v WHERE v.session_slug = base.session_slug
                AND v.driver_code = base.driver_code AND v.kind = 'largada_box')
            AS pit_lane_start
    FROM base
), placed AS (
    SELECT *, count(*) FILTER (pit_lane_start) OVER (PARTITION BY session_slug) AS from_pits
    FROM lined
)
SELECT session_slug, gp, session_code, driver_code, lower(driver_code) AS cod, driver_name,
       team_name, team_slug(team_name) AS equipe, finishing_order, finishing_position,
       classified_position, is_classified,
       -- The source keeps the original slot of some cars that started from the pit lane.
       CASE WHEN pit_lane_start AND grid_position <= starters - from_pits THEN starters
            ELSE nullif(grid_position, 0) END::INTEGER AS grid_position,
       status, estado, points, laps_completed, laps_down,
       race_duration_seconds AS race_seconds,
       CASE WHEN laps_down = 0 AND estado = 'terminou' THEN gap_to_winner_seconds END
           AS behind_seconds,
       pit_lane_start, line_position,
       CASE WHEN estado = 'terminou' AND NOT is_partial AND laps_down = 0
             AND gap_to_winner_seconds - (t - winner_t) > 1
            THEN round(gap_to_winner_seconds - (t - winner_t), 3) END AS penalty_seconds
FROM placed
"""

QUALI_SQL = """
CREATE TEMP TABLE c_quali AS
SELECT q.*, e.gp, lower(q.driver_code) AS cod, team_slug(q.team_name) AS equipe,
       r.grid_position AS real_grid,
       coalesce((SELECT avg(is_wet_track::INT) > 0.5 FROM gold_track_state t
                 WHERE t.session_slug = q.session_slug), FALSE) AS is_wet_session
FROM gold_qualifying_result q JOIN c_events e USING (session_slug)
LEFT JOIN c_results r ON r.gp = e.gp AND r.session_code = 'R' AND r.driver_code = q.driver_code
WHERE e.session_code = 'Q'
"""

PACE_SQL = f"""
CREATE TEMP TABLE c_pace AS
WITH p AS (
    SELECT session_slug, gp, session_code, driver_code, cod, any_value(equipe) AS equipe,
           median(lap_time_seconds + {FUEL_PER_LAP} * (lap_number - 1)) AS pace_seconds,
           count(*) AS laps
    FROM c_laps WHERE clean_race_lap GROUP BY ALL
    HAVING count(*) >= CASE WHEN session_code = 'S' THEN {MIN_PACE_LAPS // 2}
                            ELSE {MIN_PACE_LAPS} END
)
SELECT *, pace_seconds - min(pace_seconds) OVER w AS behind_seconds,
       pace_seconds / min(pace_seconds) OVER w - 1 AS behind_fraction,
       rank() OVER (PARTITION BY session_slug ORDER BY pace_seconds)::INTEGER AS pace_position
FROM p WINDOW w AS (PARTITION BY session_slug)
"""


def _track_rows(con: duckdb.DuckDBPyConnection) -> tuple[list, list]:
    """SC, VSC, red flag and rain spells, and the 'all cars through' windows."""
    spells: list[tuple] = []
    through: list[tuple] = []
    events = con.execute(
        "SELECT session_slug, gp, session_code, last_data_lap FROM c_events"
        " WHERE session_code IN ('R', 'S')"
    ).fetchall()
    for slug, gp, code, last_lap in events:
        messages = con.execute(
            "SELECT upper(message), t, leader_lap FROM c_messages WHERE session_slug = ?"
            " ORDER BY t",
            [slug],
        ).fetchall()
        exits = [
            row[0]
            for row in con.execute(
                "SELECT pit_out_seconds FROM c_laps WHERE session_slug = ?"
                " AND pit_out_seconds IS NOT NULL ORDER BY 1",
                [slug],
            ).fetchall()
        ]
        active: dict | None = None
        passing: float | None = None

        def close(t: float | None, lap: int, keep=(slug, gp, code)) -> None:
            nonlocal active
            if active:
                spells.append(
                    (*keep, active["estado"], active["de"], max(active["de"], lap),
                     active["t"], t, None)
                )
                active = None

        for i, (text, t, lap) in enumerate(messages):
            if text.startswith("SAFETY CAR DEPLOYED"):
                last = spells[-1] if spells else None
                if active and active["estado"] == "sc":
                    continue
                if active:
                    close(t, lap - 1)
                elif last and last[0] == slug and last[3] == "sc" and last[5] >= lap:
                    # Called in and sent straight out again: one spell.
                    spells.pop()
                    active = {"estado": "sc", "de": last[4], "t": last[6]}
                    continue
                active = {"estado": "sc", "de": lap, "t": t}
            elif text.startswith("VSC DEPLOYED"):
                if not active:
                    active = {"estado": "vsc", "de": lap, "t": t}
            elif text.startswith("SAFETY CAR IN THIS LAP") or text.startswith("VSC ENDING"):
                close(t, lap)
            elif text.startswith("RED FLAG"):
                close(t, lap)
                resume = next(
                    (m[1] for m in messages[i:] if "WILL RESUME AT" in m[0]), t + 600
                )
                t_exit = next((x for x in exits if x > resume), None)
                restart = next(
                    (
                        m[1]
                        for m in messages[i:]
                        if m[1] > resume
                        and m[0].startswith(("STANDING START", "ROLLING START"))
                    ),
                    t_exit,
                )
                spells.append((slug, gp, code, "vermelha", lap, lap, t, t_exit, restart))
            if text.startswith("ALL CARS THROUGH THE PIT LANE"):
                passing = t if passing is None else passing
            elif passing is not None and text.startswith(
                ("SAFETY CAR WILL USE START", "SAFETY CAR IN THIS LAP", "RED FLAG",
                 "ALL CARS USE START")
            ):
                through.append((slug, passing, t))
                passing = None
        close(None, last_lap)
        if passing is not None:
            through.append((slug, passing, None))
        wet = [
            row[0]
            for row in con.execute(
                "SELECT DISTINCT lap_number FROM c_laps WHERE session_slug = ? AND is_wet_track"
                " ORDER BY 1",
                [slug],
            ).fetchall()
        ]
        start = previous = None
        for lap in [*wet, None]:
            if start is not None and (lap is None or lap > previous + 2):
                spells.append((slug, gp, code, "chuva", start, previous, None, None, None))
                start = None
            if start is None:
                start = lap
            previous = lap
    return spells, through


def _served_rows(con: duckdb.DuckDBPyConnection) -> list[tuple]:
    """Which in lap served each drive-through or stop-and-go.

    The trip lies between the penalty being announced and being reported as
    served; of several, the shortest is the one without a tyre change.
    """
    rows = []
    pattern = re.compile(r"(DRIVE[ -]THROUGH|STOP[ -]AND[ -]GO) PENALTY FOR CAR \d+ \((\w+)\)")
    given: dict[tuple[str, str, str], float] = {}
    for slug, text, t in con.execute(
        "SELECT session_slug, upper(message), t FROM c_messages ORDER BY session_slug, t"
    ).fetchall():
        match = pattern.search(text)
        if not match:
            continue
        key = (slug, match[1], match[2])
        if "PENALTY SERVED" not in text:
            given[key] = t
            continue
        found = con.execute(
            "SELECT l.lap_number FROM c_laps l JOIN c_laps n"
            " ON n.session_slug = l.session_slug AND n.driver_code = l.driver_code"
            " AND n.lap_number = l.lap_number + 1"
            " WHERE l.session_slug = ? AND l.driver_code = ? AND l.pit_in_seconds > ?"
            " AND n.pit_out_seconds < ? AND l.compound IS NOT DISTINCT FROM n.compound"
            " ORDER BY n.pit_out_seconds - l.pit_in_seconds LIMIT 1",
            [slug, match[2], given.get(key, t - 600), t + 5],
        ).fetchone()
        if found:
            rows.append((slug, match[2], found[0]))
    return rows


def _fill(con: duckdb.DuckDBPyConnection, ddl: str, rows: list[tuple]) -> None:
    con.execute(f"CREATE TEMP TABLE {ddl}")
    if rows:
        name = ddl.split("(")[0].strip()
        con.executemany(f"INSERT INTO {name} VALUES ({', '.join('?' * len(rows[0]))})", rows)


def open_clean(db_path: str | Path = "data/warehouse.duckdb") -> duckdb.DuckDBPyConnection:
    """In-memory connection over ``db_path`` with the ``c_*`` tables built."""
    con = duckdb.connect(":memory:")
    location = str(db_path).replace("'", "''")
    con.execute(f"ATTACH '{location}' AS wh (READ_ONLY)")
    for (table,) in con.execute(
        "SELECT table_name FROM duckdb_tables() WHERE database_name = 'wh'"
    ).fetchall():
        con.execute(f'CREATE TEMP VIEW "{table}" AS SELECT * FROM wh."{table}"')

    def event_field(gp: str, field: str, value: str | None) -> str | None:
        names = COUNTRIES if field == "pais" else CITIES
        return GP_OVERRIDES.get(gp, {}).get(field) or names.get(value, value)

    text = "VARCHAR"
    null = {"null_handling": "special"}
    con.create_function("team_slug", team_slug, [text], text, **null)
    con.create_function("gp_slug", gp_slug, [text], text)
    con.create_function("gp_name", lambda gp: gp_name(gp), [text], text)
    con.create_function("gp_short", lambda gp: gp_name(gp, True), [text], text)
    con.create_function("event_field", event_field, [text, text, text], text, **null)

    _fill(con, "fix_clock (session_slug VARCHAR, driver_code VARCHAR, shift DOUBLE)",
          [(*key, value[0]) for key, value in CLOCK_FIXES.items()])
    _fill(con, "fix_lap (session_slug VARCHAR, driver_code VARCHAR, lap_number INTEGER, t DOUBLE)",
          [(*key, value[0]) for key, value in LAP_END_FIXES.items()])
    _fill(con, "fix_start (session_slug VARCHAR, t0 DOUBLE)",
          [(key, value[0]) for key, value in START_FIXES.items()])
    for sql in (EVENTS_SQL, LAPS_SQL, CHANGES_SQL, MESSAGES_SQL):
        con.execute(sql)
    spells, through = _track_rows(con)
    _fill(con, "c_track (session_slug VARCHAR, gp VARCHAR, session_code VARCHAR,"
          " estado VARCHAR, de INTEGER, ate INTEGER, t_de DOUBLE, t_ate DOUBLE,"
          " t_restart DOUBLE)", spells)
    _fill(con, "through (session_slug VARCHAR, t_de DOUBLE, t_ate DOUBLE)", through)
    _fill(con, "served (session_slug VARCHAR, driver_code VARCHAR, lap_number INTEGER)",
          _served_rows(con))
    for sql in (VISITS_SQL, STOPS_SQL, RESULTS_SQL, QUALI_SQL, PACE_SQL):
        con.execute(sql)
    return con

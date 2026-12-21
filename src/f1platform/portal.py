"""The season pages of the site: the front page, the drivers, one page per driver.

The session pages (report.py) answer "what happened in this race". These pages
answer "how did the season go", from the gold_season_* tables that season.py
builds. Every number is read from the warehouse; the only thing fetched from
outside is each driver's photo, once, into a local cache -- and a page whose
photo could not be fetched draws a badge in the team colour instead.
"""

from __future__ import annotations

import base64
import logging
import urllib.request
from pathlib import Path

import duckdb

from f1platform.report import (
    COMPOUND_COLOURS,
    COMPOUND_NAMES,
    HOVER_HINT,
    PAGE_SCRIPT,
    STYLE,
    UNKNOWN_COLOUR,
    brand_bar,
    esc,
    grouped_sessions,
    index_page,
    plural,
    tip,
    tyre_badge,
)

LOGGER = logging.getLogger("f1platform.portal")

SEASON_TABLES = ("gold_season_driver_standings", "gold_season_team_standings")


# --------------------------------------------------------------------------
# reading the warehouse
# --------------------------------------------------------------------------

def has_season(connection: duckdb.DuckDBPyConnection) -> bool:
    names = {row[0] for row in connection.execute(
        "SELECT table_name FROM duckdb_tables() WHERE schema_name = 'main'"
    ).fetchall()}
    return all(table in names for table in SEASON_TABLES)


def has_table(connection: duckdb.DuckDBPyConnection, name: str) -> bool:
    return bool(connection.execute(
        "SELECT count(*) FROM duckdb_tables() WHERE table_name = ?", [name]
    ).fetchone()[0])


def driver_info(connection: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    """Name, number, team and colour of each driver, as of their last session."""
    rows = connection.execute(
        """
        SELECT r.driver_code, r.driver_name, r.driver_number, r.team_name,
               r.team_colour, r.country_code
        FROM silver_results AS r
        JOIN gold_session_profile AS p USING (session_slug)
        QUALIFY row_number() OVER (
            PARTITION BY r.driver_code ORDER BY p.session_date DESC NULLS LAST
        ) = 1
        """
    ).fetchall()
    return {
        code: {"code": code, "name": name, "number": number, "team": team,
               "colour": f"#{colour}" if colour else UNKNOWN_COLOUR,
               "country": country}
        for code, name, number, team, colour, country in rows
    }


def driver_table(connection: duckdb.DuckDBPyConnection) -> list[dict]:
    """The final championship, one row per driver, with the season's counts."""
    rows = connection.execute(
        """
        WITH last AS (
            SELECT * FROM gold_season_driver_standings
            QUALIFY row_number() OVER (
                PARTITION BY driver_code ORDER BY round_number DESC) = 1
        ), finishes AS (
            SELECT driver_code,
                   count(*) FILTER (WHERE finish_position <= 3) AS podiums,
                   min(finish_position) AS best_finish,
                   avg(finish_position) AS average_finish,
                   sum(race_gain) AS positions_gained,
                   count(finish_position) AS finishes
            FROM gold_season_position_gains GROUP BY driver_code
        ), poles AS (
            SELECT winner AS driver_code, count(*) AS poles
            FROM gold_session_profile WHERE session_kind = 'qualifying'
            GROUP BY winner
        )
        SELECT l.standing, l.driver_code, l.driver_name, l.team_name,
               l.total_points, l.wins, coalesce(f.podiums, 0),
               coalesce(p.poles, 0), f.best_finish, f.average_finish,
               f.positions_gained, coalesce(f.finishes, 0)
        FROM last AS l
        LEFT JOIN finishes AS f USING (driver_code)
        LEFT JOIN poles AS p USING (driver_code)
        ORDER BY l.total_points DESC, l.wins DESC, l.driver_code
        """
    ).fetchall()
    keys = ("standing", "code", "name", "team", "points", "wins", "podiums",
            "poles", "best_finish", "average_finish", "gained", "finishes")
    table = [dict(zip(keys, row, strict=True)) for row in rows]
    # a driver who left mid-season keeps the standing of his last round;
    # the final order is by points
    for position, row in enumerate(table, start=1):
        row["standing"] = position
    return table


def laps_led(connection: duckdb.DuckDBPyConnection) -> dict[str, int]:
    """Laps completed in P1, grands prix only (sprints left out)."""
    if not has_table(connection, "silver_laps"):
        return {}
    rows = connection.execute(
        "SELECT driver_code, count(*) FROM silver_laps "
        "WHERE position = 1 AND lower(session_slug) LIKE '%-r' GROUP BY driver_code"
    ).fetchall()
    return {code: int(count) for code, count in rows}


def team_table(connection: duckdb.DuckDBPyConnection) -> list[dict]:
    rows = connection.execute(
        """
        SELECT standing, team_name, total_points, wins
        FROM gold_season_team_standings
        QUALIFY row_number() OVER (
            PARTITION BY team_name ORDER BY round_number DESC) = 1
        ORDER BY standing
        """
    ).fetchall()
    return [dict(zip(("standing", "team", "points", "wins"), row, strict=True)) for row in rows]


def points_by_round(connection: duckdb.DuckDBPyConnection) -> dict[str, list]:
    """Each driver's running total after every round: (round, event, total)."""
    series: dict[str, list] = {}
    for code, number, event, total in connection.execute(
        "SELECT driver_code, round_number, event_name, total_points "
        "FROM gold_season_driver_standings ORDER BY round_number"
    ).fetchall():
        series.setdefault(code, []).append((number, event, total))
    return series


def driver_rounds(connection: duckdb.DuckDBPyConnection, code: str) -> list[dict]:
    rows = connection.execute(
        """
        SELECT s.round_number, s.event_name, s.round_points, s.total_points,
               s.standing, s.has_sprint, g.grid_position, g.finish_position,
               g.race_gain, s.team_name
        FROM gold_season_driver_standings AS s
        LEFT JOIN gold_season_position_gains AS g
          USING (round_number, driver_code)
        WHERE s.driver_code = ?
        ORDER BY s.round_number
        """,
        [code],
    ).fetchall()
    keys = ("round", "event", "points", "total", "standing", "sprint", "grid",
            "finish", "gain", "team")
    return [dict(zip(keys, row, strict=True)) for row in rows]


def teammate_rows(connection: duckdb.DuckDBPyConnection, code: str) -> list[tuple]:
    if not has_table(connection, "gold_season_teammates"):
        return []
    return connection.execute(
        "SELECT teammate_code, quali_ahead, quali_duels, race_ahead, race_duels, "
        "median_race_pace_delta_seconds FROM gold_season_teammates "
        "WHERE driver_code = ? ORDER BY quali_duels DESC",
        [code],
    ).fetchall()


def reliability_of(connection: duckdb.DuckDBPyConnection, code: str) -> tuple | None:
    if not has_table(connection, "gold_season_reliability"):
        return None
    return connection.execute(
        "SELECT starts, classified, retirements, did_not_start, laps_completed "
        "FROM gold_season_reliability WHERE driver_code = ? LIMIT 1", [code]
    ).fetchone()


def hat_tricks(connection: duckdb.DuckDBPyConnection) -> dict[str, list[tuple]]:
    """Grands prix won from pole with the fastest lap, by driver.

    Each item is (round, event, grand_chelem): a Grand Chelem also led every
    lap of the race.
    """
    if not (has_table(connection, "gold_fastest_lap") and has_table(connection, "silver_laps")):
        return {}
    rows = connection.execute(
        """
        WITH races AS (
            SELECT round_number, event_name, session_slug, winner, race_laps
            FROM gold_session_profile WHERE lower(session_slug) LIKE '%-r'
        ), poles AS (
            SELECT round_number, winner AS pole FROM gold_session_profile
            WHERE lower(session_slug) LIKE '%-q'
        ), led AS (
            SELECT session_slug, driver_code, count(*) AS laps FROM silver_laps
            WHERE position = 1 GROUP BY ALL
        )
        SELECT r.round_number, r.event_name, r.winner,
               coalesce(l.laps, 0) >= r.race_laps AS grand_chelem
        FROM races r
        JOIN poles p USING (round_number)
        JOIN gold_fastest_lap f ON f.session_slug = r.session_slug
        LEFT JOIN led l ON l.session_slug = r.session_slug AND l.driver_code = r.winner
        WHERE r.winner = p.pole AND r.winner = f.driver_code
        ORDER BY r.round_number
        """
    ).fetchall()
    tricks: dict[str, list[tuple]] = {}
    for number, event, code, slam in rows:
        tricks.setdefault(code, []).append((number, event, bool(slam)))
    return tricks


def driver_sprints(connection: duckdb.DuckDBPyConnection, code: str) -> list[tuple]:
    """(round, event, grid, finish or status, points) of each sprint the driver ran."""
    return connection.execute(
        """
        SELECT e.round_number, e.event_name, nullif(r.grid_position, 0),
               CASE WHEN r.is_classified THEN r.finishing_order END, r.status, r.points
        FROM silver_results r JOIN silver_event e USING (session_slug)
        WHERE upper(e.session_code) = 'S' AND r.driver_code = ?
        ORDER BY e.round_number
        """,
        [code],
    ).fetchall()


def season_facts(connection: duckdb.DuckDBPyConnection,
                 info: dict | None = None) -> list[tuple[str, str, str, str]]:
    """(label, value, who, detail) for the highlight cards. Each one only if the
    table behind it is there."""
    info = info or {}

    def name(code: str) -> str:
        return info.get(code, {}).get("name", code)

    facts = []
    busiest = connection.execute(
        # grands prix only, per lap: a 19-lap sprint and a 70-lap race are not
        # comparable by their totals
        "SELECT event_name, on_track_position_changes, race_laps FROM gold_session_profile "
        "WHERE lower(session_slug) LIKE '%-r' AND on_track_position_changes IS NOT NULL "
        "AND race_laps > 0 ORDER BY on_track_position_changes / race_laps DESC LIMIT 1"
    ).fetchone()
    if busiest:
        facts.append(("Corrida mais movimentada",
                      f"{busiest[1] / busiest[2]:.1f} por volta".replace(".", ","),
                      busiest[0], f"{int(busiest[1])} trocas de posição em pista"))
    if has_table(connection, "gold_season_pit_stops"):
        crew = connection.execute(
            # Pit lanes differ in length: each stop is set against its round's
            # median. A team's median over the year shows the crew, where one
            # record stop shows luck (or a stop made under a red flag).
            f"SELECT team_name, median(delta_to_round_median_seconds), count(*) "
            f"FROM gold_season_pit_stops p WHERE {red_flag_filter(connection, 'p')} "
            f"GROUP BY team_name HAVING count(*) >= 5 ORDER BY 2 LIMIT 1"
        ).fetchone()
        if crew:
            facts.append(("Equipe mais rápida nos boxes",
                          f"{crew[1]:+.1f} s".replace(".", ",").replace("-", "−"),
                          crew[0], f"mediana de {int(crew[2])} paradas contra a média da etapa"))
    if has_table(connection, "gold_season_reliability"):
        solid = connection.execute(
            "SELECT team_name, sum(classified), sum(starts) FROM gold_season_reliability "
            "WHERE starts > 0 GROUP BY team_name "
            "ORDER BY sum(classified) / sum(starts) DESC, sum(starts) DESC LIMIT 1"
        ).fetchone()
        if solid:
            facts.append(("Equipe mais confiável", f"{int(solid[1])}/{int(solid[2])}",
                          solid[0], "largadas que terminaram a corrida"))
    tricks = hat_tricks(connection)
    if tricks:
        code, items = max(tricks.items(), key=lambda pair: (len(pair[1]), pair[0]))
        slams = sum(1 for item in items if item[2])
        detail = "pole, vitória e volta mais rápida"
        if slams:
            detail += f" · {plural(slams, 'Grand Chelem', 'Grand Chelems')}"
        facts.append(("Mais hat-tricks", str(len(items)), name(code), detail))
    return facts


# --------------------------------------------------------------------------
# photos
# --------------------------------------------------------------------------

def headshot_urls(bronze_dir: Path) -> dict[str, str]:
    """Each driver's photo address, as FastF1 recorded it in the bronze layer."""
    files = sorted(bronze_dir.glob("*/results.parquet"))
    if not files:
        return {}
    connection = duckdb.connect()
    try:
        rows = connection.execute(
            "SELECT Abbreviation, HeadshotUrl FROM read_parquet(?, union_by_name=true) "
            "WHERE HeadshotUrl IS NOT NULL AND HeadshotUrl <> ''",
            [[str(path) for path in files]],
        ).fetchall()
    except duckdb.Error:
        return {}
    finally:
        connection.close()
    return dict(rows)


def load_photos(codes: list[str], bronze_dir: Path, cache_dir: Path,
                download: bool = True) -> dict[str, str]:
    """data: URIs for the drivers whose photo is cached or can be fetched.

    Fetched once: later builds read the cache and need no network.
    """
    urls = headshot_urls(bronze_dir) if download else {}
    photos = {}
    for code in codes:
        path = cache_dir / f"{code}.png"
        if not path.exists() and str(urls.get(code, "")).startswith("http"):
            try:
                with urllib.request.urlopen(urls[code], timeout=15) as response:
                    data = response.read()
                cache_dir.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
            except (OSError, ValueError) as error:
                LOGGER.warning("photo of %s not fetched: %s", code, error)
        if path.exists():
            photos[code] = ("data:image/png;base64,"
                            + base64.b64encode(path.read_bytes()).decode("ascii"))
    return photos


def avatar(code: str, info: dict, photos: dict[str, str], size: str = "") -> str:
    colour = info.get(code, {}).get("colour", UNKNOWN_COLOUR)
    klass = f"avatar {size}".strip()
    if code in photos:
        return (f"<span class='{klass}' style='--team:{colour}'>"
                f"<img src='{photos[code]}' alt='{esc(code)}'></span>")
    number = info.get(code, {}).get("number")
    return (f"<span class='{klass} badge' style='--team:{colour}'>"
            f"<b>{esc(number or '')}</b><i>{esc(code)}</i></span>")


# --------------------------------------------------------------------------
# pieces
# --------------------------------------------------------------------------

def is_grand_prix(item: dict) -> bool:
    """The Sunday race; sprints share session_kind 'race' but end in -s."""
    return item["slug"].lower().endswith("-r")


def driver_href(code: str) -> str:
    return f"piloto-{code.lower()}.html"


def page(title: str, body: str, sessions: list[dict], active: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<style>{STYLE}{PORTAL_STYLE}</style>
</head>
<body class="portal">
{brand_bar(sessions, None, active)}
{body}
<div id="tip" role="tooltip"></div>
<script id="tooltip">{PAGE_SCRIPT}</script>
</body>
</html>
"""


FOOTER = ("<footer>Não oficial. Sem vínculo com a Formula 1. Gerado por "
          "f1-live-data-platform a partir da cronometragem. Fotos: Formula 1, "
          "uso pessoal.</footer>")


def points_chart(series: dict[str, list], codes: list[str], info: dict,
                 highlight: str | None = None) -> str:
    """Running points after each round, one line per driver."""
    rounds = sorted({point[0] for code in codes for point in series.get(code, [])})
    if len(rounds) < 2:
        return ""
    top = max(point[2] for code in codes for point in series.get(code, [])) or 1
    width, height, left, right, top_pad, bottom = 940, 340, 44, 70, 16, 30
    x_of = {number: left + (width - left - right) * index / (len(rounds) - 1)
            for index, number in enumerate(rounds)}

    def y(value: float) -> float:
        return top_pad + (height - top_pad - bottom) * (1 - value / top)

    parts = [f"<svg class='focusable' viewBox='0 0 {width} {height}' role='img' "
             "aria-label='Pontos acumulados por etapa'>"]
    step = 100 if top > 250 else 50
    for value in range(0, int(top) + 1, step):
        parts.append(f"<line x1='{left}' x2='{width - right}' y1='{y(value):.1f}' "
                     f"y2='{y(value):.1f}' stroke='#ececf0'/>"
                     f"<text class='tick' x='{left - 6}' y='{y(value) + 4:.1f}' "
                     f"text-anchor='end'>{value}</text>")
    for number in rounds:
        parts.append(f"<text class='tick' x='{x_of[number]:.1f}' y='{height - 10}' "
                     f"text-anchor='middle'>{number}</text>")
    seen_teams: set[str] = set()
    dashed = set()
    for code in codes:
        team = info.get(code, {}).get("team", "")
        if team in seen_teams:
            dashed.add(code)
        seen_teams.add(team)
    # end labels pushed apart so close finishers stay readable
    ends = sorted((y(series[code][-1][2]), code) for code in codes if series.get(code))
    label_y: dict[str, float] = {}
    previous = -100.0
    for value, code in ends:
        previous = max(value, previous + 13)
        label_y[code] = previous
    for code in reversed(codes):
        points = series.get(code, [])
        if not points:
            continue
        colour = info.get(code, {}).get("colour", UNKNOWN_COLOUR)
        dash = " stroke-dasharray='6 4'" if code in dashed else ""
        if highlight and code != highlight:
            colour, opacity, stroke = "#c4c4cc", ".7", 1.6
        else:
            opacity, stroke = "1", 2.6
        path = " ".join(f"{'M' if index == 0 else 'L'}{x_of[n]:.1f},{y(total):.1f}"
                        for index, (n, _event, total) in enumerate(points))
        parts.append(f"<path d='{path}' fill='none' stroke='{colour}' "
                     f"stroke-width='{stroke}' opacity='{opacity}'{dash} "
                     f"data-d='{esc(code)}'/>")
        for n, event, total in points:
            parts.append(
                f"<circle cx='{x_of[n]:.1f}' cy='{y(total):.1f}' r='7' "
                f"fill='transparent' data-d='{esc(code)}' "
                f"{tip(code, 'Etapa ' + str(n) + ' · ' + event, format(total, 'g') + ' pontos')}/>"
            )
        last = points[-1]
        parts.append(f"<text class='series-label' x='{x_of[last[0]] + 6:.1f}' "
                     f"y='{label_y[code] + 4:.1f}' fill='{colour}' "
                     f"data-d='{esc(code)}'>{esc(code)}</text>")
    parts.append("</svg>")
    return "".join(parts)


def standings_table(drivers: list[dict], info: dict, photos: dict) -> str:
    rows = []
    for row in drivers:
        code = row["code"]
        colour = info.get(code, {}).get("colour", UNKNOWN_COLOUR)
        rows.append(
            f"<tr><td class='pos'>{row['standing']}</td>"
            f"<td><a class='driver-cell' href='{driver_href(code)}'>"
            f"{avatar(code, info, photos, 'xs')}<span><b>{esc(row['name'])}</b>"
            f"<small><i class='swatch' style='background:{colour}'></i>"
            f"{esc(row['team'])}</small></span></a></td>"
            f"<td class='num'>{row['wins']}</td><td class='num'>{row['podiums']}</td>"
            f"<td class='num'>{row['poles']}</td>"
            f"<td class='num'><b>{row['points']:g}</b></td></tr>"
        )
    return ("<table class='data standings'><thead><tr><th>Pos</th><th>Piloto</th>"
            "<th class='num'>Vitórias</th><th class='num'>Pódios</th>"
            "<th class='num'>Poles</th><th class='num'>Pontos</th></tr></thead>"
            f"<tbody>{''.join(rows)}</tbody></table>")


def teams_table(teams: list[dict], team_colour: dict[str, str]) -> str:
    top = max((team["points"] for team in teams), default=0) or 1
    rows = "".join(
        f"<div class='team-row'><span class='team-pos'>{team['standing']}</span>"
        f"<span class='team-label'><i class='swatch' style='background:"
        f"{team_colour.get(team['team'], UNKNOWN_COLOUR)}'></i>{esc(team['team'])}</span>"
        f"<span class='bar-track'><i style='width:{team['points'] / top * 100:.1f}%;"
        f"background:{team_colour.get(team['team'], UNKNOWN_COLOUR)}'></i></span>"
        f"<span class='team-points'>{team['points']:g}</span></div>"
        for team in teams
    )
    return f"<div class='bars teams'>{rows}</div>"


def leader_card(label: str, row: dict, key: str, unit_one: str, unit_many: str,
                info: dict, photos: dict) -> str:
    code = row["code"]
    return (f"<a class='leader' href='{driver_href(code)}'>"
            f"{avatar(code, info, photos, 'sm')}<span><small>{esc(label)}</small>"
            f"<b>{esc(row['name'])}</b>"
            f"<em>{plural(int(row[key]), unit_one, unit_many)}</em></span></a>")


# --------------------------------------------------------------------------
# pages
# --------------------------------------------------------------------------

def season_page(connection, sessions, info, photos) -> str:
    drivers = driver_table(connection)
    teams = team_table(connection)
    series = points_by_round(connection)
    team_colour = {item["team"]: item["colour"] for item in info.values()}
    champion = drivers[0]
    runner_up = drivers[1] if len(drivers) > 1 else None
    champion_team = teams[0] if teams else None
    rounds = max((point[0] for points in series.values() for point in points), default=0)
    years = sorted({item["year"] for item in sessions if item["year"]})
    season = " / ".join(years)
    colour = info.get(champion["code"], {}).get("colour", UNKNOWN_COLOUR)
    margin = (f"{champion['points'] - runner_up['points']:g} pontos à frente de "
              f"{runner_up['name']}" if runner_up else "")

    team_drivers = [row for row in drivers if row["team"] == (champion_team or {}).get("team")]
    team_block = ""
    if champion_team:
        tcolour = team_colour.get(champion_team["team"], UNKNOWN_COLOUR)
        faces = "".join(avatar(row["code"], info, photos, "sm") for row in team_drivers)
        team_block = (
            f"<div class='champ-team' style='--team:{tcolour}'>"
            "<small>Campeã de construtores</small>"
            f"<b>{esc(champion_team['team'])}</b>"
            f"<span>{champion_team['points']:g} pontos · "
            f"{plural(int(champion_team['wins']), 'vitória', 'vitórias')}</span>"
            f"<div class='faces'>{faces}</div></div>"
        )

    led = laps_led(connection)
    for row in drivers:
        row["led"] = led.get(row["code"], 0)
    by = {key: max(drivers, key=lambda row, key=key: (row[key] or 0))
          for key in ("wins", "podiums", "poles", "led")}
    leaders = "".join((
        leader_card("Mais vitórias", by["wins"], "wins", "vitória", "vitórias", info, photos),
        leader_card("Mais poles", by["poles"], "poles", "pole", "poles", info, photos),
        leader_card("Mais pódios", by["podiums"], "podiums", "pódio", "pódios", info, photos),
        leader_card("Mais voltas na liderança", by["led"], "led", "volta",
                    "voltas", info, photos),
    ))
    facts = "".join(
        f"<div class='fact'><small>{esc(label)}</small><b>{esc(value)}</b>"
        f"<span>{esc(who)}</span><em>{esc(detail)}</em></div>"
        for label, value, who, detail in season_facts(connection, info)
    )

    winners = []
    for event, items in grouped_sessions(sessions):
        # the grand prix itself: a sprint is a 'race' too, and comes first
        race = next((item for item in items if is_grand_prix(item)), None)
        if not race or not race["winner"]:
            continue
        winner = race["winner"]
        label = tip(event, "Vencedor: " + winner)
        round_text = f"R{race['round']}" if race.get("round") else ""
        winners.append(
            f"<a class='winner' href='{esc(race['slug'])}.html' {label}>"
            f"{avatar(winner, info, photos, 'sm')}"
            f"<span class='winner-round'>{esc(round_text)}</span>"
            f"<span class='winner-gp'>{esc(race['event'].replace(' Grand Prix', ''))}</span>"
            f"<b>{esc(race['winner'])}</b></a>"
        )
    winners.reverse()

    top_codes = [row["code"] for row in drivers[:6]]
    body = f"""
<section class="hero champion-hero" style="--team:{colour}">
<div class="hero-in champion">
<div class="champ-photo">{avatar(champion['code'], info, photos, 'xl')}</div>
<div class="champ-text">
<p class="eyebrow">Temporada {esc(season)} · {rounds} etapas · encerrada</p>
<p class="champ-label">Campeão mundial</p>
<h1>{esc(champion['name'])}</h1>
<p class="lead">{esc(champion['team'])} · {esc(margin)}</p>
<div class="kpis">
<div class='kpi'><b>{champion['points']:g}</b><span>pontos</span></div>
<div class='kpi'><b>{champion['wins']}</b><span>vitórias</span></div>
<div class='kpi'><b>{champion['podiums']}</b><span>pódios</span></div>
<div class='kpi'><b>{champion['poles']}</b><span>poles</span></div>
</div>
<p class="hero-actions">
<a class="btn" href="{driver_href(champion['code'])}">Ver a temporada dele</a>
<a class="btn ghost" href="corridas.html">Todas as corridas</a></p>
</div>
{team_block}
</div></section>
<main>
<h2>Destaques da temporada</h2>
<div class="leaders">{leaders}</div>
<div class="facts">{facts}</div>
<h2>A disputa, etapa por etapa</h2>
<p class="note">Pontos acumulados dos seis primeiros. Linhas tracejadas são o
segundo piloto da mesma equipe. Passe o mouse para ver cada etapa.</p>
{points_chart(series, top_codes, info)}
<div class="two-col standings-grid">
<section><h2>Pilotos</h2>{standings_table(drivers, info, photos)}</section>
<section><h2>Construtores</h2>{teams_table(teams, team_colour)}</section>
</div>
<h2>Vencedores de cada GP</h2>
<div class="winners">{''.join(winners)}</div>
{FOOTER}
</main>"""
    return page(f"F1 {season} — Temporada", body, sessions, "temporada")


def drivers_page(connection, sessions, info, photos) -> str:
    drivers = driver_table(connection)
    cards = []
    for row in drivers:
        code = row["code"]
        colour = info.get(code, {}).get("colour", UNKNOWN_COLOUR)
        number = info.get(code, {}).get("number")
        cards.append(
            f"<a class='driver-card' href='{driver_href(code)}' style='--team:{colour}'>"
            f"<span class='driver-pos'>P{row['standing']}</span>"
            f"<span class='driver-number'>{esc(number or '')}</span>"
            f"{avatar(code, info, photos, 'lg')}"
            f"<span class='driver-name'><b>{esc(row['name'])}</b>"
            f"<small>{esc(row['team'])}</small></span>"
            f"<span class='driver-stats'><span><b>{row['points']:g}</b>pts</span>"
            f"<span><b>{row['wins']}</b>vit.</span>"
            f"<span><b>{row['podiums']}</b>pód.</span></span></a>"
        )
    body = f"""
<section class="hero"><div class="hero-in">
<p class="eyebrow">Temporada · {len(drivers)} pilotos</p>
<h1>Pilotos</h1>
<p class="lead">Na ordem do campeonato. Abra um piloto para ver a temporada dele,
etapa por etapa.</p></div></section>
<main><div class="driver-grid">{''.join(cards)}</div>{FOOTER}</main>"""
    return page("F1 — Pilotos", body, sessions, "pilotos")


def finish_chart(rounds: list[dict], colour: str) -> str:
    """Grid (hollow) and finish (solid) for each round; up is better."""
    played = [row for row in rounds if row["finish"] is not None or row["grid"]]
    if not played:
        return ""
    width, height, left, right, top_pad, bottom = 940, 260, 40, 16, 14, 30
    worst = max(max((row["finish"] or 0), (row["grid"] or 0)) for row in rounds) or 20
    count = len(rounds)
    step = (width - left - right) / max(count, 1)

    def y(position: float) -> float:
        return top_pad + (height - top_pad - bottom) * (position - 1) / max(worst - 1, 1)

    parts = [f"<svg viewBox='0 0 {width} {height}' role='img' "
             "aria-label='Largada e chegada por etapa'>"]
    for position in (1, 5, 10, 15, 20):
        if position <= worst:
            parts.append(f"<line x1='{left}' x2='{width - right}' y1='{y(position):.1f}' "
                         f"y2='{y(position):.1f}' stroke='#ececf0'/><text class='tick' "
                         f"x='{left - 6}' y='{y(position) + 4:.1f}' text-anchor='end'>"
                         f"P{position}</text>")
    for index, row in enumerate(rounds):
        x = left + step * (index + 0.5)
        parts.append(f"<text class='tick' x='{x:.1f}' y='{height - 10}' "
                     f"text-anchor='middle'>{row['round']}</text>")
        grid, finish = row["grid"], row["finish"]
        label = tip(f"Etapa {row['round']} · {row['event']}",
                    f"Largou: P{grid}" if grid else "Largou: —",
                    f"Chegou: P{finish}" if finish else "Não terminou",
                    f"{row['points'] or 0:g} pontos")
        if grid and finish:
            better = finish < grid
            parts.append(f"<line x1='{x:.1f}' x2='{x:.1f}' y1='{y(grid):.1f}' "
                         f"y2='{y(finish):.1f}' stroke='{'#16a34a' if better else '#dc2626'}' "
                         "stroke-width='2' opacity='.55'/>")
        if grid:
            parts.append(f"<circle cx='{x:.1f}' cy='{y(grid):.1f}' r='4.5' fill='#fff' "
                         f"stroke='#9a9aa4' stroke-width='1.6'/>")
        if finish:
            parts.append(f"<circle class='hoverable' cx='{x:.1f}' cy='{y(finish):.1f}' "
                         f"r='6' fill='{colour}' {label}/>")
        else:
            parts.append(f"<text x='{x:.1f}' y='{height - bottom - 4}' text-anchor='middle' "
                         f"class='dnf' {label}>✕</text>")
    parts.append("</svg>")
    return "".join(parts)


def driver_page(connection, sessions, info, photos, row: dict, series) -> str:
    code = row["code"]
    me = info.get(code, {})
    colour = me.get("colour", UNKNOWN_COLOUR)
    rounds = driver_rounds(connection, code)
    race_slugs = {}
    for _event, items in grouped_sessions(sessions):
        for item in items:
            if is_grand_prix(item) and item.get("round"):
                race_slugs[int(item["round"])] = item["slug"]

    reliability = reliability_of(connection, code)
    average = (f"{row['average_finish']:.1f}" if row["average_finish"] is not None
               else "—")
    kpis = [
        (f"P{row['standing']}", "no campeonato"),
        (f"{row['points']:g}", "pontos"),
        (str(row["wins"]), "vitórias"),
        (str(row["podiums"]), "pódios"),
        (str(row["poles"]), "poles"),
        (f"P{row['best_finish']}" if row["best_finish"] else "—", "melhor chegada"),
        (average, "chegada média"),
    ]
    if reliability:
        kpis.append((f"{reliability[1]}/{reliability[0]}", "corridas terminadas"))
    tricks = hat_tricks(connection).get(code, [])
    if tricks:
        kpis.append((str(len(tricks)), "hat-tricks"))
    tiles = "".join(f"<div class='kpi'><b>{esc(value)}</b><span>{esc(label)}</span></div>"
                    for value, label in kpis)

    duels = []
    for mate, qa, qd, ra, rd, pace in teammate_rows(connection, code):
        mate_name = info.get(mate, {}).get("name", mate)
        pace_text = ""
        if pace is not None:
            faster = "mais rápido" if pace < 0 else "mais lento"
            pace_text = (f"<p class='note'>Ritmo de corrida: {abs(pace):.3f} s por volta "
                         f"{faster} que {esc(mate)} (mediana).</p>")

        def bar(ahead, total, label):
            share = (ahead / total * 100) if total else 0
            return (f"<div class='duel-row'><span>{label}</span>"
                    f"<span class='duel-track'><i style='width:{share:.0f}%;"
                    f"background:{colour}'></i></span>"
                    f"<b>{ahead} × {(total or 0) - (ahead or 0)}</b></div>")

        duels.append(
            f"<div class='duel'><div class='duel-head'>{avatar(code, info, photos, 'sm')}"
            f"<span>vs</span><a href='{driver_href(mate)}'>"
            f"{avatar(mate, info, photos, 'sm')}</a><b>{esc(mate_name)}</b></div>"
            f"{bar(qa or 0, qd or 0, 'Classificação')}{bar(ra or 0, rd or 0, 'Corrida')}"
            f"{pace_text}</div>"
        )

    table = []
    for item in rounds:
        slug = race_slugs.get(int(item["round"]))
        name = esc(item["event"])
        link = f"<a href='{esc(slug)}.html'>{name}</a>" if slug else name
        gain = item["gain"]
        if gain is None:
            change = "—"
        elif gain > 0:
            change = f"<span class='up'>▲ {int(gain)}</span>"
        elif gain < 0:
            change = f"<span class='down'>▼ {abs(int(gain))}</span>"
        else:
            change = "="
        sprint = " <span class='chip'>sprint</span>" if item["sprint"] else ""
        table.append(
            f"<tr><td class='pos'>{item['round']}</td><td>{link}{sprint}</td>"
            f"<td class='num'>{'P' + str(item['grid']) if item['grid'] else '—'}</td>"
            f"<td class='num'>{'P' + str(item['finish']) if item['finish'] else 'NT'}</td>"
            f"<td class='num'>{change}</td><td class='num'>{item['points'] or 0:g}</td>"
            f"<td class='num'>{item['total']:g}</td><td class='num'>P{item['standing']}</td></tr>"
        )
    sprint_rows = []
    for number, event, grid, finish, status, points in driver_sprints(connection, code):
        result = f"P{finish}" if finish else esc(status or "NT")
        sprint_rows.append(
            f"<tr><td class='pos'>{number}</td><td>{esc(event)}</td>"
            f"<td class='num'>{'P' + str(grid) if grid else '—'}</td>"
            f"<td class='num'>{result}</td><td class='num'>{points or 0:g}</td></tr>")
    sprint_block = ""
    if sprint_rows:
        sprint_points = sum(row[5] or 0 for row in driver_sprints(connection, code))
        sprint_block = (
            "<h2>Sprints</h2>"
            f"<p class='note'>{plural(len(sprint_rows), 'sprint', 'sprints')}, "
            f"{sprint_points:g} pontos. Já somados no total da tabela acima.</p>"
            "<table class='data'><thead><tr><th>Etapa</th><th>GP</th>"
            "<th class='num'>Largada</th><th class='num'>Chegada</th>"
            f"<th class='num'>Pontos</th></tr></thead><tbody>{''.join(sprint_rows)}"
            "</tbody></table>")
    duel_block = ("<h2>Contra o companheiro de equipe</h2>"
                  f"<div class='duels'>{''.join(duels)}</div>" if duels else "")
    leader = max(series, key=lambda c: series[c][-1][2]) if series else code
    compare = [code] if leader == code else [leader, code]

    body = f"""
<section class="hero driver-hero" style="--team:{colour}">
<div class="hero-in champion">
<div class="champ-photo">{avatar(code, info, photos, 'xl')}</div>
<div class="champ-text">
<p class="eyebrow">#{esc(me.get('number') or '')} · {esc(row['team'])}</p>
<h1>{esc(row['name'])}</h1>
<div class="kpis wide">{tiles}</div>
<p class="hero-actions"><a class="btn ghost" href="pilotos.html">← Todos os pilotos</a></p>
</div></div></section>
<main>
<h2>Largada e chegada em cada etapa</h2>
<p class="note">Círculo vazio: posição de largada. Círculo cheio: chegada. A linha é
verde quando ganhou posições e vermelha quando perdeu. ✕ marca uma corrida não
terminada.</p>
{finish_chart(rounds, colour)}
<h2>Pontos acumulados</h2>
<p class="note">{'Comparado com o campeão, em cinza.' if leader != code else 'O campeão.'}</p>
{points_chart(series, compare, info, highlight=code)}
{duel_block}
<h2>Etapa por etapa</h2>
<table class="data"><thead><tr><th>Etapa</th><th>GP</th><th class="num">Largada</th>
<th class="num">Chegada</th><th class="num">Ganhou / perdeu</th>
<th class="num">Pontos</th><th class="num">Total</th><th class="num">Campeonato</th>
</tr></thead><tbody>{''.join(table)}</tbody></table>
{sprint_block}
{FOOTER}
</main>"""
    return page(f"{row['name']} — temporada", body, sessions, "pilotos")


COMPOUND_ORDER = ("SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET")


def wet_rounds(connection) -> dict[str, set[int]]:
    """Rounds whose qualifying or race ran mostly on a wet track, by session code.

    A wet lap is slower by seconds, not tenths, and not by the same amount for
    every car: it measures the conditions, not the car, so those rounds are
    marked and left out of the season averages.
    """
    rows = connection.execute(
        "SELECT round_number, lower(split_part(session_slug, '-', -1)) AS code "
        "FROM gold_session_profile WHERE round_number IS NOT NULL AND wet_laps > 0.2 * "
        "coalesce(nullif(counted_laps, 0), nullif(race_laps, 0), nullif(laps_run, 0), 1e9)"
    ).fetchall()
    wet: dict[str, set[int]] = {"q": set(), "r": set()}
    for number, code in rows:
        if code in wet:
            wet[code].add(int(number))
    return wet


def gap_text(team: str, seconds: float | None, percent: float) -> str:
    """"Red Bull Racing: 0,8 s atrás (0,9 %)" -- the seconds a fan feels, the
    percentage that compares one track with another."""
    pct = f"{percent:.1f} %".replace(".", ",")
    prefix = f"{team}: " if team else ""
    if percent == 0:
        return prefix + ("a mais rápida" if team else "A mais rápida")
    if seconds is None:
        return f"{prefix}{pct} atrás"
    return f"{prefix}{seconds:.1f} s atrás ({pct})".replace(".", ",")


def gap_cell(value: float | None, label: str, wet: bool = False,
             seconds: float | None = None) -> str:
    """One heatmap cell: the stronger the red, the closer to the fastest team."""
    if value is None:
        return f"<td class='gap none'{tip(label, 'não participou')}>—</td>"
    if wet:
        note = tip(label, f"{value:.2f} % (pista molhada)".replace(".", ","),
                   "fora da média")
        return f"<td class='gap wet'{note}>{value:.1f}</td>"
    strength = max(0.0, 1 - value / 3)  # 0 % gap = full colour, 3 % or more = none
    ink = "#fff" if strength > 0.55 else "#15151e"
    return (f"<td class='gap' style='background:rgba(225,6,0,{strength:.2f});"
            f"color:{ink}'{tip(label, gap_text('', seconds, value))}>"
            f"{value:.1f}</td>")


def pace_heatmap(rows: list[tuple], teams: list[str], rounds: list[tuple],
                 column: int, title: str, wet: set[int]) -> str:
    """Teams down, rounds across; the cell is the gap to the fastest team."""
    by = {(row[2], row[0]): row[column] for row in rows}
    # the gap in seconds sits two columns to the right of its percentage
    secs = {(row[2], row[0]): row[{4: 5, 3: 6}[column]] for row in rows}
    head = "".join(
        f"<th class='num{' wet-head' if number in wet else ''}'{tip(name)}>{number}</th>"
        for number, name in rounds)
    body = []
    for team in teams:
        cells = "".join(gap_cell(by.get((team, number)), f"{team} · {name}", number in wet,
                                 secs.get((team, number)))
                        for number, name in rounds)
        body.append(f"<tr><th class='team-name'>{esc(team)}</th>{cells}</tr>")
    return (f"<h3>{esc(title)}</h3><div class='scroll'><table class='heat'>"
            f"<thead><tr><th></th>{head}</tr></thead><tbody>{''.join(body)}</tbody>"
            "</table></div>")


def pace_evolution(rows: list[tuple], teams: list[str], rounds: list[tuple],
                   wet: set[int], team_colour: dict[str, str]) -> str:
    """Race pace of the top teams across the year, three-round moving average.

    One round alone is noisy (a track that suits one car); three in a row show
    the car getting better or worse. Wet rounds stay out of the average.
    """
    by = {(row[2], row[0]): row[4] for row in rows
          if row[4] is not None and row[0] not in wet}
    seconds = {(row[2], row[0]): row[5] for row in rows}
    numbers = [number for number, _ in rounds]
    names = dict(rounds)
    if len(numbers) < 3:
        return ""
    series = {}
    for team in teams:
        points = []
        for index, number in enumerate(numbers):
            window = [by[(team, n)] for n in numbers[max(0, index - 2):index + 1]
                      if (team, n) in by]
            if (team, number) in by and window:
                points.append((number, sum(window) / len(window), by[(team, number)]))
        if points:
            series[team] = points
    if not series:
        return ""
    width, height, left, right, top_pad, bottom = 940, 300, 46, 120, 16, 30
    top = max(value for points in series.values() for _, value, _ in points)
    top = max(1.0, round(top + 0.25, 1))
    x_of = {number: left + (width - left - right) * index / (len(numbers) - 1)
            for index, number in enumerate(numbers)}

    def y(value: float) -> float:  # 0 % (the fastest) at the top
        return top_pad + (height - top_pad - bottom) * value / top

    parts = [f"<svg class='focusable' viewBox='0 0 {width} {height}' role='img' "
             "aria-label='Evolução do ritmo de corrida das equipes'>"]
    step = 0.5 if top <= 3 else 1.0
    value = 0.0
    while value <= top + 1e-9:
        parts.append(f"<line x1='{left}' x2='{width - right}' y1='{y(value):.1f}' "
                     f"y2='{y(value):.1f}' stroke='#ececf0'/>"
                     f"<text class='tick' x='{left - 6}' y='{y(value) + 4:.1f}' "
                     f"text-anchor='end'>{value:.1f} %</text>")
        value += step
    for number in numbers:
        mark = " (chuva)" if number in wet else ""
        parts.append(f"<text class='tick' x='{x_of[number]:.1f}' y='{height - 10}' "
                     f"text-anchor='middle'{tip(names[number] + mark)}>{number}</text>")
    ends = sorted((y(points[-1][1]), team) for team, points in series.items())
    label_y, previous = {}, -100.0
    for value, team in ends:
        previous = max(value, previous + 13)
        label_y[team] = previous
    for team in reversed(list(series)):
        points = series[team]
        colour = team_colour.get(team, UNKNOWN_COLOUR)
        path = " ".join(f"{'M' if i == 0 else 'L'}{x_of[n]:.1f},{y(v):.1f}"
                        for i, (n, v, _) in enumerate(points))
        parts.append(f"<path d='{path}' fill='none' stroke='{colour}' stroke-width='2.5' "
                     "stroke-linejoin='round'/>")
        for number, smooth, raw in points:
            note = tip(names[number], gap_text(team, seconds.get((team, number)), raw),
                       f"média de 3 etapas: {smooth:.1f} %".replace(".", ","))
            parts.append(
                f"<circle cx='{x_of[number]:.1f}' cy='{y(smooth):.1f}' r='4' "
                f"fill='{colour}' fill-opacity='0' {note}/>")
        last = points[-1]
        parts.append(f"<text x='{x_of[last[0]] + 8:.1f}' y='{label_y[team] + 4:.1f}' "
                     f"font-size='12' font-weight='700' fill='{colour}'>{esc(team)}</text>")
    parts.append("</svg>")
    return f"<div class='chart'>{''.join(parts)}</div>"


def team_pace_section(connection, team_colour: dict[str, str],
                      top_teams: list[str]) -> str:
    if not has_table(connection, "gold_season_team_pace"):
        return ""
    rows = connection.execute(
        # the axis stays in % (comparable between a 70 s and a 105 s lap);
        # the seconds go in the tooltip, where the fan reads them
        "SELECT round_number, event_name, team_name, quali_gap_pct, race_gap_pct, "
        "race_median_lap_seconds - min(race_median_lap_seconds) "
        "OVER (PARTITION BY round_number), "
        "quali_best_lap_seconds - min(quali_best_lap_seconds) "
        "OVER (PARTITION BY round_number) "
        "FROM gold_season_team_pace ORDER BY round_number"
    ).fetchall()
    if not rows:
        return ""
    wet = wet_rounds(connection)
    rounds = sorted({(row[0], row[1].replace(" Grand Prix", "")) for row in rows})
    stats: dict[str, dict] = {}
    for number, _event, team, quali, race, *_seconds in rows:
        item = stats.setdefault(team, {"q": [], "r": [], "qb": 0, "rb": 0})
        if quali is not None and number not in wet["q"]:
            item["q"].append(quali)
            item["qb"] += quali == 0
        if race is not None and number not in wet["r"]:
            item["r"].append(race)
            item["rb"] += race == 0

    def mean(values):
        return sum(values) / len(values) if values else None

    averages = sorted(
        ((team, mean(item["q"]), mean(item["r"]), item["rb"], item["qb"])
         for team, item in stats.items()),
        key=lambda row: (row[2] is None, row[2] or 0, row[1] or 0))
    teams = [row[0] for row in averages]
    worst = max([row[1] or 0 for row in averages] + [row[2] or 0 for row in averages]) or 1
    bars = []
    for team, quali, race, race_best, quali_best in averages:
        colour = team_colour.get(team, UNKNOWN_COLOUR)

        def bar(value, kind, colour=colour):
            if value is None:
                return f"<span class='pace-bar empty'>{kind} —</span>"
            return (f"<span class='pace-bar'><em>{kind} {value:.2f} %</em>"
                    f"<span class='track'><i style='width:{value / worst * 100:.0f}%;"
                    f"background:{colour}'></i></span></span>")

        best = []
        if race_best:
            best.append(plural(int(race_best), "corrida mais rápida", "corridas mais rápidas"))
        if quali_best:
            best.append(plural(int(quali_best), "classificação mais rápida",
                               "classificações mais rápidas"))
        bars.append(
            f"<div class='pace-row'><span class='team-label' style='--team:{colour}'>"
            f"{esc(team)}<small>{esc(' · '.join(best))}</small></span>"
            f"<span class='pace-bars'>{bar(race, 'Corrida')}{bar(quali, 'Classif.')}</span></div>"
        )
    wet_note = ""
    wet_all = sorted(wet["q"] | wet["r"])
    if wet_all:
        wet_note = (" Etapas com pista molhada aparecem em azul e ficam fora das médias: "
                    + ", ".join(str(n) for n in wet_all) + ".")
    evolution_teams = [team for team in top_teams if team in stats][:4]
    race_title = "Corrida, etapa por etapa (% atrás da mais rápida)"
    quali_title = "Classificação, etapa por etapa (% atrás da mais rápida)"
    return f"""
<h2>Ritmo das equipes</h2>
<p class="note">Quanto cada carro ficou atrás do mais rápido, em % do tempo de volta.
Na classificação, a melhor volta da equipe; na corrida, a mediana das voltas limpas.
0 % é a equipe mais rápida daquela etapa.{esc(wet_note)}</p>
<div class="pace-chart">{''.join(bars)}</div>
<h3>Evolução ao longo do ano (corrida, média de 3 etapas)</h3>
<p class="note">As quatro primeiras do campeonato. Mais alto é mais perto do carro mais
rápido. A média móvel tira o efeito de uma pista isolada e mostra o carro melhorando ou
piorando. {HOVER_HINT}</p>
{pace_evolution(rows, evolution_teams, rounds, wet['r'], team_colour)}
{pace_heatmap(rows, teams, rounds, 4, race_title, wet['r'])}
{pace_heatmap(rows, teams, rounds, 3, quali_title, wet['q'])}
<p class="note">— a equipe não participou daquela sessão (ou não marcou tempo).</p>"""


def red_flag_filter(connection, alias: str) -> str:
    """SQL that drops a stop made while the race was stopped.

    Under a red flag every car changes tyres in the pit lane without losing a
    racing lap: it is not a pit stop in the strategy sense, and its time says
    nothing about the crew.
    """
    if not has_table(connection, "gold_track_state"):
        return "TRUE"
    return (f"NOT EXISTS (SELECT 1 FROM gold_track_state t "
            f"WHERE t.session_slug = {alias}.session_slug AND t.had_red_flag "
            f"AND t.lap_number IN ({alias}.in_lap, {alias}.in_lap + 1))")


def tyre_section(connection) -> str:
    if not has_table(connection, "gold_season_tyre_stints"):
        return ""
    known = ", ".join(f"'{name}'" for name in COMPOUND_ORDER)
    compounds = connection.execute(
        f"""
        WITH stints AS (
            SELECT *, stint < max(stint) OVER (PARTITION BY session_slug, driver_code)
                      AS ended_in_stop
            FROM gold_season_tyre_stints
        )
        SELECT upper(compound), sum(laps), count(*), avg(laps),
               avg(tyre_life_at_end) FILTER (WHERE ended_in_stop)
        FROM stints WHERE upper(compound) IN ({known})
        GROUP BY 1
        """
    ).fetchall()
    if not compounds:
        return ""
    longest = {row[0]: row[1:] for row in connection.execute(
        f"""
        SELECT upper(compound), driver_code, laps, event_name
        FROM gold_season_tyre_stints WHERE upper(compound) IN ({known})
        QUALIFY row_number() OVER (PARTITION BY upper(compound)
                                   ORDER BY laps DESC, round_number) = 1
        """
    ).fetchall()}
    order = {name: index for index, name in enumerate(COMPOUND_ORDER)}
    compounds.sort(key=lambda row: order.get(row[0], 99))
    total = sum(row[1] for row in compounds) or 1
    strip = "".join(
        f"<i style='width:{laps / total * 100:.2f}%;background:"
        f"{COMPOUND_COLOURS.get(name, '#999')}'"
        f"{tip(COMPOUND_NAMES.get(name, name), f'{laps / total * 100:.1f} % das voltas')}></i>"
        for name, laps, *_ in compounds
    )
    cards = []
    for name, laps, stints, average, life in compounds:
        far = longest.get(name)
        far_text = (f"<li>Stint mais longo: <b>{far[1]} voltas</b> · {esc(far[0])}, "
                    f"{esc(far[2].replace(' Grand Prix', ''))}</li>" if far else "")
        life_text = (f"<li>Idade média na troca: <b>{life:.0f} voltas</b></li>"
                     if life is not None else "")
        cards.append(
            f"<div class='tyre-card' style='--tyre:{COMPOUND_COLOURS.get(name, '#999')}'>"
            f"<div class='tyre-head'><span>{tyre_badge(name, with_name=True)}</span>"
            f"<b>{laps / total * 100:.0f} %</b></div><ul>"
            f"<li><b>{int(laps):,}</b> voltas em <b>{int(stints)}</b> stints</li>"
            f"<li>Stint médio: <b>{average:.0f} voltas</b></li>{far_text}{life_text}</ul></div>"
            .replace(",", ".")
        )
    # A stint that begins after a red-flag lap is a tyre change with the race
    # stopped, not a stop: it is left out of the count.
    red = ("EXISTS (SELECT 1 FROM gold_track_state t WHERE t.session_slug = s.session_slug "
           "AND t.had_red_flag AND t.lap_number IN (s.first_lap - 1, s.first_lap))"
           if has_table(connection, "gold_track_state") else "FALSE")
    per_round = connection.execute(
        f"""
        WITH drivers AS (
            SELECT round_number, any_value(event_name) AS event_name, driver_code,
                   count(*) FILTER (WHERE stint > 1 AND NOT ({red})) AS stops
            FROM gold_season_tyre_stints s GROUP BY round_number, driver_code
        ), stops AS (
            SELECT round_number, any_value(event_name) AS event_name,
                   mode(stops) AS usual_stops
            FROM drivers GROUP BY round_number
        ), used AS (
            SELECT round_number, list(DISTINCT upper(compound)) AS compounds
            FROM gold_season_tyre_stints WHERE upper(compound) IN ({known})
            GROUP BY round_number
        ), far AS (
            SELECT round_number, driver_code, laps, upper(compound) AS compound
            FROM gold_season_tyre_stints WHERE upper(compound) IN ({known})
            QUALIFY row_number() OVER (PARTITION BY round_number
                                       ORDER BY laps DESC, driver_code) = 1
        )
        SELECT s.round_number, s.event_name, s.usual_stops, u.compounds,
               f.driver_code, f.laps, f.compound
        FROM stops s LEFT JOIN used u USING (round_number)
        LEFT JOIN far f USING (round_number) ORDER BY s.round_number
        """
    ).fetchall()
    lines = []
    for number, event, stops, used, driver, laps, compound in per_round:
        badges = "".join(tyre_badge(name) for name in
                         sorted(used or [], key=lambda name: order.get(name, 99)))
        stops_text = plural(int(stops), "parada", "paradas") if stops is not None else "—"
        far = (f"{esc(driver)} · {laps} voltas {tyre_badge(compound)}" if driver else "—")
        lines.append(f"<tr><td class='pos'>{number}</td>"
                     f"<td>{esc(event.replace(' Grand Prix', ''))}</td>"
                     f"<td>{stops_text}</td><td>{badges}</td><td>{far}</td></tr>")
    return f"""
<h2>Pneus da temporada</h2>
<p class="note">Todas as voltas de corrida (sem as sprints), por composto. A idade na
troca é quantas voltas o pneu tinha quando o piloto parou, nos stints que terminaram
nos boxes. Trocas feitas com a corrida parada por bandeira vermelha não contam como
parada.</p>
<div class="tyre-strip">{strip}</div>
<div class="tyre-cards">{''.join(cards)}</div>
<h3>Estratégia em cada GP</h3>
<table class="data"><thead><tr><th>Etapa</th><th>GP</th><th>Paradas (mais comum)</th>
<th>Compostos usados</th><th>Stint mais longo</th></tr></thead>
<tbody>{''.join(lines)}</tbody></table>"""


def teams_page(connection, sessions, info) -> str:
    teams = team_table(connection)
    team_colour = {item["team"]: item["colour"] for item in info.values()}
    body = f"""
<section class="hero"><div class="hero-in">
<p class="eyebrow">Temporada · {len(teams)} equipes</p>
<h1>Equipes e pneus</h1>
<p class="lead">Qual carro era o mais rápido em cada etapa, como isso mudou ao longo do
ano, e como as equipes usaram os pneus.</p></div></section>
<main>
<section><h2>Construtores</h2>{teams_table(teams, team_colour)}</section>
{team_pace_section(connection, team_colour, [row['team'] for row in teams])}
{tyre_section(connection)}
{FOOTER}
</main>"""
    return page("F1 — Equipes e pneus", body, sessions, "equipes")


def build_portal(db_path: Path, output_dir: Path, sessions: list[dict],
                 bronze_dir: Path | None = None,
                 cache_dir: Path | None = None) -> list[Path]:
    """index.html, pilotos.html and one page per driver. Nothing when the
    season tables have not been built yet (see season.py)."""
    connection = duckdb.connect(str(db_path), read_only=True)
    try:
        if not has_season(connection):
            LOGGER.warning("season tables missing: season pages skipped")
            return []
        info = driver_info(connection)
        drivers = driver_table(connection)
        photos = load_photos(
            [row["code"] for row in drivers],
            bronze_dir or db_path.parent / "bronze",
            cache_dir or db_path.parent / "headshots",
        )
        series = points_by_round(connection)
        colours = {code: item["colour"] for code, item in info.items()}
        output_dir.mkdir(parents=True, exist_ok=True)
        written = []
        pages = [("index.html", season_page(connection, sessions, info, photos)),
                 ("pilotos.html", drivers_page(connection, sessions, info, photos)),
                 ("equipes.html", teams_page(connection, sessions, info)),
                 ("corridas.html", index_page(sessions, photos, colours))]
        pages += [(driver_href(row["code"]),
                   driver_page(connection, sessions, info, photos, row, series))
                  for row in drivers]
        for name, html in pages:
            path = output_dir / name
            path.write_text(html, encoding="utf-8")
            written.append(path)
        return written
    finally:
        connection.close()


PORTAL_STYLE = """
.avatar { --team: #9a9aa4; position: relative; display: inline-flex;
          align-items: flex-end; justify-content: center; overflow: hidden;
          width: 56px; height: 56px; border-radius: 50%; flex: none;
          background: linear-gradient(160deg, var(--team) 0%, #15151e 130%); }
.avatar img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.avatar.badge { flex-direction: column; align-items: center; justify-content: center;
                color: #fff; }
.avatar.badge b { font-size: 1.1em; line-height: 1; }
.avatar.badge i { font-style: normal; font-size: .6em; opacity: .85; }
.avatar.xs { width: 34px; height: 34px; font-size: 11px; }
.avatar.sm { width: 46px; height: 46px; font-size: 13px; }
.avatar.lg { width: 120px; height: 120px; font-size: 22px; }
.avatar.xl { width: 220px; height: 220px; font-size: 40px;
             border: 4px solid var(--team); }
.champion-hero, .driver-hero {
  background: radial-gradient(900px 400px at 15% 0%, var(--team) -60%, transparent 70%),
              linear-gradient(135deg, #15151e 0%, #262634 100%); }
.hero-in.champion { display: flex; flex-wrap: wrap; align-items: center; gap: 28px; }
.champ-text { flex: 1 1 380px; }
.champ-text .kpis { grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); }
.champ-label { margin: 0; font-size: 15px; color: #fff; font-weight: 600;
               letter-spacing: .02em; }
.champion h1 { font-size: 44px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0 0; }
.champ-team { --team: #999; flex: 0 1 250px; background: rgba(255,255,255,.06);
              border: 1px solid rgba(255,255,255,.12); border-top: 4px solid var(--team);
              border-radius: 14px; padding: 16px; color: #fff; }
.champ-team small { display: block; color: #ff8a80; font-size: 11.5px; font-weight: 600;
                    text-transform: uppercase; letter-spacing: .08em; }
.champ-team b { display: block; font-size: 22px; margin: 4px 0 2px; }
.champ-team span { color: #b8b8c4; font-size: 13px; }
.faces { display: flex; gap: 8px; margin-top: 12px; }
.leaders { display: grid; gap: 12px;
           grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
.leader { display: flex; align-items: center; gap: 12px; padding: 12px 14px;
          background: #fff; border: 1px solid #e4e4ea; border-radius: 14px;
          text-decoration: none; color: #15151e;
          box-shadow: 0 1px 3px rgba(21,21,30,.04); }
.leader:hover { border-color: #15151e; }
.leader small { display: block; color: #85858f; font-size: 11.5px;
                text-transform: uppercase; letter-spacing: .05em; }
.leader b { display: block; font-size: 15.5px; }
.leader em { font-style: normal; color: #e10600; font-weight: 650; font-size: 13.5px; }
.facts { display: grid; gap: 12px; margin-top: 12px;
         grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
.champ-text .kpis.wide { grid-template-columns: repeat(4, minmax(0, 1fr)); }
table.data td a { color: #15151e; font-weight: 600; text-decoration: none; }
table.data td a:hover { color: #e10600; text-decoration: underline; }
.fact { background: #15151e; color: #fff; border-radius: 14px; padding: 14px 16px; }
.fact small { display: block; color: #ff8a80; font-size: 11.5px; font-weight: 600;
              text-transform: uppercase; letter-spacing: .06em; }
.fact b { display: block; font-size: 26px; margin: 4px 0 0; }
.fact span { display: block; font-weight: 600; }
.fact em { font-style: normal; color: #b8b8c4; font-size: 12.5px; }
.standings-grid { align-items: start; }
.driver-cell { display: flex; align-items: center; gap: 10px; color: inherit;
               text-decoration: none; }
.driver-cell:hover b { color: #e10600; }
.driver-cell small { display: block; color: #85858f; font-size: 11.5px; }
table.standings td { padding: 5px 10px; }
.teams { padding: 12px 14px; }
.team-row { display: grid; grid-template-columns: 22px 150px 1fr 46px; gap: 10px;
            align-items: center; padding: 6px 0; font-size: 13.5px; }
.team-pos { color: #85858f; font-weight: 650; }
.team-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.team-points { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.winners { display: grid; gap: 10px;
           grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
.winner { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto auto;
          column-gap: 10px; align-items: center; padding: 10px 12px; background: #fff;
          border: 1px solid #e4e4ea; border-radius: 12px; text-decoration: none;
          color: #15151e; }
.winner:hover { border-color: #15151e; }
.winner .avatar { grid-row: 1 / 4; }
.winner-round { font-size: 11px; color: #e10600; font-weight: 700; }
.winner-gp { font-size: 12.5px; color: #55555f; white-space: nowrap; overflow: hidden;
             text-overflow: ellipsis; }
.driver-grid { display: grid; gap: 14px;
               grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
.driver-card { --team: #999; position: relative; display: flex; flex-direction: column;
               align-items: center; gap: 10px; padding: 20px 16px 14px;
               background: #fff; border: 1px solid #e4e4ea; border-top: 5px solid var(--team);
               border-radius: 14px; text-decoration: none; color: #15151e;
               transition: box-shadow .15s, transform .15s; overflow: hidden; }
.driver-card:hover { box-shadow: 0 10px 28px rgba(21,21,30,.12); transform: translateY(-2px); }
.driver-pos { position: absolute; top: 10px; left: 12px; font-weight: 800; font-size: 13px; }
.driver-number { position: absolute; top: 2px; right: 10px; font-size: 54px; font-weight: 800;
                 color: var(--team); opacity: .14; line-height: 1; }
.driver-name { text-align: center; }
.driver-name b { display: block; font-size: 16.5px; }
.driver-name small { color: #85858f; }
.driver-stats { display: flex; gap: 6px; width: 100%; }
.driver-stats span { flex: 1; text-align: center; background: #f6f6f8; border-radius: 8px;
                     padding: 4px 0; font-size: 11.5px; color: #6b6b75; }
.driver-stats b { display: block; font-size: 16px; color: #15151e; }
.dnf { font-size: 14px; fill: #dc2626; font-weight: 700; }
.duels { display: grid; gap: 12px;
         grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); }
.duel { background: #fff; border: 1px solid #e4e4ea; border-radius: 14px; padding: 14px 16px; }
.duel-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
             color: #85858f; }
.duel-head b { color: #15151e; }
.duel-row { display: grid; grid-template-columns: 100px 1fr 60px; gap: 10px;
            align-items: center; font-size: 13px; padding: 3px 0; }
.duel-row b { text-align: right; font-variant-numeric: tabular-nums; }
.duel-track { height: 12px; background: #f1f1f4; border-radius: 6px; overflow: hidden; }
.duel-track i { display: block; height: 100%; }
.scroll { overflow-x: auto; background: #fff; border: 1px solid #e4e4ea;
          border-radius: 14px; padding: 8px; }
h3 { font-size: 15px; margin: 22px 0 8px; }
table.heat { border-collapse: separate; border-spacing: 2px; width: 100%; font-size: 11.5px; }
table.heat th { font-weight: 600; color: #85858f; padding: 2px 4px;
                text-transform: none; letter-spacing: 0; background: none; }
table.heat th.team-name { text-align: left; color: #15151e; white-space: nowrap;
                          padding-right: 10px; }
table.heat td.gap { text-align: center; padding: 6px 2px; border-radius: 4px;
                    min-width: 30px; font-variant-numeric: tabular-nums; }
table.heat td.none { color: #c4c4cc; }
table.heat td.wet { background: repeating-linear-gradient(135deg, #e6eef8 0 4px,
                    #f4f7fb 4px 8px); color: #1d4e89; }
table.heat th.wet-head { color: #1d4e89; text-decoration: underline dotted; }
.pace-chart { background: #fff; border: 1px solid #e4e4ea; border-radius: 14px;
              padding: 10px 16px; }
.pace-row { display: grid; grid-template-columns: 230px 1fr; gap: 14px;
            align-items: center; padding: 7px 0; border-bottom: 1px solid #f1f1f4; }
.pace-row:last-child { border-bottom: 0; }
.pace-row .team-label { border-left: 3px solid var(--team); padding-left: 8px;
                        font-weight: 650; font-size: 14px; }
.pace-row .team-label small { display: block; font-weight: 400; color: #85858f;
                              font-size: 11.5px; white-space: normal; }
.pace-bars { display: grid; gap: 4px; }
.pace-bar { display: grid; grid-template-columns: 118px 1fr; gap: 8px; align-items: center; }
.pace-bar em { font-style: normal; font-size: 12px; color: #55555f;
               font-variant-numeric: tabular-nums; }
.pace-bar .track { height: 12px; background: #f1f1f4; border-radius: 6px; overflow: hidden; }
.pace-bar i { display: block; height: 100%; min-width: 3px; border-radius: 6px; }
.pace-bar.empty { font-size: 11.5px; color: #85858f; padding-left: 8px; line-height: 18px; }
.tyre-strip { display: flex; height: 22px; border-radius: 8px; overflow: hidden;
              margin: 4px 0 12px; }
.tyre-strip i { display: block; height: 100%; }
.tyre-cards { display: grid; gap: 12px;
              grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }
.tyre-card { background: #fff; border: 1px solid #e4e4ea; border-top: 4px solid var(--tyre);
             border-radius: 14px; padding: 12px 14px; }
.tyre-head { display: flex; align-items: center; justify-content: space-between; }
.tyre-head b { font-size: 22px; }
.tyre-card ul { margin: 8px 0 0; padding: 0; list-style: none; font-size: 13px;
                color: #55555f; }
.tyre-card li { padding: 2px 0; }
.tyre-card li b { color: #15151e; }
@media (max-width: 720px) {
  .pace-row { grid-template-columns: 1fr; gap: 6px; }
  .avatar.xl { width: 140px; height: 140px; }
  .champ-text .kpis.wide { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .champion h1 { font-size: 32px; }
}
"""

"""Next-season forecast: title odds for drivers and constructors, from one season of data.

Plain statistics, no learned model. Pace gaps (percent of a lap) are split into a
car part and a driver part through team-mate comparisons, race-to-race noise is
calibrated on how often the slower-on-paper car finished ahead, and the season is
then replayed many times with a random winter in between. Fixed seed throughout.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

GRID_PATH = Path(__file__).with_name("grid_2027.json")
SEED = 2027
SIMULATIONS = 20_000
COUNTERFACTUAL_SIMULATIONS = 1_000
VALIDATION_SIMULATIONS = 4_000
SAMPLE_SEASONS = 200

RACE_POINTS = (25, 18, 15, 12, 10, 8, 6, 4, 2, 1)
SPRINT_POINTS = (8, 7, 6, 5, 4, 3, 2, 1)

# Share of laps on a wet track above which a session says little about dry pace.
WET_SHARE_LIMIT = 0.10
MIN_RACE_LAPS = 15
# A driver this far (percent) off the team-mate had a broken session, not a slow one.
BROKEN_SESSION_PCT = 1.5
# Rounds observed before the first one-step-ahead prediction used for calibration.
WARM_UP = 4
# Time lost in a troubled race, in the same unit as the pace gaps: mean and spread.
TROUBLE_MEAN, TROUBLE_SD = 2.0, 1.0
TROUBLE_CHANCES = (0.0, 0.05, 0.1, 0.15, 0.2, 0.3)
# On 2026, half-lives from 3 rounds to "all equal" score within 0.01 of each other, and so
# do quali shares of 0.75 and 1. Next year is a long way off, so the memory is kept long
# and race pace always has a say in the car part.
HALF_LIVES = (6.0, 12.0)
CAR_QUALI_WEIGHTS = (0.25, 0.5, 0.75)
SKILL_QUALI_WEIGHTS = (0.0, 0.25, 0.5, 0.75, 1.0)
# Retirements repeat poorly: leaving out the two worst teams, a team's rate in rounds 1-12
# says nothing about its rate in rounds 13-23. Half of the difference survives the winter.
RELIABILITY_CARRYOVER = 0.5

# Year-on-year change of the gap between teams (percent of a lap, standard deviation
# between teams), across the last winter that followed a brand-new rule set: average of
# the last four rounds of 2022 against the 2023 opener. Source: The Race, 8 March 2023.
WINTER_2022 = {
    "Red Bull": (100.198, 100.000),
    "Ferrari": (100.731, 100.326),
    "Aston Martin": (101.686, 100.700),
    "Mercedes": (100.560, 100.705),
    "Haas": (102.056, 101.227),
    "Alpine": (101.226, 101.344),
    "McLaren": (100.939, 101.865),
    "AlphaTauri": (101.020, 101.886),
    "Alfa Romeo": (101.909, 101.934),
    "Williams": (102.143, 101.954),
}
WINTER_SOURCE = "https://the-race.com/formula-1/gary-anderson-f1s-biggest-winter-performance-swings/"
FIXED_LEVELS = (0.0, 0.15, 0.45, 0.6, 0.8, 1.0)
VALIDATION_CUTS = (6, 9, 12, 15, 18)

_RETIRED = 1e6


@dataclass
class Season:
    """One season as round x driver matrices; -1 in ``team`` means not entered."""

    rounds: list[int]
    drivers: list[str]
    names: dict[str, str]
    teams: list[str]
    team: np.ndarray
    quali: np.ndarray
    race: np.ndarray
    order: np.ndarray  # finishing order among classified cars, NaN otherwise
    entered: np.ndarray
    retired: np.ndarray
    points: np.ndarray  # race plus sprint
    sprint_round: np.ndarray
    sprint_retirement_ratio: float


@dataclass
class Settings:
    half_life: float
    quali_weight: float  # car part
    skill_quali_weight: float  # driver part
    driver_noise: float
    team_noise: float
    trouble: float  # chance that a finisher loses a lot of time (damage, penalty, traffic)
    log_loss: float


@dataclass
class Strength:
    car: np.ndarray
    skill: np.ndarray
    skill_se: np.ndarray


# --------------------------------------------------------------------------- loading


def load(connection: duckdb.DuckDBPyConnection) -> Season:
    results = connection.execute(
        """
        SELECT e.round_number AS r, right(c.session_slug, 1) AS kind, c.driver_code AS d,
               c.driver_name AS name, c.team_name AS t, c.is_classified AS ok,
               c.finishing_order AS pos, coalesce(c.points, 0) AS pts
        FROM gold_race_classification c JOIN silver_event e USING (session_slug)
        WHERE c.session_slug LIKE '%-r' OR c.session_slug LIKE '%-s'
        ORDER BY r, kind, pos, d
        """
    ).df()
    quali = connection.execute(
        """
        SELECT e.round_number AS r, q.driver_code AS d, q.best_seconds AS y
        FROM gold_qualifying_result q JOIN silver_event e USING (session_slug)
        WHERE q.session_slug LIKE '%-q' AND q.best_seconds IS NOT NULL
        """
    ).df()
    race = connection.execute(
        """
        SELECT e.round_number AS r, l.driver_code AS d, median(l.lap_time_seconds) AS y
        FROM gold_representative_laps l JOIN silver_event e USING (session_slug)
        WHERE l.session_slug LIKE '%-r' AND l.is_representative
          AND l.compound IN ('SOFT', 'MEDIUM', 'HARD')
        GROUP BY ALL HAVING count(*) >= ?
        """,
        [MIN_RACE_LAPS],
    ).df()
    wet = connection.execute(
        """
        SELECT e.round_number AS r, right(session_slug, 1) AS kind
        FROM gold_track_state JOIN silver_event e USING (session_slug)
        GROUP BY ALL HAVING avg(CAST(is_wet_track AS INT)) > ?
        """,
        [WET_SHARE_LIMIT],
    ).df()

    races = results[results.kind == "r"]
    rounds = sorted(int(r) for r in races.r.unique())
    drivers = sorted(races.d.unique())
    teams = sorted(races.t.unique())
    row = {r: i for i, r in enumerate(rounds)}
    col = {d: i for i, d in enumerate(drivers)}
    shape = (len(rounds), len(drivers))
    team = np.full(shape, -1)
    order = np.full(shape, np.nan)
    retired = np.zeros(shape, bool)
    points = np.zeros(shape)
    for x in races.itertuples():
        i, j = row[x.r], col[x.d]
        team[i, j] = teams.index(x.t)
        retired[i, j] = not x.ok
        if x.ok and not pd.isna(x.pos):
            order[i, j] = x.pos
        points[i, j] += x.pts
    sprints = results[results.kind == "s"]
    for x in sprints.itertuples():
        if x.r in row and x.d in col:
            points[row[x.r], col[x.d]] += x.pts

    # Fewer laps, fewer failures. Without sprint data, assume a third of the race rate.
    race_rate = retired.sum() / max((team >= 0).sum(), 1)
    ratio = 1 / 3
    if len(sprints) >= 100 and race_rate > 0:
        ratio = float(np.clip((~sprints.ok.astype(bool)).mean() / race_rate, 0.1, 1.0))

    def matrix(frame: pd.DataFrame, kind: str) -> np.ndarray:
        wet_rounds = set(wet.r[wet.kind == kind])
        out = np.full(shape, np.nan)
        for x in frame.itertuples():
            if x.r in row and x.d in col and x.r not in wet_rounds and x.y:
                out[row[x.r], col[x.d]] = 100 * math.log(x.y)
        for i in range(len(rounds)):
            for t in range(len(teams)):
                mates = team[i] == t
                if np.isfinite(out[i, mates]).any():
                    slow = mates & (out[i] > np.nanmin(out[i, mates]) + BROKEN_SESSION_PCT)
                    out[i, slow] = np.nan
            if np.isfinite(out[i]).any():
                out[i] -= np.nanmin(out[i])
        return out

    names = dict(zip(results.d, results.name, strict=True))
    return Season(
        rounds, drivers, names, teams, team, matrix(quali, "q"), matrix(race, "r"), order,
        team >= 0, retired, points, np.isin(rounds, sprints.r.unique()), ratio,
    )


# -------------------------------------------------------------------- car and driver


def _mate_gaps(season: Season, y: np.ndarray, upto: int) -> list[tuple[int, int, int, float]]:
    gaps = []
    for i in range(upto):
        for t in range(len(season.teams)):
            mates = np.flatnonzero((season.team[i] == t) & np.isfinite(y[i]))
            if len(mates) == 2:
                a, b = mates
                gaps.append((i, a, b, y[i, a] - y[i, b]))
    return gaps


def driver_skill(season: Season, y: np.ndarray, upto: int) -> tuple[np.ndarray, np.ndarray]:
    """Driver part of the gap, from team-mate gaps only, shrunk towards zero.

    Model: gap(a, b) = skill(a) - skill(b) + noise, with skills drawn from N(0, tau^2).
    Both variances come from the gaps themselves (method of moments).
    """
    n = len(season.drivers)
    gaps = _mate_gaps(season, y, upto)
    if not gaps:
        return np.zeros(n), np.full(n, 0.15)
    pairs: dict[tuple[int, int], list[float]] = {}
    for _, a, b, g in gaps:
        pairs.setdefault((a, b), []).append(g)
    within = sum(float(np.var(v)) * len(v) for v in pairs.values())
    noise = max(within / max(len(gaps) - len(pairs), 1), 0.01)  # variance of one gap
    excess = [np.mean(v) ** 2 - noise / len(v) for v in pairs.values() if len(v) >= 3]
    tau2 = float(np.clip(np.mean(excess) / 2 if excess else 0.02, 0.005, 0.25))
    design = np.zeros((len(gaps), n))
    for k, (_, a, b, _) in enumerate(gaps):
        design[k, a], design[k, b] = 1, -1
    precision = design.T @ design / noise + np.eye(n) / tau2
    covariance = np.linalg.inv(precision)
    skill = covariance @ design.T @ np.array([g[3] for g in gaps]) / noise
    return skill, np.sqrt(np.diag(covariance))


def car_pace(
    season: Season, y: np.ndarray, skill: np.ndarray, upto: int, half_life: float
) -> np.ndarray:
    """Team gap (percent) once driver skill is removed, recent rounds counting more."""
    n_teams = len(season.teams)
    i, j = np.nonzero(np.isfinite(y[:upto]) & (season.team[:upto] >= 0))
    if not len(i):
        return np.zeros(n_teams)
    root = np.sqrt(0.5 ** ((upto - 1 - i) / half_life))
    design = np.zeros((len(i) + n_teams, upto + n_teams))
    rows = np.arange(len(i))
    design[rows, i] = root
    design[rows, upto + season.team[i, j]] = root
    # Faint pull to zero: only there to make the round and team effects identifiable.
    design[len(i) :, upto:] = 0.03 * np.eye(n_teams)
    target = np.concatenate([(y[i, j] - skill[j]) * root, np.zeros(n_teams)])
    solution = np.linalg.lstsq(design, target, rcond=None)[0][upto:]
    return solution - solution.mean()


def strength(
    season: Season, upto: int, settings: Settings, half_life: float | None = None
) -> Strength:
    car, skill, error = 0.0, 0.0, 0.0
    a, b = settings.quali_weight, settings.skill_quali_weight
    for y, w_car, w_skill in ((season.quali, a, b), (season.race, 1 - a, 1 - b)):
        s, se = driver_skill(season, y, upto)
        car = car + w_car * car_pace(season, y, s, upto, half_life or settings.half_life)
        skill = skill + w_skill * s
        # Quali and race errors treated as fully correlated: the cautious choice.
        error = error + w_skill * se
    return Strength(np.asarray(car), np.asarray(skill), np.asarray(error))


# ----------------------------------------------------------------------- calibration


_Z = np.linspace(-6, 6, 4801)
_CDF = np.array([0.5 * (1 + math.erf(z / math.sqrt(2))) for z in _Z])


def _log_loss(gap: np.ndarray, sigma: float, trouble: float) -> float:
    """Minus log chance that the car behind on the road was the one that finished behind.

    ``gap`` is (pace of the loser - pace of the winner). Either car may have had a
    troubled race, which shifts and widens the difference.
    """

    def ahead(shift: float, extra: float) -> np.ndarray:
        return np.interp((gap + shift) / math.sqrt(2 * sigma**2 + extra), _Z, _CDF)

    p, v = trouble, TROUBLE_SD**2
    chance = (
        (1 - p) ** 2 * ahead(0, 0)
        + p * (1 - p) * (ahead(TROUBLE_MEAN, v) + ahead(-TROUBLE_MEAN, v))
        + p**2 * ahead(0, 2 * v)
    )
    return float(-np.log(np.clip(chance, 1e-9, 1)).sum())


def calibrate(season: Season, upto: int) -> Settings:
    """Pick recency, quali/race mix and noise by predicting each round from earlier ones.

    The score is how well the pace gap tells which of two classified cars finished
    ahead. Team-mates set the driver part, cars of different teams set the car part.
    """
    first = min(WARM_UP, max(upto - 1, 1))
    metrics = (season.race, season.quali)
    skills = {
        (m, i): driver_skill(season, y, i)[0]
        for m, y in enumerate(metrics) for i in range(first, upto)
    }
    pairs = {}
    for i in range(first, upto):
        ahead = np.flatnonzero(np.isfinite(season.order[i]))
        ahead = ahead[np.argsort(season.order[i, ahead])]
        a, b = np.triu_indices(len(ahead), 1)
        winner, loser = ahead[a], ahead[b]
        same = season.team[i, winner] == season.team[i, loser]
        pairs[i] = (winner[same], loser[same], winner[~same], loser[~same])
    grid = np.arange(0.1, 2.05, 0.05)

    def skill_gap(w: float, mates: bool) -> np.ndarray:
        parts = []
        for i, block in pairs.items():
            winner, loser = block[:2] if mates else block[2:]
            skill = w * skills[1, i] + (1 - w) * skills[0, i]
            parts.append(skill[loser] - skill[winner])
        return np.concatenate(parts) if parts else np.zeros(0)

    mate_gaps = {w: skill_gap(w, True) for w in SKILL_QUALI_WEIGHTS}
    other_gaps = {w: skill_gap(w, False) for w in SKILL_QUALI_WEIGHTS}
    if not len(mate_gaps[0.0]) or not len(other_gaps[0.0]):
        return Settings(6.0, 0.5, 0.5, 0.4, 0.4, 0.1, math.log(2))
    car_gaps = {}
    for h in HALF_LIVES:
        parts = []
        for m, y in enumerate(metrics):
            gaps = []
            for i, (_, _, winner, loser) in pairs.items():
                car = car_pace(season, y, skills[m, i], i, h)
                gaps.append(car[season.team[i, loser]] - car[season.team[i, winner]])
            parts.append(np.concatenate(gaps))
        for w in CAR_QUALI_WEIGHTS:
            car_gaps[h, w] = w * parts[1] + (1 - w) * parts[0]

    best = None
    for trouble in TROUBLE_CHANCES:
        mate_loss, w_skill, driver_noise = min(
            (round(_log_loss(gap, s, trouble), 6), w, s)
            for w, gap in mate_gaps.items() for s in grid
        )
        other_loss, h, w_car, team_noise = min(
            (round(_log_loss(gap + other_gaps[w_skill], math.hypot(driver_noise, s), trouble), 6),
             h, w, s)
            for (h, w), gap in car_gaps.items() for s in grid
        )
        loss = (mate_loss + other_loss) / (len(mate_gaps[0.0]) + len(other_gaps[0.0]))
        if best is None or loss < best.log_loss - 1e-9:
            best = Settings(
                h, w_car, w_skill, float(driver_noise), float(team_noise), trouble, loss
            )
    return best


def team_history(season: Season, upto: int, quali_weight: float) -> np.ndarray:
    """Round x team gap (percent, driver part removed), centred on the teams present."""
    out = np.zeros((upto, len(season.teams)))
    for y, w in ((season.quali, quali_weight), (season.race, 1 - quali_weight)):
        if not w:
            continue
        skill, _ = driver_skill(season, y, upto)
        block = np.full_like(out, np.nan)
        for i in range(upto):
            for t in range(len(season.teams)):
                values = (y[i] - skill)[season.team[i] == t]
                if np.isfinite(values).any():
                    block[i, t] = np.nanmean(values)
        complete = np.isfinite(block).all(axis=1)
        block[~complete] = np.nan
        out = out + w * (block - block.mean(axis=1, keepdims=True))
    return out


def development(history: np.ndarray) -> tuple[float, float]:
    """(variance added per round of development, change over the year net of noise)."""
    rounds = np.flatnonzero(np.isfinite(history).all(axis=1))
    if len(rounds) < 8:
        return 0.005, 0.35
    lag, change = [], []
    for a in range(len(rounds)):
        for b in range(a + 1, len(rounds)):
            lag.append(rounds[b] - rounds[a])
            change.append(np.mean((history[rounds[b]] - history[rounds[a]]) ** 2))
    slope, level = np.polyfit(lag, change, 1)
    block = max(len(rounds) // 4, 2)
    early, late = history[rounds[:block]], history[rounds[-block:]]
    moved = np.mean((late.mean(axis=0) - early.mean(axis=0)) ** 2) - max(level, 0) / block
    return float(np.clip(slope, 0.001, 0.02)), float(math.sqrt(max(moved, 0.01)))


def historical_winter() -> float:
    change = np.array([after - before for before, after in WINTER_2022.values()])
    return float(change.std(ddof=1))


def form_change(season: Season, quali_weight: float, upto: int) -> float:
    """How much a driver's edge over the same team-mate moved between season halves."""
    values = []
    for y, w in ((season.quali, quali_weight), (season.race, 1 - quali_weight)):
        halves: dict[tuple[int, int], tuple[list, list]] = {}
        for i, a, b, g in _mate_gaps(season, y, upto):
            halves.setdefault((a, b), ([], []))[int(i >= upto / 2)].append(g)
        extra = [
            (np.mean(x) - np.mean(z)) ** 2 - np.var(x) / len(x) - np.var(z) / len(z)
            for x, z in halves.values()
            if min(len(x), len(z)) >= 4
        ]
        values.append(w * (max(np.mean(extra), 0) / 2 if extra else 0.0))
    return float(max(math.sqrt(sum(values)), 0.05))


def retirement_rates(season: Season, upto: int) -> tuple[np.ndarray, np.ndarray, float]:
    """(per driver, per team, league) chance of not finishing, shrunk to the group."""
    entered, retired = season.entered[:upto], season.retired[:upto]
    league = float(np.clip(retired.sum() / max(entered.sum(), 1), 0.01, 0.9))
    runs = np.array([(season.team[:upto] == t).sum() for t in range(len(season.teams))])
    outs = np.array(
        [retired[season.team[:upto] == t].sum() for t in range(len(season.teams))]
    )

    def shrinkage(outs: np.ndarray, runs: np.ndarray, base: np.ndarray) -> float:
        """Pseudo-races given to the group rate, by beta-binomial likelihood."""

        def evidence(k: float) -> float:
            total = 0.0
            for o, n, p in zip(outs, runs, base, strict=True):
                x, y = p * k, (1 - p) * k
                total += math.lgamma(x + o) - math.lgamma(x) + math.lgamma(y + n - o)
                total += math.lgamma(x + y) - math.lgamma(y) - math.lgamma(x + y + n)
            return round(total, 9)

        return max((5, 10, 20, 40, 80, 160), key=evidence)

    k = shrinkage(outs, runs, np.full(len(runs), league))
    team = (outs + k * league) / (runs + k)
    seen = entered.sum(axis=0)
    last = [season.team[np.flatnonzero(entered[:, j])[-1], j] if seen[j] else -1
            for j in range(len(season.drivers))]
    base = np.array([team[t] if t >= 0 else league for t in last])
    k = shrinkage(retired.sum(axis=0), seen, base)
    driver = (retired.sum(axis=0) + k * base) / (seen + k)
    return driver, team, league


# ------------------------------------------------------------------------ simulation


@dataclass
class Simulated:
    points: np.ndarray  # simulation x driver
    wins: np.ndarray
    event_probability: np.ndarray  # event x driver x (win, top 3, top 10)
    baseline: np.ndarray | None = None  # expected points with an average component


def simulate(
    car: np.ndarray,
    skill: np.ndarray,
    skill_sd: np.ndarray,
    retire: np.ndarray,
    lineup: np.ndarray,
    sprint: np.ndarray,
    settings: Settings,
    drift: float,
    *,
    correlation: float = 1.0,
    league_retire: float | None = None,
    sprint_ratio: float = 1 / 3,
    count: int = SIMULATIONS,
    seed: int = SEED,
    counterfactual: bool = False,
) -> Simulated:
    """Replay the events in ``lineup`` (event x driver team index, -1 absent) ``count`` times.

    ``correlation`` ties the new cars to the old ones: 1 keeps them, 0 deals the same
    spread of cars at random. The random stream does not depend on it, so scenarios
    are compared on the same luck.
    """
    rng = np.random.default_rng(seed)
    n_teams, n = len(car), len(skill)
    spread = car.std()
    league = float(np.mean(retire)) if league_retire is None else league_retire
    centre = car.mean()
    cars = centre + correlation * (car - centre) + math.sqrt(
        max(1 - correlation**2, 0)
    ) * spread * rng.standard_normal((count, n_teams))
    form = skill + skill_sd * rng.standard_normal((count, n))
    out_rate = correlation * retire + (1 - correlation) * league
    rows = np.arange(count)[:, None]
    total, wins = np.zeros((count, n)), np.zeros((count, n))
    probability = np.zeros((len(lineup), n, 3))
    baseline = np.zeros((3, n)) if counterfactual else None

    for e, team in enumerate(lineup):
        if e:
            cars = cars + math.sqrt(drift) * rng.standard_normal((count, n_teams))
        present = team >= 0
        # The weekend's car surprise is shared by the sprint and the race.
        weekend = cars + settings.team_noise * rng.standard_normal((count, n_teams))
        for is_sprint in (True, False) if sprint[e] else (False,):
            table = np.zeros(n)
            values = SPRINT_POINTS if is_sprint else RACE_POINTS
            table[: min(len(values), n)] = values[:n]
            factor = sprint_ratio if is_sprint else 1.0
            luck = settings.driver_noise * rng.standard_normal((count, n))
            lost = TROUBLE_MEAN + TROUBLE_SD * rng.standard_normal((count, n))
            luck += np.where(rng.random((count, n)) < settings.trouble, lost, 0)
            dice = rng.random((count, n))
            score = weekend[:, team] + form + luck
            score = np.where((dice < factor * out_rate) | ~present, _RETIRED, score)
            order = np.argsort(score, axis=1)
            gained = np.empty((count, n))
            gained[rows, order] = table
            gained[score >= _RETIRED] = 0
            total += gained
            if not is_sprint:
                won = gained == table[0]
                wins += won
                probability[e, :, 0] = won.mean(axis=0)
                probability[e, :, 1] = (gained >= table[min(2, n - 1)]).mean(axis=0)
                probability[e, :, 2] = (gained > 0).mean(axis=0)
            if baseline is not None:
                ordered = np.take_along_axis(score, order, axis=1)
                average_car = weekend.mean(axis=1)
                for j in range(n):
                    own = weekend[:, team[j]] + form[:, j] + luck[:, j]
                    fails = dice[:, j] < factor * out_rate[j]
                    variants = (
                        (average_car + form[:, j] + luck[:, j], fails),
                        (own - form[:, j] + form.mean(axis=1), fails),
                        (own, dice[:, j] < factor * league),
                    )
                    for v, (value, failed) in enumerate(variants):
                        rivals = (ordered < value[:, None]).sum(axis=1)
                        rivals -= score[:, j] < value
                        baseline[v, j] += np.where(failed, 0, table[rivals]).mean()
    return Simulated(total, wins, probability, baseline)


def _ranks(points: np.ndarray, wins: np.ndarray, seed: int = SEED) -> np.ndarray:
    """Final positions, 1 is champion. Ties go to wins, then to a coin toss."""
    coin = np.random.default_rng(seed).random(points.shape)
    order = np.argsort(-(points + wins * 1e-3 + coin * 1e-4), axis=1)
    ranks = np.empty(points.shape, int)
    np.put_along_axis(ranks, order, np.arange(1, points.shape[1] + 1)[None, :], axis=1)
    return ranks


# ------------------------------------------------------------------------ validation


def validate(season: Season, cuts: tuple[int, ...] = VALIDATION_CUTS) -> list[dict]:
    """Train on the first rounds only, predict the rest, and score against naive rules.

    ``pontos``: chance of winning proportional to current points, and points per round
    simply repeated. ``frequencia``: each driver repeats the share of wins, podiums and
    top tens seen so far (plus one pseudo-round of pure chance).
    """
    report = []
    for cut in cuts:
        if cut < WARM_UP + 2 or cut >= len(season.rounds):
            continue
        settings = calibrate(season, cut)
        s = strength(season, cut, settings)
        drift, _ = development(team_history(season, cut, settings.quali_weight))
        retire, _, league = retirement_rates(season, cut)
        future = season.team[cut:]
        run = simulate(
            s.car, s.skill, s.skill_se, retire, future, season.sprint_round[cut:], settings,
            drift, league_retire=league, sprint_ratio=season.sprint_retirement_ratio,
            count=VALIDATION_SIMULATIONS,
        )
        entered = season.entered[cut:]
        place = np.where(np.isfinite(season.order[cut:]), season.order[cut:], 99)
        seen = season.entered[:cut].sum(axis=0)
        past = np.where(np.isfinite(season.order[:cut]), season.order[:cut], 99)
        current = season.points[:cut].sum(axis=0)
        scores: dict = {"modelo": {}, "pontos": {}, "frequencia": {}}
        reliability = []
        for k, (name, limit) in enumerate((("vitoria", 1), ("podio", 3), ("top10", 10))):
            truth = (place <= limit).astype(float)
            chance = limit / entered.sum(axis=1).mean()
            frequency = ((past <= limit).sum(axis=0) + chance) / (seen + 1)
            forecasts = {
                "modelo": run.event_probability[:, :, k],
                "frequencia": np.tile(frequency, (len(future), 1)),
            }
            if name == "vitoria":
                forecasts["pontos"] = np.tile(current + 1.0, (len(future), 1))
                for key in ("frequencia", "pontos"):
                    table = np.where(entered, forecasts[key], 0)
                    forecasts[key] = table / table.sum(axis=1, keepdims=True)
            for key, p in forecasts.items():
                scores[key][f"brier_{name}"] = float(np.mean((p - truth)[entered] ** 2))
                if name == "vitoria":
                    hit = np.clip(p[truth == 1], 1 / VALIDATION_SIMULATIONS, 1)
                    scores[key]["log_loss_vitoria"] = float(-np.log(hit).mean())
            if name == "podio":
                p = forecasts["modelo"][entered]
                t = truth[entered]
                for low, high in ((0, 0.05), (0.05, 0.2), (0.2, 0.4), (0.4, 0.6), (0.6, 1.01)):
                    inside = (p >= low) & (p < high)
                    if inside.any():
                        reliability.append({
                            "faixa": [low, min(high, 1)], "n": int(inside.sum()),
                            "previsto": round(float(p[inside].mean()), 3),
                            "observado": round(float(t[inside].mean()), 3),
                        })
        rest = season.points[cut:].sum(axis=0)
        active = entered.any(axis=0) & (seen > 0)
        guesses = {
            "modelo": run.points.mean(axis=0),
            "pontos": current / np.maximum(seen, 1) * entered.sum(axis=0),
        }
        for key, guess in guesses.items():
            scores[key]["erro_medio_pontos"] = float(np.abs(guess - rest)[active].mean())
            pair = pd.DataFrame({"a": guess[active], "b": rest[active]}).rank()
            scores[key]["ordem_spearman"] = float(pair.a.corr(pair.b))
        final = run.points + current
        champion = int(np.argmax(season.points.sum(axis=0)))
        odds = (_ranks(final, run.wins + (past == 1).sum(axis=0)) == 1).mean(axis=0)
        report.append({
            "treino_ate_etapa": season.rounds[cut - 1],
            "etapas_previstas": len(future),
            "parametros": _settings_dict(settings),
            "metricas": {
                key: {m: round(v, 4) for m, v in block.items()} for key, block in scores.items()
            },
            "calibracao_podio": reliability,
            "campeao_real": season.drivers[champion],
            "chance_dada_ao_campeao_real": round(float(odds[champion]), 4),
            "lider_na_epoca": season.drivers[int(np.argmax(current))],
        })
    return report


def scoreboard(report: list[dict]) -> list[dict]:
    """In how many cuts the model beat each naive rule, metric by metric."""
    out = []
    for rule in ("pontos", "frequencia"):
        for metric in report[0]["metricas"][rule] if report else ():
            sign = -1 if metric == "ordem_spearman" else 1
            wins = sum(
                sign * r["metricas"]["modelo"][metric] < sign * r["metricas"][rule][metric]
                for r in report
            )
            out.append({"metrica": metric, "referencia": rule, "ganhou": wins, "de": len(report)})
    return out


# ---------------------------------------------------------------------------- output


def _settings_dict(s: Settings) -> dict:
    return {
        "meia_vida_etapas": None if s.half_life > 100 else s.half_life,
        "peso_classificacao_carro": s.quali_weight,
        "peso_classificacao_piloto": s.skill_quali_weight,
        "ruido_piloto_pct": round(s.driver_noise, 3),
        "ruido_carro_pct": round(s.team_noise, 3),
        "chance_de_problema": s.trouble,
        "log_loss_duelos": round(s.log_loss, 4),
    }


def _summary(points: np.ndarray, ranks: np.ndarray) -> dict[str, list]:
    low, middle, high = np.percentile(points, (10, 50, 90), axis=0)
    return {
        "titulo": [round(float(v), 5) for v in (ranks == 1).mean(axis=0)],
        "top3": [round(float(v), 5) for v in (ranks <= 3).mean(axis=0)],
        "pontos": [round(float(v), 1) for v in points.mean(axis=0)],
        "mediana": [round(float(v), 1) for v in middle],
        "p10": [round(float(v), 1) for v in low],
        "p90": [round(float(v), 1) for v in high],
    }


def _histogram(points: np.ndarray, step: int) -> dict:
    """Share of simulations per points bin, one row per competitor, shared edges."""
    edges = np.arange(0, points.max() + step + 1, step)
    rows = [np.histogram(points[:, j], edges)[0] / len(points) for j in range(points.shape[1])]
    return {"passo": step, "bordas": [int(e) for e in edges],
            "linhas": [[round(float(v), 5) for v in row] for row in rows]}


def _positions(ranks: np.ndarray) -> list[list[float]]:
    size = ranks.shape[1]
    return [
        [round(float(v), 5) for v in np.bincount(ranks[:, j], minlength=size + 1)[1:] / len(ranks)]
        for j in range(size)
    ]


METHOD = [
    "Medimos quanto cada carro ficou longe dos rivais, em porcentagem do tempo de volta, na "
    "classificação e no ritmo de corrida de 2026, sem as sessões molhadas.",
    "Comparando companheiros de equipe, que usam o mesmo carro, separamos o que é do piloto do "
    "que é do carro, com cautela quando há poucas corridas em comum.",
    "Testamos quanto o passado recente deve pesar e quanto o acaso mexe em cada corrida, vendo "
    "o que melhor previa a etapa seguinte de 2026.",
    "Para o inverno, os carros mudam de força por sorteio, com o tamanho da mudança tirado do "
    "que se viu dentro de 2026 e da virada de 2022 para 2023.",
    "Depois corremos a temporada de 2027 milhares de vezes, corrida a corrida, com sprints, "
    "abandonos e a pontuação oficial.",
    "A porcentagem é a fatia das temporadas simuladas em que cada um terminou campeão.",
]
LIMITATIONS = [
    "Há só uma temporada deste regulamento: a força do inverno é uma estimativa, não uma medida.",
    "O talento é medido contra o companheiro; se os dois são ótimos, o crédito vai para o carro.",
    "Não entram contratações técnicas, orçamento, testes, nem o novo equilíbrio entre motor a "
    "combustão e elétrico de 2027, que pode mudar a ordem mais do que o previsto.",
    "Câmara tem só quatro corridas na categoria, então a faixa dele é mais incerta.",
    "O modelo supõe os mesmos dois pilotos por equipe o ano todo, sem lesões nem trocas.",
    "A validação testa etapas de 2026 previstas a partir de 2026; a virada de ano não pôde ser "
    "testada com estes dados.",
]


def build(
    connection: duckdb.DuckDBPyConnection,
    grid: dict | None = None,
    simulations: int = SIMULATIONS,
) -> dict:
    """Everything the forecast page needs, ready for ``json.dumps``."""
    grid = grid or json.loads(GRID_PATH.read_text(encoding="utf-8"))
    season = load(connection)
    upto = len(season.rounds)
    settings = calibrate(season, upto)
    now = strength(season, upto, settings)
    flat = strength(season, upto, settings, 1000.0)
    drift, moved = development(team_history(season, upto, settings.quali_weight))
    form = form_change(season, settings.skill_quali_weight, upto)
    retire, team_retire, league = retirement_rates(season, upto)

    seats = [(t["equipe"], s) for t in grid["equipes"] for s in t["pilotos"]]
    teams = [t["equipe"] for t in grid["equipes"]]
    codes = [s["cod"] for _, s in seats]
    team_of = np.array([teams.index(t) for t, _ in seats])
    known = {d: j for j, d in enumerate(season.drivers)}
    prior_se = float(np.median(now.skill_se)) * 2

    def pick(values: np.ndarray, fallback: float) -> np.ndarray:
        return np.array([values[known[c]] if c in known else fallback for c in codes])

    def pick_team(values: np.ndarray, fallback: float) -> np.ndarray:
        return np.array(
            [values[season.teams.index(t)] if t in season.teams else fallback for t in teams]
        )

    car = pick_team(now.car, float(now.car.max()))
    skill = pick(now.skill, 0.0)
    skill_sd = np.sqrt(pick(now.skill_se, prior_se) ** 2 + form**2)
    out_rate = pick(retire, league)
    # A driver who changes team takes the new car's reliability.
    for k, (team, seat) in enumerate(seats):
        j = known.get(seat["cod"])
        last = season.team[np.flatnonzero(season.entered[:, j])[-1], j] if j is not None else -1
        if team in season.teams and (last < 0 or season.teams[last] != team):
            out_rate[k] = team_retire[season.teams.index(team)]
    out_rate = league + RELIABILITY_CARRYOVER * (out_rate - league)

    sprint_rounds = {int(r["etapa"]) for r in grid["calendario"] if r["sprint"]}
    events = [int(r["etapa"]) for r in grid["calendario"]]
    sprint = np.array([e in sprint_rounds for e in events])
    lineup = np.tile(team_of, (len(events), 1))
    member = np.zeros((len(codes), len(teams)))
    member[np.arange(len(codes)), team_of] = 1

    # Size of the winter: midway (in variance) between 2026's own drift and 2022-23.
    history = historical_winter()
    winter = math.sqrt((moved**2 + history**2) / 2)
    full = math.sqrt(2) * car.std()  # expected change when cars are dealt at random
    central = round(float(min(winter / full, 1.0)), 2) if full > 0 else 0.0

    def run(level: float, cars: np.ndarray = car, **extra) -> Simulated:
        return simulate(
            cars, skill, skill_sd, out_rate, lineup, sprint, settings, drift,
            correlation=1 - level**2, league_retire=league,
            sprint_ratio=season.sprint_retirement_ratio, **{"count": simulations, **extra},
        )

    def both(result: Simulated) -> dict:
        ranks = _ranks(result.points, result.wins)
        team_points, team_wins = result.points @ member, result.wins @ member
        return {
            "pilotos": _summary(result.points, ranks),
            "equipes": _summary(team_points, _ranks(team_points, team_wins)),
        }

    levels = []
    main_run = None
    for level in sorted({*FIXED_LEVELS, central}):
        result = run(level)
        if level == central:
            main_run = result
        levels.append({
            "nivel": round(level * 100),
            "central": level == central,
            "mudanca_media_pct": round(level * full, 3),
            **both(result),
        })
    ranks = _ranks(main_run.points, main_run.wins)
    team_points, team_wins = main_run.points @ member, main_run.wins @ member
    team_ranks = _ranks(team_points, team_wins)
    centre = next(x for x in levels if x["central"])
    by_level = {x["nivel"]: x for x in levels}

    parts_run = run(central, count=COUNTERFACTUAL_SIMULATIONS, counterfactual=True)
    parts = parts_run.points.mean(axis=0) - parts_run.baseline

    def entry(block: dict, k: int) -> dict:
        return {key: values[k] for key, values in block.items()}

    driver_positions, team_positions = _positions(ranks), _positions(team_ranks)
    drivers = [
        {
            "cod": code,
            "nome": seat.get("nome") or season.names.get(code, code),
            "equipe": team,
            "confirmado": bool(seat["confirmado"]),
            **entry(centre["pilotos"], k),
            "posicoes": driver_positions[k],
            "decomposicao": {
                "carro_pct": round(float(-(car[team_of[k]] - car.mean())), 3),
                "piloto_pct": round(float(-skill[k]), 3),
                "piloto_incerteza_pct": round(float(skill_sd[k]), 3),
                "abandono": round(float(out_rate[k]), 3),
                "pontos_carro": round(float(parts[0, k]), 1),
                "pontos_piloto": round(float(parts[1, k]), 1),
                "pontos_confiabilidade": round(float(parts[2, k]), 1),
            },
        }
        for k, (code, (team, seat)) in enumerate(zip(codes, seats, strict=True))
    ]
    constructors = [
        {
            "equipe": team,
            **entry(centre["equipes"], k),
            "posicoes": team_positions[k],
            "carro_pct": round(float(-(car[k] - car.mean())), 3),
            "abandono": round(float(np.mean(out_rate[team_of == k])), 3),
        }
        for k, team in enumerate(teams)
    ]
    sample = []
    for s in range(min(SAMPLE_SEASONS, simulations)):
        top = np.argsort(ranks[s])[:6]
        sample.append({
            "campeao": codes[top[0]],
            "equipe_campea": teams[int(np.argmin(team_ranks[s]))],
            "top6": [[codes[j], int(main_run.points[s, j])] for j in top],
        })
    checks = validate(season)
    scenarios = [
        {"id": "carro-igual", "nome": "Carros iguais ao fim de 2026",
         "texto": "Ninguém ganha nem perde nada no inverno; o resto segue a sorte das corridas.",
         **{k: by_level[0][k] for k in ("pilotos", "equipes")}},
        {"id": "central", "nome": "Inverno normal",
         "texto": "A mudança típica de um segundo ano de regulamento. É a previsão principal.",
         **{k: centre[k] for k in ("pilotos", "equipes")}},
        {"id": "ano-inteiro", "nome": "Desde a etapa 1",
         "texto": "Mesmo inverno, mas todas as etapas de 2026 pesam igual, sem favorecer o fim.",
         **both(run(central, pick_team(flat.car, float(flat.car.max()))))},
        {"id": "embaralha", "nome": "Inverno embaralha tudo",
         "texto": "Os carros são sorteados de novo; só o piloto traz algo de 2026.",
         **{k: by_level[100][k] for k in ("pilotos", "equipes")}},
    ]
    return {
        "temporada": grid["temporada"],
        "simulacoes": simulations,
        "semente": SEED,
        "etapas": len(events),
        "sprints": int(sprint.sum()),
        # Order of every list inside "niveis", "cenarios" and "densidade".
        "ordem_pilotos": codes,
        "ordem_equipes": teams,
        "pilotos": drivers,
        "equipes": constructors,
        "densidade": {
            "pilotos": _histogram(main_run.points, 20),
            "equipes": _histogram(team_points, 40),
        },
        "nivel_central": round(central * 100),
        "niveis": levels,
        "cenarios": scenarios,
        "amostra": sample,
        "validacao": checks,
        "placar_validacao": scoreboard(checks),
        "parametros": {
            **_settings_dict(settings),
            "deriva_por_etapa_pct": round(math.sqrt(drift), 3),
            "mudanca_dentro_de_2026_pct": round(moved, 3),
            "mudanca_2022_2023_pct": round(history, 3),
            "fonte_2022_2023": WINTER_SOURCE,
            "inverno_central_pct": round(winter, 3),
            "variacao_de_forma_piloto_pct": round(form, 3),
            "abandono_que_persiste": RELIABILITY_CARRYOVER,
            "abandono_medio": round(league, 3),
            "abandono_sprint_relativo": round(season.sprint_retirement_ratio, 3),
        },
        "metodologia": METHOD,
        "limitacoes": LIMITATIONS,
        "grid": {k: grid[k] for k in ("consultado_em", "fontes", "regulamento")},
    }

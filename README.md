# F1 Live Data Platform

[![CI](https://github.com/GabFontes7/f1-live-data-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/GabFontes7/f1-live-data-platform/actions/workflows/ci.yml)

**The whole 2026 Formula 1 season, from raw timing data to an interactive portal.**

### [Open the live portal](https://gabfontes7.github.io/f1-live-data-platform/)

[![The season page: every driver's points as a trail of light, round by round](docs/images/season.webp)](https://gabfontes7.github.io/f1-live-data-platform/)

A data platform that ingests official timing data, models it in layers with SQL, proves
the result against the FIA's published classification, and publishes what it found: a
replay of every race, a page for every driver and team, and a forecast for 2027. The
portal itself is in Portuguese.

| | |
| --- | --- |
| **Coverage** | 23 rounds, 52 sessions, 36,735 laps |
| **Pipeline** | Python, FastF1, Parquet, DuckDB, SQL |
| **Quality** | 24 documented data-cleaning rules, 203 automated tests, CI on Python 3.10 and 3.12 |
| **Forecast** | Monte Carlo, 20,000 simulated seasons, checked against simple baselines |
| **Front end** | Hand-written HTML, CSS, JavaScript, WebGL and SVG, with no libraries |

## What is in the portal

**A replay of every race.** Cars move on the real track outline. This is Monza, lap 50:
Antonelli, who started 19th, takes the lead from Russell.

![Race replay at Monza](docs/images/replay.webp)

There is no GPS in the data. Each car is placed from its lap and sector times, so where
it is between two timing lines is an estimate.

| A driver's season, round by round | The 2027 forecast |
| --- | --- |
| [![Antonelli's 2026 season](docs/images/driver-season.webp)](https://gabfontes7.github.io/f1-live-data-platform/#ano-ant) | [![Title chances for 2027](docs/images/forecast.webp)](https://gabfontes7.github.io/f1-live-data-platform/#previsao) |

## How it works

```mermaid
flowchart LR
    A[FastF1<br/>official timing] -->|f1-ingest| B[Bronze<br/>Parquet per session]
    B -->|f1-build| C[Silver<br/>typed and conformed]
    C --> D[Gold<br/>session and season tables]
    D -->|f1-site| E[Cleaning rules<br/>and forecast]
    E --> F[Season portal]
    D -->|f1-report| G[Session reports]
```

| Layer | What it holds |
| --- | --- |
| **Bronze** | What FastF1 returned for each session, saved as Parquet and not modelled |
| **Silver** | Laps, results, weather, race control messages and events, in DuckDB |
| **Gold** | Classification, stints, pace, position changes, teammate deltas and season standings |
| **Portal** | Static files. No server, no database and no network needed to open them |

## Three problems worth telling

**A driver whose clock was wrong.** Leclerc finished the Bahrain Grand Prix 4th, but the
raw timestamps put him 17th. His clock was off by 19.57 seconds for the entire race. The
evidence was in his pit entries, 19.6 s out of pattern at all four stops. With the shift
removed, the order matches the official result for all 19 finishers. The full list of
rules is in [ANALISE.md](docs/site/ANALISE.md) (in Portuguese).

**Position changes are not overtakes.** The 2026 São Paulo race shows 219 swaps between
consecutive laps, and 151 of them involve a car entering or leaving the pits. Publishing
the raw count as overtakes would have been wrong by a factor of three. See
[ADR 0006](docs/adr/0006-count-position-changes-not-overtakes.md).

**Qualifying never says which segment a lap belongs to.** Q1, Q2 and Q3 are inferred from
the track emptying between runs, then checked against the published segment times. In
São Paulo, all 22 drivers' best laps matched to the millisecond. See
[ADR 0005](docs/adr/0005-a-section-must-earn-its-place.md).

## How the numbers are checked

Every push rebuilds the FIA's published classification for the 2026 São Paulo Grand Prix
from raw timing data: the podium, the three time penalties applied after the flag, both
unclassified drivers and the fastest lap. It runs against a small committed fixture, so
no Formula 1 account is needed to verify it.

The forecast is tested by training on part of the season and predicting the rest, at five
cut-off points:

- **It beat both baselines** at predicting race winners in all five.
- **It lost to simple past frequency** at predicting podiums in three of the five.
- **The biggest uncertainty is untested:** how much the cars change over the winter. One
  season under these regulations is not enough to measure it, so the portal lets you move
  that assumption and watch the odds change.

The method, results and limits are in [PREVISAO.md](docs/site/PREVISAO.md) (in Portuguese).

## Run it yourself

```bash
git clone https://github.com/GabFontes7/f1-live-data-platform
cd f1-live-data-platform
pip install -e ".[dev]"
pytest -q
```

To rebuild everything from the source, which needs a free Formula 1 account:

```bash
f1-ingest --year 2026 --season --sessions S,Q,R   # download every round
f1-build --all                                    # rebuild the warehouse
f1-site                                           # write the portal to site/
```

Then open `site/index.html` with a double click.

| Command | What it does |
| --- | --- |
| `f1-record` | Records a live session to an append-only raw log |
| `f1-ingest` | Downloads one session, or a whole season, into bronze |
| `f1-build` | Builds silver and gold: `--session`, `--all`, `--list` or `--forget` |
| `f1-season` | Rebuilds only the season-wide tables |
| `f1-site` | Writes the season portal; `--arquivo-unico x.html` also packs it into one file |
| `f1-report` | Writes the earlier, simpler site, one self-contained page per session |

A round that fails to download does not stop the others: each failure is logged, and the
summary at the end names what was skipped and why.

### Recording a live session

The live timing feed requires a free Formula 1 account. Create one at
[account.formula1.com](https://account.formula1.com), then either let the recorder
prompt you once, or set the credentials so it never asks:

```bash
export F1_USERNAME="you@example.com"   # Windows: $env:F1_USERNAME = "..."
export F1_PASSWORD="..."
```

FastF1 stores the resulting token on disk and reuses it, so a reconnect in the middle
of a session does not prompt again. Run `--check-auth` well before a session: a
credential problem discovered at lights out is a session lost.

`--no-auth` exists as a fallback, but FastF1 warns it may work for only some sessions
or return empty or partial data, which is a poor trade on a session that cannot be
recorded twice.

```bash
f1-record --check-auth                      # days before: confirm the login works
f1-record --session 2027-australian-fp1     # start before the session, stop with Ctrl+C
```

The recorder writes to `data/raw/<session>/<session>.txt` and reconnects on its own
until you stop it with Ctrl+C. Start it before the session, leave it alone, stop it
when the session ends.

A recording can be loaded again with FastF1's own `LiveTimingData` reader, so the project
invents no format of its own.

## Design decisions

| ADR | Decision |
| --- | --- |
| [0001](docs/adr/0001-raw-log-is-the-source-of-truth.md) | The raw log is the source of truth |
| [0002](docs/adr/0002-retry-the-network-not-the-bug.md) | Retry the network, not the bug |
| [0003](docs/adr/0003-measure-the-trend-dont-name-it-degradation.md) | Measure the trend, don't name it degradation |
| [0004](docs/adr/0004-one-inline-script-for-tooltips.md) | One inline script, for tooltips only (session reports) |
| [0005](docs/adr/0005-a-section-must-earn-its-place.md) | A section must earn its place from the data |
| [0006](docs/adr/0006-count-position-changes-not-overtakes.md) | Count position changes, not overtakes |
| [0007](docs/adr/0007-the-season-portal-is-a-folder-with-scripts.md) | The season portal is a folder with scripts |

## Known limits

- The Mexico City timing data stops at lap 56 of 71, so that replay ends early.
- Car positions between timing lines are estimated, not measured.
- The forecast assumes the same two drivers per team all year and ignores technical hires,
  budgets and testing.

## What comes next

- dbt models and a star schema on top of the current SQL
- Live processing of a recorded session: gaps, tyre trends and undercut windows
- Structured extraction from race control messages, with a measured evaluation set

## How it was built

The portal was built by directing a team of Claude agents covering data engineering, data
science, design, Formula 1 knowledge and review. No AI runs inside the project: the
analysis is SQL and the forecast is ordinary statistics with a fixed seed.

## Data sources

- **[FastF1](https://github.com/theOehrly/Fast-F1)**: timing, results, weather and race
  control messages, plus the live timing recorder.
- **[f1-circuits](https://github.com/bacinger/f1-circuits)**: track outlines, MIT License.

## Disclaimer

Unofficial and unaffiliated with Formula 1. Driver photos, car images, logos and all
F1-related trademarks belong to their respective owners. Personal, educational and
non-commercial use only.

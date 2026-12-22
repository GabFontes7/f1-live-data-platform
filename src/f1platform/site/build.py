"""Write the static site: ``f1-site [--db FILE] [--output-dir DIR] [--sem-previsao]``.

Copies the hand-written assets, turns the warehouse into ``data/*.js`` and
checks the result. Opening ``index.html`` needs no server.

One page that fails does not take the others down: it is reported, its file is
left out and the exit code is 1. The output folder is recognised by a marker
file; a folder holding anything this command did not write is refused, and only
data files of an earlier run are ever deleted.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import time
from collections.abc import Callable
from pathlib import Path

import duckdb

from f1platform.site import (
    bundle,
    circuits,
    clean,
    export_drivers,
    export_gp,
    export_teams,
    forecast,
)
from f1platform.site.clean import jsonable, team_slug, write_js
from f1platform.site.export_season import (
    Season,
    build_base,
    build_corridas,
    build_temporada,
    count,
)

ASSETS = Path(__file__).with_name("assets")
DEFAULT_DB = Path("data/warehouse.duckdb")
DEFAULT_OUTPUT = Path("site")
MARKER = ".f1-site.json"
# Dropped by file managers; nobody's content.
IGNORED = {".DS_Store", "Thumbs.db", "desktop.ini", "__pycache__"}
SIGNATURE = b"window.F1=window.F1||{}"

# Keys the pages cannot do without, by data key (docs/site/CONTRATO.md).
REQUIRED: dict[str, tuple[str, ...]] = {
    "base": ("ano", "atualizado", "equipes", "pilotos", "gps"),
    "temporada": (
        "campeao", "campea", "capitulos", "classificacao", "construtores", "fases", "etapas",
        "ritmo", "perdidos", "lideranca", "recordes", "achados",
    ),
    "equipes": ("lista", "ritmo", "molhadas"),
    "piloto-": (
        "totais", "frase", "pontosEtapa", "duelos", "etapas", "ritmoResultado", "conversao",
        "perdidos", "melhorFim", "piorFim", "perfil",
    ),
    "ano-": ("etapas", "fases", "sequencias"),
    "equipe-": (
        "frase", "totais", "pontosEtapa", "porEtapa", "pilotos", "ritmo", "porVelocidade",
        "q3Extra", "abandonos", "boxe", "melhorFim", "piorFim",
    ),
    "previsao": ("pilotos", "equipes", "niveis", "cenarios", "amostra", "metodologia", "grid"),
}  # fmt: skip


class OutputRefused(Exception):
    """The output folder holds something this command did not write."""


# ---------------------------------------------------------------- output folder


def asset_files(assets: Path) -> list[str]:
    """Relative POSIX paths of everything to copy."""
    return sorted(
        p.relative_to(assets).as_posix()
        for p in assets.rglob("*")
        if p.is_file() and not (IGNORED & set(p.relative_to(assets).parts))
    )


def _is_ours(path: Path) -> bool:
    with path.open("rb") as handle:
        return SIGNATURE in handle.read(4096)


def check_output(output: Path, assets: Path) -> None:
    """Raise unless ``output`` is new, empty, or only holds an earlier build."""
    if output.is_symlink() or (output.exists() and not output.is_dir()):
        raise OutputRefused(f"{output} não é uma pasta comum.")
    here, source = output.resolve(), assets.resolve()
    if here == source or source in here.parents or here in source.parents:
        raise OutputRefused(f"{output} contém os arquivos de origem do site.")
    if not output.exists():
        return
    known: set[str] = set()
    marker = output / MARKER
    if marker.is_file():
        try:
            known = {MARKER, *json.loads(marker.read_text(encoding="utf-8"))["arquivos"]}
        except (ValueError, KeyError, TypeError) as error:
            raise OutputRefused(f"{marker} está ilegível. Apague a pasta ou use outra.") from error
    strange = []
    for path in sorted(output.rglob("*")):
        relative = path.relative_to(output)
        name = relative.as_posix()
        if IGNORED & set(relative.parts) or (path.is_dir() and not path.is_symlink()):
            continue
        data_file = relative.parent.as_posix() == "data" and path.suffix == ".js"
        if name not in known and not (data_file and path.is_file() and _is_ours(path)):
            strange.append(name)
    if strange:
        more = f" e mais {len(strange) - 3}" if len(strange) > 3 else ""
        raise OutputRefused(
            f"{output} tem arquivos que não são deste site ({', '.join(strange[:3])}{more}). "
            "Escolha outra pasta com --output-dir."
        )


def copy_assets(assets: Path, output: Path) -> list[str]:
    names = asset_files(assets)
    for name in names:
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(assets / name, target)
    return names


def remove_orphans(folder: Path, keep: set[str]) -> list[str]:
    """Delete data files of an earlier build that this one did not write."""
    gone = []
    for path in sorted(folder.glob("*.js")):
        if path.name not in keep and path.is_file() and _is_ours(path):
            path.unlink()
            gone.append(path.name)
    return gone


def missing_references(output: Path) -> list[str]:
    """Local files ``index.html`` asks for that are not there."""
    index = output / "index.html"
    if not index.is_file():
        return ["index.html"]
    found = re.findall(r'(?:src|href)="([^"#:]+)"', index.read_text(encoding="utf-8"))
    return sorted({name for name in found if not (output / name).is_file()})


# ---------------------------------------------------------------- data


def build_previsao(con: duckdb.DuckDBPyConnection, simulations: int | None = None) -> dict:
    """``forecast.build`` in the site's own codes: lower-case drivers, team slugs."""
    grid = json.loads(forecast.GRID_PATH.read_text(encoding="utf-8"))
    data = forecast.build(con, grid, **({"simulations": simulations} if simulations else {}))

    def drivers(codes: list) -> list:
        return [code.lower() for code in codes]

    for item in data["pilotos"]:
        item["cod"], item["equipe"] = item["cod"].lower(), team_slug(item["equipe"])
    for item in data["equipes"]:
        item["equipe"] = team_slug(item["equipe"])
    data["ordem_pilotos"] = drivers(data["ordem_pilotos"])
    data["ordem_equipes"] = [team_slug(t) for t in data["ordem_equipes"]]
    for season in data["amostra"]:
        season["campeao"] = season["campeao"].lower()
        season["equipe_campea"] = team_slug(season["equipe_campea"])
        season["top6"] = [[code.lower(), total] for code, total in season["top6"]]
    for check in data["validacao"]:
        for key in ("campeao_real", "lider_na_epoca"):
            if check.get(key):
                check[key] = check[key].lower()
    return {**data, "calendario": grid.get("calendario", [])}


def build_gp(con: duckdb.DuckDBPyConnection, gp: str) -> dict:
    """``export_gp.build`` with swaps in a fixed order, so two builds are byte-identical.

    Swaps of the same lap come out of the database in no particular order.
    """
    data = export_gp.build(con, gp)
    for kind in ("corrida", "sprint"):
        if data.get(kind):
            data[kind]["trocas"]["pares"].sort(
                key=lambda p: (p["volta"], p["pos"], p["de"], p["para"])
            )
    return data


def pages(season: Season) -> dict[str, Callable[[], object]]:
    """Data key -> how to build it, everything but the forecast."""
    found: dict[str, Callable[[], object]] = {
        "base": lambda: build_base(season),
        "circuitos": circuits.build,
        "temporada": lambda: build_temporada(season),
        "corridas": lambda: build_corridas(season),
        "pilotos": lambda: export_drivers.build_pilotos(season),
        "equipes": lambda: export_teams.build_equipes(season),
    }
    for event in season.events:
        found[f"gp-{event['gp']}"] = lambda gp=event["gp"]: build_gp(season.con, gp)
    for cod in season.codes:
        found[f"piloto-{cod}"] = lambda c=cod: export_drivers.build_piloto(season, c)
        found[f"ano-{cod}"] = lambda c=cod: export_drivers.build_ano(season, c)
    for team in season.teams:
        found[f"equipe-{team}"] = lambda t=team: export_teams.build_equipe(season, t)
    return found


# ---------------------------------------------------------------- checks


def page_problems(key: str, data: object, rounds: int) -> list[str]:
    """What is wrong with one page. Empty when it can be drawn."""
    if not data and key != "circuitos":
        return [f"{key}: sem dados"]
    if key.startswith("gp-"):
        return [f"{key}: {text}" for text in export_gp.problems(data)]
    family = key.partition("-")[0] + "-" if "-" in key else key
    found = [f"{key}: falta {name}" for name in REQUIRED.get(family, ()) if name not in data]
    lists: dict[str, object] = {}
    if family in ("piloto-", "equipe-"):
        lists = {name: data.get(name) for name in ("pontosEtapa", "porEtapa") if name in data}
    if family in ("piloto-", "ano-"):
        lists["etapas"] = data.get("etapas")
    if key == "temporada":
        for table in ("classificacao", "construtores"):
            for row in data.get(table, []):
                name = row.get("cod") or row.get("equipe")
                lists[f"{table}/{name}"] = row.get("porEtapa")
    found += [
        f"{key}: {name} não tem {rounds} etapas"
        for name, value in lists.items() if not isinstance(value, list) or len(value) != rounds
    ]  # fmt: skip
    return found


def season_problems(season: Season, data: dict) -> list[str]:
    """The totals that must agree between the tables and with the results."""
    found = []

    def same(what: str, *values: float) -> None:
        if max(values) - min(values) > 1e-9:
            found.append(f"temporada: {what} não bate ({', '.join(f'{v:g}' for v in values)})")

    drivers, teams = data["classificacao"], data["construtores"]
    official = season.con.execute(
        "SELECT coalesce(sum(points), 0) FROM silver_results r JOIN c_events e"
        " USING (session_slug) WHERE e.session_code IN ('R', 'S')"
    ).fetchone()[0]
    same("total de pontos", official, *(sum(r["pontos"] for r in t) for t in (drivers, teams)))
    for name, expected in (
        ("vitorias", len(season.winner)),
        ("poles", len(season.pole)),
        ("podios", sum(r["finishing_order"] <= 3 for r in season.race.values())),
    ):
        same(name, expected, *(sum(r[name] for r in t) for t in (drivers, teams)))
    for table, who in ((drivers, "pilotos"), (teams, "equipes")):
        ranks, totals = [r["pos"] for r in table], [r["pontos"] for r in table]
        if ranks != sorted(ranks) or totals != sorted(totals, reverse=True):
            found.append(f"temporada: tabela de {who} fora de ordem")
    # The warehouse has its own standings: same points, whoever is listed in it.
    for cod, total in season.con.execute(
        "SELECT lower(driver_code), total_points FROM gold_season_driver_standings"
        " QUALIFY row_number() OVER (PARTITION BY driver_code ORDER BY round_number DESC) = 1"
    ).fetchall():
        same(f"total de {cod.upper()}", total, sum(season.round_points.get(cod, [])))
    return found


# ---------------------------------------------------------------- build


def build_site(
    db: Path = DEFAULT_DB,
    output: Path = DEFAULT_OUTPUT,
    with_forecast: bool = True,
    assets: Path | None = None,
    simulations: int | None = None,
) -> dict:
    """Build the whole site. Returns what was written and what went wrong."""
    db, output, assets = Path(db), Path(output), assets or ASSETS
    if not db.is_file():
        raise FileNotFoundError(f"Banco não encontrado: {db}. Gere com f1-build ou use --db.")
    check_output(output, assets)
    try:
        con = clean.open_clean(db)
    except duckdb.CatalogException as error:
        raise ValueError(f"{db} não tem as tabelas esperadas. Gere com f1-build.") from error
    problems: list[str] = []
    sizes: dict[str, int] = {}
    try:
        lengths = {gp: c.get("km") for gp, c in circuits.build().items()}
        season = Season(con, lengths)
        if not season.n:
            raise ValueError("O banco não tem nenhuma corrida.")
        output.mkdir(parents=True, exist_ok=True)
        known = _known_files(output)
        names = copy_assets(assets, output)
        # Written before the data: an interrupted run must stay recognisable.
        _write_marker(output, known | set(names))
        jobs = pages(season)
        if with_forecast:
            jobs["previsao"] = lambda: build_previsao(con, simulations)
        folder = output / "data"
        for key, job in jobs.items():
            try:
                data = job()
                problems += page_problems(key, data, season.n)
                if key == "temporada":
                    problems += season_problems(season, data)
                target = folder / f"{key}.js"
                sizes[key] = write_js(target, key, jsonable(data))
                if key == "circuitos":
                    # The licence notice has to travel with the outlines.
                    notice = f"/* {circuits.CREDIT} */\n".encode()
                    target.write_bytes(notice + target.read_bytes())
            except Exception as error:  # one page must not take the others down
                sizes.pop(key, None)
                problems.append(f"{key}: não foi gerado ({type(error).__name__}: {error})")
        keep = {f"{key}.js" for key in sizes}
        if not with_forecast:
            keep.add("previsao.js")
        removed = remove_orphans(folder, keep)
        problems += [f"index.html pede {name}, que não existe" for name in
                     missing_references(output)]
    finally:
        con.close()
    return {
        "season": season, "sizes": sizes, "assets": len(names), "removed": removed,
        "problems": problems, "output": output,
        "stale_forecast": not with_forecast and (output / "data" / "previsao.js").is_file(),
    }  # fmt: skip


def _known_files(output: Path) -> set[str]:
    """Files of an earlier build that are still there."""
    marker = output / MARKER
    if not marker.is_file():
        return set()
    listed = json.loads(marker.read_text(encoding="utf-8"))["arquivos"]
    return {name for name in listed if (output / name).is_file()}


def _write_marker(output: Path, names: set[str]) -> None:
    text = json.dumps({"gerador": "f1-site", "arquivos": sorted(names)}, indent=1)
    (output / MARKER).write_bytes((text + "\n").encode("utf-8"))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="f1-site", description="Gera o site estático de F1.")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="banco DuckDB (só leitura)")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT, help="pasta de saída")
    parser.add_argument(
        "--sem-previsao", action="store_true", help="não recalcula a previsão, que é a parte lenta"
    )
    parser.add_argument(
        "--arquivo-unico", type=Path, metavar="ARQUIVO.html",
        help="grava também o site inteiro num só arquivo, para enviar a alguém",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        # Old Windows consoles cannot print every character.
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    started = time.perf_counter()
    try:
        report = build_site(args.db, args.output_dir, not args.sem_previsao)
    except (OutputRefused, OSError, ValueError, duckdb.Error) as error:
        print(f"Erro: {error}", file=sys.stderr)
        return 1
    season, sizes = report["season"], report["sizes"]
    total = sum(sizes.values()) / 1e6
    print(
        f"{season.year}: {count(season.n, 'etapa', 'etapas')}, {len(season.codes)} pilotos, "
        f"{len(season.teams)} equipes."
    )
    print(
        f"{len(sizes)} arquivos de dados ({total:.1f} MB) e {report['assets']} do site, "
        f"em {time.perf_counter() - started:.0f} s."
    )
    if report["removed"]:
        print(f"Removidos de data/: {', '.join(report['removed'])}")
    if args.sem_previsao:
        print("Previsão não recalculada: "
              + ("ficou a anterior." if report["stale_forecast"] else "a página dela fica vazia."))
    for text in report["problems"]:
        print(f"Aviso: {text}", file=sys.stderr)
    if args.arquivo_unico:
        size = bundle.write(report["output"], args.arquivo_unico)
        print(f"Arquivo único: {args.arquivo_unico.resolve()} ({size / 1e6:.1f} MB)")
    print(f"Abra {(report['output'] / 'index.html').resolve()}")
    return 1 if report["problems"] else 0


if __name__ == "__main__":
    sys.exit(main())

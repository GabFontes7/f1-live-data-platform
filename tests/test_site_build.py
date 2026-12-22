"""The ``f1-site`` command: what it writes, what it refuses, what survives a failure."""

from __future__ import annotations

import json
import re
from pathlib import Path

import duckdb
import pytest

from f1platform import season as gold_season
from f1platform import warehouse
from f1platform.site import build, clean, export_gp

FIXTURES = Path("tests/fixtures")


@pytest.fixture(scope="module")
def db(tmp_path_factory):
    path = tmp_path_factory.mktemp("build") / "w.duckdb"
    for session in ("2026-mexico-city-grand-prix-q", "2026-mexico-city-grand-prix-r"):
        warehouse.build(session, FIXTURES, path)
    gold_season.build(path)
    return path


@pytest.fixture
def assets(tmp_path):
    folder = tmp_path / "assets"
    (folder / "js").mkdir(parents=True)
    (folder / "index.html").write_text(
        '<a href="#temporada">x</a><script src="js/core.js"></script>'
        '<script src="data/base.js"></script>',
        encoding="utf-8",
    )
    (folder / "js" / "core.js").write_text("// é\n", encoding="utf-8")
    return folder


def run(db, output, assets, **extra):
    return build.build_site(db, output, with_forecast=False, assets=assets, **extra)


def snapshot(folder: Path) -> dict[str, bytes]:
    return {
        p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob("*") if p.is_file()
    }


def test_a_build_is_complete_and_repeatable(db, assets, tmp_path):
    output = tmp_path / "saída com espaço"

    report = run(db, output, assets)
    first = snapshot(output)
    run(db, output, assets)

    assert report["problems"] == []
    assert {"index.html", "js/core.js", "data/base.js", "data/gp-mexico-city.js",
            "data/ano-ant.js", "data/equipe-mercedes.js"} <= set(first)
    assert snapshot(output) == first


def test_data_files_are_classic_scripts_in_utf8(db, assets, tmp_path):
    run(db, tmp_path / "site", assets)

    text = (tmp_path / "site" / "data" / "base.js").read_bytes()

    assert b"\r" not in text
    body = text.decode("utf-8").split('F1.data["base"]=', 1)[1].rstrip().rstrip(";")
    assert json.loads(body)["pilotos"]["hul"]["sobrenome"] == "Hülkenberg"
    assert b"MIT License" in (tmp_path / "site" / "data" / "circuitos.js").read_bytes()


def test_one_broken_race_does_not_stop_the_rest(db, assets, tmp_path, monkeypatch):
    def broken(con, gp):
        raise RuntimeError("quebrou")

    monkeypatch.setattr(export_gp, "build", broken)

    report = run(db, tmp_path / "site", assets)

    assert len(report["problems"]) == 1 and "gp-mexico-city" in report["problems"][0]
    assert (tmp_path / "site" / "data" / "temporada.js").is_file()
    assert not (tmp_path / "site" / "data" / "gp-mexico-city.js").exists()


def test_only_our_own_leftovers_in_data_are_removed(db, assets, tmp_path):
    output = tmp_path / "site"
    run(db, output, assets)
    old = output / "data" / "gp-antigo.js"
    old.write_bytes((output / "data" / "base.js").read_bytes())
    (assets / "js" / "core.js").rename(assets / "js" / "novo.js")

    report = run(db, output, assets)

    assert report["removed"] == ["gp-antigo.js"] and not old.exists()
    # Outside data/ nothing is deleted, not even a file of an earlier version.
    assert (output / "js" / "core.js").is_file()


@pytest.mark.parametrize("name", ["tese.docx", "data/notas.js", "js/meu.js"])
def test_a_folder_with_other_content_is_refused(db, assets, tmp_path, name):
    output = tmp_path / "site"
    run(db, output, assets)
    mine = output / name
    mine.parent.mkdir(exist_ok=True)
    mine.write_text("meu", encoding="utf-8")

    with pytest.raises(build.OutputRefused, match=mine.name):
        run(db, output, assets)

    assert mine.read_text(encoding="utf-8") == "meu"


def test_the_sources_are_never_the_output(db, assets):
    for output in (assets, assets / "js", assets.parent):
        with pytest.raises(build.OutputRefused):
            run(db, output, assets)


def test_skipping_the_forecast_keeps_the_last_one(db, assets, tmp_path):
    output = tmp_path / "site"
    run(db, output, assets)
    kept = output / "data" / "previsao.js"
    kept.write_bytes((output / "data" / "base.js").read_bytes())

    report = run(db, output, assets)

    assert kept.is_file() and report["stale_forecast"]


def test_the_command_reports_with_its_exit_code(db, assets, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(build, "ASSETS", assets)
    output = tmp_path / "site"

    good = build.main(["--db", str(db), "--output-dir", str(output), "--sem-previsao"])
    printed = capsys.readouterr().out
    (assets / "js" / "core.js").unlink()
    (output / "js" / "core.js").unlink()
    broken = build.main(["--db", str(db), "--output-dir", str(output), "--sem-previsao"])
    missing = build.main(["--db", str(tmp_path / "nada.duckdb"), "--output-dir", str(output)])

    assert (good, broken, missing) == (0, 1, 1)
    assert "1 etapas" not in printed and "1 etapa" in printed
    assert "js/core.js" in capsys.readouterr().err


def test_the_real_assets_ask_nothing_of_the_network():
    """ADR 0007: classic scripts, no library, no request to another host."""
    banned = re.compile(
        r"\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport[ (]|type=.module"
        r"|(?:src|href|action)=[\"']?(?:https?:)?//|url\([\"']?(?:https?:)?//|@import"
    )
    texts = [p for p in build.ASSETS.rglob("*") if p.suffix in (".js", ".css", ".html")]

    found = [
        f"{p.name}: {hit}" for p in texts for hit in banned.findall(p.read_text(encoding="utf-8"))
    ]

    assert texts and found == []


def test_a_locked_output_is_an_error_message_not_a_traceback(db, tmp_path, monkeypatch, capsys):
    def locked(*_):
        raise PermissionError("arquivo em uso")

    monkeypatch.setattr(build, "copy_assets", locked)

    assert build.main(["--db", str(db), "--output-dir", str(tmp_path / "site")]) == 1
    assert "arquivo em uso" in capsys.readouterr().err


def test_an_empty_warehouse_is_explained(tmp_path, capsys):
    empty = tmp_path / "vazio.duckdb"
    duckdb.connect(str(empty)).close()

    assert build.main(["--db", str(empty), "--output-dir", str(tmp_path / "site")]) == 1
    assert "f1-build" in capsys.readouterr().err
    assert not (tmp_path / "site").exists()


def test_a_pit_lane_start_counts_as_the_back_of_the_field(db, tmp_path):
    """The source left Lawson's original 7th slot on in Las Vegas 2026."""
    changed = tmp_path / "w.duckdb"
    changed.write_bytes(db.read_bytes())
    with duckdb.connect(str(changed)) as con:
        con.execute(
            "UPDATE gold_race_classification SET grid_position = 7 WHERE driver_code = 'LAW'"
        )
    con = clean.open_clean(changed)

    grid, from_pits, starters = con.execute(
        "SELECT grid_position, pit_lane_start,"
        " (SELECT count(*) FROM c_results WHERE estado <> 'nao_largou')"
        " FROM c_results WHERE cod = 'law'"
    ).fetchone()
    con.close()

    assert from_pits and grid == starters

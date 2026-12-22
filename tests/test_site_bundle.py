"""The single-file build must need nothing beside it."""

from f1platform.site import bundle


def make_site(root):
    for folder in ("css", "js", "fonts", "img/equipes", "data"):
        (root / folder).mkdir(parents=True)
    (root / "index.html").write_text(
        '<link rel="stylesheet" href="css/base.css"><script src="js/core.js"></script>'
        '<script src="data/base.js"></script><script src="js/ausente.js"></script>',
        encoding="utf-8",
    )
    (root / "css/base.css").write_text('a{src:url("../fonts/x.woff2")}', encoding="utf-8")
    (root / "fonts/x.woff2").write_bytes(b"font")
    (root / "img/equipes/a.webp").write_bytes(b"image")
    (root / "js/core.js").write_text('const t = "</script>é";', encoding="utf-8")
    (root / "data/base.js").write_text("F1.data.base=1;", encoding="utf-8")
    (root / "data/gp-x.js").write_text("F1.data.gp=2;", encoding="utf-8")


def test_everything_is_embedded(tmp_path):
    make_site(tmp_path / "site")
    target = tmp_path / "out" / "portal.html"
    size = bundle.write(tmp_path / "site", target)
    html = target.read_text(encoding="utf-8")
    assert size == target.stat().st_size
    assert "src=" not in html and "href=" not in html and "../fonts" not in html
    assert "img/equipes/a.webp" in html and "data:image/webp;base64," in html
    assert "F1.data.base=1;" in html and "F1.data.gp=2;" in html


def test_a_closing_tag_inside_a_string_does_not_end_the_script(tmp_path):
    make_site(tmp_path)
    html = bundle.render(tmp_path)
    assert html.count("<script>") == html.count("</script>")
    assert r'"<\/script>é"' in html

/* Portal F1: a driver's season, stage by stage (#ano-<cod>).
   One instrument rules the page: the tape. 23 stages on x, stacked tracks, one cursor through all of them.
   Wide screens show the whole tape; on a phone it slides under a fixed cursor and snaps to each stage. */
(function () {
  "use strict";
  const F1 = window.F1, { h, f, ui, raw } = F1;
  const N = () => F1.data.base.gps.length;
  let kept = null;   // stage carried over when the reader switches driver: {gp, foco}
  const last = {};   // stage last fixed for each driver, for back/forward

  /* ---------- words ---------- */
  const NUM = ["zero", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
  const fem = (n) => NUM[n] || String(n);
  const nth = (n, one, many) => fem(n) + " " + (n === 1 ? one : many);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const short = (gp) => { const g = F1.gp(gp) || {}; return g.nomeCurto || g.nome || gp; };
  const code = (gp) => F1.chart.siglaGP(gp);
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const pts = (e) => (e.pontosGP || 0) + (e.pontosSprint || 0);
  const took = (e) => e.status !== "ausente";
  const finished = (e) => e.status === "terminou" && e.chegada != null;
  const span = ([a, b]) => a === b ? "na etapa " + a : b - a === 1 ? `nas etapas ${a} e ${b}` : `nas etapas ${a} a ${b}`;
  const stretch = ([a, b]) => a === 1 ? `nas ${fem(b)} primeiras etapas` : b === N() ? `nas ${fem(b - a + 1)} últimas etapas` : `entre as etapas ${a} e ${b}`;
  const names = (es) => es.map((e) => short(e.gp)).join(", ").replace(/, ([^,]*)$/, " e $1");
  const outcome = (e) => finished(e) ? f.ord(e.chegada) : { abandonou: "Abandonou", nao_largou: "Não largou", ausente: "Fora", desclassificado: "Desclassificado" }[e.status] || "–";
  const brief = (e) => finished(e) ? String(e.chegada) : { abandonou: "Ab", nao_largou: "NL", ausente: "", desclassificado: "DQ" }[e.status] || "–";

  F1.css("ano", `
  .ano-topo { width: min(100% - 2 * var(--goteira), 112rem); margin: clamp(.75rem, 1.6vw, 1.5rem) auto 0; display: grid; gap: var(--e4) var(--e7); align-items: end; }
  .ano-quem { display: flex; align-items: center; gap: var(--e3); min-width: 0; }
  .ano-quem img { width: 52px; height: 52px; object-fit: cover; object-position: top; border-bottom: 2px solid var(--team); flex: none; }
  .ano-quem .escolha { font-size: 1.2rem; font-weight: 700; font-stretch: 108%; min-width: 0; flex: 0 1 auto; }
  .ano-passo { width: 44px; height: 44px; display: grid; place-items: center; flex: none; color: var(--t2); text-decoration: none; transition: color var(--d1); }
  .ano-passo::before { content: ""; width: 11px; height: 11px; border: solid currentColor; border-width: 2px 0 0 2px; rotate: -45deg; translate: 2px 0; }
  .ano-passo[data-prox]::before { rotate: 135deg; translate: -2px 0; }
  .ano-passo:hover { color: var(--t1); } .ano-passo[disabled] { opacity: .3; pointer-events: none; }
  .ano-quem > a:last-child { margin-left: auto; font: 550 1rem/44px var(--f-titulo); white-space: nowrap; color: var(--t2); }
  .ano-quem > a:last-child:hover { color: var(--t1); }
  .ano-topo h1 { font-size: clamp(1.75rem, 1.1rem + 1.5vw, 2.7rem); font-stretch: 118%; font-weight: 750; letter-spacing: -.02em; line-height: 1; max-width: 27ch; }
  .ano-topo h1 + p { color: var(--t2); margin-top: var(--e3); }
  .ano-marcos { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--e5); }
  .ano-marcos button { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .1rem var(--e3); align-items: baseline; text-align: left; min-height: 52px; align-content: center;
    border-bottom: 1px solid var(--linha); font-family: var(--f-titulo); transition: border-color var(--d2), background var(--d2); }
  .ano-marcos small { grid-column: 1 / -1; color: var(--t2); font-size: .9rem; line-height: 1.2; }
  .ano-marcos span { font-weight: 650; font-stretch: 106%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ano-marcos b { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ano-marcos button:hover, .ano-marcos button[aria-pressed="true"] { border-color: var(--team); background: linear-gradient(transparent 40%, color-mix(in oklab, var(--team) 14%, transparent)); }
  @media (min-width: 1000px) { .ano-topo { grid-template-columns: minmax(0, 7fr) minmax(0, 6fr); } .ano-quem { grid-column: 1 / -1; } }
  @media (max-width: 480px) { .ano-quem > a:last-child { display: none; } .ano-quem .escolha { flex: 1; } .ano-marcos { column-gap: var(--e4); }
    .ano-marcos button { font-size: .95rem; column-gap: .4rem; } .ano-marcos span { font-stretch: 92%; } .ano-marcos b { font-stretch: 85%; } .ano-topo h1 { font-size: 1.6rem; } }

  .ano-mesa { width: min(100% - 2 * var(--goteira), 112rem); margin: var(--e5) auto 0; display: grid; gap: var(--e5) var(--e6); }
  @media (min-width: 1180px) { .ano-mesa { grid-template-columns: minmax(0, 1fr) 19.5rem; } }
  .ano-fita { position: relative; display: grid; min-width: 0; font-family: var(--f-titulo); }
  .ano-fita[data-largo] { grid-template-columns: 8.4rem minmax(0, 1fr); }
  .ano-nomes { position: relative; }
  .ano-nome { position: absolute; left: 0; right: .9rem; display: grid; align-content: start; font-size: .92rem; line-height: 1.25; color: var(--t2); }
  .ano-nome span { display: flex; justify-content: space-between; gap: .5rem; white-space: nowrap; font-stretch: 90%; }
  .ano-nome b { color: var(--t1); font-weight: 700; font-stretch: 100%; font-variant-numeric: tabular-nums; }
  .ano-nome small { font-size: .8125rem; color: var(--t3); }
  .ano-rolo { position: relative; overflow: hidden; outline-offset: 6px; cursor: crosshair; touch-action: pan-y; }
  .ano-rolo svg { max-width: none; overflow: visible; }
  .ano-tira { position: relative; }
  .ano-fases { position: absolute; top: 0; display: flex; height: 22px; }
  .ano-fases span { flex: none; font: 500 .84rem/18px var(--f-titulo); font-stretch: 82%; color: var(--t2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-bottom: 1px solid var(--linha-forte); margin-right: 5px; box-sizing: border-box; }
  .ano-rolo svg, .ano-duelo svg { position: relative; z-index: 1; }
  .ano-cursor { position: absolute; z-index: 0; top: 24px; bottom: 0; left: 0; pointer-events: none; transition: transform .2s var(--curva);
    background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--team) 26%, transparent), transparent); }
  .ano-cursor::after { content: ""; position: absolute; left: calc(50% - 1px); top: 0; bottom: 0; width: 2px; background: linear-gradient(#fff, color-mix(in oklab, var(--team) 60%, #fff) 30%, var(--team)); opacity: .6; }
  .ano-cursor[data-espia]::after { opacity: .4; }
  .ano-rolo svg text { font-family: var(--f-titulo); font-variant-numeric: tabular-nums; fill: var(--t1); }
  .ano-et { opacity: .74; transition: opacity var(--d1); } .ano-et.ano-sel { opacity: 1; }
  .ano-rolo svg .ano-sg { font-size: 13.5px; font-stretch: 78%; fill: var(--t2); } .ano-rolo svg .ano-sel .ano-sg { fill: var(--t1); font-weight: 750; }
  .ano-rolo svg .ano-sel text { paint-order: stroke; stroke: color-mix(in oklab, var(--team) 14%, #0b0a09); stroke-width: 7px; stroke-linejoin: round; } .ano-rolo svg .ano-sel rect + .ano-win { stroke: none; }
  .ano-rolo svg .ano-q { fill: var(--t3); }
  .ano-luz { animation: ano-expoe 1.1s var(--curva) both; }
  @keyframes ano-expoe { from { clip-path: inset(-20px 100% -20px 0); } to { clip-path: inset(-20px -20px -20px 0); } }
  .ano-fita:not([data-largo]) { margin-inline: calc(-1 * var(--goteira)); }
  .ano-fita:not([data-largo]) .ano-rolo { overflow-x: auto; scroll-snap-type: x mandatory; touch-action: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
  .ano-fita:not([data-largo]) .ano-rolo::-webkit-scrollbar { display: none; }
  .ano-fita:not([data-largo]) .ano-nomes { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
  .ano-fita:not([data-largo]) .ano-nome { left: var(--goteira); right: var(--goteira); }
  .ano-fita:not([data-largo]) .ano-nome { display: flex; gap: .3rem .9rem; justify-content: space-between; }
  .ano-fita:not([data-largo]) .ano-nome span { justify-content: start; gap: .35rem; background: var(--asfalto); padding-inline: .15rem; }
  .ano-fita:not([data-largo]) .ano-nome small { display: none; }
  .ano-fita:not([data-largo]) .ano-cursor { transition: none; }
  .ano-parada { position: absolute; top: 0; height: 100%; scroll-snap-align: center; pointer-events: none; }
  .ano-legenda { display: flex; flex-wrap: wrap; gap: .3rem 1.3rem; margin-top: var(--e3); font-size: .9rem; color: var(--t2); }
  .ano-legenda span { display: inline-flex; align-items: center; gap: .5rem; } .ano-legenda svg { width: 34px; height: 14px; }
  .ano-legenda [data-largura="p"] { display: none; }
  @media (max-width: 760px) { .ano-legenda [data-largura="p"] { display: inline; } .ano-legenda [data-largura="g"] { display: none; } }

  .ano-det { display: grid; align-content: start; gap: var(--e3); min-width: 0; }
  .ano-det__nav { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--linha-forte); font: 500 1rem/1 var(--f-titulo); color: var(--t2); }
  .ano-det__nav .ano-passo:first-child { margin-left: -12px; } .ano-det__nav .ano-passo:last-child { margin-right: -12px; }
  .ano-det__corpo { display: grid; gap: var(--e3); min-width: 0; align-content: start; }
  .ano-det__pista { width: 100%; height: 132px; }
  .ano-det h2 { font-size: 1.5rem; line-height: 1.05; font-stretch: 112%; }
  .ano-det h2 + p { color: var(--t2); font-size: var(--tx-s); margin-top: .25rem; }
  .ano-det__res { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e3); font: 780 2.6rem/.95 var(--f-titulo); font-stretch: 116%; letter-spacing: -.02em; color: var(--team); }
  .ano-det__res[data-fora] { font-size: 1.7rem; line-height: 2.5rem; color: var(--t1); }
  .ano-det__res small { font-size: 1.05rem; font-weight: 600; font-stretch: 100%; letter-spacing: 0; color: var(--t1); text-align: right; }
  .ano-det__txt { font-size: .98rem; line-height: 1.45; }
  .ano-det__fatos { color: var(--t2); font-size: var(--tx-s); }
  .ano-det table { width: 100%; border-collapse: collapse; font: 500 .98rem/1.2 var(--f-titulo); font-stretch: 88%; font-variant-numeric: tabular-nums; }
  .ano-det th { text-align: left; font-weight: 500; } .ano-det thead th { color: var(--t2); font-size: .86rem; padding-bottom: .3rem; }
  .ano-det td, .ano-det thead th + th { text-align: right; } .ano-det tbody :is(td, th) { border-top: 1px solid var(--linha); padding: .38rem 0; }
  .ano-det tbody a { text-decoration: none; } .ano-det tbody a:hover { text-decoration: underline; }
  .ano-det .botao { justify-self: start; }
  @media (min-width: 620px) and (max-width: 1179px) {
    .ano-det__corpo { grid-template-columns: 15rem minmax(0, 1fr); column-gap: var(--e6); min-height: 21rem; }
    .ano-det__corpo > .ano-det__pista { grid-row: 1 / span 2; height: 100%; min-height: 9rem; } .ano-det__corpo > :not(.ano-det__pista) { grid-column: 2; }
  }
  @media (max-width: 619px) { .ano-det__corpo { grid-template-columns: minmax(0, 1fr) 7rem; min-height: 29rem; } .ano-det__corpo > * { grid-column: 1 / -1; }
    .ano-det__corpo > .ano-det__pista { grid-area: 1 / 2; height: 84px; } .ano-det__corpo > .ano-det__nome { grid-area: 1 / 1; align-self: center; } }

  .ano-ph { display: grid; gap: 0 5px; }
  .ano-ph > div { display: grid; grid-template-rows: subgrid; grid-row: span 4; min-width: 0; }
  .ano-ph__luz { position: relative; height: 11rem; display: flex; align-items: end; }
  .ano-ph__luz i { position: absolute; inset: auto 0 0; height: calc(var(--v) * 74%); border-top: 3px solid color-mix(in oklab, var(--team) 60%, #fff);
    background: linear-gradient(color-mix(in oklab, var(--team) 46%, transparent), color-mix(in oklab, var(--team) 5%, transparent)); box-shadow: 0 -8px 34px -8px color-mix(in oklab, var(--team) 60%, transparent); }
  .ano-ph__luz i[data-nada] { border-top: 1px dashed var(--t3); background: none; box-shadow: none; }
  .ano-ph__luz b { position: absolute; left: 0; bottom: calc(var(--v) * 74% + .5rem); font: 740 clamp(1.7rem, 1.2rem + 1.5vw, 2.7rem)/1 var(--f-titulo); font-stretch: 112%; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ano-ph__luz b small { font-size: .95rem; font-weight: 500; font-stretch: 95%; color: var(--t2); }
  .ano-ph h3 { font-size: 1.12rem; padding-top: var(--e3); border-top: 1px solid var(--linha-forte); } .ano-ph h3 small { display: block; font: 400 var(--tx-s)/1.4 var(--f-texto); color: var(--t2); }
  .ano-ph p { font-size: .98rem; line-height: 1.45; padding: var(--e3) var(--e3) var(--e4) 0; }
  .ano-ph dl { font: 500 .98rem/1.3 var(--f-titulo); padding-right: var(--e5); font-variant-numeric: tabular-nums; }
  .ano-ph dl div { display: flex; justify-content: space-between; gap: .6rem; border-top: 1px solid var(--linha); padding: .4rem 0; } .ano-ph dt { color: var(--t2); } .ano-ph dd .delta { margin-left: .5rem; font-size: .92em; }
  @media (max-width: 899px) { .ano-ph { grid-template-columns: minmax(0, 1fr) !important; gap: var(--e6); } .ano-ph > div { display: block; } .ano-ph__luz { height: calc(2.9rem + var(--v) * 6rem); } .ano-ph__luz i { height: calc(var(--v) * 6rem); } .ano-ph__luz b { bottom: calc(var(--v) * 6rem + .4rem); } .ano-ph dl { padding: 0; } }

  .ano-seq { display: grid; }
  .ano-seq li { display: grid; gap: .5rem; padding: var(--e4) 0 var(--e5); border-top: 1px solid var(--linha); }
  .ano-seq li:first-child { border-top: 0; padding-top: 0; }
  .ano-seq h3 { display: flex; align-items: baseline; gap: .6rem; } .ano-seq h3 b { font: 780 2.3rem/1 var(--f-titulo); font-stretch: 116%; color: var(--team); min-width: 1.6ch; }
  .ano-seq li[data-ruim] h3 b { color: var(--t1); }
  .ano-seq p { color: var(--t2); font-size: var(--tx-s); }
  .ano-seq__fio { display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 3px; height: 10px; }
  .ano-seq__fio i { background: var(--asfalto-4); height: 2px; align-self: center; }
  .ano-seq__fio i[data-on] { height: 10px; background: color-mix(in oklab, var(--team) calc(45% + var(--k) * 55%), #17130f); }
  .ano-seq li[data-ruim] .ano-seq__fio i[data-on] { background: none; box-shadow: inset 0 0 0 1.5px var(--t2); }
  .ano-seq__fio i[data-pula] { height: 2px; }

  .ano-dfiltro { margin-bottom: var(--e5); }
  .ano-dfase { display: grid; gap: var(--e4) var(--e6); padding-top: var(--e5); border-top: 1px solid var(--linha-forte); }
  .ano-dfase + .ano-dfase { margin-top: var(--e6); }
  .ano-dfase > h3 small { display: block; font: 400 var(--tx-s)/1.4 var(--f-texto); color: var(--t2); margin-top: .2rem; }
  .ano-dfase ol { display: grid; gap: 0 var(--e6); }
  .ano-dfase li { display: grid; grid-template-columns: 4.4rem minmax(0, 1fr); gap: 0 var(--e4); padding: var(--e3) 0 var(--e4); border-bottom: 1px solid #ffffff14; align-items: start; }
  .ano-dfase li > svg { width: 4.4rem; height: 3rem; } .ano-dfase li > div:nth-child(1) { display: grid; gap: .4rem; }
  .ano-dfase h4 { font-size: 1.1rem; font-stretch: 106%; display: flex; flex-wrap: wrap; gap: 0 .6rem; align-items: baseline; justify-content: space-between; line-height: 1.3; } .ano-dfase h4 a { text-decoration: none; } .ano-dfase h4 a:hover { text-decoration: underline; }
  .ano-dfase h4 span { font-weight: 500; font-size: .95rem; color: var(--t2); font-stretch: 92%; font-variant-numeric: tabular-nums; } .ano-dfase h4 span b { color: var(--t1); font-weight: 700; }
  .ano-dfase li p { font-size: .98rem; line-height: 1.45; color: #d3d8de; margin-top: .15rem; } .ano-dfase li.ano-fora { grid-template-columns: 1fr; grid-column: 1 / -1; } .ano-dfase li.ano-fora p { color: var(--t2); }
  @media (min-width: 900px) { .ano-dfase { grid-template-columns: 13rem minmax(0, 1fr); } .ano-dfase > h3 { position: sticky; top: calc(var(--topo-h) + 1rem); align-self: start; } .ano-dfase ol { grid-template-columns: 1fr 1fr; } }

  .ano-dmais { display: none; margin-top: var(--e5); }
  @media (max-width: 619px) { .ano-dfase li { grid-template-columns: 3.2rem minmax(0, 1fr); column-gap: var(--e3); } .ano-dfase li > svg { width: 3.2rem; height: 2.4rem; }
    .ano-diario[data-curto] .ano-dfase ~ .ano-dfase { display: none; } .ano-diario[data-curto] + .ano-dmais { display: flex; width: 100%; } }

  .ano-placar { display: flex; flex-wrap: wrap; gap: var(--e4) var(--e7); margin-bottom: var(--e5); }
  .ano-placar div { display: flex; align-items: center; gap: var(--e3); font: 500 1rem/1.25 var(--f-titulo); } .ano-placar img { width: 44px; height: 44px; object-fit: cover; object-position: top; border-bottom: 2px solid var(--team); }
  .ano-placar img[data-traco] { border-bottom-style: dashed; } .ano-placar small { display: block; color: var(--t2); font-size: .92rem; }
  .ano-duelo { position: relative; display: grid; font-family: var(--f-titulo); }
  .ano-duelo[data-largo] { grid-template-columns: 8.4rem minmax(0, 1fr); }
  .ano-duelo__g { position: relative; cursor: pointer; } .ano-duelo svg { max-width: none; overflow: visible; }
  .ano-duelo svg text { fill: var(--t2); font-variant-numeric: tabular-nums; font-family: var(--f-titulo); font-stretch: 80%; }
  .ano-duelo:not([data-largo]) .ano-nomes { position: absolute; inset: 0; pointer-events: none; }
  .ano-duelo:not([data-largo]) .ano-nome { right: 0; display: flex; gap: .8rem; justify-content: space-between; }
  .ano-duelo .ano-cursor { top: 0; } .ano-duelo .ano-cursor::after { display: none; }
  .ano-tab .tempos tbody tr { cursor: pointer; }
  `);

  /* ---------- reading the year ---------- */
  function read(cod) {
    const d = F1.data["ano-" + cod], es = d.etapas, races = es.filter((e) => e.correu), there = es.filter(took), done = races.filter(finished);
    const drv = F1.driver(cod), tot = es.reduce((a, e) => a + pts(e), 0);
    const best = done.length ? Math.min(...done.map((e) => e.chegada)) : null;
    const quits = races.filter((e) => e.status === "abandonou");
    const phases = d.fases.map((p) => {
      const s = es.slice(p.etapas[0] - 1, p.etapas[1]), on = s.filter(took), r = s.filter((e) => e.correu), end = r.filter(finished);
      return { ...p, lista: s, n: on.length, r: r.length, fim: end.length, porEtapa: on.length ? p.pontos / on.length : null,
        grid: mean(r.filter((e) => e.grid != null).map((e) => e.grid)), cheg: mean(end.map((e) => e.chegada)),
        ab: r.filter((e) => e.status === "abandonou"), perdidos: s.reduce((a, e) => a + (e.pontosPerdidos || 0), 0),
        camp: (s.filter((e) => e.posCampeonato != null).pop() || {}).posCampeonato };
    });
    return { cod, d, es, races, there, done, drv, tot, best, quits, phases, teams: [...new Set(there.map((e) => e.equipe).filter(Boolean))] };
  }

  // Best phases by points per stage; a tie (within 2%) names both. One-stage phases do not count.
  function peak(Y) {
    const ok = Y.phases.filter((p) => p.n >= 2), v = (p) => Y.tot ? p.porEtapa : p.cheg == null ? -99 : -p.cheg, m = Math.max(...ok.map(v));
    return ok.filter((p) => m - v(p) <= Math.abs(m) * 0.02);
  }
  const unit = (v) => v < 2 ? "ponto" : "pontos";

  function headline(Y) {
    const n = Y.drv.sobrenome, r = Y.races.length, p = Y.tot;
    const first = Y.races[0], end = Y.races[r - 1], pt = f.plural(p, "ponto", "pontos");
    if (r <= 5) {
      const when = r === 1 ? `só o GP de número ${first.etapa}, ${short(first.gp)},` : r === end.etapa - first.etapa + 1 ? (end.etapa === N() ? `as ${fem(r)} últimas etapas` : `da etapa ${first.etapa} à ${end.etapa}`) : fem(r) + " etapas";
      if (r === 1) return `${n} correu uma única etapa e ${p ? "saiu com " + pt : "não pontuou"}`;
      return `${n} correu ${when} e ${p ? "somou " + pt : "não pontuou"}`;
    }
    if (!p) {
      if (Y.quits.length >= r * 0.45) return `${n} abandonou ${Y.quits.length} de ${r} corridas e não pontuou`;
      return `${n} correu ${r} vezes e chegou no máximo em ${f.ord(Y.best)}`;
    }
    const top = Y.es.reduce((a, e) => pts(e) > pts(a) ? e : a);
    if (pts(top) >= p * 0.4) return `${n} fez ${f.pontos(pts(top))} dos ${pt} do ano em uma só etapa: ${short(top.gp)}`;
    const ph = Y.phases.filter((x) => x.n >= 2).reduce((a, x) => x.porEtapa > a.porEtapa ? x : a);
    if (ph.porEtapa < p / Y.there.length * 1.12) return `${n} pontuou no mesmo ritmo o ano inteiro`;
    if (ph.pontos < p * 0.4) return `O melhor trecho de ${n} foi ${peak(Y).map((x) => stretch(x.etapas)).join(" e ").replace(" etapas e ", " e ")}`;
    return `${n} fez ${f.pontos(ph.pontos)} dos ${pt} ${stretch(ph.etapas)}`;
  }

  // Entry points: each one answers "where" and moves the cursor there.
  function landmarks(Y) {
    const out = [], used = new Set(), add = (e, texto, valor) => { if (e && !used.has(e.etapa)) { used.add(e.etapa); out.push({ e, texto, valor }); } };
    const by = (a, fn) => a.length ? a.reduce((x, e) => fn(e) > fn(x) ? e : x) : null;
    const gain = (e) => e.grid - e.chegada, moved = Y.done.filter((e) => e.grid != null);
    const top = by(Y.es, pts);
    if (pts(top)) add(top, "Rendeu mais", f.plural(pts(top), "ponto", "pontos"));
    else add(by(Y.done, (e) => -e.chegada), "Melhor chegada", f.ord(Y.best));
    const lost = by(Y.races, (e) => e.pontosPerdidos || 0);
    if (lost && lost.pontosPerdidos) add(lost, "Custou mais", "−" + f.plural(lost.pontosPerdidos, "ponto", "pontos"));
    const up = by(moved.filter((e) => !used.has(e.etapa)), gain), down = by(moved.filter((e) => !used.has(e.etapa)), (e) => -gain(e));
    if (up && gain(up) > 0) add(up, "Maior recuperação", `${f.ord(up.grid)} a ${f.ord(up.chegada)}`);
    if (down && gain(down) < 0) add(down, "Maior queda", `${f.ord(down.grid)} a ${f.ord(down.chegada)}`);
    if (out.length < 4 && Y.races.length > 5) add(by(Y.races.filter((e) => e.volta1 != null && e.grid != null && !used.has(e.etapa)), (e) => e.grid - e.volta1), "Melhor largada", (() => {
      const e = by(Y.races.filter((x) => x.volta1 != null && x.grid != null && !used.has(x.etapa)), (x) => x.grid - x.volta1); return e ? `${f.ord(e.grid)} a ${f.ord(e.volta1)}` : ""; })());
    return out;
  }

  /* ---------- the tape ---------- */
  function tape(host, Y, onPick) {
    const n = Y.es.length, gps = F1.data.base.gps, sprint = Y.es.some((e) => e.sprintPos != null);
    const maxP = Math.max(10, ...Y.es.map((e) => pts(e) + (e.pontosPerdidos || 0)));
    const gaps = Y.es.filter((e) => e.atrasPole != null).map((e) => e.atrasPole).sort((a, b) => a - b);
    const maxG = Math.min(0.05, Math.max(0.012, (gaps[Math.floor(gaps.length * 0.9)] || 0) * 1.15));
    const champ = Y.es.map((e) => e.posCampeonato).filter((v) => v != null);
    let c0 = Math.max(1, Math.min(...champ) - 1), c1 = Math.min(25, Math.max(...champ) + 1);
    while (c1 - c0 < 5) { if (c0 > 1) c0--; if (c1 < 25) c1++; }
    F1.render(host, h`<div class="ano-nomes" aria-hidden="true"></div><div class="ano-rolo" role="slider" tabindex="0" aria-label="${"Etapas de " + Y.drv.completo + ". Use as setas"}" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="1"></div>`);
    const side = host.querySelector(".ano-nomes"), roll = host.querySelector(".ano-rolo");
    let G = null, sel = 0, cur = null, shown = -1, goal = null, timer = 0, W = 0;

    function draw(first) {
      const full = host.clientWidth;
      if (!full || full === W) return;
      W = full;
      const wide = full >= 640, gut = wide ? 134.4 : 0, view = full - gut, c = wide ? (view - 42) / n : 62, off = wide ? 0 : (view - c) / 2;
      host.toggleAttribute("data-largo", wide);
      const top = wide ? 0 : 25, T = {};
      let y = 50;
      const track = (k, hh, gap = wide ? 10 : 8) => { T[k] = { t: y, y: y + top, h: hh }; y += top + hh + gap; };
      track("vai", wide ? 164 : 98); if (wide) { T.fim = { t: y - 6, y: y - 6, h: 30 }; y += 32; } else { T.fim = { t: y - 8, y: y - 8, h: 28 }; y += 28; }
      track("pontos", wide ? 88 : 50); if (sprint) track("sprint", wide ? 24 : 22); track("pole", wide ? 62 : 36); track("camp", wide ? 74 : 48, 0);
      const H = y + 8, lane = 15, posY = (p) => T.vai.y + 5 + (Math.min(22, p) - 1) / 21 * (T.vai.h - lane - 10), out = T.vai.y + T.vai.h - 5;
      const X = (i, u = 0.5) => off + (i + u) * c, cy = (v) => T.camp.y + 5 + (v - c0) / (c1 - c0) * (T.camp.h - 10);
      const nf = (v) => (+v).toFixed(1), x0 = off, x1 = off + n * c, s = [];
      const rule = (yy, dash) => `<path d="M${nf(x0)} ${nf(yy)}H${nf(x1)}" stroke="#fff" stroke-opacity="${dash ? 0.16 : 0.1}"${dash ? ' stroke-dasharray="2 5"' : ""}/>`;
      s.push(rule(posY(1)), rule(posY(10.5), 1), rule(posY(22)), rule(T.pontos.y + T.pontos.h), rule(T.pole.y), rule(cy(c0)), rule(cy(c1)));
      if (wide) {
        const tick = (yy, t) => s.push(`<text x="${nf(x1 + 6)}" y="${nf(yy + 4)}" font-size="12.5" style="fill:var(--t3)">${t}</text>`);
        tick(posY(1), "1º"); tick(posY(10.5), "10º"); tick(posY(22), "22º"); tick(T.pole.y, "0"); tick(T.pole.y + T.pole.h - 8, "+" + f.pct(maxG, 1)); tick(cy(c0), f.ord(c0)); tick(cy(c1), f.ord(c1));
      }
      // absences: one quiet block per run
      for (let i = 0; i < n; i++) if (!took(Y.es[i])) {
        let j = i; while (j + 1 < n && !took(Y.es[j + 1])) j++;
        const w = (j - i + 1) * c, big = w > 190;
        s.push(`<rect x="${nf(X(i, 0) + 2)}" y="50" width="${nf(w - 4)}" height="${nf(H - 58)}" fill="url(#ano-hachura)"/>`);
        const say = big ? `Não participou ${i ? "das" : "das"} etapas ${i + 1} a ${j + 1}` : "Fora";
        if (wide) s.push(`<text x="${nf((X(i, 0) + X(j, 1)) / 2)}" y="${nf(T.vai.y + T.vai.h / 2)}" text-anchor="middle" font-size="14" class="ano-q" style="paint-order:stroke;stroke:#0b0a09;stroke-width:7px">${say}</text>`);
        else for (let k = i; k <= j; k++) s.push(`<text x="${nf(X(k))}" y="${nf(T.vai.y + T.vai.h / 2)}" text-anchor="middle" font-size="13" class="ano-q" style="paint-order:stroke;stroke:#0b0a09;stroke-width:6px">Fora</text>`);
        i = j;
      }
      // championship position: one continuous trail
      const run = Y.es.map((e, i) => e.posCampeonato == null ? null : [X(i), cy(e.posCampeonato)]).filter(Boolean);
      const line = run.map((p, i) => (i ? "L" : "M") + nf(p[0]) + " " + nf(p[1])).join("");
      for (const [w, o] of [[9, 0.1], [4.5, 0.2], [2, 0.95]]) s.push(`<path d="${line}" fill="none" stroke="var(--team)" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`);

      Y.es.forEach((e, i) => {
        const o = [`<text class="ano-sg" x="${nf(X(i))}" y="42" text-anchor="middle">${F1.esc(code(e.gp))}</text>`];
        if (e.equipe && Y.teams.length > 1) o.push(`<path d="M${nf(X(i, 0.04))} 27.5H${nf(X(i, 0.96))}" stroke="var(--team)" stroke-width="3"/>`);
        if (took(e)) {
          // 1. the weekend as a comet: qualifying, grid, lap 1, flag
          const ks = [[0.14, e.posQuali], [0.36, e.grid], [0.58, e.correu ? e.volta1 : null], [0.84, finished(e) ? e.chegada : null]].filter((k) => k[1] != null).map(([u, p]) => [X(i, u), posY(p)]);
          const quit = !finished(e), all = quit ? [...ks, [X(i, 0.84), out]] : ks;
          for (let k = 1; k < all.length; k++) {
            const fall = quit && k === all.length - 1, a = 0.35 + 0.65 * k / (all.length - 1), p = `M${nf(all[k - 1][0])} ${nf(all[k - 1][1])}L${nf(all[k][0])} ${nf(all[k][1])}`;
            if (fall) o.push(`<path d="${p}" stroke="var(--perigo)" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="2 4"/>`);
            else o.push(`<path d="${p}" stroke="var(--team)" stroke-opacity="${(a * 0.24).toFixed(2)}" stroke-width="${nf(6 + 5 * a)}" stroke-linecap="round"/><path d="${p}" stroke="var(--team)" stroke-opacity="${a.toFixed(2)}" stroke-width="${nf(1.2 + 2 * a)}" stroke-linecap="round"/>`);
          }
          ks.forEach((k, j) => { const head = !quit && j === ks.length - 1; o.push(head ? `<circle cx="${nf(k[0])}" cy="${nf(k[1])}" r="${wide ? 4 : 4.5}" fill="#fff" stroke="var(--team)" stroke-width="2"/>` : `<circle cx="${nf(k[0])}" cy="${nf(k[1])}" r="1.7" fill="var(--team)" fill-opacity=".8"/>`); });
          if (quit) { const q = X(i, 0.84); o.push(`<path d="M${nf(q - 4)} ${nf(out - 4)}l8 8m0 -8l-8 8" stroke="var(--${e.status === "abandonou" ? "perigo" : "t2"})" stroke-width="2"/>`); }
          // finishing place, in figures
          const win = e.chegada === 1 && finished(e), fy = T.fim.y + 20;
          if (win) o.push(`<rect x="${nf(X(i) - 12)}" y="${nf(fy - 16)}" width="24" height="21" rx="2" fill="var(--team)"/>`);
          o.push(`<text class="${win ? "ano-win" : ""}" x="${nf(X(i))}" y="${nf(fy)}" text-anchor="middle" font-size="${finished(e) ? 17 : 14}" font-weight="${finished(e) && e.chegada <= 10 ? 750 : 500}" style="${win ? "fill:#0b0a09" : !finished(e) ? "fill:var(--perigo)" : e.chegada > 10 ? "fill:var(--t2)" : ""}">${brief(e)}</text>`);
          // 2. points: race, sprint on top, lost ones as an outline
          const base = T.pontos.y + T.pontos.h, k = (T.pontos.h - 16) / maxP, bw = Math.min(26, c * 0.56), bx = X(i) - bw / 2, g = e.pontosGP * k, sp = e.pontosSprint * k, lo = (e.pontosPerdidos || 0) * k;
          if (g) o.push(`<rect x="${nf(bx)}" y="${nf(base - g)}" width="${nf(bw)}" height="${nf(g)}" fill="var(--team)"/>`);
          if (sp) o.push(`<rect x="${nf(bx)}" y="${nf(base - g - sp)}" width="${nf(bw)}" height="${nf(Math.max(1.5, sp - 1.5))}" fill="color-mix(in oklab, var(--team) 45%, #fff)"/>`);
          if (lo) o.push(`<rect x="${nf(bx + 0.75)}" y="${nf(base - g - sp - lo)}" width="${nf(bw - 1.5)}" height="${nf(lo)}" fill="none" stroke="var(--perigo)" stroke-width="1.5" stroke-dasharray="3 3"/>`);
          const say = pts(e) || lo; if (say) o.push(`<text x="${nf(X(i))}" y="${nf(base - g - sp - lo - 4)}" text-anchor="middle" font-size="13" font-weight="600"${pts(e) ? "" : ' style="fill:var(--perigo)"'}>${pts(e) ? f.pontos(pts(e)) : "−" + f.pontos(e.pontosPerdidos)}</text>`);
          else o.push(`<circle cx="${nf(X(i))}" cy="${nf(base - 3)}" r="1.5" fill="var(--t3)"/>`);
          // 3. sprint
          if (sprint && gps[i].sprint) { const yy = T.sprint.y + T.sprint.h / 2; o.push(`<path d="M${nf(X(i) - 13)} ${nf(yy + 10)}h26" stroke="var(--team)" stroke-opacity="${e.sprintPos != null && e.sprintPos <= 8 ? 1 : 0.35}" stroke-width="2"/><text x="${nf(X(i))}" y="${nf(yy + 5)}" text-anchor="middle" font-size="15" font-weight="${e.sprintPos <= 8 && e.sprintPos != null ? 700 : 500}"${e.sprintPos != null && e.sprintPos <= 8 ? "" : ' style="fill:var(--t2)"'}>${e.sprintPos != null ? e.sprintPos : "–"}</text>`); }
          // 4. distance to pole: hangs from the pole line
          if (e.atrasPole != null) {
            const v = Math.min(1, e.atrasPole / maxG), yy = T.pole.y + v * (T.pole.h - 8), pole = e.posQuali === 1;
            o.push(`<path d="M${nf(X(i))} ${nf(T.pole.y)}V${nf(yy)}" stroke="var(--team)" stroke-opacity=".5" stroke-width="1.5"/>`, e.atrasPole > maxG ? `<path d="M${nf(X(i) - 4.5)} ${nf(yy)}h9l-4.5 7z" fill="var(--team)"/>`
              : `<circle cx="${nf(X(i))}" cy="${nf(yy)}" r="${pole ? 5 : 3.5}" fill="${pole ? "var(--melhor)" : "var(--team)"}"/>`);
          }
        }
        // 5. championship
        if (e.posCampeonato != null) {
          const prev = i ? Y.es[i - 1].posCampeonato : null, mark = prev !== e.posCampeonato || i === n - 1, yy = cy(e.posCampeonato), up = prev != null && e.posCampeonato > prev && e.posCampeonato < c1;
          o.push(`<circle cx="${nf(X(i))}" cy="${nf(yy)}" r="${mark ? 3.5 : 2}" fill="${mark ? "#fff" : "var(--team)"}"/>`);
          if (mark) o.push(`<text x="${nf(X(i))}" y="${nf(up || yy - 8 < T.camp.y + 4 ? yy + 16 : yy - 8)}" text-anchor="middle" font-size="13" font-weight="650" style="paint-order:stroke;stroke:#0b0a09;stroke-width:4px">${e.posCampeonato}</text>`);
        }
        s.push(`<g class="ano-et" data-i="${i}" data-team="${e.equipe || Y.drv.equipe}" fill="none">${o.join("").replace(/<text /g, '<text stroke="none" fill="#f1f4f8" ')}</g>`);
      });
      const total = wide ? view : n * c + view - c;
      const svg = `<svg width="${nf(total)}" height="${H}" viewBox="0 0 ${nf(total)} ${H}" aria-hidden="true" class="${first ? "ano-luz" : ""}"><defs><pattern id="ano-hachura" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 0V9" stroke="#fff" stroke-opacity=".09" stroke-width="2"/></pattern></defs>${s.join("")}</svg>`;
      F1.render(roll, h`<div class="ano-tira" style="width:${nf(total)}px;height:${H}px"><div class="ano-fases" style="left:${nf(off)}px" aria-hidden="true">${Y.phases.map((p) => h`<span style="width:${nf((p.etapas[1] - p.etapas[0] + 1) * c - 5)}px" title="${p.nome}">${p.nome}</span>`)}</div>${raw(svg)}
        ${!wide && Y.es.map((e, i) => h`<i class="ano-parada" style="left:${nf(X(i, 0))}px;width:${c}px"></i>`)}<div class="ano-cursor" style="width:${nf(c)}px"></div></div>`);
      cur = roll.querySelector(".ano-cursor");
      const lab = (k, items) => h`<div class="ano-nome" style="top:${T[k].t + (wide && k !== "fim" && k !== "sprint" ? 0 : wide ? 3 : 0)}px">${items.map(([a, b, sub]) => h`<span>${a}<b data-l="${b}"${b === "d" ? raw(' style="font-stretch:82%"') : ""}></b></span>${sub && h`<small>${sub}</small>`}`)}</div>`;
      F1.render(side, [lab("vai", wide ? [["Classificação", "q"], ["Largada", "g"], ["Volta 1", "v"]] : [["Classif.", "q"], ["Largada", "g"], ["Volta 1", "v"], ["Chegada", "f"]]), wide && lab("fim", [["Chegada", "f"]]),
        lab("pontos", wide ? [["Pontos", "p"], ["Perdidos", "x"]] : [["Pontos", "p"], ["Perdidos", "x"]]), sprint && lab("sprint", [["Sprint", "s"]]), lab("pole", [["Até a pole", "d"]]), lab("camp", [["Campeonato", "c"]])]);
      G = { wide, c, off }; shown = -1;
      place(sel, true); paint(sel);
    }

    function place(i, now) {
      if (!G) return;
      if (G.wide) cur.style.transform = `translateX(${G.off + i * G.c}px)`;
      else if (roll.scrollLeft !== Math.round(i * G.c)) {
        goal = i; clearTimeout(timer); timer = setTimeout(() => { goal = null; }, now ? 120 : 900);
        roll.scrollTo({ left: i * G.c, behavior: now || F1.reduzido() ? "instant" : "smooth" });
      }
      if (!G.wide) cur.style.transform = `translateX(${G.off + i * G.c}px)`;
    }
    function paint(i) {
      if (shown === i) return;
      shown = i;
      const e = Y.es[i], on = roll.querySelector(".ano-sel");
      if (on) on.classList.remove("ano-sel");
      const g = roll.querySelector(`[data-i="${i}"]`); if (g) g.classList.add("ano-sel");
      const v = { q: f.ord(e.posQuali), g: e.largouDoBox ? "dos boxes" : f.ord(e.grid), v: f.ord(e.volta1), f: finished(e) ? f.ord(e.chegada) : brief(e) || "–", p: took(e) ? f.pontos(pts(e)) : "–", x: e.pontosPerdidos ? "−" + f.pontos(e.pontosPerdidos) : "–",
        s: e.sprintPos != null ? f.ord(e.sprintPos) : "–", d: e.posQuali === 1 ? "pole" : e.atrasPoleS != null ? f.dif(e.atrasPoleS) + " s" : "–", c: f.ord(e.posCampeonato) };
      side.querySelectorAll("[data-l]").forEach((b) => { b.textContent = v[b.dataset.l]; });
      cur.dataset.team = e.equipe || Y.drv.equipe;
      roll.setAttribute("aria-valuenow", i + 1);
      roll.setAttribute("aria-valuetext", `Etapa ${i + 1}, ${F1.gp(e.gp).nome}: ${outcome(e)}. ${took(e) ? f.plural(pts(e), "ponto", "pontos") + "." : ""}`);
    }
    const show = (i, peek) => { cur.toggleAttribute("data-espia", !!peek); if (G.wide) place(i); paint(i); onPick(i, !!peek); };
    const at = (ev) => { const r = roll.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - r.left + roll.scrollLeft - G.off) / G.c))); };
    const fix = (i, now) => { i = Math.max(0, Math.min(n - 1, i)); sel = i; if (!G) return; place(i, now); cur.removeAttribute("data-espia"); paint(i); onPick(i, false); };
    roll.addEventListener("pointermove", (ev) => { if (!G.wide) return; const i = at(ev); if (ev.pointerType !== "mouse" || ev.buttons) { if (i !== sel) fix(i); } else if (i !== shown) show(i, i !== sel); });
    roll.addEventListener("pointerdown", (ev) => { if (G.wide) fix(at(ev)); });
    roll.addEventListener("click", (ev) => { if (!G.wide) fix(at(ev)); });
    roll.addEventListener("pointerleave", () => { if (G.wide && shown !== sel) show(sel); });
    roll.addEventListener("scroll", () => {
      if (!G || G.wide) return;
      const i = Math.max(0, Math.min(n - 1, Math.round(roll.scrollLeft / G.c)));
      if (goal != null) { if (i === goal && Math.abs(roll.scrollLeft - goal * G.c) < 2) goal = null; return; }
      if (i !== sel) { sel = i; cur.style.transform = `translateX(${G.off + i * G.c}px)`; paint(i); onPick(i, false); }
    }, { passive: true });
    const ro = new ResizeObserver(() => draw(false)); 
    F1.aoSair(() => { ro.disconnect(); clearTimeout(timer); });
    return { start(i) { sel = i; draw(true); ro.observe(host); onPick(i, false); }, fix, get sel() { return sel; }, el: roll };
  }

  /* ---------- detail of the selected stage ---------- */
  const mateOf = (e) => e.companheiro && F1.data["ano-" + e.companheiro] ? F1.data["ano-" + e.companheiro].etapas[e.etapa - 1] : null;
  function detail(Y, i) {
    const e = Y.es[i], g = F1.gp(e.gp), m = mateOf(e), d = F1.driver(Y.cod, e.equipe);
    const facts = [];
    if (e.liderou) facts.push(`Liderou ${f.plural(e.liderou, "volta", "voltas")}`);
    if (finished(e) && e.posRitmo) facts.push(`${f.ord(e.posRitmo)} melhor ritmo da corrida`);
    if (e.correu && e.paradas != null) facts.push(e.paradas ? f.plural(e.paradas, "parada", "paradas") : "nenhuma parada");
    if (e.punicao) facts.push(`punição de ${f.num(e.punicao, 0)} s`);
    const row = (cod, x, eq) => { const p = F1.driver(cod, eq); return h`<tr data-team="${p.equipe}"><th scope="row">${ui.eq(cod, eq)}<a href="${cod === Y.cod ? p.href : "#ano-" + cod}">${p.sobrenome}</a></th><td>${f.ord(x.posQuali)}</td><td>${x.largouDoBox ? "Box" : f.ord(x.grid)}</td><td>${finished(x) ? f.ord(x.chegada) : brief(x) || "–"}</td><td>${f.pontos(pts(x))}</td></tr>`; };
    return h`<div class="ano-det__nome"><h2>${g.nome}</h2><p>${[f.data(g.data), g.sprint && "com sprint", g.molhada && "com chuva"].filter(Boolean).join(", ")}</p></div>
      <svg class="ano-det__pista" viewBox="0 0 300 132" aria-hidden="true" data-team="${d.equipe}"></svg>
      <div class="ano-det__res" data-team="${d.equipe}"${finished(e) ? "" : raw(" data-fora")}><span>${outcome(e)}</span>${took(e) && h`<small>${pts(e) ? "+" + f.plural(pts(e), "ponto", "pontos") : "sem pontos"}</small>`}</div>
      <p class="ano-det__txt">${e.texto}</p>
      ${facts.length > 0 && h`<p class="ano-det__fatos">${cap(facts.join(", "))}.${e.parcial && " Os tempos desta corrida param na volta 56 de 71; o resultado é o oficial."}</p>`}
      ${m && h`<table><caption class="sr">${"Comparação com o outro carro da equipe"}</caption><thead><tr><th scope="col">${d.time.nome}</th><th scope="col">Classif.</th><th scope="col">Larg.</th><th scope="col">Cheg.</th><th scope="col">Pts</th></tr></thead><tbody>${row(Y.cod, e, e.equipe)}${row(e.companheiro, m, e.equipe)}</tbody></table>`}
      <a class="botao botao--leve" href="${"#corrida-" + e.gp}">${"Abrir o " + g.nome}</a>`;
  }

  /* ---------- phases ---------- */
  function phases(Y) {
    if (Y.races.length <= 5) return null;
    const P = Y.phases, scored = Y.tot > 0, val = (p) => scored ? p.porEtapa : p.cheg;
    const ok = P.filter((p) => p.n && val(p) != null), tops = peak(Y), top = tops[0];
    const max = Math.max(...ok.map(val)), low = Math.min(...ok.map(val)), when = tops.map((p) => p.etapas[0] === 1 || p.etapas[1] === N() ? stretch(p.etapas) : `da ${p.etapas[0]}ª à ${p.etapas[1]}ª`).join(" e ").replace(" etapas e ", " e "), level = (p) => p.n && val(p) != null ? scored ? val(p) / max : (23 - val(p)) / (23 - low) : 0;
    const title = scored ? `${f.num(top.porEtapa, 1)} ${unit(top.porEtapa)} por etapa ${when}` : `O melhor trecho veio ${when.replace(/ª$/, "ª etapa")}, com média de chegada de ${f.num(top.cheg, 1)}`;
    const what = (p, q) => {
      const s = [], wins = p.lista.filter((e) => finished(e) && e.chegada === 1), pods = p.lista.filter((e) => finished(e) && e.chegada <= 3), good = p.lista.filter(finished).sort((a, b) => a.chegada - b.chegada)[0];
      if (!p.r) return "Não disputou nenhuma corrida neste trecho.";
      if (p.r === 1 && p.lista.length > 1) s.push("Só disputou uma corrida neste trecho.");
      if (wins.length) s.push(wins.length > 3 ? `Venceu ${fem(wins.length)} vezes.` : `Venceu: ${names(wins)}.`);
      else if (pods.length) s.push(pods.length > 3 ? `Foi ao pódio ${fem(pods.length)} vezes, sem vencer.` : `Foi ao pódio: ${names(pods)}.`);
      else if (good) s.push(`A melhor chegada foi ${f.ord(good.chegada)}: ${short(good.gp)}.`);
      else s.push("Não terminou nenhuma corrida.");
      if (q && q.r) {
        const g = q.grid - p.grid, c = p.cheg != null && q.cheg != null ? q.cheg - p.cheg : 0;
        const w = (d) => `${f.num(Math.abs(d), 1)} posições mais ${d > 0 ? "à frente" : "atrás"}`;
        if (Math.abs(g) >= 1.5 && Math.abs(c) >= 1.5) s.push(Math.sign(g) === Math.sign(c) ? `Largou e chegou mais ${g > 0 ? "à frente" : "atrás"} do que no trecho anterior.` : g > 0 ? "Largou mais à frente, mas chegou mais atrás do que no trecho anterior." : "Largou mais atrás, mas chegou mais à frente do que no trecho anterior.");
        else if (Math.abs(g) >= 1.5) s.push(`Passou a largar ${w(g)}, em média.`);
        else if (Math.abs(c) >= 1.5) s.push(`Passou a chegar ${w(c)}, em média.`);
        else s.push("Manteve a média de largada e de chegada.");
      }
      if (p.ab.length) s.push(`${cap(nth(p.ab.length, "abandono", "abandonos").replace(/^uma/, "um").replace(/^duas/, "dois"))}${p.perdidos ? p.ab.length > 1 ? ` custaram ${f.plural(p.perdidos, "ponto", "pontos")}` : ` custou ${f.plural(p.perdidos, "ponto", "pontos")}` : ""}.`);
      return s.join(" ");
    };
    const dl = (p, q) => {
      const line = (t, a, b) => h`<div><dt>${t}</dt><dd>${a == null ? "–" : f.num(a, 1)}${a != null && b != null && Math.abs(a - b) >= 0.05 && ui.delta(b - a, f.num(Math.abs(b - a), 1))}</dd></div>`;
      return h`<dl>${line("Largada média", p.grid, q && q.grid)}${line("Chegada média", p.cheg, q && q.cheg)}<div><dt>Campeonato</dt><dd>${q && q.camp && p.camp && q.camp !== p.camp ? `${f.ord(q.camp)} para ${f.ord(p.camp)}` : f.ord(p.camp)}</dd></div></dl>`;
    };
    return h`<section class="sec"><div class="sec__cab sec__cab--linha"><h2>${title}</h2><p>${scored ? "Quanto mais largo o bloco, mais etapas; quanto mais alto, mais pontos por etapa disputada." : "Sem pontos no ano, a altura mostra a chegada média: quanto mais alto, mais à frente."} As setas comparam com o trecho anterior.</p></div>
      <div class="ano-ph" style="grid-template-columns:${P.map((p) => `minmax(0,${p.etapas[1] - p.etapas[0] + 3}fr)`).join(" ")}">${P.map((p, i) => h`<div><div class="ano-ph__luz" style="--v:${level(p).toFixed(3)}"><i${level(p) > 0 ? "" : raw(" data-nada")}></i><b>${val(p) == null ? "–" : f.num(val(p), 1)} <small>${scored ? "por etapa" : "de média"}</small></b></div>
        <h3>${p.nome}<small>${`Etapas ${p.etapas[0]} a ${p.etapas[1]}`}${scored && `, ${f.plural(p.pontos, "ponto", "pontos")}`}</small></h3><p>${what(p, P[i - 1])}</p>${dl(p, P[i - 1])}</div>`)}</div></section>`;
  }

  /* ---------- streaks ---------- */
  const BAD = /Jejum|Abandono/;
  const TIT = { "Vitórias em série": (n) => `${cap(fem(n))} vitórias seguidas`, "Pódio atrás de pódio": (n) => `${cap(fem(n))} pódios seguidos`.replace("Duas", "Dois"), "Sempre nos pontos": (n) => `${cap(fem(n))} corridas seguidas nos pontos`,
    "Na frente aos sábados": (n) => `${cap(fem(n))} classificações seguidas à frente na equipe`, "Abandonos em sequência": (n) => `${cap(fem(n))} abandonos seguidos`.replace("Duas", "Dois"), "Jejum de pontos": (n) => `${cap(fem(n))} corridas seguidas sem pontuar` };
  function streaks(Y) {
    const S = Y.d.sequencias || [];
    if (!S.length) return null;
    const good = S.filter((s) => !BAD.test(s.titulo)), lead = good.find((s) => s.n >= 3) || good[0] || S.reduce((a, s) => s.n > a.n ? s : a);
    const dry = S.find((s) => /Jejum/.test(s.titulo)), title = (s) => (TIT[s.titulo] || (() => s.titulo))(s.n);
    const head = dry && dry !== lead && dry.n >= 7 ? `${title(dry)}: a sequência que marcou o ano` : title(lead);
    return h`<section class="sec sec--lado"><div class="sec__cab"><h2>${head}</h2><p>Cada fio tem as ${N()} etapas do ano. Preenchido é sequência boa; em contorno, a que custou.</p></div>
      <ol class="ano-seq" style="--n:${N()}">${S.map((s) => { const [a, b] = s.etapas; return h`<li${BAD.test(s.titulo) ? raw(" data-ruim") : ""}><h3><b>${s.n}</b>${s.titulo}</h3><div class="ano-seq__fio" aria-hidden="true">${Y.es.map((e) => { const inside = e.etapa >= a && e.etapa <= b, gone = inside && !e.correu && !/sábados/.test(s.titulo) || inside && !took(e);
        return h`<i${inside && !gone ? raw(` data-on style="--k:${((e.etapa - a) / Math.max(1, b - a)).toFixed(2)}"`) : gone ? raw(" data-pula") : ""}></i>`; })}</div><p>${s.texto}</p></li>`; })}</ol></section>`;
  }

  /* ---------- against the other car ---------- */
  function duel(Y) {
    const L = Y.es.map((e) => {
      const m = mateOf(e); if (!m || !took(e)) return null;
      const q = e.posQuali != null || m.posQuali != null ? (e.posQuali ?? 99) < (m.posQuali ?? 99) ? 1 : -1 : 0;
      return { e, m, q, r: finished(e) && finished(m) ? e.chegada < m.chegada ? 1 : -1 : 0, gq: e.atrasCompanheiroQuali, gr: e.atrasCompanheiroRitmo };
    });
    const X = L.filter(Boolean); if (!X.length) return null;
    const count = (k, s, a = X) => a.filter((x) => x[k] === s).length;
    const mates = [...new Set(X.map((x) => x.e.companheiro))], q = [count("q", 1), count("q", -1)], r = [count("r", 1), count("r", -1)];
    const main = F1.driver(mates.length === 1 ? mates[0] : X.map((x) => x.e.companheiro).sort((a, b) => X.filter((x) => x.e.companheiro === b).length - X.filter((x) => x.e.companheiro === a).length)[0]);
    const who = mates.length === 1 ? main.sobrenome : "quem dividiu a equipe";
    const sig = (a) => Math.sign(a[0] - a[1]), n = Y.drv.sobrenome;
    let title;
    if (r[0] + r[1] === 0) title = q[0] > q[1] ? `${n} largou o fim de semana à frente de ${who} no sábado` : `No sábado, ${who} foi mais rápido que ${n}`;
    else if (!sig(q) && !sig(r)) title = `${n} e ${who} empataram no sábado e no domingo`;
    else if (sig(q) === sig(r)) title = sig(q) > 0 ? `${n} ficou à frente de ${who} no sábado e no domingo` : `${cap(who)} levou a melhor no sábado e no domingo`;
    else if (!sig(q)) title = `Empate no sábado; no domingo, ${sig(r) > 0 ? n : who} terminou mais vezes na frente`;
    else if (!sig(r)) title = `${cap(sig(q) > 0 ? n : who)} levou o sábado; no domingo, empate`;
    else title = sig(q) > 0 ? `${n} levou o sábado, mas ${who} terminou mais vezes na frente` : `${cap(who)} levou o sábado, mas ${n} terminou mais vezes na frente`;
    if (r[0] + r[1] === 0) title = q[0] > q[1] ? `${n} foi melhor que ${who} no sábado` : `${cap(who)} foi melhor que ${n} no sábado`;
    return { L, q, r, title, mates, html: h`<section class="sec"><div class="sec__cab sec__cab--linha"><h2>${title}</h2><p>Barra para cima: ${n} andou mais rápido. Para baixo: o outro carro. Só entram as etapas em que os dois marcaram tempo.</p></div>
      <div class="ano-placar">${mates.map((c) => { const s = X.filter((x) => x.e.companheiro === c), eq = s[0].e.equipe, d = F1.driver(c, eq); return h`<div data-team="${eq}"><img src="${d.rosto}" alt="" loading="lazy"${d.traco ? raw(" data-traco") : ""}><p><a href="${"#ano-" + c}">${"Com " + d.sobrenome}</a><small>${`${f.plural(s.length, "etapa", "etapas")}: ${count("q", 1, s)} a ${count("q", -1, s)} na classificação, ${count("r", 1, s)} a ${count("r", -1, s)} na chegada`}</small></p></div>`; })}</div>
      <div class="ano-duelo" role="img" aria-label="${title + ". Os números de cada etapa estão na tabela no fim da página."}"></div>
      <p class="nota" style="margin-top:var(--e5)"><b>Placar.</b> Na classificação, vale a posição. Na chegada, só contam as corridas que os dois terminaram.</p></section>` };
  }
  function duelChart(host, Y, D, pick) {
    let W = 0, cur, c, at = 0;
    const draw = () => {
      const full = host.clientWidth; if (!full || full === W) return; W = full;
      const wide = full >= 640, view = full - (wide ? 134.4 : 0), n = Y.es.length; c = view / n;
      host.toggleAttribute("data-largo", wide);
      const hd = wide ? 0 : 22, lh = wide ? 104 : 84, y1 = 38 + hd, y2 = y1 + lh + 18 + hd, y3 = y2 + lh + 18 + hd, H = y3 + 50, nf = (v) => (+v).toFixed(1), s = [];
      const lane = (y, k, capv) => {
        const mid = y + lh / 2; s.push(`<path d="M0 ${mid}H${nf(view)}" stroke="#fff" stroke-opacity=".28"/>`);
        D.L.forEach((x, i) => { if (!x || x[k] == null) return;
          const v = -x[k], t = Math.min(1, Math.abs(v) / capv), hh = Math.max(1.5, t * (lh / 2 - 6)), bw = Math.min(22, c * 0.56), xx = i * c + c / 2, up = v >= 0;
          s.push(`<g data-team="${x.e.equipe}"><rect x="${nf(xx - bw / 2)}" y="${nf(up ? mid - hh : mid)}" width="${nf(bw)}" height="${nf(hh)}" fill="${up ? "var(--team)" : "none"}"${up ? "" : ' stroke="var(--t2)" stroke-width="1.5"'}/>${Math.abs(v) > capv ? `<path d="M${nf(xx - 5)} ${nf(up ? mid - hh - 3 : mid + hh + 3)}h10l-5 ${up ? -6 : 6}z" fill="${up ? "var(--team)" : "var(--t2)"}"/>` : ""}</g>`); });
      };
      const grid = Y.es.map((e, i) => `<text x="${nf(i * c + c / 2)}" y="16" text-anchor="middle" font-size="${wide ? 13.5 : 12}">${wide ? F1.esc(code(e.gp)) : i + 1}</text>`);
      const top = (k, lo) => { const a = D.L.filter((x) => x && x[k] != null).map((x) => Math.abs(x[k])).sort((p, q) => p - q); return Math.max(lo, (a[Math.floor((a.length - 1) * 0.88)] || 0) * 1.1); };
      const cq = top("gq", 0.3), cr = top("gr", 0.3);
      lane(y1, "gq", cq); lane(y2, "gr", cr);
      D.L.forEach((x, i) => {
        const xx = nf(i * c + c / 2);
        if (!x) { s.push(`<path d="M${nf(i * c + 2)} ${y3 + 22}H${nf(i * c + c - 2)}" stroke="#fff" stroke-opacity=".14"/>`); return; }
        const t = (e, y, on) => `<text x="${xx}" y="${y}" text-anchor="middle" font-size="${wide ? 16 : 13}" font-weight="${on ? 750 : 450}" style="fill:${on ? "var(--t1)" : "var(--t3)"}">${brief(e) || "–"}</text>`;
        s.push(t(x.e, y3 + 15, x.r > 0 || finished(x.e) && !finished(x.m)), t(x.m, y3 + 40, x.r < 0 || finished(x.m) && !finished(x.e)));
      });
      const lab = (y, a, b) => h`<div class="ano-nome" style="top:${y - hd}px"><span>${a}</span><small>${b}</small></div>`;
      F1.render(host, h`<div class="ano-nomes">${lab(y1, "Classificação", wide ? "diferença de tempo" : `escala: ${f.num(cq, 1)} s`)}${wide && h`<div class="ano-nome" style="top:${y1 + lh - 20}px"><small>${`até ${f.num(cq, 1)} s`}</small></div>`}${lab(y2, "Ritmo de corrida", wide ? "por volta" : `escala: ${f.num(cr, 1)} s por volta`)}${wide && h`<div class="ano-nome" style="top:${y2 + lh - 20}px"><small>${`até ${f.num(cr, 1)} s`}</small></div>`}
        ${wide ? h`<div class="ano-nome" style="top:${y3}px"><span>${"Chegada de " + Y.drv.sigla}</span></div><div class="ano-nome" style="top:${y3 + 25}px"><span>Do outro carro</span></div>` : h`<div class="ano-nome" style="top:${y3 - hd - 2}px"><span>${`Chegada: ${Y.drv.sobrenome} em cima`}</span></div>`}</div>
        <div class="ano-duelo__g" style="height:${H}px">${raw(`<svg width="${nf(view)}" height="${H}" viewBox="0 0 ${nf(view)} ${H}" fill="none">${grid.join("")}${s.join("")}</svg>`)}<div class="ano-cursor" style="width:${nf(c)}px"></div></div>`);
      cur = host.querySelector(".ano-cursor"); sync(at);
      const g = host.querySelector(".ano-duelo__g"), idx = (ev) => Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - g.getBoundingClientRect().left) / c)));
      F1.tip.bind(g, (ev) => {
        const i = idx(ev), x = D.L[i], e = Y.es[i]; if (!x) return h`<b>${short(e.gp)}</b><small>${took(e) ? "Sem comparação" : "Não participou"}</small>`;
        const m = F1.driver(x.e.companheiro).sobrenome, t = (v, u) => v == null ? null : Math.abs(v) < 0.0005 ? "tempos iguais" : `${Y.drv.sobrenome} ${f.num(Math.abs(v), 3)} s ${u}${v < 0 ? "à frente" : "atrás"}`;
        return h`<b>${short(e.gp)}</b><small>${"Contra " + m}</small>${t(x.gq, "") && h`<div>${"Classificação: " + t(x.gq, "")}</div>`}${t(x.gr, "") && h`<div>${"Ritmo: " + t(x.gr, "por volta ")}</div>`}<div>${`Chegada: ${outcome(x.e)} e ${outcome(x.m)}`}</div>`;
      });
      g.addEventListener("click", (ev) => pick(idx(ev)));
    };
    const sync = (i) => { at = i; if (cur) { cur.style.transform = `translateX(${i * c}px)`; cur.dataset.team = Y.es[i].equipe || Y.drv.equipe; } };
    const ro = new ResizeObserver(draw); ro.observe(host); F1.aoSair(() => ro.disconnect()); draw();
    return { sync };
  }

  /* ---------- diary ---------- */
  function diary(Y) {
    const kind = (e) => !took(e) ? "fora" : (pts(e) > 0 ? "pontos" : "zero") + (e.correu && finished(e) ? "" : " quebra");
    const A = Y.there, cnt = { todas: A.length, pontos: A.filter((e) => pts(e) > 0).length, zero: A.filter((e) => !pts(e)).length, quebra: A.filter((e) => !finished(e)).length };
    const item = (e) => h`<li data-k="${kind(e)}" data-team="${e.equipe || Y.drv.equipe}"><svg viewBox="0 0 88 60" data-pista="${e.gp}" aria-hidden="true"></svg><div><h4><a href="${"#corrida-" + e.gp}">${short(e.gp)}</a><span><b>${outcome(e)}</b>${pts(e) > 0 && `, ${f.plural(pts(e), "ponto", "pontos")}`}</span></h4><p>${e.texto}</p></div></li>`;
    const groups = Y.phases.map((p) => {
      const out = [];
      for (let i = 0; i < p.lista.length; i++) {
        if (took(p.lista[i])) { out.push(item(p.lista[i])); continue; }
        let j = i; while (j + 1 < p.lista.length && !took(p.lista[j + 1])) j++;
        out.push(h`<li class="ano-fora" data-k="fora"><p>${`Não participou ${span([p.lista[i].etapa, p.lista[j].etapa])}.`.replace("na etapa", "da etapa").replace("nas etapas", "das etapas")}</p></li>`); i = j;
      }
      return p.n ? h`<div class="ano-dfase"><h3>${p.nome}<small>${`Etapas ${p.etapas[0]} a ${p.etapas[1]}`}</small></h3><ol>${out}</ol></div>` : null;
    });
    const title = Y.races.length <= 5 ? "O que aconteceu em cada corrida" : cnt.pontos ? `${Y.drv.sobrenome} pontuou em ${cnt.pontos} das ${cnt.todas} etapas que disputou` : `${Y.drv.sobrenome} recebeu a bandeirada em ${Y.done.length} das ${Y.races.length} corridas`;
    const opts = [["todas", `Todas (${cnt.todas})`], cnt.pontos && ["pontos", `Com pontos (${cnt.pontos})`], cnt.zero && ["zero", `Sem pontos (${cnt.zero})`], cnt.quebra && ["quebra", `Sem terminar (${cnt.quebra})`]].filter(Boolean);
    return h`<section class="sec"><div class="sec__cab"><h2>${title}</h2></div>${Y.races.length > 5 && h`<div class="ano-dfiltro">${F1.segmento("Mostrar etapas", opts, "todas")}</div>`}<div class="ano-diario"${groups.filter(Boolean).length > 1 ? raw(" data-curto") : ""}>${groups}</div><button class="botao botao--leve ano-dmais" type="button">Mostrar o resto do ano</button></section>`;
  }

  /* ---------- full table ---------- */
  function table(Y) {
    const multi = Y.teams.length > 1, sp = Y.es.some((e) => e.sprintPos != null), lost = Y.es.some((e) => e.pontosPerdidos), led = Y.es.some((e) => e.liderou);
    const th = (t, cls = "n") => h`<th scope="col" class="${cls}"><button type="button">${t}</button></th>`;
    const td = (txt, v, cls = "") => h`<td class="${"n " + cls}" data-v="${v == null ? "" : v}">${txt}</td>`, o = (v) => td(f.ord(v), v);
    return h`<section class="sec ano-tab"><div class="sec__cab"><h2>O ano inteiro em números</h2></div>
      <div class="rolagem" tabindex="0" role="region" aria-label="Tabela com todas as etapas"><table class="tempos"><caption>Toque no cabeçalho para ordenar e na linha para levar o cursor da fita até a etapa. Diferenças negativas: mais rápido que o companheiro de equipe.</caption>
      <thead><tr>${th("Etapa", "pos")}${th("GP", "fixa")}${multi && th("Equipe", "")}${th("Classif.")}${th("Até a pole")}${th("Largada")}${th("Volta 1")}${th("Chegada")}${th("Ritmo")}${th("Pontos")}${sp && th("Sprint")}${lost && th("Perdidos")}${th("Total")}${th("Campeonato")}${led && th("Liderou")}${th("Paradas")}${th("Classif. x comp.")}${th("Ritmo x comp.")}</tr></thead>
      <tbody>${Y.es.map((e, i) => took(e) ? h`<tr data-i="${i}" data-team="${e.equipe}"><td class="pos" data-v="${e.etapa}">${e.etapa}</td><th scope="row" class="fixa"><a href="${"#corrida-" + e.gp}">${short(e.gp)}</a></th>${multi && h`<td>${F1.team(e.equipe).nome}</td>`}
        ${o(e.posQuali)}${td(e.posQuali === 1 ? "pole" : f.dif(e.atrasPoleS), e.atrasPole, e.posQuali === 1 ? "melhor" : "")}${td(e.largouDoBox ? "Box" : f.ord(e.grid), e.grid)}${o(e.volta1)}${td(outcome(e), finished(e) ? e.chegada : 100, finished(e) ? "" : "fraco")}${o(e.posRitmo)}${td(f.pontos(e.pontosGP), e.pontosGP)}${sp && td(e.sprintPos != null ? `${f.ord(e.sprintPos)}${e.pontosSprint ? " (+" + f.pontos(e.pontosSprint) + ")" : ""}` : "–", e.sprintPos)}${lost && td(e.pontosPerdidos ? f.pontos(e.pontosPerdidos) : "–", e.pontosPerdidos || null)}${td(f.pontos(e.total), e.total)}${o(e.posCampeonato)}${led && td(e.liderou ? f.plural(e.liderou, "volta", "voltas") : "–", e.liderou || null)}${td(e.correu ? f.num(e.paradas, 0) : "–", e.correu ? e.paradas : null)}${td(f.dif(e.atrasCompanheiroQuali), e.atrasCompanheiroQuali)}${td(f.dif(e.atrasCompanheiroRitmo), e.atrasCompanheiroRitmo)}</tr>` : null)}</tbody></table></div>
      <p class="nota" style="margin-top:var(--e4)"><b>Como ler.</b> Classificação e ritmo em segundos (ritmo, por volta). Total e campeonato já contam a etapa e a sprint. Pontos perdidos são os da posição que ocupava ao abandonar. Etapas em que não participou ficam de fora.</p></section>`;
  }

  /* ---------- page ---------- */
  F1.page("ano", {
    title: (cod) => "2026 de " + F1.driver(cod).completo,
    load(cod) {
      const all = F1.data.base.pilotos, me = all[cod], keys = ["ano-" + cod, "circuitos"];
      if (me) for (const c in all) if (c !== cod && all[c].equipes.some((t) => me.equipes.includes(t))) keys.push("ano-" + c);
      return keys;
    },
    render(root, cod, ctx) {
      const all = F1.data.base.pilotos; if (!all[cod]) ctx.naoEncontrado();
      const Y = read(cod), n = Y.es.length, order = Object.keys(all).sort((a, b) => all[a].pos - all[b].pos), me = order.indexOf(cod);
      ctx.equipe(Y.drv.equipe); ctx.titulo("2026 de " + Y.drv.completo);
      const marks = landmarks(Y), D = duel(Y), odd = Y.there.filter((e) => e.equipe && e.equipe !== Y.drv.equipe);
      const note = odd.length ? `Correu pela ${F1.team(odd[0].equipe).nome} ${span([odd[0].etapa, odd[odd.length - 1].etapa])}; no resto do ano, pela ${Y.drv.time.nome}.` : null;
      const side = (c, prox) => c ? h`<button class="ano-passo" type="button" data-vai="${c}"${prox ? raw(" data-prox") : ""} aria-label="${(prox ? "Próximo no campeonato: " : "Anterior no campeonato: ") + F1.driver(c).completo}"></button>` : h`<button class="ano-passo" type="button" disabled${prox ? raw(" data-prox") : ""} aria-label="${prox ? "Fim da lista" : "Início da lista"}"></button>`;
      F1.render(root, h`<header class="ano-topo"><div class="ano-quem"><img src="${Y.drv.rosto}" alt="">${side(order[me - 1])}<select class="escolha" aria-label="Trocar de piloto e manter a etapa">${order.map((c) => h`<option value="${c}"${c === cod ? raw(" selected") : ""}>${`${all[c].pos}º ${F1.driver(c).sobrenome}`}</option>`)}</select>${side(order[me + 1], true)}<a href="${Y.drv.href}">Perfil do piloto</a></div>
          <div><h1>${headline(Y)}</h1>${note && h`<p>${note}</p>`}</div>
          ${marks.length > 1 && h`<div class="ano-marcos" role="group" aria-label="Etapas que explicam o ano">${marks.map((m) => h`<button type="button" data-ir="${m.e.etapa - 1}" aria-pressed="false"><small>${m.texto}</small><span>${short(m.e.gp)}</span><b>${m.valor}</b></button>`)}</div>`}</header>
        <section class="ano-mesa" aria-label="Fita do ano"><div style="min-width:0"><div class="ano-fita"></div>
          <div class="ano-legenda"><span><svg viewBox="0 0 34 14" aria-hidden="true"><path d="M2 11L12 9 21 5 30 3" fill="none" stroke="var(--team)" stroke-width="2"/><circle cx="30" cy="3" r="2.8" fill="#fff"/></svg>Classificação, largada, volta 1, chegada</span>${Y.es.some((e) => took(e) && !finished(e)) && h`<span><svg viewBox="0 0 14 14" style="width:14px" aria-hidden="true"><path d="M3 3l8 8m0-8l-8 8" stroke="var(--perigo)" stroke-width="2"/></svg>Não terminou</span>`}${Y.es.some((e) => e.pontosPerdidos) && h`<span><svg viewBox="0 0 14 14" style="width:14px" aria-hidden="true"><rect x="2" y="1" width="10" height="12" fill="none" stroke="var(--perigo)" stroke-width="1.5" stroke-dasharray="3 2"/></svg>Pontos perdidos</span>`}${Y.es.some((e) => e.pontosSprint) && h`<span><svg viewBox="0 0 14 14" style="width:14px" aria-hidden="true"><rect x="2" y="6" width="10" height="8" fill="var(--team)"/><rect x="2" y="1" width="10" height="4" fill="color-mix(in oklab, var(--team) 45%, #fff)"/></svg>Pontos da sprint</span>`}<span data-largura="g">Clique para fixar a etapa; as setas do teclado andam uma a uma.</span><span data-largura="p">Deslize a fita para andar pelas etapas.</span></div></div>
          <aside class="ano-det" aria-label="Detalhe da etapa"><div class="ano-det__nav"><button class="ano-passo" type="button" data-passo="-1" aria-label="Etapa anterior"></button><span></span><button class="ano-passo" type="button" data-prox data-passo="1" aria-label="Próxima etapa"></button></div><div class="ano-det__corpo"></div></aside></section>
        ${phases(Y)}${streaks(Y)}${D && D.html}${diary(Y)}${table(Y)}
        ${ui.sequencia(me > 0 ? { href: "#ano-" + order[me - 1], rotulo: `${f.ord(me)} no campeonato`, titulo: F1.driver(order[me - 1]).sobrenome } : null, me < order.length - 1 ? { href: "#ano-" + order[me + 1], rotulo: `${f.ord(me + 2)} no campeonato`, titulo: F1.driver(order[me + 1]).sobrenome } : null)}`);

      const box = root.querySelector(".ano-det__corpo"), nav = root.querySelector(".ano-det__nav span"), steps = root.querySelectorAll("[data-passo]"), circ = F1.data.circuitos;
      let duo = null;
      const onPick = (i, peek) => {
        const e = Y.es[i];
        F1.render(box, detail(Y, i)); F1.pista(box.querySelector(".ano-det__pista"), circ[e.gp], { espessura: 2.5 });
        nav.textContent = `Etapa ${i + 1} de ${n}`;
        if (peek) return;
        last[cod] = e.gp; steps[0].disabled = i === 0; steps[1].disabled = i === n - 1;
        root.querySelectorAll("[data-ir]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.ir === i)));
        if (duo) duo.sync(i);
      };
      const T = tape(root.querySelector(".ano-fita"), Y, onPick);
      const from = kept && kept.gp || last[cod], start = Y.es.findIndex((e) => e.gp === from), focus = kept && kept.foco; kept = null;
      T.start(start >= 0 ? start : marks.length ? marks[0].e.etapa - 1 : Y.es.findIndex((e) => e.correu));
      const host = root.querySelector(".ano-duelo"); if (host) { duo = duelChart(host, Y, D, (i) => T.fix(i)); duo.sync(T.sel); }

      const change = (c, foco) => { kept = { gp: Y.es[T.sel].gp, foco }; F1.go("#ano-" + c); };
      const select = root.querySelector("select");
      ctx.on(select, "change", () => change(select.value, "select"));
      if (focus) setTimeout(() => { const el = root.querySelector(focus); if (el && !el.disabled) el.focus({ preventScroll: true }); }, 0);
      ctx.on(root, "click", (ev) => {
        const b = ev.target.closest("[data-vai],[data-ir],[data-passo],tr[data-i]"); if (!b) return;
        if (b.dataset.vai) change(b.dataset.vai, b.hasAttribute("data-prox") ? ".ano-quem [data-prox]" : ".ano-quem .ano-passo");
        else if (b.dataset.ir) T.fix(+b.dataset.ir);
        else if (b.dataset.passo) T.fix(T.sel + +b.dataset.passo);
        else if (!ev.target.closest("a") && b.closest(".ano-tab")) { T.fix(+b.dataset.i); mark(+b.dataset.i); F1.anunciar(`Cursor da fita em ${short(Y.es[b.dataset.i].gp)}`); }
      });
      const mark = (i) => root.querySelectorAll(".ano-tab tr[data-i]").forEach((r) => r.classList.toggle("ativo", +r.dataset.i === i));
      ctx.on(document, "keydown", (ev) => {
        if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        const t = ev.target, on = t === T.el, idle = t === document.body || t.id === "conteudo" || t.closest && t.closest(".ano-mesa, .ano-marcos");
        if (!on && !idle) return;
        const r = T.el.getBoundingClientRect(); if (!on && (r.bottom < 80 || r.top > innerHeight - 80)) return;
        const to = { ArrowRight: T.sel + 1, ArrowLeft: T.sel - 1, ...(on ? { ArrowUp: T.sel + 1, ArrowDown: T.sel - 1, Home: 0, End: n - 1 } : {}) }[ev.key];
        if (to === undefined) return;
        ev.preventDefault(); T.fix(to);
      });
      const di = root.querySelector(".ano-diario");
      ctx.on(root, "change", (ev) => {
        if (!ev.target.closest(".ano-dfiltro")) return;
        const v = ev.target.value; di.removeAttribute("data-curto");
        di.querySelectorAll("li").forEach((li) => { li.hidden = v !== "todas" && !li.dataset.k.split(" ").includes(v); });
        di.querySelectorAll(".ano-dfase").forEach((g) => { g.hidden = !g.querySelector("li:not([hidden])"); });
      });
      ctx.on(root.querySelector(".ano-dmais"), "click", () => { di.removeAttribute("data-curto"); const a = di.querySelector(".ano-dfase ~ .ano-dfase a"); if (a) a.focus({ preventScroll: true }); });
      const io = new IntersectionObserver((xs) => { for (const x of xs) if (x.isIntersecting) { io.unobserve(x.target); F1.pista(x.target, circ[x.target.dataset.pista], { espessura: 1.6 }); } }, { rootMargin: "300px" });
      di.querySelectorAll("[data-pista]").forEach((s) => io.observe(s)); ctx.aoSair(() => io.disconnect());
      F1.ordenavel(root.querySelector(".ano-tab table"));
    },
  });
})();

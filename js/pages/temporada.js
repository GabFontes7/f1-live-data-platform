/* Portal F1: season page (home). Tells the year: champion, chapters, 23 rounds, standings, pace, findings, losses. */
(function () {
  "use strict";
  const { h, f, ui } = F1;
  const NUM = ["zero", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
  const ext = (n) => NUM[n] || String(n);
  const extM = (n) => (n === 1 ? "um" : n === 2 ? "dois" : ext(n)), maius = (t) => t[0].toUpperCase() + t.slice(1);
  const soma = (v) => v.reduce((a, b) => a + (b || 0), 0);
  const lista = (v) => (v.length < 2 ? v.join("") : v.slice(0, -1).join(", ") + " e " + v[v.length - 1]);
  const num = (s) => parseFloat(String(s).replace(",", "."));
  const rosto = (cod, equipe) => h`<img class="tp-rosto" src="${F1.driver(cod, equipe).rosto}" alt="" width="160" height="160" loading="lazy">`;

  const CSS = `
  .tp-junta { margin-top: calc(var(--e8) * 1.25); }
  .tp-grande { font: 800 clamp(3.4rem, 1.6rem + 6vw, 8rem)/.84 var(--f-titulo); font-stretch: 125%; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
  .tp-rosto { width: 2.75rem; height: 2.75rem; object-fit: cover; object-position: top; border-radius: 50%; background: color-mix(in oklab, var(--team) 34%, var(--asfalto-2)); flex: none; }

  /* poster: the champion stands behind the champion car */
  .tp-poster { position: relative; isolation: isolate; overflow: clip; margin-top: var(--e7); container-type: inline-size; }
  .tp-poster__luz { position: absolute; inset: 0; mask: linear-gradient(transparent, #000 22%, #000 80%, transparent); width: 100%; height: 100%; z-index: -3; }
  .tp-poster__in { width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); position: relative; }
  .tp-camp { padding-top: clamp(3rem, 7vw, 7rem); display: grid; align-content: start; gap: var(--e5); min-height: clamp(38rem, 58cqi, 54rem); }
  .tp-camp h2 { font-size: clamp(2.6rem, 1rem + 5.6cqi, 6.6rem); font-weight: 800; font-stretch: 125%; letter-spacing: -.035em; line-height: .88; max-width: none; }
  .tp-camp h2 small { display: block; font-size: .36em; font-weight: 500; font-stretch: 104%; letter-spacing: -.005em; line-height: 1.3; }
  .tp-camp h2 a, .tp-eq h2 a { text-decoration: none; } .tp-camp h2 a:hover, .tp-eq h2 a:hover { text-decoration: underline .06em var(--team); }
  .tp-camp > p, .tp-eq p { color: var(--t2); max-width: 46ch; }
  .tp-foto { position: absolute; z-index: -2; right: 9%; bottom: 1cqi; height: calc(100% - 3.5cqi); width: auto; max-width: none; filter: drop-shadow(0 0 60px #000c) brightness(1.08); }
  .tp-carro { position: relative; z-index: 1; display: block; width: min(94cqi, 82rem); height: auto; margin: -13cqi 1cqi 0 auto; filter: drop-shadow(0 26px 22px #000d) brightness(1.12); }
  .tp-eq { width: min(100% - 2 * var(--goteira), var(--largura)); margin: var(--e6) auto 0; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: var(--e5) var(--e7); align-items: end; }
  .tp-eq h2 small { display: block; font-size: .5em; font-weight: 500; font-stretch: 104%; letter-spacing: 0; line-height: 1.3; }
  .tp-eq h2 { font-size: var(--tt-l); font-weight: 780; font-stretch: 122%; letter-spacing: -.025em; margin-bottom: var(--e4); }
  @container (max-width: 960px) { .tp-eq { grid-template-columns: minmax(0, 1fr); } }
  @container (max-width: 760px) {
    .tp-poster__in { display: block; }
    .tp-camp { min-height: 0; padding-top: var(--e6); }
    .tp-foto { position: relative; right: auto; bottom: auto; display: block; height: auto; width: 88cqi; margin: var(--e4) auto 0; aspect-ratio: 720 / 900; object-fit: cover; object-position: top; mask: none; }
    .tp-carro { width: 104cqi; margin: -20cqi -4cqi 0; }
  }

  /* chapters: the chart stays, the text passes */
  .tp-hist { display: grid; grid-template-columns: minmax(0, 9fr) minmax(0, 4fr); gap: var(--e7); }
  .tp-hist__fixo { position: sticky; top: calc(var(--topo-h) + 4vh); align-self: start; }
  .tp-hist__agora { display: flex; justify-content: space-between; gap: var(--e4); align-items: baseline; font: 600 1.05rem/1.3 var(--f-titulo); min-height: 2.8em; color: var(--t2); }
  .tp-hist__agora b { color: var(--t1); font-stretch: 110%; }
  .tp-caps { padding: 8vh 0 24vh; }
  .tp-cap { min-height: 74vh; display: grid; align-content: center; gap: var(--e4); color: var(--t3); transition: color var(--d2); }
  .tp-cap h3 { font-size: clamp(1.5rem, 1rem + 1.4vw, 2.3rem); font-weight: 720; font-stretch: 114%; line-height: 1.04; }
  .tp-cap[data-on] { color: var(--t2); } .tp-cap[data-on] h3 { color: var(--t1); }
  .tp-cap__gps { display: flex; flex-wrap: wrap; gap: .25rem 1.3rem; }
  .tp-cap__gps a { display: inline-flex; align-items: center; gap: .55rem; min-height: 48px; text-decoration: none; font: 600 1rem/1.2 var(--f-titulo); color: var(--t2); }
  .tp-cap__gps a:hover { color: var(--t1); text-decoration: underline var(--team); }
  .tp-cap:not([data-on]) img { filter: grayscale(1) brightness(.6); }
  .tp-cap img { transition: filter var(--d2); }
  @media (max-width: 999px) {
    .tp-hist { display: block; } .tp-hist__agora { min-height: 0; }
    .tp-hist__fixo { top: var(--topo-h); z-index: 3; background: var(--asfalto); margin-inline: calc(-1 * var(--goteira)); padding: .5rem var(--goteira) .75rem; box-shadow: 0 1px var(--linha), 0 18px 24px var(--asfalto); }
    .tp-caps { padding: 6vh 0 4vh; } .tp-cap { min-height: 52svh; align-content: start; padding-top: 5vh; }
  }

  @media (max-width: 560px) { .tp-hist__agora { display: grid; gap: 0; margin-bottom: .3rem; } }

  /* 23 rounds: one beam per race */
  .tp-ano { overflow-x: auto; scrollbar-width: thin; scroll-snap-type: x proximity; padding: 0 max(var(--goteira), calc(50% - var(--largura) / 2)); }
  .tp-ano__in { display: grid; grid-template-columns: repeat(23, minmax(3.4rem, 1fr)); min-width: 100%; }
  .tp-et { position: relative; display: grid; grid-template-rows: 20rem auto auto; justify-items: center; scroll-snap-align: center; font: 600 .95rem/1.2 var(--f-titulo); color: var(--t2); padding-bottom: .9rem; }
  .tp-et__feixe { position: relative; width: 100%; height: 100%; display: grid; align-content: end; justify-items: center; }
  .tp-et__feixe i { width: 4px; height: calc(var(--n) * 14.6rem); background: linear-gradient(0deg, color-mix(in oklab, var(--team) 12%, transparent), var(--team) 70%, color-mix(in oklab, var(--team) 40%, #fff)); transform-origin: bottom; transition: width var(--d2), box-shadow var(--d2); }
  .tp-et__nota { font-stretch: 108%; margin-bottom: .3rem; font-variant-numeric: tabular-nums; }
  .tp-et .tp-rosto { transition: scale var(--d2) var(--curva); }
  .tp-et__gp { padding-top: .7rem; width: 100%; border-top: 1px solid var(--linha-forte); color: var(--t1); font-stretch: 100%; }
  .tp-et__pole { padding-top: .35rem; } .tp-et__pole small { display: block; font-size: .8125rem; font-weight: 500; }
  .tp-et::after { content: ""; position: absolute; inset: auto 12% 0; height: 3px; background: linear-gradient(90deg, var(--team), #fff); scale: 0 1; transition: scale var(--d2) var(--curva); }
  .tp-et:hover, .tp-et[aria-pressed="true"] { color: var(--t1); }
  .tp-et:focus-visible { outline-offset: -3px; }
  .tp-et[aria-pressed="true"] { background: linear-gradient(transparent 30%, color-mix(in oklab, var(--team) 20%, transparent)); }
  .tp-et[aria-pressed="true"]::after { scale: 1; }
  .tp-et[aria-pressed="true"] i { width: 8px; box-shadow: 0 0 26px 2px color-mix(in oklab, var(--team) 60%, transparent); }
  .tp-et[aria-pressed="true"] .tp-rosto, .tp-et:hover .tp-rosto { scale: 1.14; }
  .tp-ficha { width: min(100% - 2 * var(--goteira), var(--largura)); margin: var(--e6) auto 0; display: grid; grid-template-columns: 15rem minmax(0, 1fr) auto; gap: var(--e5) var(--e7); align-items: center; min-height: 15rem; }
  .tp-ficha svg { width: 100%; aspect-ratio: 1; overflow: visible; }
  .tp-ficha h3 { font-size: clamp(1.5rem, 1.1rem + 1.7vw, 2.7rem); font-weight: 720; font-stretch: 114%; line-height: 1.05; margin: .35rem 0 var(--e5); max-width: 26ch; }
  .tp-ficha p { color: var(--t2); } .tp-ficha dl { display: flex; flex-wrap: wrap; gap: var(--e4) var(--e6); }
  .tp-ficha dt { color: var(--t2); font-size: var(--tx-s); } .tp-ficha dd { margin: 0; font: 650 1.2rem/1.3 var(--f-titulo); }
  .tp-ficha dd a { text-decoration: none; } .tp-ficha dd a:hover { text-decoration: underline; }
  .tp-ficha__nav { display: grid; gap: var(--e3); } .tp-ficha__nav div { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e3); }
  @media (max-width: 999px) { .tp-ficha { grid-template-columns: minmax(0, 1fr); } .tp-ficha__svg { width: 9rem; } .tp-et { grid-template-rows: 16rem auto auto; } .tp-et__feixe i { height: calc(var(--n) * 11rem); } }

  /* standings as distance travelled */
  #tp-pil .segmento legend { float: none; line-height: 1.8; } #tp-pil .segmento label { padding-inline: .85rem; }
  .tp-fase { display: block; min-height: 3.2em; margin-block: var(--e4); color: var(--t2); }
  .tp-corrida { display: grid; }
  .tp-lin { display: grid; grid-template-columns: 2rem 9.5rem minmax(0, 1fr) 4rem; gap: 0 var(--e4); align-items: center; min-height: 3.9rem; text-decoration: none; font: 600 1.08rem/1.15 var(--f-titulo); border-bottom: 1px solid #ffffff12; }
  .tp-lin:hover .tp-lin__nome { text-decoration: underline 2px var(--team); text-underline-offset: .2em; }
  .tp-lin__pos { color: var(--t2); text-align: right; font-variant-numeric: tabular-nums; font-stretch: 110%; }
  .tp-lin__nome { font-stretch: 108%; } .tp-lin__v { text-align: right; font-size: 1.4rem; font-stretch: 110%; font-variant-numeric: tabular-nums; }
  .tp-via { position: relative; height: 2.6rem; --carro: 9.4rem; }
  .tp-via__luz { position: absolute; left: 0; bottom: .55rem; height: 5px; display: flex; gap: .7%; width: calc(var(--v) * (100% - var(--carro)) + 1.2rem); transition: width .9s var(--curva); }
  .tp-via__luz i { flex: var(--q) 1 0; background: var(--team); opacity: var(--o); transition: flex-grow .9s var(--curva); min-width: 0; }
  .tp-via__luz i:last-child { background: linear-gradient(90deg, var(--team), color-mix(in oklab, var(--team) 35%, #fff)); }
  .tp-via img { position: absolute; width: var(--carro); height: auto; bottom: .1rem; left: calc(var(--v) * (100% - var(--carro))); transition: left .9s var(--curva); filter: brightness(1.25) drop-shadow(0 0 1px #fff5); }
  .tp-lin--p { min-height: 2.9rem; grid-template-columns: 2rem 2.2rem 8rem minmax(0, 1fr) 3.4rem; gap: 0 var(--e3); }
  .tp-lin--p .tp-rosto { width: 2.2rem; height: 2.2rem; }
  .tp-lin--p .tp-via { height: 6px; --carro: 0rem; } .tp-lin--p .tp-via__luz { bottom: 0; height: 6px; width: calc(var(--v) * 100%); }
  .tp-lin--p[data-traco] .tp-via__luz { mask: repeating-linear-gradient(90deg, #000 0 8px, transparent 8px 11px); }
  .tp-lin--p .tp-via__luz { gap: 1.8%; }
  .tp-lin--p .tp-lin__v { font-size: 1.2rem; }
  .tp-mais { margin-top: var(--e5); }
  @media (max-width: 700px) {
    #tp-con .segmento legend { float: none; line-height: 1.8; } #tp-con .segmento label { padding-inline: .85rem; } .tp-pulso__leg { grid-template-columns: 1fr 1fr !important; }
    .tp-lin { grid-template-columns: 1.7rem minmax(0, 1fr) auto; padding: .5rem 0; } .tp-lin .tp-via { grid-column: 2 / -1; grid-row: 2; --carro: 7rem; height: 2rem; }
    .tp-lin--p { grid-template-columns: 1.7rem 2.2rem minmax(0, 1fr) auto; } .tp-lin--p .tp-via { grid-column: 3 / -1; height: 5px; --carro: 0rem; margin-top: .3rem; }
    .tp-lin--p .tp-rosto { grid-row: 1 / 3; grid-column: 2; }
  }

  /* findings: each one is told in its own way */
  .tp-dois { position: relative; isolation: isolate; overflow: clip; margin-top: 0; background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--team) 15%, transparent)); }
  .tp-dois__in { width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; padding: clamp(2.5rem, 6vw, 6rem) 0; display: grid; gap: var(--e5); min-height: 42rem; align-content: center; position: relative; }
  .tp-dois__in > * { max-width: min(46rem, 62%); }
  .tp-dois h3, .tp-tit { font-size: var(--tt-l); font-weight: 760; font-stretch: 120%; letter-spacing: -.02em; line-height: .98; text-wrap: balance; }
  .tp-dois img.tp-corpo { position: absolute; z-index: -1; right: 0; top: 2rem; height: 150%; width: auto; max-width: none; }
  .tp-metades { display: grid; gap: var(--e4); }
  .tp-metades div { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font: 650 1.5rem/1 var(--f-titulo); font-variant-numeric: tabular-nums; }
  .tp-metades span { display: grid; gap: .4rem; align-content: end; } .tp-metades span::after { content: ""; height: 10px; width: calc(var(--v) * 100%); background: linear-gradient(90deg, color-mix(in oklab, var(--team) 25%, transparent), var(--team)); }
  .tp-metades small { font-size: 1rem; font-weight: 500; color: var(--t2); grid-column: 1 / -1; }
  .tp-ap { color: var(--t2); } .tp-res { color: var(--t2); font-size: var(--tx-s); max-width: 60ch; }
  .tp-h3 { font-size: var(--tt-m); font-weight: 700; font-stretch: 112%; line-height: 1.04; }
  .tp-rep { display: grid; gap: var(--e4); align-content: start; min-width: 0; }
  .tp-voltas { display: flex; gap: 2px; height: clamp(6rem, 15vw, 13rem); margin-block: var(--e5) var(--e3); }
  .tp-voltas i { flex: 1; background: var(--team); opacity: .3; align-self: end; height: 58%; } .tp-voltas i[data-on] { opacity: 1; height: 100%; box-shadow: 0 0 28px var(--team); background: linear-gradient(0deg, var(--team), #fff); }
  .tp-voltas__leg { display: flex; flex-wrap: wrap; gap: .3rem 1.4rem; font: 550 1rem/1.3 var(--f-titulo); color: var(--t2); } .tp-voltas__leg span[data-on] { color: var(--t1); font-weight: 700; }
  .tp-preco { display: grid; gap: var(--e5); } .tp-preco > div { display: grid; gap: .35rem; }
  .tp-preco b { font: 700 1.35rem/1 var(--f-titulo); font-variant-numeric: tabular-nums; } .tp-preco span { color: var(--t2); font: 550 1rem/1.3 var(--f-titulo); }
  .tp-preco--g b { font-size: clamp(1.8rem, 1.2rem + 2.6vw, 3.6rem); font-stretch: 116%; } .tp-preco--g .tp-barra { height: 16px; }
  .tp-barra { height: 8px; width: calc(var(--v) * 100%); min-width: 3px; background: linear-gradient(90deg, color-mix(in oklab, var(--team) 25%, transparent), var(--team)); }
  .tp-barra--v { display: flex; gap: 4px; background: none; min-width: 0; } .tp-barra--v i { flex: 1; background: linear-gradient(90deg, color-mix(in oklab, var(--team) 25%, transparent), var(--team)); box-shadow: 3px 0 0 #fff; }
  .tp-pulso { display: flex; align-items: end; gap: 5px; height: 9rem; border-bottom: 1px solid var(--linha-forte); } .tp-pulso i { flex: 1; background: var(--t3); height: calc(var(--v) * 100%); } .tp-pulso i[data-on] { background: linear-gradient(0deg, #ffffff30, #fff); }
  .tp-pulso__leg { display: grid; grid-template-columns: 4fr 14fr; font: 600 1rem/1.3 var(--f-titulo); gap: var(--e3); color: var(--t2); } .tp-pulso__leg b { display: block; color: var(--t1); font-size: 1.35rem; }
  .tp-pontos { display: grid; grid-template-columns: repeat(11, 1fr); gap: 7px; max-width: 19rem; } .tp-pontos i { aspect-ratio: 1; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--t3); } .tp-pontos i[data-on] { background: var(--team); box-shadow: none; }
  .tp-grid { width: 100%; max-width: 27rem; font: 700 17px var(--f-titulo); }

  /* lost points and records */
  .tp-perd { display: grid; gap: var(--e5); }
  .tp-perd > div { display: grid; grid-template-columns: 2.75rem minmax(0, 1fr); gap: .2rem var(--e4); align-items: center; }
  .tp-perd__nome { display: flex; justify-content: space-between; gap: var(--e4); font: 650 1.15rem/1.3 var(--f-titulo); } .tp-perd__nome a { text-decoration: none; } .tp-perd__nome a:hover { text-decoration: underline; }
  .tp-perd__luz { grid-column: 2; display: flex; gap: 4px; height: 10px; width: calc(var(--v) * 100%); }
  .tp-perd__luz i { flex: var(--q) 1 0; background: repeating-linear-gradient(115deg, var(--team) 0 5px, transparent 5px 9px); }
  .tp-perd__casos { grid-column: 2; display: flex; flex-wrap: wrap; gap: 0 1.5rem; font: 550 1rem/1.2 var(--f-titulo); color: var(--t2); }
  .tp-perd__casos a { display: inline-flex; align-items: center; min-height: 40px; text-decoration-color: var(--linha-forte); } .tp-perd__casos a:hover { color: var(--t1); text-decoration-color: var(--team); }
  .tp-rec { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 8fr); gap: var(--e7); align-items: start; }
  .tp-rec__um { display: grid; gap: var(--e4); position: sticky; top: calc(var(--topo-h) + 1.5rem); } .tp-rec__um .tp-grande { font-size: clamp(6rem, 3rem + 13vw, 16rem); color: var(--team); }
  .tp-rec li { display: grid; grid-template-columns: minmax(7.5rem, 11rem) minmax(0, 1fr); gap: var(--e5); align-items: baseline; padding: var(--e4) 0; border-bottom: 1px solid var(--linha); }
  .tp-rec li > b { font: 720 clamp(1.7rem, 1.2rem + 1.8vw, 2.9rem)/1 var(--f-titulo); font-stretch: 114%; letter-spacing: -.02em; white-space: nowrap; }
  .tp-rec li p { color: var(--t2); font-size: var(--tx-s); } .tp-rec h3 a { text-decoration-color: transparent; } .tp-rec h3 a:hover { text-decoration-color: var(--team); }
  @media (max-width: 860px) {
    .tp-rec { grid-template-columns: minmax(0, 1fr); } .tp-rec__um { position: static; } .tp-rec li { grid-template-columns: 6.6rem minmax(0, 1fr); gap: var(--e4); }
    .tp-dois__in { padding-bottom: 0; min-height: 0; } .tp-dois__in > * { max-width: 100%; }
    .tp-dois img.tp-corpo { position: relative; top: auto; height: auto; width: 78%; margin: 0 auto; aspect-ratio: 720 / 760; object-fit: cover; object-position: top; }
  }
  @supports (animation-timeline: view()) { @media (prefers-reduced-motion: no-preference) {
    @keyframes tp-cresce { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 -40px 0 0); } } @keyframes tp-sobe { from { scale: 1 0; } } @keyframes tp-entra { from { translate: -14cqi 0; } }
    .tp-metades span::after, .tp-barra, .tp-perd__luz { animation: tp-cresce linear both; animation-timeline: view(); animation-range: entry 0% cover 32%; }
    .tp-et__feixe i { animation: tp-sobe linear both; animation-timeline: view(); animation-range: entry 0% entry 90%; }
    .tp-carro { animation: tp-entra linear both; animation-timeline: view(); animation-range: entry 0% entry 110%; }
  } }
  `;

  /* ---------- pieces ---------- */
  function poster(T) {
    const c = T.campeao, d = F1.driver(c.cod, c.equipe), v = F1.driver(c.vice), e = T.campea, t = F1.team(e.equipe), ve = F1.team(e.vice);
    const onde = F1.gp(c.gpTitulo), ondeE = F1.gp(e.gpTitulo), dupla = T.construtores[0].porPiloto.map((p) => `${F1.driver(p.cod).sobrenome} fez ${f.pontos(p.pontos)}`);
    return h`<section class="tp-poster" data-team="${c.equipe}" aria-label="Campeões da temporada"><canvas class="tp-poster__luz" aria-hidden="true"></canvas>
      <div class="tp-poster__in"><div class="tp-camp">
        <h2><small>Campeão mundial de pilotos</small><a href="${d.href}">${d.nome}<br>${d.sobrenome}</a></h2>
        ${ui.numeros([{ valor: f.pontos(c.pontos), rotulo: "pontos", maior: true }, { valor: c.vitorias, rotulo: "vitórias" }, { valor: c.podios, rotulo: "pódios" }, { valor: c.poles, rotulo: "poles" }])}
        <p>Garantiu o título na etapa ${c.etapaTitulo}, ${onde && h`<a href="#corrida-${onde.gp}">${onde.nome}</a>`}, e terminou ${f.plural(c.vantagem, "ponto", "pontos")} à frente de ${v.sobrenome}.</p>
      </div><img class="tp-foto" src="${d.foto}" alt="${d.completo}" width="720" height="1282"></div>
      <div data-team="${e.equipe}"><img class="tp-carro" src="${t.carro}" alt="Carro da ${t.nome} de ${F1.data.base.ano}" width="1000" height="220">
      <div class="tp-eq"><div><h2><small>Campeã mundial de construtores</small><a href="${t.href}">${t.nome}</a></h2>
        <p>${lista(dupla)}. O título veio na etapa ${e.etapaTitulo}, ${ondeE && h`<a href="#corrida-${ondeE.gp}">${ondeE.nome}</a>`}, e a folga final sobre a ${ve.nome} foi de ${f.pontos(e.vantagem)} pontos.</p></div>
        ${ui.numeros([{ valor: f.pontos(e.pontos), rotulo: "pontos", maior: true }, { valor: e.vitorias, rotulo: "vitórias" }, { valor: e.podios, rotulo: "pódios" }, { valor: e.poles, rotulo: "poles" }])}</div></div></section>`;
  }

  // One streak per round behind the car: the more points that day, the brighter and thicker.
  function luzPoster(root, T) {
    const cv = root.querySelector(".tp-poster__luz"), carro = root.querySelector(".tp-carro"), P = T.construtores[0].pontosEtapa, mx = Math.max(...P, 1), cor = F1.team(T.campea.equipe).cor;
    F1.canvas(cv, (g, w, H) => {
      const topo = carro.offsetTop, alto = carro.offsetHeight, x1 = carro.offsetLeft + carro.offsetWidth * 0.93;
      g.clearRect(0, 0, w, H); g.globalCompositeOperation = "lighter";
      const halo = g.createRadialGradient(w * 0.68, topo * 0.6, 0, w * 0.68, topo * 0.6, Math.max(w * 0.42, 260)); halo.addColorStop(0, cor + "3d"); halo.addColorStop(1, cor + "00"); g.fillStyle = halo; g.fillRect(0, 0, w, H);
      P.forEach((v, i) => {
        const q = v / mx, k = i / (P.length - 1), y0 = topo - alto * 0.25 + k * alto * 1.2, y1 = topo + alto * (0.1 + 0.82 * k);
        const gr = g.createLinearGradient(0, 0, x1, 0); gr.addColorStop(0, cor + "00"); gr.addColorStop(0.45, cor); gr.addColorStop(0.92, i % 3 ? cor : "#ffffff"); gr.addColorStop(1, cor + "00");
        g.strokeStyle = gr;
        for (const [lw, a] of [[16, 0.05], [6, 0.12], [1.6, 0.75]]) {
          g.lineWidth = lw * (0.35 + q); g.globalAlpha = a * (0.15 + 0.85 * q * q); g.beginPath(); g.moveTo(-10, y0); g.bezierCurveTo(w * 0.3, y0, w * 0.42, y1, x1, y1); g.stroke();
        }
      });
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    });
  }

  function capitulos(T) {
    return h`<ol class="tp-caps">${T.capitulos.map((c, i) => h`<li class="tp-cap" data-i="${i}"><h3>${c.titulo}</h3><p>${c.texto}</p>
      <div class="tp-cap__gps">${T.etapas.filter((e) => e.etapa >= c.etapas[0] && e.etapa <= c.etapas[1]).map((e) => { const g = F1.gp(e.gp), d = F1.driver(e.vencedor, g.equipeVencedora);
        return h`<a href="#corrida-${e.gp}" data-team="${d.equipe}" aria-label="${g.nome}: vitória de ${d.sobrenome}">${rosto(e.vencedor, g.equipeVencedora)}${g.nomeCurto}</a>`; })}</div></li>`)}</ol>`;
  }

  function ligaCapitulos(root, T, ctx) {
    const top = T.classificacao.slice(0, 7), n = T.etapas.length, lider = Array.from({ length: n }, (_, i) => Math.max(...T.classificacao.map((c) => c.porEtapa[i] || 0)));
    const agora = root.querySelector(".tp-hist__agora"), itens = [...root.querySelectorAll(".tp-cap")];
    const g = F1.chart.linhas(root.querySelector(".tp-hist__g"), { x: F1.chart.eixoGPs(), series: top.map((c) => ({ id: c.cod, valores: c.porEtapa.map((v, i) => (v == null ? null : lider[i] - v)) })),
      marcas: [{ x: T.campeao.etapaTitulo, texto: "Título de " + F1.driver(T.campeao.cod).sobrenome }] },
    { inverter: true, foco: false, zoom: false, titulo: "Pontos atrás do líder do campeonato", rotuloY: "Pontos atrás do líder", ajuda: false, tabela: matchMedia("(min-width: 1000px)").matches,
      altura: (w) => (w < 620 ? 250 : w < 960 && innerWidth < 1000 ? 320 : Math.max(380, Math.min(600, innerHeight - 270))) });
    let atual = -2;
    const mostra = (i) => {
      if (i === atual) return; atual = i;
      itens.forEach((el, k) => el.toggleAttribute("data-on", k === i));
      const c = T.capitulos[i];
      if (!c) { g.intervalo(null); F1.render(agora, h`<b>A temporada inteira</b><span>${n} etapas</span>`); return; }
      g.intervalo(c.etapas[0], c.etapas[1]);
      const l = T.classificacao.filter((q) => q.posEtapa[c.etapas[1] - 1] != null).sort((a, b) => a.posEtapa[c.etapas[1] - 1] - b.posEtapa[c.etapas[1] - 1]), k = c.etapas[1] - 1;
      F1.render(agora, h`<b>Etapas ${c.etapas[0]} a ${c.etapas[1]}</b><span>${F1.driver(l[0].cod).sobrenome} sai com ${f.plural(l[0].porEtapa[k] - l[1].porEtapa[k], "ponto", "pontos")} de folga</span>`);
    };
    mostra(-1);
    // The chapter crossing the reading line is the active one.
    let raf = 0;
    const le = () => { raf = 0; const y = innerHeight * (innerWidth < 1000 ? 0.68 : 0.55); let i = itens.findIndex((el) => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); mostra(i); };
    ctx.on(window, "scroll", () => { if (!raf) raf = requestAnimationFrame(le); }); ctx.aoSair(() => cancelAnimationFrame(raf)); le();
  }

  function etapas(T) {
    return h`<div class="tp-ano" tabindex="-1"><div class="tp-ano__in" role="group" aria-label="Etapas da temporada">${T.etapas.map((e) => { const g = F1.gp(e.gp), d = F1.driver(e.vencedor, g.equipeVencedora);
      return h`<button type="button" class="tp-et" data-gp="${e.gp}" data-team="${d.equipe}" aria-pressed="false" aria-label="Etapa ${e.etapa}, ${g.nome}. Venceu ${d.sobrenome}, pole de ${F1.driver(e.pole).sobrenome}, movimento ${f.num(e.nota, 1)}">
        <span class="tp-et__feixe" style="--n:${(e.nota || 0) / 10}"><span class="tp-et__nota">${f.num(e.nota, 1)}</span>${rosto(e.vencedor, g.equipeVencedora)}<i></i></span>
        <span class="tp-et__gp">${F1.chart.siglaGP(e.gp)}</span><span class="tp-et__pole"><small>pole</small>${F1.driver(e.pole).sigla}</span></button>`; })}</div></div>`;
  }

  function ligaEtapas(root, T, ctx) {
    const bot = [...root.querySelectorAll(".tp-et")], faixa = root.querySelector(".tp-ano"), ficha = root.querySelector(".tp-ficha"); let i = 0;
    const abre = (k, foco) => {
      i = Math.max(0, Math.min(bot.length - 1, k)); const e = T.etapas[i], g = F1.gp(e.gp), d = F1.driver(e.vencedor, g.equipeVencedora), p = F1.driver(e.pole), c = (F1.data.circuitos || {})[e.gp];
      bot.forEach((b, j) => { b.setAttribute("aria-pressed", String(j === i)); b.tabIndex = j === i ? 0 : -1; });
      const b = bot[i], cx = b.offsetLeft + b.offsetWidth / 2 - faixa.clientWidth / 2;
      if (faixa.scrollWidth > faixa.clientWidth + 4) faixa.scrollTo({ left: cx, behavior: F1.reduzido() ? "instant" : "smooth" });
      if (foco) b.focus({ preventScroll: true });
      ficha.dataset.team = d.equipe;
      const eventos = [e.sc && f.plural(e.sc, "safety car", "safety cars"), e.vsc && f.plural(e.vsc, "safety car virtual", "safety cars virtuais"), e.vermelha && f.plural(e.vermelha, "bandeira vermelha", "bandeiras vermelhas")].filter(Boolean);
      F1.render(ficha, h`<div class="tp-ficha__svg">${c && h`<svg viewBox="0 0 1000 1000" fill="none" stroke-linejoin="round" role="img" aria-label="Traçado da pista"><path d="${c.path}" stroke="var(--team)" stroke-width="44" opacity=".16"/><path d="${c.path}" stroke="var(--team)" stroke-width="15"/><path d="${c.path}" stroke="#fff" stroke-width="4"/></svg>`}</div>
        <div><p>Etapa ${e.etapa}, ${g.nome}, ${f.data(g.data)}${e.molhada ? ", com chuva" : ""}</p><h3>${e.manchete}</h3>
        <dl><div><dt>Vitória</dt><dd><a href="${d.href}">${d.sobrenome}</a></dd></div><div><dt>Pole</dt><dd><a href="${p.href}">${p.sobrenome}</a></dd></div>
        <div><dt>Margem</dt><dd>${f.num(e.margem, 3)} s</dd></div><div><dt>Interrupções</dt><dd>${eventos.length ? lista(eventos) : "nenhuma"}</dd></div></dl></div>
        <div class="tp-ficha__nav"><a class="botao" href="#corrida-${e.gp}">Abrir esta corrida</a><div><button type="button" class="botao botao--leve" data-p="-1" ${F1.raw(i ? "" : "disabled")}>Anterior</button><button type="button" class="botao botao--leve" data-p="1" ${F1.raw(i < bot.length - 1 ? "" : "disabled")}>Próxima</button></div></div>`);
    };
    bot.forEach((b, k) => ctx.on(b, "click", () => abre(k)));
    ctx.on(faixa, "keydown", (ev) => { const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: bot.length - 1 }[ev.key]; if (k == null) return; ev.preventDefault(); abre(k, true); });
    ctx.on(ficha, "click", (ev) => { const b = ev.target.closest("[data-p]"); if (!b) return; const p = b.dataset.p; abre(i + +p); const n = ficha.querySelector(`[data-p="${p}"]`); (n.disabled ? ficha.querySelector(".botao") : n).focus({ preventScroll: true }); F1.anunciar(T.etapas[i].manchete); });
    const maior = T.etapas.reduce((m, e, k) => (e.nota > T.etapas[m].nota ? k : m), 0);
    abre(maior);
    F1.load("circuitos").then(() => { if (!ctx.signal.aborted) abre(i); }, () => {});
  }

  /* standings rows, reordered in place when the phase changes */
  function disputa(sec, T, itens, equipe, ctx) {
    const alvo = sec.querySelector(".tp-corrida"), txt = sec.querySelector(".tp-fase"), mais = sec.querySelector(".tp-mais"), N = 12; let fase = -1, tudo = equipe;
    const linhas = new Map(itens.map((c) => {
      const id = equipe ? c.equipe : c.cod, e = equipe ? F1.team(id) : F1.driver(id), el = document.createElement("a");
      el.className = "tp-lin" + (equipe ? "" : " tp-lin--p"); el.href = e.href; el.dataset.team = equipe ? id : e.equipe; if (!equipe && e.traco) el.dataset.traco = "";
      F1.render(el, h`<span class="tp-lin__pos"></span>${!equipe && rosto(id)}<span class="tp-lin__nome">${equipe ? e.nome : e.sobrenome}</span><span class="tp-via"><span class="tp-via__luz">${c.fases.map((_, k) => h`<i style="--o:${[0.4, 0.6, 0.8, 1][k]}"></i>`)}</span>${equipe && h`<img src="${e.carro}" alt="" width="1000" height="220" loading="lazy">`}</span><span class="tp-lin__v"></span>`);
      return [id, { el, c }];
    }));
    const pinta = (anima) => {
      const val = (c) => (fase < 0 ? c.pontos : c.fases[fase]), ord = [...linhas.values()].sort((a, b) => val(b.c) - val(a.c) || a.c.pos - b.c.pos), mx = Math.max(1, val(ord[0].c));
      const antes = new Map(ord.map((o) => [o, o.el.isConnected && !o.el.hidden ? o.el.offsetTop : null]));
      let pos = 0;
      ord.forEach((o, i) => {
        const v = val(o.c); if (fase < 0) pos = o.c.pos; else if (!i || v !== val(ord[i - 1].c)) pos = i + 1;
        o.el.hidden = !tudo && i >= N; o.el.style.setProperty("--v", v / mx); o.el.querySelector(".tp-lin__pos").textContent = pos; o.el.querySelector(".tp-lin__v").textContent = f.pontos(v);
        o.el.querySelectorAll(".tp-via__luz i").forEach((s, k) => { const q = fase < 0 || fase === k ? o.c.fases[k] : 0; s.style.setProperty("--q", q); s.hidden = !q; });
        alvo.append(o.el);
      });
      if (anima && !F1.reduzido()) ord.forEach((o) => { if (o.el.hidden) return; const a = antes.get(o); const dy = a == null ? 60 : a - o.el.offsetTop; if (dy) o.el.animate([{ transform: `translateY(${dy}px)`, opacity: a == null ? 0 : 1 }, { transform: "none", opacity: 1 }], { duration: 700, easing: "cubic-bezier(.16,1,.3,1)" }); });
      const l = ord[0].c, s = ord[1].c, nome = (c) => (equipe ? "a " + F1.team(c.equipe).nome : F1.driver(c.cod).sobrenome), fz = T.fases[fase];
      txt.textContent = fz ? `${fz.nome}. Nas etapas ${fz.etapas[0]} a ${fz.etapas[1]}, quem mais somou foi ${nome(l)}, com ${f.pontos(val(l))} pontos; depois veio ${nome(s)}, com ${f.pontos(val(s))}.` : "Pontos do ano inteiro. Na luz, cada trecho mais claro é uma fase mais recente do campeonato.";
      return txt.textContent;
    };
    ctx.on(sec, "change", (e) => { if (!e.target.closest(".segmento")) return; fase = +e.target.value; F1.anunciar(pinta(true)); });
    if (mais) ctx.on(mais, "click", () => { tudo = !tudo; mais.setAttribute("aria-expanded", String(tudo)); mais.textContent = tudo ? `Mostrar só os ${N} primeiros` : `Mostrar os ${itens.length} pilotos`; pinta(true); });
    pinta(false);
  }
  const fasesSeg = (T, rotulo) => F1.segmento(rotulo, [["-1", "Ano"], ...T.fases.map((x, i) => [String(i), `${x.etapas[0]} a ${x.etapas[1]}`])], "-1", true);

  function ritmo(root, T, ctx) {
    const sec = root.querySelector("#tp-ritmo"), fora = new Set(T.molhadas || []), tit = sec.querySelector("h2"), sub = sec.querySelector(".tp-ritmo__txt"); let g = null;
    const pinta = (campo) => {
      const l = Object.entries(T.ritmo).map(([id, r]) => { const v = r[campo], s = v.filter((x, i) => x != null && !fora.has(i + 1)); return { id, valores: v, media: s.length ? soma(s) / s.length : null, melhor: s.filter((x) => x === 0).length, n: s.length }; }).filter((x) => x.media != null).sort((a, b) => a.media - b.media);
      const m = [...l].sort((a, b) => b.melhor - a.melhor)[0], n = Math.max(...l.map((x) => x.n)), u = l[l.length - 1], sab = campo === "quali";
      tit.textContent = `A ${F1.team(m.id).nome} teve o carro mais rápido em ${m.melhor} de ${n} ${sab ? "classificações" : "corridas"}`;
      sub.textContent = `Na média do ano, a ${F1.team(l[0].id).nome} ficou a ${f.pct(l[0].media, 2)} do melhor tempo de cada etapa, a ${F1.team(l[1].id).nome} a ${f.pct(l[1].media, 2)} e a ${F1.team(u.id).nome}, no outro extremo, a ${f.pct(u.media, 1)}.`;
      const dados = { colunas: F1.chart.eixoGPs().map((x, i) => ({ ...x, molhada: fora.has(i + 1) })), linhas: l.map((x) => ({ id: x.id, valores: x.valores })) }, o = { teto: 0.04, formato: (v) => f.pct(v, 1), titulo: sab ? "Distância para o melhor carro na classificação" : "Distância para o melhor carro na corrida" };
      if (g) g.destroy(); g = F1.chart.calor(sec.querySelector(".tp-calor"), dados, o);
    };
    ctx.on(sec, "change", (e) => { if (e.target.closest(".segmento")) pinta(e.target.value); }); pinta("quali");
  }

  /* ---------- findings: recognised by unit, unknown ones fall back to number and text ---------- */
  const tipo = (a) => (a.comparacao ? "parada" : /segunda metade/.test(a.unidade) ? "metades" : /etapas de sobra/.test(a.unidade) ? "sobra" : /voltas na liderança/.test(a.unidade) && a.gp ? "ponta" : /por vitória/.test(a.unidade) ? "porvitoria"
    : /ponto percentual/.test(a.unidade) ? "q3" : /1ª volta/.test(a.unidade) ? "largada" : /trocas/.test(a.unidade) ? "relargada" : "texto");
  const pe = (a) => h`<p class="tp-ap">${a.texto}</p>${a.ressalva && h`<p class="tp-res">${a.ressalva}</p>`}`;
  const valor = (a) => h`<p class="tp-grande cor" aria-hidden="true">${f.num(a.valor, Number.isInteger(a.valor) ? 0 : Math.abs(a.valor) < 1 ? 2 : 1)}</p><p>${a.unidade}</p>`;
  const semDado = (a) => h`<article class="tp-rep">${valor(a)}<h3 class="tp-h3">${a.titulo}</h3>${pe(a)}</article>`;

  const VIS = {
    metades(a, T) {
      const v = T.classificacao.find((c) => c.cod === a.cod), l = T.classificacao[0]; let k = 0;
      for (let i = 1; v && i < v.pontosEtapa.length; i++) if (soma(v.pontosEtapa.slice(i)) === a.valor) { k = i; break; }
      if (!k) return null;
      const d = F1.driver(a.cod), lados = (c) => [soma(c.pontosEtapa.slice(0, k)), soma(c.pontosEtapa.slice(k))], mx = Math.max(...lados(v), ...lados(l));
      return h`<article class="tp-dois" data-team="${d.equipe}"><div class="tp-dois__in"><h3>${a.titulo}</h3>
        <div class="tp-metades"><div aria-hidden="true"><small style="grid-column:1">Etapas 1 a ${k}</small><small style="grid-column:2">Etapas ${k + 1} a ${T.etapas.length}</small></div>${[l, v].map((c) => h`<div data-team="${c.equipe}"><small>${F1.driver(c.cod).sobrenome}</small>${lados(c).map((x) => h`<span style="--v:${x / mx}">${f.pontos(x)}</span>`)}</div>`)}</div>
        ${pe(a)}<img class="tp-corpo" src="${d.foto}" alt="${d.completo}" width="720" height="1282" loading="lazy"></div></article>`;
    },
    sobra: (a) => h`<section class="sec sec--lado sec--inversa"><div class="sec__cab tp-rep"><h3 class="tp-h3">${a.titulo}</h3>${pe(a)}</div><div><div data-v="sobra"></div></div></section>`,
    ponta: (a) => h`<section class="sec"><h3 class="tp-tit" style="max-width:20ch">${a.titulo}</h3><div data-v="ponta" data-gp="${a.gp}" data-cod="${a.cod}"></div><div class="colunas" style="margin-top:var(--e5)"><p class="tp-ap">${a.texto}</p><p class="tp-res">${a.ressalva}</p></div></section>`,
    porvitoria(a, T) {
      const l = T.lideranca.filter((x) => x.vitorias > 1), mx = Math.max(...l.map((x) => x.voltas));
      return h`<article class="tp-rep"><h3 class="tp-h3">${a.titulo}</h3><p class="tp-ap">O comprimento é o total de voltas na ponta. Cada pedaço vale uma vitória: quanto mais longo, mais voltas ela custou.</p>
        <div class="tp-preco">${[...l].sort((x, y) => y.porVitoria - x.porVitoria).map((x) => { const d = F1.driver(x.cod); return h`<div data-team="${d.equipe}"><span>${d.sobrenome}: <b>${f.num(x.porVitoria, 0)}</b> voltas por vitória</span><div class="tp-barra tp-barra--v" style="--v:${x.voltas / mx}">${Array.from({ length: x.vitorias }, () => h`<i></i>`)}</div><span class="fraco">${f.plural(x.voltas, "volta", "voltas")}, ${f.plural(x.vitorias, "vitória", "vitórias")}</span></div>`; })}</div>
        ${pe(a)}</article>`;
    },
    q3(a) {
      const m = /(\d+) de (\d+)/.exec(a.texto);
      return h`<article class="tp-rep" data-team="${a.equipe}"><h3 class="tp-h3">${a.titulo}</h3>${valor(a)}${m && h`<div class="tp-pontos" role="img" aria-label="${m[1]} de ${m[2]} tentativas">${Array.from({ length: +m[2] }, (_, i) => h`<i ${F1.raw(i < +m[1] ? "data-on" : "")}></i>`)}</div>`}${pe(a)}</article>`;
    },
    largada(a) {
      const m = /em 3º ganha ([\d,]+)/.exec(a.texto), g3 = m && num(m[1]), y = (v) => v * 58; if (!m) return semDado(a);
      const vaga = (x, yy, p) => h`<path d="M${x} ${yy + 26}v-26h74v26" stroke="var(--t2)" stroke-width="3" fill="none"/><text x="${x + 37}" y="${yy + 26}" text-anchor="middle" fill="var(--t1)" font-size="22">${p}º</text>`;
      const seta = (x, yy, d, t) => h`<path d="M${x} ${yy}v${d}m-9 ${d > 0 ? -10 : 10}l9 ${d > 0 ? 10 : -10}l9 ${d > 0 ? -10 : 10}" stroke="${d > 0 ? "var(--t3)" : "var(--t1)"}" stroke-width="4" fill="none"/><text x="${x + 18}" y="${yy + d / 2 + 6}" fill="var(--t1)">${t}</text>`;
      return h`<article class="tp-rep"><h3 class="tp-h3">${a.titulo}</h3><svg class="tp-grid" viewBox="0 0 400 200" role="img" aria-label="Quem larga em 2º varia ${f.num(a.valor, 1)} posição; quem larga em 3º, mais ${f.num(g3, 1)}">
        ${vaga(20, 20, 1)}${vaga(200, 70, 2)}${vaga(20, 120, 3)}${seta(300, 84, y(-a.valor), "perde " + f.num(-a.valor, 1))}${seta(120, 150, -y(g3) - 12, "ganha " + f.num(g3, 1))}</svg>${pe(a)}</article>`;
    },
    parada(a) {
      const c = a.comparacao, mx = Math.max(c.verde, c.vsc, c.sc);
      return h`<section class="sec sec--lado"><div class="sec__cab"><h3 class="tp-h3">${a.titulo}</h3>${pe(a)}</div><div class="tp-preco tp-preco--g" style="--team:#d9dee4">${[["Bandeira verde", c.verde], ["Safety car virtual", c.vsc], ["Safety car", c.sc]].map(([n, v]) => h`<div><span>${n}</span><b class="num">${f.num(v, 1)} ${v < 2 ? "posição perdida" : "posições perdidas"}</b><div class="tp-barra" style="--v:${v / mx}"></div></div>`)}</div></section>`;
    },
    relargada(a) {
      const m = /há ([\d,]+) trocas.*? da corrida, ([\d,]+)/.exec(a.texto); if (!m) return semDado(a); const x = num(m[1]), y = num(m[2]);
      return h`<article class="tp-rep"><h3 class="tp-h3">${a.titulo}</h3><div class="tp-pulso" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => h`<i ${F1.raw(i < 4 ? "data-on" : "")} style="--v:${i < 4 ? 1 : y / x}"></i>`)}</div>
        <div class="tp-pulso__leg"><span><b>${f.num(x, 1)}</b>por volta na relargada</span><span><b>${f.num(y, 1)}</b>por volta no resto da corrida</span></div>${pe(a)}</article>`;
    },
  };

  function achados(T) {
    const m = {}, resto = []; for (const a of T.achados) { const k = tipo(a); if (VIS[k] && !m[k]) m[k] = VIS[k](a, T) || semDado(a); else resto.push(semDado(a)); }
    return h`${m.metades}${m.sobra}${m.ponta}
      ${(m.porvitoria || m.q3) && h`<section class="sec"><div class="colunas colunas--desiguais">${m.porvitoria}${m.q3}</div></section>`}
      ${m.parada}
      ${(m.largada || m.relargada) && h`<section class="sec"><div class="colunas">${m.relargada}${m.largada}</div></section>`}
      ${resto.length > 0 && h`<section class="sec"><div class="colunas">${resto}</div></section>`}`;
  }

  function ligaAchados(root, T, ctx) {
    const s = root.querySelector('[data-v="sobra"]'), c = T.campeao, me = T.classificacao[0], E = T.etapas, de = 10;
    if (s) {
      const jogo = E.map((e) => soma(E.filter((x) => x.etapa > e.etapa).map((x) => 25 + (F1.gp(x.gp).sprint ? 8 : 0))));
      const folga = E.map((_, i) => me.porEtapa[i] - Math.max(...T.classificacao.slice(1).map((x) => x.porEtapa[i] || 0)));
      // Only draw when the rule used here reproduces the exported figure.
      if (jogo[c.etapaTitulo - 1] === c.emJogoNoTitulo) F1.chart.linhas(s, { x: F1.chart.eixoGPs().slice(de - 1), series: [{ id: "folga", nome: "Vantagem", curto: "Vantagem", cor: F1.team(me.equipe).cor, valores: folga.slice(de - 1), href: null }, { id: "jogo", nome: "Ainda em jogo", curto: "Em jogo", cor: "#f1f4f8", traco: true, valores: jogo.slice(de - 1), href: null }], marcas: [{ x: c.etapaTitulo, texto: "Título" }] },
        { x0: de, zoom: false, ajuda: "Quando a vantagem passa do que ainda está em jogo, o título está decidido.", titulo: "Vantagem do líder e pontos ainda em jogo", rotuloY: "Pontos", min: 0, altura: (w) => (w < 620 ? 300 : 430) });
      else s.remove();
    }
    const p = root.querySelector('[data-v="ponta"]');
    if (p) F1.load("gp-" + p.dataset.gp).then((G) => {
      if (ctx.signal.aborted || !G.corrida) return; const l = G.corrida.lideres, cod = p.dataset.cod, cont = {};
      const voltas = Array.from({ length: G.corrida.voltas }, (_, i) => { const x = l.find((q) => i + 1 >= q.de && i + 1 <= q.ate); if (x) cont[x.cod] = (cont[x.cod] || 0) + 1; return x && x.cod; });
      F1.render(p, h`<div class="tp-voltas" role="img" aria-label="Líder no fim de cada volta">${voltas.map((x, i) => h`<i ${F1.raw(x === cod ? "data-on" : "")} data-team="${x && F1.driver(x).equipe}" data-dica="Volta ${i + 1}: ${x ? F1.driver(x).sobrenome : "sem dado"}"></i>`)}</div>
        <div class="tp-voltas__leg">${Object.entries(cont).sort((a, b) => b[1] - a[1]).map(([x, n]) => h`<span ${F1.raw(x === cod ? "data-on" : "")}>${ui.eq(x)}${F1.driver(x).sobrenome}, ${f.plural(n, "volta", "voltas")}</span>`)}</div>`);
    }, () => {});
  }

  function perdidos(T) {
    const caros = (p) => p.casos.filter((c) => c.pontos > 0);
    const l = T.perdidos.filter((p) => p.pontos >= 10), mx = Math.max(...l.map((p) => p.pontos)), a = l[0], d = F1.driver(a.cod), n = a.casos.filter((c) => c.pontos > 0).length, outros = T.perdidos.filter((p) => p.pontos > 0 && p.pontos < 10);
    return h`<section class="sec sec--lado"><div class="sec__cab"><h2>${d.sobrenome} deixou ${f.pontos(a.pontos)} pontos em ${f.plural(n, "abandono", "abandonos").replace(/^\d+/, extM(n))}</h2>
      <p>Pontos que valia a posição de cada piloto nas últimas voltas antes de parar. É uma estimativa: ninguém sabe onde teriam chegado.</p>${outros.length > 0 && h`<p>Também perderam pontos assim, menos de dez cada: ${lista(outros.map((p) => F1.driver(p.cod).sobrenome))}.</p>`}</div>
      <div class="tp-perd">${l.map((p) => { const q = F1.driver(p.cod); return h`<div data-team="${q.equipe}">${rosto(p.cod)}<p class="tp-perd__nome"><a href="${q.href}">${q.sobrenome}</a><span>${f.pontos(p.pontos)} pontos</span></p>
        <div class="tp-perd__luz" style="--v:${p.pontos / mx}" aria-hidden="true">${caros(p).map((c) => h`<i style="--q:${c.pontos}"></i>`)}</div>
        <p class="tp-perd__casos">${caros(p).map((c) => h`<a href="#corrida-${c.gp}" data-dica="Parou na volta ${c.volta}. A posição valia ${f.plural(c.pontos, "ponto", "pontos")} a mais.">${F1.gp(c.gp).nomeCurto}, era ${f.ord(c.pos)}: ${f.pontos(c.pontos)}</a>`)}</p></div>`; })}</div></section>`;
  }

  function recordes(T) {
    const alvo = (r) => (r.gp ? "#corrida-" + r.gp : r.cod ? "#piloto-" + r.cod : null), [a, ...r] = [...T.recordes].sort((x, y) => (y.titulo === "Maior recuperação") - (x.titulo === "Maior recuperação")), eq = (x) => x.cod && F1.driver(x.cod).equipe;
    return h`<section class="sec"><div class="tp-rec"><div class="tp-rec__um" data-team="${eq(a)}"><h2>${a.titulo} do ano</h2><p class="tp-grande">${a.valor}</p><p>${a.detalhe}</p>${alvo(a) && h`<p><a href="${alvo(a)}">Ver como foi</a></p>`}</div>
      <ul class="tp-rec__l">${r.map((x) => h`<li data-team="${eq(x)}"><b>${x.valor}</b><div><h3>${alvo(x) ? h`<a href="${alvo(x)}">${x.titulo}</a>` : x.titulo}</h3><p>${x.detalhe}</p></div></li>`)}</ul></div></section>`;
  }

  /* ---------- page ---------- */
  F1.page("temporada", {
    title: () => "Temporada " + F1.data.base.ano, load: ["temporada"],
    render(root, _, ctx) {
      F1.css("temporada", CSS);
      const T = F1.data.temporada, gps = F1.data.base.gps, n = gps.length, C = T.classificacao, c = T.campeao, me = F1.driver(c.cod, c.equipe); ctx.equipe(c.equipe);
      const desde = C[0].posEtapa.length - [...C[0].posEtapa].reverse().findIndex((p) => p !== 1), firme = C[0].posEtapa.every((p) => p === 1) ? 1 : desde + 1, cedo = firme <= n / 3;
      const lid = T.fases.map((_, i) => [...C].sort((a, b) => b.fases[i] - a.fases[i])[0]), nl = new Set(lid.map((x) => x.cod)).size, K = T.construtores, k1 = K[0].fases[0] - K[1].fases[0], uk = [...K].sort((a, b) => b.fases[b.fases.length - 1] - a.fases[a.fases.length - 1])[0];
      const notas = [...T.etapas].filter((e) => e.nota != null).sort((a, b) => b.nota - a.nota), venc = new Set(T.etapas.map((e) => e.vencedor)).size;

      F1.render(root, h`<div class="palco"><div class="palco__texto"><h1>${cedo ? `${me.sobrenome} abriu e ninguém alcançou` : `${me.sobrenome} é campeão mundial`}</h1>
          <p>${cedo ? `Líder da etapa ${firme} até o fim. ` : ""}Cada rastro é um piloto somando pontos, etapa por etapa.</p></div><div class="rastros"><canvas></canvas></div></div>
        <div class="palco__pe"><div class="tp-tempo"></div></div>
        ${poster(T)}
        <section class="sec tp-junta"><div class="sec__cab sec__cab--linha"><h2>O ano em ${ext(T.capitulos.length)} capítulos</h2><p>Role a página: o gráfico acompanha a história. Quem está no alto lidera; quanto mais baixo, mais longe do líder.</p></div>
          <div class="tp-hist"><div class="tp-hist__fixo"><div class="tp-hist__agora"></div><div class="tp-hist__g"></div></div>${capitulos(T)}</div></section>
        <section class="sec sec--larga"><div class="sec__cab"><h2 style="max-width:30ch">O ${F1.gp(notas[0].gp).nome} foi o mais agitado do ano; o ${F1.gp(notas[notas.length - 1].gp).nome}, o mais calmo</h2>
          <p>${maius(extM(venc))} pilotos venceram nas ${n} etapas. A altura é a nota de movimento, de 0 a 10: trocas de posição em pista, trocas de líder, disputas, recuperações e chegada apertada. Escolha uma etapa.</p></div>
          ${etapas(T)}<div class="tp-ficha"></div></section>
        <section class="sec sec--lado" id="tp-pil"><div class="sec__cab"><h2>As ${ext(T.fases.length)} fases do ano tiveram ${nl === 1 ? "um só dono" : `${extM(nl)} donos diferentes`}</h2>
          <p>Escolha um trecho do calendário e a tabela se refaz só com os pontos daquelas etapas.</p>${fasesSeg(T, "Etapas")}<p class="tp-fase"></p></div>
          <div><div class="tp-corrida"></div><button type="button" class="botao botao--leve tp-mais" aria-expanded="false">Mostrar os ${C.length} pilotos</button></div></section>
        <section class="sec" id="tp-con"><div class="sec__cab sec__cab--linha"><h2>${k1 > 0 ? `A ${F1.team(K[0].equipe).nome} abriu ${f.pontos(k1)} pontos sobre a ${F1.team(K[1].equipe).nome} logo na primeira fase` : `A ${F1.team(K[0].equipe).nome} venceu entre as equipes`}</h2>
          <p>Cada carro anda conforme os pontos da equipe. Na última fase, quem mais somou foi a ${F1.team(uk.equipe).nome}: ${f.pontos(uk.fases[uk.fases.length - 1])}.</p></div>
          ${fasesSeg(T, "Etapas")}<p class="tp-fase"></p><div class="tp-corrida"></div></section>
        <section class="sec" id="tp-ritmo"><div class="sec__cab sec__cab--linha"><h2></h2><p class="tp-ritmo__txt"></p></div>${F1.segmento("Ritmo", [["quali", "Classificação"], ["corrida", "Corrida"]], "quali")}<div class="tp-calor"></div></section>
        <div class="tp-junta"><div class="sec" style="margin-top:0"><div class="sec__cab"><h2>O que os números contam e a tabela esconde</h2></div></div>${achados(T)}</div>
        ${perdidos(T)}${recordes(T)}
        ${ui.sequencia({ href: "#corridas", rotulo: "Uma por uma", titulo: "As " + n + " corridas" }, { href: "#previsao", rotulo: "O que vem depois", titulo: "Previsão " + (F1.data.base.ano + 1) })}`);

      const vivos = C.filter((x) => x.pontos > 0 || x.corridas > n / 2);
      let lt = null;
      const tr = F1.trails(root.querySelector(".rastros canvas"), vivos.map((x) => { const d = F1.driver(x.cod); return { id: x.cod, nome: d.sobrenome, curto: d.sigla, cor: d.cor, traco: d.traco, valores: x.porEtapa, href: d.href }; }),
        { eixo: gps.map((g) => ({ curto: g.nomeCurto, nome: g.nome })), rotulo: "Pontos acumulados por piloto", aoAvancar: (p) => lt && lt.sincronizar(p * n) });
      lt = F1.linhaTempo(root.querySelector(".tp-tempo"), { max: n, valor: 0, fluido: true, rotulo: "Etapa", texto: (v) => (v < 1 ? "Largada" : gps[Math.min(n - 1, Math.floor(v) - 1)].nomeCurto), aoMudar: (v) => tr.progresso(v / n) });
      luzPoster(root, T); ligaCapitulos(root, T, ctx); ligaEtapas(root, T, ctx);
      disputa(root.querySelector("#tp-pil"), T, C, false, ctx); disputa(root.querySelector("#tp-con"), T, K, true, ctx);
      ritmo(root, T, ctx); ligaAchados(root, T, ctx);
    },
  });
})();

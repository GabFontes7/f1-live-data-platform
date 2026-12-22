/* Portal F1: chart library. F1.chart.name(el, data, options) -> {destacar, atualizar, marcador, destroy}.
   No dependencies. Lines go to canvas (many marks), the rest to SVG or plain HTML. Docs: docs/site/GRAFICOS.md. */
(function () {
  "use strict";
  const F1 = (window.F1 = window.F1 || {});
  const { h, f } = F1;
  const C = (F1.chart = {});
  const INK = { t1: "#f1f4f8", t2: "#b0b6bd", t3: "#868c93", grade: "rgba(255,255,255,.07)", eixo: "rgba(255,255,255,.28)", chao: "#0b0a09", perigo: "#ff6b57" };
  const PNEU = { SOFT: "#ff3b3b", MEDIUM: "#ffd21f", HARD: "#f2f2f2", INTERMEDIATE: "#3ecb5a", WET: "#3d8bff" };
  const TIMES = { mercedes: "MER", ferrari: "FER", mclaren: "MCL", redbullracing: "RBR", williams: "WIL", racingbulls: "RB", alpine: "ALP", astonmartin: "AST", haasf1team: "HAA", cadillac: "CAD", audi: "AUD" };
  const GPS = { australian: "AUS", chinese: "CHN", japanese: "JPN", miami: "MIA", canadian: "CAN", monaco: "MON", barcelona: "BAR", austrian: "AUT", british: "GBR", belgian: "BEL", hungarian: "HUN", dutch: "HOL", italian: "ITA", spanish: "ESP", azerbaijan: "AZE", bahrain: "BHR", singapore: "SGP", "united-states": "EUA", "mexico-city": "MEX", "sao-paulo": "SAO", "las-vegas": "LAS", qatar: "CAT", "abu-dhabi": "ABU" };
  const PISTA = { sc: "Safety car", vsc: "Safety car virtual", vermelha: "Bandeira vermelha", chuva: "Pista molhada" };
  const PISTA_CURTO = { sc: "SC", vsc: "VSC", vermelha: "Vermelha", chuva: "Molhada" };

  F1.css("graficos", `
    .gx { position: relative; min-width: 0; font-family: var(--f-titulo); }
    .gx__cena { position: relative; min-width: 0; touch-action: pan-y; -webkit-user-select: none; user-select: none; }
    .gx__cena > canvas, .gx__cena > svg { position: absolute; left: 0; top: 0; max-width: none; overflow: visible; }
    .gx__cena:focus-visible { outline-offset: 6px; }
    .gx text { font-family: var(--f-titulo); font-variant-numeric: tabular-nums; dominant-baseline: central; }
    .gx [data-i] { cursor: default; } .gx [data-i].tem-link, .gx--clica .gx__cena { cursor: pointer; }
    .gx g[data-id], .gx g[data-i], .gx li[data-id] { transition: opacity var(--d2); }
    .gx--foco g[data-id]:not(.is-on), .gx--foco li[data-id]:not(.is-on) { opacity: .22; }
    .gx .liga { opacity: 0; transition: opacity var(--d1); } .gx .is-on > .liga { opacity: 1; }
    .gx--entra > .gx__cena > svg { animation: gx-expor .95s cubic-bezier(.3,.7,.2,1) both; }
    @keyframes gx-expor { from { clip-path: inset(-30px 100% -30px -30px); } to { clip-path: inset(-30px -30px -30px -30px); } }
    .gx__pe { display: flex; flex-wrap: wrap; gap: .2rem 1.4rem; align-items: baseline; margin-top: .5rem; font: 450 .84rem/1.4 var(--f-titulo); color: var(--t3); }
    .gx__pe p { max-width: none; } .gx__pe details { flex: 1 1 auto; } .gx__pe details[open] { flex-basis: 100%; }
    .gx__pe summary { cursor: pointer; width: fit-content; color: var(--t2); padding: .55rem 0; text-decoration: underline var(--linha-forte); text-underline-offset: .25em; list-style: none; }
    .gx__pe summary::-webkit-details-marker { display: none; } .gx__pe summary:hover { color: var(--t1); }
    .gx__pe .rolagem { max-height: 26rem; overflow: auto; } .gx__pe thead th { position: sticky; top: 0; background: var(--asfalto); z-index: 2; }
    .gx__volta { position: absolute; right: 0; top: -.4rem; z-index: 2; min-height: 36px; padding: 0 .8rem; background: var(--asfalto-3); color: var(--t1); font: 600 .88rem/1 var(--f-titulo); border-radius: 3px; }
    .gx__volta:hover { background: var(--asfalto-4); }
    .gx-chaves { display: flex; flex-wrap: wrap; gap: .3rem 1.2rem; font: 500 .9rem/1.3 var(--f-titulo); color: var(--t2); margin-bottom: .8rem; }
    .gx-chaves > span { display: inline-flex; align-items: center; gap: .5em; }
    .gx-chaves i { width: 1.4em; height: .6em; border-radius: 1px; background: var(--k, var(--t2)); }
    .gx-dica { display: grid; grid-template-columns: auto 1fr auto; gap: .12rem .7rem; align-items: center; margin-top: .3rem; }
    .gx-dica i { width: 14px; height: 3px; background: var(--k); } .gx-dica i.tr { background: repeating-linear-gradient(90deg, var(--k) 0 5px, transparent 5px 8px); }
    .gx-dica .v { text-align: right; } .gx-dica .o { color: var(--t2); } .gx-dica .q { font-weight: 700; }

    .gx-ch { position: relative; margin: 0; padding: 0; list-style: none; }
    .gx-ch li { position: absolute; left: 0; right: 0; top: 0; transition: transform .8s var(--curva), opacity var(--d2); }
    .gx-ch a, .gx-ch div.l { display: grid; grid-template-columns: var(--rot) minmax(0, 1fr) 4.6rem; gap: .9rem; align-items: center; height: 100%; text-decoration: none; }
    .gx-ch .n { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; font-size: 1.02rem; font-stretch: 92%; }
    .gx-ch .v { font-weight: 650; font-size: 1.12rem; font-stretch: 88%; font-variant-numeric: tabular-nums; text-align: right; }
    .gx-ch .t { position: relative; height: 100%; } .gx-ch .t::before { content: ""; position: absolute; inset: 50% 0 auto; height: 1px; background: var(--linha); }
    .gx-luz { position: absolute; left: 0; top: 50%; height: 4px; margin-top: -2px; width: calc(var(--v) * 100%); min-width: 2px; border-radius: 2px; transition: width .8s var(--curva);
      background: linear-gradient(90deg, color-mix(in oklab, var(--k) 25%, transparent), var(--k) 70%, color-mix(in oklab, var(--k) 25%, white)); box-shadow: 0 0 16px 1px color-mix(in oklab, var(--k) 45%, transparent); }
    .gx-luz.tr { -webkit-mask: repeating-linear-gradient(90deg, #000 0 10px, transparent 10px 14px); mask: repeating-linear-gradient(90deg, #000 0 10px, transparent 10px 14px); }
    .gx-luz::after { content: ""; position: absolute; right: -3px; top: -2px; width: 8px; height: 8px; border-radius: 50%; background: #fff; }
    .gx-luz.tr::after { display: none; }
    .gx-ch .ant { position: absolute; top: 20%; bottom: 20%; width: 2px; background: var(--t2); left: calc(var(--a) * 100%); transition: opacity var(--d2); }

    .gx-f23 { display: grid; grid-template-columns: repeat(var(--col), minmax(0, 1fr)); gap: 0 2px; margin: 0; padding: 0; list-style: none; }
    .gx-f23 li { min-width: 0; }
    .gx-f23 a, .gx-f23 .c { position: relative; display: grid; grid-template-rows: 1.5rem var(--alto) auto; text-decoration: none; text-align: center; padding-bottom: .5rem; color: var(--t2); transition: color var(--d1), background var(--d1); border-radius: 2px; }
    .gx-f23 .m { font: 700 1.02rem/1.5rem var(--f-titulo); font-stretch: 78%; color: var(--t1); font-variant-numeric: tabular-nums; }
    .gx-f23 .b { position: relative; border-bottom: 1px solid var(--linha-forte); }
    .gx-f23 .b i { position: absolute; left: 50%; bottom: 0; width: 3px; margin-left: -1.5px; height: calc(var(--v) * 100%); border-radius: 2px 2px 0 0; background: linear-gradient(0deg, color-mix(in oklab, var(--k) 20%, transparent), var(--k) 75%, color-mix(in oklab, var(--k) 30%, white)); box-shadow: 0 0 14px color-mix(in oklab, var(--k) 40%, transparent); transition: height .7s var(--curva), width var(--d1), margin var(--d1); }
    .gx-f23 .fraco .b i { background: var(--t3); box-shadow: none; opacity: .55; } .gx-f23 .fraco .m { color: var(--t2); font-weight: 550; } .gx-f23 .ruim .m { color: var(--perigo); }
    .gx-f23 .s { font: 550 .82rem/1.5 var(--f-titulo); font-stretch: 72%; }
    .gx-f23 .molhada .b { border-bottom: 3px double #8fb7ff; }
    .gx-f23 a:hover, .gx-f23 a:focus-visible, .gx-f23 [aria-current] { color: var(--t1); background: linear-gradient(0deg, #ffffff17, transparent 80%); }
    .gx-f23 a:hover .b i, .gx-f23 [aria-current] .b i { width: 7px; margin-left: -3.5px; }
    .gx-f23 [aria-current]::after { content: ""; position: absolute; inset: auto 0 0; height: 2px; background: var(--k, var(--t1)); }
    .gx-f23 li.is-on > * { color: var(--t1); background: #ffffff14; }

    .gx-du { display: grid; gap: 1.1rem; margin: 0; } .gx-du__nomes { display: flex; justify-content: space-between; gap: 1rem; font-weight: 700; font-size: 1.15rem; margin-bottom: 1.1rem; }
    .gx-du__nomes span { display: inline-flex; align-items: center; gap: .6em; } .gx-du__nomes i { width: 1.8em; height: 4px; background: var(--k); } .gx-du__nomes i.tr { background: repeating-linear-gradient(90deg, var(--k) 0 8px, transparent 8px 12px); }
    .gx-du li, .gx-pf li { list-style: none; } .gx-du .r { display: grid; grid-template-columns: 1fr auto 1fr; align-items: baseline; gap: 1rem; }
    .gx-du .r span { color: var(--t2); font-size: .98rem; text-align: center; } .gx-du .r b { font-size: 1.5rem; line-height: 1.2; font-stretch: 86%; font-weight: 500; color: var(--t2); font-variant-numeric: tabular-nums; } .gx-du .r b:last-child { text-align: right; } .gx-du .r b.g { font-weight: 750; color: var(--t1); }
    .gx-du .d { display: flex; gap: 4px; height: 5px; margin-top: .35rem; } .gx-du .d i { flex: var(--v) 1 0; min-width: 2px; background: var(--k); opacity: .42; border-radius: 1px; transition: flex-grow .7s var(--curva); }
    .gx-du .d i.g { opacity: 1; box-shadow: 0 0 14px color-mix(in oklab, var(--k) 50%, transparent); } .gx-du .d i.tr { background: repeating-linear-gradient(90deg, var(--k) 0 10px, transparent 10px 14px); } .gx-du .d i.tr:first-child { background: repeating-linear-gradient(270deg, var(--k) 0 10px, transparent 10px 14px); }

    .gx-pf { display: grid; gap: .35rem; margin: 0; padding: 0; }
    .gx-pf li { display: grid; grid-template-columns: minmax(7rem, 13rem) minmax(0, 1fr) minmax(4.6rem, auto); gap: 1.1rem; align-items: center; min-height: 40px; }
    .gx-pf .n { font-weight: 550; font-size: 1rem; line-height: 1.2; } .gx-pf .v { text-align: right; font-weight: 650; font-size: 1.05rem; font-stretch: 88%; font-variant-numeric: tabular-nums; }
    .gx-pf .t { position: relative; height: 22px; } .gx-pf .t::before { content: ""; position: absolute; inset: 50% 0 auto; height: 1px; background: var(--linha-forte); }
    .gx-pf .t::after { content: ""; position: absolute; left: 50%; top: 5px; bottom: 5px; width: 1px; background: var(--linha-forte); }
    .gx-pf .o { position: absolute; top: 50%; left: calc(var(--o) * 100%); width: 10px; height: 10px; margin: -5px; border: 2px solid var(--t2); border-radius: 50%; background: var(--asfalto); z-index: 1; }
    .gx-pf__eixo { display: flex; justify-content: space-between; color: var(--t3); font-size: .84rem; }
    @media (max-width: 560px) { .gx-pf li { grid-template-columns: 1fr auto; gap: .1rem 1rem; padding-bottom: .5rem; } .gx-pf .t { grid-row: 2; grid-column: 1 / -1; } .gx-ch a, .gx-ch div.l { gap: .7rem; grid-template-columns: var(--rot) minmax(0, 1fr) 3.4rem; } }
    @media (prefers-reduced-motion: reduce) { .gx *, .gx--entra > .gx__cena > svg { animation: none !important; transition: none !important; } }
  `);

  /* ---------- shared helpers ---------- */
  const ok = (v) => v != null && v !== "" && Number.isFinite(+v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  let uid = 0;
  const n1 = (v) => Math.round(v * 10) / 10;
  C.siglaGP = (gp) => GPS[gp] || String(gp || "").slice(0, 3).toUpperCase();
  // The 23 rounds as x labels, from base.gps.
  C.eixoGPs = () => ((F1.data.base || {}).gps || []).map((g) => ({ curto: C.siglaGP(g.gp), nome: g.nome, gp: g.gp, molhada: !!g.molhada }));

  // Name, colour and dash of an item, from its id (driver or team) unless the item says otherwise.
  function quem(s) {
    const id = String(s.id == null ? s.cod || s.equipe || s.rotulo || "" : s.id), k = id.toLowerCase();
    let q = { nome: id, curto: id, cor: "#d9dee4", traco: false, href: null };
    if (((F1.data.base || {}).pilotos || {})[k]) { const d = F1.driver(k, s.equipe); q = { nome: d.sobrenome, longo: d.completo, curto: d.sigla, cor: d.cor, traco: d.traco, href: d.href }; }
    else if (TIMES[F1.slug(k)]) { const t = F1.team(k); q = { nome: t.nome, curto: TIMES[t.slug], cor: t.cor, traco: false, href: t.href }; }
    else if (s.equipe) q.cor = F1.team(s.equipe).cor;
    for (const p of ["nome", "curto", "cor", "traco", "href"]) if (s[p] !== undefined) q[p] = s[p];
    if (s.rotulo != null) { q.nome = s.rotulo; if (s.curto == null) q.curto = s.rotulo; }
    q.longo = s.nome || q.longo || q.nome; q.id = id;
    return q;
  }
  const rgb = (c) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(c); return m ? [1, 2, 3].map((i) => parseInt(m[i], 16)) : [217, 222, 228]; };
  const claro = (c, t = 0.72) => "rgb(" + rgb(c).map((v) => Math.round(mix(v, 255, t))).join(",") + ")";

  const pena = document.createElement("canvas").getContext("2d");
  const fonte = (g, px, wt = 500, st = "condensed") => { g.font = `${wt} ${px}px Saira, "Arial Narrow", sans-serif`; if ("fontStretch" in g) g.fontStretch = st; };
  const larg = (t, px, wt, st) => { fonte(pena, px, wt, st); return pena.measureText(t).width; };
  const PCT = { "extra-condensed": 62, condensed: 75, "semi-condensed": 87, normal: 100, "semi-expanded": 112 };
  const tx = (x, y, s, o = {}) => h`<text x="${n1(x)}" y="${n1(y)}" text-anchor="${o.a || "start"}" fill="${o.c || INK.t2}" font-size="${o.s || 13}" font-weight="${o.w || 500}" style="white-space:pre;font-stretch:${PCT[o.st || "condensed"]}%"${o.halo ? F1.raw(` paint-order="stroke" stroke="${INK.chao}" stroke-width="4" stroke-linejoin="round"`) : ""}>${s}</text>`;

  function passos(a, b, n) {
    if (!(b > a)) return [a];
    const raw = (b - a) / Math.max(1, n), p = 10 ** Math.floor(Math.log10(raw)), k = raw / p;
    const s = (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * p, out = [];
    for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : +v.toFixed(10));
    return out;
  }
  // Moves labels apart as little as possible: overlapping ones merge into a block around their mean.
  function espacar(it, top, bot) {
    it.sort((a, b) => a.y - b.y);
    const bl = [];
    for (const i of it) {
      let b = { its: [i], h: i.h, m: i.y - i.h / 2, n: 1 };
      for (;;) {
        b.top = lim(b.m, top, Math.max(top, bot - b.h));
        const a = bl[bl.length - 1];
        if (!a || a.top + a.h <= b.top) break;
        bl.pop();
        b = { its: a.its.concat(b.its), h: a.h + b.h, m: (a.m * a.n + (b.m - a.h) * b.n) / (a.n + b.n), n: a.n + b.n };
      }
      bl.push(b);
    }
    for (const b of bl) { let y = b.top; for (const i of b.its) { i.ly = y + i.h / 2; y += i.h; } }
    return it;
  }
  const linhaDica = (q, valor, forte) => h`<i class="${q.traco ? "tr" : ""}" style="--k:${q.cor}"></i><span class="${forte ? "q" : "o"}">${q.nome}</span><span class="v ${forte ? "q" : ""}">${valor}</span>`;
  const dica = (titulo, linhas, sub) => h`<b>${titulo}</b>${sub && h`<small>${sub}</small>`}${linhas && linhas.length ? h`<div class="gx-dica">${linhas}</div>` : null}`;
  const tabelaHtml = ({ cab, linhas, titulo }) => h`<div class="rolagem" tabindex="0"><table class="tempos"><caption>${titulo || "Os mesmos números do gráfico"}</caption><thead><tr>${cab.map((c, i) => h`<th class="${i ? "n" : ""}" scope="col">${c}</th>`)}</tr></thead>
    <tbody>${linhas.map((l) => h`<tr>${l.map((c, i) => i ? h`<td class="n">${c == null ? "–" : c}</td>` : h`<th scope="row">${c}</th>`)}</tr>`)}</tbody></table></div>`;

  /* ---------- frame: size, lifetime, table, empty state, entrance ---------- */
  // cfg: {vazio(), pinta(w) , alt(), tabela(), ajuda, entrar(), morrer()}
  function moldura(el, o, cfg) {
    const root = document.createElement("div"); root.className = "gx";
    const cena = document.createElement("div"); cena.className = "gx__cena"; cena.setAttribute("role", "group");
    const pe = document.createElement("div"); pe.className = "gx__pe";
    root.append(cena, pe); el.textContent = ""; el.append(root);
    const q = { root, cena, pe, w: 0, morto: false, vivo: false };
    const vazio = () => { F1.tip.hide(); cena.style.height = ""; F1.render(cena, F1.ui.vazio(o.vazio || "Sem dados para este gráfico", o.vazioTexto || "A cronometragem não registrou estes números.")); pe.hidden = true; };
    q.pinta = () => {
      if (q.morto || !q.w) return;
      if (cfg.vazio()) { q.vivo = false; vazio(); return; }
      if (!q.vivo) { cena.textContent = ""; pe.hidden = false; cfg.montar && cfg.montar(); q.vivo = true; rodape(); }
      cena.setAttribute("aria-label", o.alt || cfg.alt());
      cfg.pinta(q.w);
      const d = pe.querySelector("details[open] div"); if (d) F1.render(d, tabelaHtml(cfg.tabela()));
    };
    const rodape = () => {
      const ajuda = o.ajuda === false ? null : o.ajuda || cfg.ajuda;
      F1.render(pe, h`${ajuda && h`<p>${ajuda}</p>`}${o.tabela !== false && cfg.tabela && h`<details><summary>Ver os números em tabela</summary><div></div></details>`}`);
      pe.hidden = !pe.childElementCount;
      const d = pe.querySelector("details");
      if (d) d.addEventListener("toggle", () => { if (d.open) F1.render(d.lastElementChild, tabelaHtml(cfg.tabela())); });
    };
    const ro = new ResizeObserver(() => { const w = Math.floor(root.clientWidth); if (w && w !== q.w) { q.w = w; q.pinta(); } });
    ro.observe(root);
    // The entrance plays the first time the chart shows up; until then it is already complete.
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (cfg.entrar && !F1.reduzido() && o.entrada !== false) cfg.entrar(); } });
    io.observe(root);
    // Called by the owner once it holds q, because painting needs it.
    q.comeca = () => { q.w = Math.floor(root.clientWidth); q.pinta(); return q; };
    if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(q.pinta);
    q.destroy = () => { if (q.morto) return; q.morto = true; ro.disconnect(); io.disconnect(); cfg.morrer && cfg.morrer(); F1.tip.hide(); root.remove(); };
    F1.aoSair(q.destroy);
    return q;
  }

  /* ---------- svg charts: the drawing function returns marks, this adds tips, focus, keyboard ---------- */
  // des(w, d, o) -> {h, svg, itens: [{id, dica, href, alt}]}; every mark is a <g data-i data-id>
  function quadro(el, dados, o, k) {
    let d = dados, itens = [], fixo = null, foco = -1, marca = null, parar = null, mostrado = dados;
    const cfg = {
      vazio: () => !k.tem(d), alt: () => k.alt(d, o), tabela: k.tabela && (() => k.tabela(d, o)), ajuda: k.ajuda,
      pinta(w) {
        const r = k.des(w, mostrado, o, marca); itens = r.itens;
        q.cena.style.height = r.h + "px";
        const s = h`<svg width="${w}" height="${Math.round(r.h)}" viewBox="0 0 ${w} ${Math.round(r.h)}" aria-hidden="true">${r.svg}</svg>`;
        q.cena.innerHTML = String(s); itens.forEach((it, i) => { if (it.href || o.aoEscolher) for (const g of q.cena.querySelectorAll(`[data-i="${i}"]`)) g.classList.add("tem-link"); });
        acende(fixo);
      },
      entrar() { q.root.classList.add("gx--entra"); setTimeout(() => q.root.classList.remove("gx--entra"), 1100); },
      morrer() { parar && parar(); grupoSai(api); },
    };
    const api = {};
    const q = moldura(el, o, cfg);
    q.cena.tabIndex = 0;
    const acende = (id) => {
      const on = [...q.cena.querySelectorAll("[data-id]")].filter((g) => id != null && g.dataset.id === String(id));
      for (const g of q.cena.querySelectorAll(".is-on")) g.classList.remove("is-on");
      for (const g of on) g.classList.add("is-on");
      q.root.classList.toggle("gx--foco", on.length > 0 && k.apaga !== false);
    };
    const alvo = (e) => { const g = e.target.closest && e.target.closest("[data-i]"); return g && q.cena.contains(g) ? +g.dataset.i : -1; };
    const sai = () => { foco = -1; acende(fixo); F1.tip.hide(); if (k.cursor) avisa(api, o.grupo, { cur: null, hot: null }); };
    const move = (e) => {
      const i = alvo(e), it = itens[i];
      if (k.cursor) { const c = k.cursor(e.clientX - q.cena.getBoundingClientRect().left); cursorX(c); avisa(api, o.grupo, { cur: c, hot: it ? it.id : null }); }
      if (!it) { acende(fixo); F1.tip.hide(); return; }
      acende(it.id); F1.tip.show(it.dica, { x: e.clientX, y: e.clientY });
    };
    const cursorX = (c) => { const l = q.cena.querySelector(".gx-cursor"); if (!l) return; if (c == null) l.setAttribute("opacity", 0); else { l.setAttribute("opacity", 1); l.setAttribute("transform", `translate(${k.xDe(c)} 0)`); } };
    q.cena.addEventListener("pointermove", move); q.cena.addEventListener("pointerdown", move);
    q.cena.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") sai(); });
    const escolhe = (it) => { if (!it) return; if (o.aoEscolher) o.aoEscolher(it.id); else if (it.href) F1.go(it.href); };
    q.cena.addEventListener("click", (e) => escolhe(itens[alvo(e)]));
    q.cena.addEventListener("keydown", (e) => {
      const n = itens.length, j = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (j && n) foco = foco < 0 ? (j > 0 ? 0 : n - 1) : (foco + j + n) % n;
      else if (e.key === "Home") foco = 0; else if (e.key === "End") foco = n - 1;
      else if (e.key === "Enter" && foco >= 0) { escolhe(itens[foco]); return; }
      else { if (e.key === "Escape") sai(); return; }
      e.preventDefault();
      const it = itens[foco], g = q.cena.querySelector(`[data-i="${foco}"]`);
      if (!it) return;
      acende(it.id); F1.tip.show(it.dica, g); F1.anunciar(it.alt || document.getElementById("dica").textContent);
    });
    q.cena.addEventListener("blur", sai);
    Object.assign(api, {
      destacar(id) { fixo = id == null ? null : String(id); acende(fixo); },
      atualizar(novo, op) {
        if (op) Object.assign(o, op);
        const velho = mostrado; d = novo === undefined ? d : novo; parar && parar(); parar = null; mostrado = d;
        if (k.mistura && q.vivo && k.tem(d) && !F1.reduzido()) parar = F1.tween({ ms: 650, on: (t) => { mostrado = t >= 1 ? d : k.mistura(velho, d, t); q.pinta(); } });
        else q.pinta();
      },
      marcador(x, texto) { marca = x == null ? null : { x, texto }; q.pinta(); },
      recebe(m) { if ("cur" in m && k.xDe) cursorX(m.cur); if ("hot" in m) acende(m.hot == null ? fixo : m.hot); },
      destroy: q.destroy,
    });
    if (k.cursor) grupoEntra(api, o.grupo);
    q.comeca();
    return api;
  }
  // Interpolates numbers of items that share an id, for animated updates.
  const lerpItens = (campos) => (a, b, t) => {
    const lista = Array.isArray(b) ? b : b.linhas, antes = Array.isArray(a) ? a : a.linhas, m = new Map(antes.map((i) => [String(quem(i).id), i]));
    const n = (x, y) => Array.isArray(y) ? y.map((v, i) => n(x && x[i], v)) : ok(x) && ok(y) ? mix(+x, +y, t) : y;
    const r = lista.map((i) => { const v = m.get(String(quem(i).id)); if (!v) return i; const c = { ...i }; for (const p of campos) if (i[p] !== undefined) c[p] = n(v[p], i[p]); return c; });
    return Array.isArray(b) ? r : { ...b, linhas: r };
  };

  /* ---------- linked charts: same cursor, highlight, isolation and zoom ---------- */
  const grupos = {};
  const grupoEntra = (api, g) => { if (g) (grupos[g] ||= new Set()).add(api); };
  const grupoSai = (api) => { for (const g in grupos) grupos[g].delete(api); };
  const avisa = (de, g, m) => { if (g && grupos[g]) for (const a of grupos[g]) if (a !== de) a.recebe(m); };

  // Which band labels fit, red flags first. its: [{x centre, w, p priority}]; returns the set of indexes to draw.
  const cabemNomes = (its) => { const vai = new Set(), ok1 = []; its.map((i, j) => [i, j]).sort((a, b) => b[0].p - a[0].p || b[0].b - a[0].b).forEach(([i, j]) => { const a = i.x - i.w / 2 - 5, b = i.x + i.w / 2 + 5; if (ok1.every((k) => b < k[0] || a > k[1])) { ok1.push([a, b]); vai.add(j); } }); return vai; };
  const PESO = { fase: 0, vsc: 1, sc: 2, chuva: 3, vermelha: 4 };
  const svgFaixas = (faixas, X, T, B, id) => {
    const vai = cabemNomes((faixas || []).map((x) => ({ x: (X(x.de - 0.5) + X(x.ate + 0.5)) / 2, w: larg(PISTA_CURTO[x.estado] || x.texto || "", 12, 600), p: PESO[x.estado] || 0, b: x.ate - x.de })));
    return h`<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V7" stroke="#8fb7ff" stroke-opacity=".3" stroke-width="1.5"/></pattern></defs>${(faixas || []).map((x, i) => {
      const a = X(x.de - 0.5), w = Math.max(2, X(x.ate + 0.5) - a), t = PISTA_CURTO[x.estado] || x.texto || "", tem = vai.has(i);
      return h`<rect x="${n1(a)}" y="${T}" width="${n1(w)}" height="${B - T}" fill="${x.estado === "chuva" ? `url(#${id})` : x.estado === "vermelha" ? INK.perigo : "#fff"}" fill-opacity="${x.estado === "chuva" ? 1 : x.estado === "vermelha" ? 0.26 : x.estado === "sc" ? 0.1 : 0.06}"/>${tem && tx(a + w / 2, T - 10, t, { a: "middle", s: 12, w: 600, c: x.estado === "vermelha" ? INK.perigo : INK.t2 })}`;
    })}`;
  };

  /* ==================== 1 and 2: lines and positions (canvas) ==================== */
  // Traces points [x, y] into the current path. Tipo: reta, suave (monotone), degrau (position swap).
  function curva(g, P, tipo) {
    if (!P.length) return;
    g.moveTo(P[0][0], P[0][1]);
    if (P.length === 1) { g.lineTo(P[0][0] + 0.01, P[0][1]); return; }
    if (tipo === "suave" && P.length > 2) {
      const n = P.length, s = [], m = [];
      for (let i = 0; i < n - 1; i++) s[i] = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0] || 1);
      for (let i = 0; i < n; i++) m[i] = i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]);
      for (let i = 0; i < n - 1; i++) { const dx = (P[i + 1][0] - P[i][0]) / 3; g.bezierCurveTo(P[i][0] + dx, P[i][1] + m[i] * dx, P[i + 1][0] - dx, P[i + 1][1] - m[i + 1] * dx, P[i + 1][0], P[i + 1][1]); }
    } else for (let i = 1; i < P.length; i++) {
      const [a, b] = P[i - 1], [c, d] = P[i];
      if (tipo === "degrau" && b !== d) { const x = (a + c) / 2; g.bezierCurveTo(x, b, x, d, c, d); } else g.lineTo(c, d);
    }
  }
  // Centred moving average that ignores holes.
  const suaviza = (v, n) => n < 2 ? v : v.map((x, i) => {
    if (!ok(x)) return null;
    let s = 0, c = 0; for (let j = Math.max(0, i - (n >> 1)); j <= Math.min(v.length - 1, i + (n >> 1)); j++) if (ok(v[j])) { s += +v[j]; c++; }
    return s / c;
  });

  function tracado(el, dados, o, modo) {
    o = { ...modo.padrao, ...o };
    let D, S = [], n = 0, x0 = 0, vista = null, alvo = null, cur = null, hot = null, dest = null, marca = null, janela = null, arrasto = null;
    const iso = new Set(); let p = 1, raf = 0, last = 0, canvas, g, dpr = 1, W = 0, H = 0, M = {}, peq = false, rot = [], pararZoom = null, botao, api = {};
    const fmt = (v) => (o.formato ? o.formato(v) : f.pontos(v)), fmtD = (v) => (o.formatoDica || o.formato || f.pontos)(v);

    const prepara = (novo) => {
      D = modo.dados ? modo.dados(novo || {}, o) : novo || {};
      x0 = D.x0 != null ? D.x0 : o.x0 != null ? o.x0 : 1;
      const antes = new Map(S.map((s) => [s.id, s]));
      S = (D.series || []).map((s, i) => {
        const cru = (s.valores || []).map((v, j) => (ok(v) && !(s.limpa && !s.limpa[j]) ? +v : null));
        const a = antes.get(quem(s).id);
        return { ...quem(s), i, s, cru, v: suaviza(cru, o.media || 0), on: a ? a.on : F1.spring(1, 12) };
      }).filter((s) => s.v.some(ok));
      n = S.reduce((m, s) => Math.max(m, s.v.length), 0);
      if (D.x) n = Math.max(n, D.x.length);
      const ult = (s) => { for (let j = s.v.length - 1; j >= 0; j--) if (ok(s.v[j])) return [j, s.v[j]]; return [0, 0]; };
      for (const s of S) { [s.fj, s.fv] = ult(s); s.j0 = s.v.findIndex(ok); }
      const dir = o.inverter ? 1 : -1;
      const ordem = [...S].sort((a, b) => (ok(a.s.ordem) && ok(b.s.ordem) ? a.s.ordem - b.s.ordem : 0) || b.fj - a.fj || dir * (a.fv - b.fv));
      ordem.forEach((s, r) => { s.r = r; });
      const fc = Array.isArray(o.foco) ? o.foco.map(String) : null;
      for (const s of S) s.f = fc ? fc.includes(s.id) : o.foco === false || S.length <= 8 || s.r < 6;
      hot = null;
    };

    const dominioY = (a, b) => {
      let lo = Infinity, hi = -Infinity;
      for (const s of S) for (let j = Math.max(0, Math.floor(a - x0)); j <= Math.min(s.v.length - 1, Math.ceil(b - x0)); j++) if (ok(s.v[j])) { lo = Math.min(lo, s.v[j]); hi = Math.max(hi, s.v[j]); }
      if (lo > hi) { lo = 0; hi = 1; }
      if (o.referencia && ok(o.referencia.y)) { lo = Math.min(lo, o.referencia.y); hi = Math.max(hi, o.referencia.y); }
      if (ok(o.teto)) hi = Math.min(hi, o.teto);
      const pad = (hi - lo) * 0.05 || 1;
      return [ok(o.min) ? o.min : lo - (lo === 0 ? 0 : pad), ok(o.max) ? o.max : ok(o.teto) && hi >= o.teto ? hi : hi + pad];
    };
    const cheia = () => { const a = x0, b = x0 + Math.max(1, n - 1), [y0, y1] = dominioY(a, b); return { a, b, y0, y1 }; };
    const X = (v) => M.l + (v - vista.a) / (vista.b - vista.a) * (W - M.l - M.r);
    const Y = (v) => { const t = (v - vista.y0) / (vista.y1 - vista.y0 || 1); return o.inverter ? M.t + t * (H - M.t - M.b) : H - M.b - t * (H - M.t - M.b); };
    const nomeX = (v) => { const x = D.x && D.x[v - x0]; return x ? x.nome || x : v === 0 && o.unidadeX !== "etapa" ? "Largada" : (o.unidadeX === "etapa" ? "Etapa " : "Volta ") + v; };

    const zoom = (a, b, mudo) => {
      const c = cheia(), min = Math.min(4, c.b - c.a);
      if (a == null) [a, b] = [c.a, c.b];
      if (b - a < min) { const m = (a + b) / 2; a = m - min / 2; b = m + min / 2; }
      a = Math.max(c.a, a); b = Math.min(c.b, b);
      const [y0, y1] = o.ajustarY === false ? [c.y0, c.y1] : dominioY(a, b), de = { ...vista };
      alvo = { a, b, y0, y1 }; pararZoom && pararZoom();
      const perto = b - a < c.b - c.a - 0.01; botao.hidden = !perto;
      pararZoom = F1.tween({ ms: 420, on: (t) => { vista = { a: mix(de.a, a, t), b: mix(de.b, b, t), y0: mix(de.y0, y0, t), y1: mix(de.y1, y1, t) }; pede(); } });
      if (!mudo) { avisa(api, o.grupo, { zoom: perto ? [a, b] : [null] }); if (o.aoZoom) o.aoZoom(perto ? [a, b] : null); }
    };
    const isola = (id, mudo) => {
      if (id == null) iso.clear(); else iso.has(id) ? iso.delete(id) : iso.add(id);
      pede();
      if (!mudo) { avisa(api, o.grupo, { iso: [...iso] }); if (o.aoIsolar) o.aoIsolar([...iso]); }
    };

    const nivel = (s) => {
      const quente = hot || dest;
      if (iso.size) return iso.has(s.id) ? (s.id === quente ? 1.25 : 1) : s.id === quente ? 0.7 : 0.07;
      if (quente) return s.id === quente ? 1.3 : s.f ? 0.3 : 0.12;
      return s.f ? 1 : o.contexto || 0.46;
    };
    const segmentos = (s) => {
      const out = []; let at = null, uj = -9; const ponte = o.ponte != null ? o.ponte : o.media > 1 ? 6 : 0;
      const a = Math.floor(vista.a - x0) - 1, b = Math.ceil(vista.b - x0) + 1;
      for (let j = Math.max(0, a); j <= Math.min(s.v.length - 1, b); j++) {
        if (!ok(s.v[j])) continue;
        if (!at || j - uj - 1 > ponte) out.push((at = []));
        at.push([X(x0 + j), Y(s.v[j]), j]); uj = j;
      }
      return out;
    };

    const pinta = (dt) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.textBaseline = "middle"; g.lineJoin = g.lineCap = "round"; g.lineWidth = 1;
      const T = M.t, B = H - M.b, L = M.l, R = W - M.r;
      let mexe = false; for (const s of S) { s.on.to = nivel(s); mexe = s.on.step(dt) || mexe; }

      /* bands */
      const nomes = [];
      const faixas = [...(D.faixas || []), ...(D.fases || []).map((x) => ({ ...x, estado: "fase" }))];
      for (const x of faixas) {
        const a = Math.max(L, X(x.de - (x.estado === "fase" && x.de <= x0 ? 0 : 0.5))), b = Math.min(R, Math.max(X(x.ate + 0.5), a + 2)); if (b <= L || a >= R) continue;
        if (x.estado === "chuva") {
          g.save(); g.beginPath(); g.rect(a, T, b - a, B - T); g.clip(); g.strokeStyle = "rgba(143,183,255,.2)"; g.beginPath();
          for (let q = a - (B - T); q < b; q += 8) { g.moveTo(q, B); g.lineTo(q + (B - T) * 0.7, T); } g.stroke(); g.restore();
        } else if (x.estado === "fase") { if (x.de > x0) { g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(Math.round(a), T - 18, 1, B - T + 18); } }
        else { g.fillStyle = x.estado === "vermelha" ? "rgba(255,107,87,.26)" : x.estado === "sc" ? "rgba(255,255,255,.075)" : "rgba(255,255,255,.045)"; g.fillRect(a, T, b - a, B - T); }
        const t = x.estado === "fase" ? x.nome : PISTA_CURTO[x.estado] || x.texto || ""; fonte(g, 12, 600); const w = g.measureText(t).width;
        const cx = x.estado === "fase" ? a + 8 + w / 2 : lim((a + b) / 2, L + w / 2, R - w / 2);
        if (!(x.estado === "fase" && w > b - a - 10)) nomes.push({ x: cx, w, p: PESO[x.estado] || 0, b: b - a, t, c: x.estado === "vermelha" ? INK.perigo : INK.t2 });
      }
      fonte(g, 12, 600); g.textAlign = "center"; const vai = cabemNomes(nomes); nomes.forEach((q, i) => { if (vai.has(i)) { g.fillStyle = q.c; g.fillText(q.t, q.x, T - 11); } });

      /* grid and axes */
      fonte(g, 12.5, 500); g.textAlign = "right";
      if (!modo.posicoes) {
        for (const v of passos(vista.y0, vista.y1, lim((B - T) / 70, 2, 7))) {
          const y = Math.round(Y(v)) + 0.5; if (y < T - 1 || y > B + 1) continue;
          g.strokeStyle = v === 0 && !o.semZero ? INK.eixo : INK.grade; g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke();
          g.fillStyle = INK.t3; g.fillText(fmt(v), L - 8, y);
        }
      }
      if (o.referencia && ok(o.referencia.y)) {
        const y = Y(o.referencia.y); g.strokeStyle = INK.t2; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke(); g.setLineDash([]); g.lineWidth = 1;
        g.textAlign = "left"; g.fillStyle = INK.t2; g.fillText(o.referencia.texto || "", L + 6, y - 10);
      }
      g.textAlign = "center"; g.fillStyle = INK.t3;
      if (D.x) {
        const cab = (R - L) / Math.max(1, vista.b - vista.a), cada = Math.ceil((peq ? 25 : 30) / cab);
        for (let v = Math.ceil(vista.a); v <= vista.b + 1e-6; v++) { const q = D.x[v - x0]; if (q == null) continue; if ((v - x0) % cada === 0 && v !== cur) g.fillText(q.curto || q, X(v), B + 15); if (q.molhada) { g.fillStyle = "#8fb7ff"; g.fillRect(X(v) - 4, B + 25, 8, 2); g.fillStyle = INK.t3; } }
      } else {
        const ts = passos(Math.max(1, vista.a), vista.b, (R - L) / 90).filter((v) => Number.isInteger(v)); if (ts[0] > 1 && vista.a <= 1 && X(ts[0]) - X(1) > 40) ts.unshift(1);
        ts.forEach((v, i) => { if (cur == null || Math.abs(X(v) - X(cur)) > 34) g.fillText((i || peq && x0 === 0 ? "" : "Volta ") + v, X(v) + (i ? 0 : 0), B + 15); });
      }
      if (o.rotuloY && !peq || o.rotuloY && !faixas.length) { g.textAlign = "left"; g.fillStyle = INK.t2; g.fillText(o.rotuloY, 0, 9); }

      /* light trails, context first */
      g.save(); g.beginPath(); g.rect(L - 8, T - 9, (R - L + 16) * p, B - T + 18); g.clip();
      const des = [...S].sort((a, b) => a.on.v - b.on.v || b.r - a.r);
      for (const s of des) {
        const k = s.on.v, forca = Math.min(1, k), w = (peq ? 1.5 : 2) * (k > 1 ? 1.25 : k < 0.5 ? 0.72 : 1), segs = segmentos(s); s.segs = segs;
        const passa = (cor, lw, a, tr) => { g.strokeStyle = cor; g.lineWidth = lw; g.globalAlpha = a; g.setLineDash(tr ? (peq ? [6, 5] : [9, 6]) : []); g.lineCap = tr ? "butt" : "round"; g.beginPath(); for (const P of segs) curva(g, P, o.curva); g.stroke(); };
        // Only the halo adds up; the line itself keeps the team hue where trails cross.
        g.globalCompositeOperation = "lighter";
        if (k > 0.5) { passa(s.cor, w * 8, 0.055 * forca * (k > 1 ? 1.9 : 1)); passa(s.cor, w * 3.4, 0.13 * forca); }
        g.globalCompositeOperation = "source-over";
        if (o.pneu && s.s.stints && k > 0.25) {
          passa(s.cor, w, forca * 0.35);
          for (const st of s.s.stints) { const P = segs.flat().filter((q) => q[2] + x0 >= st.de - 1 && q[2] + x0 <= st.ate); if (P.length < 2) continue; g.strokeStyle = PNEU[st.pneu] || INK.t3; g.globalAlpha = forca; g.lineWidth = w * 1.35; g.setLineDash([]); g.beginPath(); curva(g, P, o.curva); g.stroke(); }
        } else {
          passa(s.cor, w, forca, s.traco);
          if (k > 0.5) passa(claro(s.cor), w * 0.42, 0.9 * forca, s.traco);
        }
        if (o.media > 1 && o.pontos !== false && k > 0.9 && (iso.size || hot || S.length < 5)) { g.setLineDash([]); g.fillStyle = s.cor; g.globalAlpha = 0.4; for (let j = 0; j < s.cru.length; j++) if (ok(s.cru[j])) { g.beginPath(); g.arc(X(x0 + j), Y(s.cru[j]), 1.6, 0, 7); g.fill(); } }
      }
      g.setLineDash([]); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      /* stops and exits */
      for (const s of des) {
        const k = Math.min(1, s.on.v);
        for (const b of k > 0.3 ? s.s.paradas || [] : []) { const v = s.v[b.volta - x0]; if (!ok(v) || b.ignorada) continue; const x = X(b.volta), y = Y(v), q = proxPneu(s, b.volta); g.globalAlpha = k; g.fillStyle = INK.chao; g.beginPath(); g.arc(x, y, peq ? 3 : 4.2, 0, 7); g.fill(); g.strokeStyle = PNEU[q] || INK.t1; g.lineWidth = 1.7; g.beginPath(); g.arc(x, y, peq ? 2.2 : 3.2, 0, 7); g.stroke(); }
      }
      g.restore(); g.lineWidth = 1; g.globalAlpha = 1;

      /* events */
      for (const m of [...(D.marcas || []), ...(marca ? [{ ...marca, forte: true }] : [])]) {
        const x = X(m.x); if (x < L - 1 || x > R + 1) continue;
        g.strokeStyle = m.forte ? "rgba(241,244,248,.85)" : "rgba(255,255,255,.26)"; g.setLineDash(m.forte ? [] : [2, 4]); g.beginPath(); g.moveTo(x, T); g.lineTo(x, B); g.stroke(); g.setLineDash([]);
        g.fillStyle = m.forte ? INK.t1 : INK.t3; g.beginPath(); g.moveTo(x - 4, B + 1); g.lineTo(x + 4, B + 1); g.lineTo(x, B - 6); g.fill();
        if (m.forte && m.texto) { fonte(g, 13, 650); const w = g.measureText(m.texto).width, d = x + w + 14 > R; g.textAlign = d ? "right" : "left"; g.lineWidth = 5; g.strokeStyle = "rgba(11,10,9,.85)"; g.strokeText(m.texto, x + (d ? -8 : 8), B - 12); g.fillStyle = INK.t1; g.fillText(m.texto, x + (d ? -8 : 8), B - 12); g.lineWidth = 1; }
      }
      if (janela) { g.fillStyle = "rgba(11,10,9,.68)"; const a = lim(X(janela[0] - 0.5), L, R), b = lim(X(janela[1] + 0.5), L, R); g.fillRect(L, T - 1, a - L, B - T + 2); g.fillRect(b, T - 1, R - b, B - T + 2); }

      rotulos(T, B, L, R);

      /* cursor */
      if (cur != null && cur >= vista.a - 0.01 && cur <= vista.b + 0.01) {
        const x = X(cur); g.strokeStyle = "rgba(241,244,248,.6)"; g.beginPath(); g.moveTo(x, T); g.lineTo(x, B + 4); g.stroke();
        const q = D.x && D.x[cur - x0], t = q ? q.curto || q : cur === 0 ? "Largada" : (D.x ? "" : "Volta ") + cur; fonte(g, 12.5, 700); g.textAlign = "center"; g.fillStyle = INK.t1; g.fillText(t, x, B + 15);
        for (const s of S) { const v = s.v[cur - x0]; if (!ok(v) || s.on.to < 0.3) continue; const y = Y(v); if (y < T - 6 || y > B + 6) continue; const e = s.id === hot; g.fillStyle = INK.chao; g.beginPath(); g.arc(x, y, e ? 7 : 4.5, 0, 7); g.fill(); g.fillStyle = e ? "#fff" : s.cor; g.beginPath(); g.arc(x, y, e ? 4.5 : 2.8, 0, 7); g.fill(); if (e) { g.strokeStyle = s.cor; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); g.lineWidth = 1; } }
      }
      if (arrasto && arrasto.x1 != null) { const a = Math.min(arrasto.x0, arrasto.x1), b = Math.max(arrasto.x0, arrasto.x1); g.fillStyle = "rgba(241,244,248,.12)"; g.fillRect(a, T, b - a, B - T); g.fillStyle = INK.t1; g.fillRect(a, T, 1, B - T); g.fillRect(b, T, 1, B - T); }
      return mexe;
    };
    const proxPneu = (s, volta) => { const st = (s.s.stints || []).find((q) => q.de > volta - 1 && q.de <= volta + 2) || {}; return st.pneu; };

    /* direct labels: at the right edge for whoever gets there, beside the line for whoever stopped */
    function rotulos(T, B, L, R) {
      const a = lim(p * 1.6 - 0.6, 0, 1), vivos = [], mortos = []; rot = [];
      if (!a) return;
      for (const s of S) {
        s.lab = null; const seg = s.segs[s.segs.length - 1]; if (!seg || !seg.length) continue;
        if (x0 + s.fj >= vista.b - (s.s.fim === "abandono" ? 0.5 : Math.min(4.5, n / 8))) { let q = null; for (const P of s.segs) for (const c of P) if (c[0] <= R + 1) q = c; if (q && R - q[0] < (R - L) / Math.max(2, vista.b - vista.a) * 4.6) vivos.push({ s, y: lim(q[1], T, B), x: q[0], v: s.v[q[2]] }); }
        else mortos.push(s);
      }
      const val = (l) => o.rotuloFim ? o.rotuloFim(l.s, l.v, vista.b > x0 + n - 1.5) : o.valorNoFim === false ? "" : fmt(l.v);
      let itens = vivos.map((l) => ({ ...l, f: l.s.f || iso.has(l.s.id) || l.s.id === hot })), base = peq ? 14 : 16;
      const cabe = () => itens.reduce((q, l) => q + l.h, 0) <= B - T + 16;
      const mede = (z) => { for (const l of itens) l.h = (l.f ? base * 1.12 : base * 0.94) * z; };
      mede(1); if (!cabe()) mede(0.88);
      if (!cabe()) { for (const l of [...itens].sort((q, w) => w.s.r - q.s.r)) { if (cabe()) break; if (!l.f) itens = itens.filter((q) => q !== l); } }
      espacar(itens, T - 8, B + 8);
      g.textAlign = "left";
      for (const l of itens) {
        const s = l.s, px = Math.min(l.f ? (peq ? 13 : 15) : peq ? 12 : 13, l.h * 1.02), al = a * (iso.size || hot || dest ? lim(s.on.v * 1.05, 0.34, 1) : l.f ? 1 : 0.8), x = R + (peq ? 9 : 22);
        g.globalAlpha = al * 0.75; g.strokeStyle = s.cor; g.beginPath(); g.moveTo(l.x + 3, l.y); g.bezierCurveTo(l.x + 10, l.y, x - 12, l.ly, x - 4, l.ly); g.stroke();
        g.globalAlpha = al; g.fillStyle = s.cor; g.beginPath(); g.arc(l.x, l.y, l.f ? 2.6 : 1.8, 0, 7); g.fill();
        fonte(g, px, l.f ? 680 : 550, peq ? "condensed" : "semi-condensed"); g.fillStyle = l.f ? INK.t1 : INK.t2;
        const nome = peq ? s.curto : s.nome; g.fillText(nome, x, l.ly); const w = g.measureText(nome).width, v = val(l);
        if (v) { fonte(g, px, 500); g.fillStyle = INK.t2; g.fillText(v, x + w + 6, l.ly); }
        rot.push({ id: s.id, x: x - 6, y: l.ly - l.h / 2, w: M.r, h: l.h });
      }
      if (modo.posicoes && !peq || modo.posicoes && x0 >= vista.a - 0.2) for (const s of S) if (vista.a < x0 + 0.5 && ok(s.v[0])) {
        g.globalAlpha = a * (iso.size || hot || dest ? lim(s.on.v * 1.05, 0.34, 1) : 0.9); fonte(g, peq ? 11.5 : 13, 500); g.textAlign = "right"; g.fillStyle = INK.t3; g.fillText(f.pontos(s.v[0]), L - 9, Y(s.v[0])); if (!peq) { g.fillStyle = s.f ? INK.t1 : INK.t2; g.textAlign = "left"; g.fillText(s.curto, 0, Y(s.v[0])); }
      }
      // Zoomed past the start: plain position numbers take the place of the grid.
      if (modo.posicoes && vista.a >= x0 + 0.5) { fonte(g, peq ? 11.5 : 13, 500); g.textAlign = "right"; g.fillStyle = INK.t3; g.globalAlpha = 1; for (let v = 1; v < o.max; v++) g.fillText(v, L - 9, Y(v)); }
      /* early endings */
      const postos = [];
      for (const s of mortos.sort((q, w) => w.f - q.f)) {
        const j = s.fj, x = X(x0 + j), y = Y(s.fv); if (x < L || x > R || y > B + 4) continue;
        const al = a * lim(s.on.v, 0.45, 1); g.globalAlpha = al; g.strokeStyle = INK.chao; g.lineWidth = 5; const r = 3.6, xis = () => { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); };
        if (s.s.fim === "abandono") { xis(); g.strokeStyle = INK.perigo; g.lineWidth = 1.8; xis(); } else { g.fillStyle = s.cor; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
        g.lineWidth = 1; fonte(g, 12, 600); g.textAlign = "left"; const w = g.measureText(s.curto).width;
        for (const [dx, dy] of [[9, 0], [6, -11], [6, 11], [-w - 9, 0]]) {
          const c = [x + dx, y + dy - 7, x + dx + w, y + dy + 7]; if (c[2] > R || postos.some((k) => c[0] < k[2] && c[2] > k[0] && c[1] < k[3] && c[3] > k[1])) continue;
          postos.push(c); g.strokeStyle = "rgba(11,10,9,.8)"; g.lineWidth = 4; g.strokeText(s.curto, x + dx, y + dy); g.lineWidth = 1; g.fillStyle = INK.t2; g.fillText(s.curto, x + dx, y + dy); break;
        }
      }
      g.globalAlpha = 1;
    }

    const quadroCanvas = (t) => { raf = 0; if (q.morto || !g || !W) return; const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t; if (pinta(dt)) pede(); else last = 0; };
    const pede = () => { if (!raf && !q.morto) raf = requestAnimationFrame(quadroCanvas); };
    const cfg = {
      vazio: () => !S.length, ajuda: matchMedia("(hover: none)").matches ? "Toque numa linha para isolar." : o.zoom === false ? "Clique numa linha para isolar." : "Clique numa linha para isolar. Arraste na horizontal para aproximar.",
      alt: () => { const t = [...S].sort((a, b) => a.r - b.r).slice(0, 3).map((s) => s.nome + " " + fmt(s.fv)).join(", "); return (o.titulo || modo.titulo) + ". " + f.plural(S.length, "linha", "linhas") + ", de " + nomeX(x0) + " a " + nomeX(x0 + n - 1) + ". No fim: " + t + ". Use as setas para ler."; },
      tabela: () => { const xs = Array.from({ length: n }, (_, j) => x0 + j); return { cab: ["Nome", ...xs.map((v) => D.x ? (D.x[v - x0] || {}).curto || D.x[v - x0] || v : v)], linhas: [...S].sort((a, b) => a.r - b.r).map((s) => [s.longo, ...xs.map((v, j) => (ok(s.cru[j]) ? fmtD(s.cru[j]) : null))]), titulo: (o.titulo || modo.titulo) + (D.x ? ", por etapa" : ", por volta") }; },
      montar() { canvas = document.createElement("canvas"); canvas.setAttribute("aria-hidden", "true"); g = canvas.getContext("2d"); botao = document.createElement("button"); botao.type = "button"; botao.className = "gx__volta"; botao.textContent = "Ver tudo"; botao.hidden = true; botao.addEventListener("click", () => zoom(null)); q.cena.append(canvas, botao); vista = null; },
      pinta(w) {
        W = w; peq = W < 620; H = typeof o.altura === "function" ? o.altura(W) : o.altura || modo.altura(W, S.length, peq);
        dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.cssText = `width:${W}px;height:${H}px`; q.cena.style.height = H + "px";
        const mg = o.margem || {}; M = { l: mg.esq != null ? mg.esq : peq ? 34 : 58, r: mg.dir != null ? mg.dir : peq ? modo.posicoes ? 54 : Math.max(74, ...S.filter((x) => x.curto.length > 3).map((x) => 18 + larg(x.curto, 13, 680, "condensed") + larg(fmt(x.fv), 13, 500))) : 146, t: (D.faixas && D.faixas.length || D.fases && D.fases.length || o.rotuloY) ? 30 : 16, b: 32 };
        if (o.rotuloY && ((D.faixas || []).length || (D.fases || []).length)) M.t = peq ? 26 : 44;
        if (!vista) vista = alvo = cheia();
        pede();
      },
      entrar() { p = 0; F1.tween({ ms: 1300, ease: F1.ease.io, on: (t) => { p = t; pede(); } }); },
      morrer() { cancelAnimationFrame(raf); pararZoom && pararZoom(); grupoSai(api); },
    };
    prepara(dados);
    const q = moldura(el, o, cfg);
    q.cena.tabIndex = 0; q.root.classList.add("gx--clica");

    const perto = (x, y) => {
      const l = rot.find((r) => x >= r.x && y >= r.y && y < r.y + r.h); if (l) return [Math.round(vista.b), l.id];
      if (x < M.l - 14 || x > W - M.r + 8 || y < M.t - 20 || y > H) return [null, null];
      const inv = vista.a + (x - M.l) / (W - M.l - M.r) * (vista.b - vista.a), c = lim(Math.round(inv), Math.ceil(vista.a), Math.floor(vista.b));
      let m = 34, id = null;
      for (const s of S) {
        const j = Math.floor(inv - x0), v0 = s.v[lim(j, 0, s.v.length - 1)], v1 = s.v[lim(j + 1, 0, s.v.length - 1)], v = ok(v0) && ok(v1) ? mix(v0, v1, inv - x0 - j) : ok(v0) ? v0 : v1;
        if (!ok(v) || inv > x0 + s.fj + 1.2) continue;
        const yy = Y(v), d = Math.abs(yy - y) + (iso.size && !iso.has(s.id) ? 12 : 0); if (yy < M.t - 9 || yy > H - M.b + 9) continue; if (d < m) { m = d; id = s.id; }
      }
      return [c, id];
    };
    const conteudo = () => {
      const l = S.filter((s) => ok(s.v[cur - x0]) && (!iso.size || iso.has(s.id) || s.id === hot)).sort((a, b) => (o.inverter ? 1 : -1) * (a.v[cur - x0] - b.v[cur - x0]));
      if (!l.length) return null;
      const i = Math.max(0, l.findIndex((s) => s.id === hot)), a = lim(i - 3, 0, Math.max(0, l.length - 7)), pista = (D.faixas || []).filter((x) => cur >= x.de && cur <= x.ate).map((x) => PISTA[x.estado] || x.texto);
      const ev = (D.marcas || []).filter((m) => m.x === cur && m.texto).map((m) => m.texto), sh = S.find((s) => s.id === hot);
      const st = sh && sh.s.stints && sh.s.stints.find((t) => cur >= t.de && cur <= t.ate), pn = st && st.pneu ? sh.nome + ": pneu " + F1.ui.pneuNome(st.pneu).toLowerCase() + ", " + f.plural(cur - st.de + (ok(st.idade) ? st.idade : 0) + 1, "volta", "voltas") : null;
      return dica(nomeX(cur), l.slice(a, a + 7).map((s) => linhaDica(s, fmtD(o.media > 1 && !iso.size ? s.v[cur - x0] : s.cru[cur - x0]), s.id === hot)), [...pista, ...ev, pn].filter(Boolean).join(". ") || null);
    };
    const muda = (c, id) => { if (c === cur && id === hot) return; cur = c; hot = id; pede(); avisa(api, o.grupo, { cur, hot }); };
    const pos = (e) => { const r = q.cena.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const move = (e) => {
      if (!q.vivo) return; const [x, y] = pos(e);
      if (arrasto && o.zoom !== false && e.pointerType === "mouse" && Math.abs(x - arrasto.x0) > 6) { arrasto.x1 = lim(x, M.l, W - M.r); F1.tip.hide(); pede(); return; }
      if (e.target === botao) return;
      const [c, id] = perto(x, y); muda(c, id);
      const t = c == null ? null : conteudo(); t ? F1.tip.show(t, { x: e.clientX, y: e.clientY }) : F1.tip.hide();
    };
    const sai = () => { muda(null, null); F1.tip.hide(); };
    q.cena.addEventListener("pointermove", move);
    q.cena.addEventListener("pointerdown", (e) => { if (e.target === botao || !q.vivo || e.button) return; const [x] = pos(e); arrasto = { x0: lim(x, M.l, W - M.r) }; if (e.pointerType === "mouse") try { q.cena.setPointerCapture(e.pointerId); } catch (x2) { /* synthetic */ } move(e); });
    q.cena.addEventListener("pointerup", (e) => {
      const a = arrasto; arrasto = null; if (!a || !q.vivo) return;
      if (a.x1 != null) { const inv = (x) => vista.a + (x - M.l) / (W - M.l - M.r) * (vista.b - vista.a), z = [inv(a.x0), inv(a.x1)].sort((m, k) => m - k); zoom(z[0], z[1]); return; }
      const [x, y] = pos(e), id = perto(x, y)[1]; isola(id);
    });
    q.cena.addEventListener("pointercancel", () => { arrasto = null; });
    q.cena.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !arrasto) sai(); });
    q.cena.addEventListener("dblclick", (e) => { if (e.target !== botao && q.vivo) zoom(null); });
    q.cena.addEventListener("blur", sai);
    q.cena.addEventListener("keydown", (e) => {
      if (!q.vivo || e.target === botao) return;
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key], sobe = { ArrowUp: -1, ArrowDown: 1 }[e.key]; let c = cur == null ? Math.round(vista.b) + (passo ? -passo : 0) : cur, id = hot;
      if (passo) c += passo * (e.shiftKey ? 5 : 1); else if (e.key === "Home") c = Math.ceil(vista.a); else if (e.key === "End") c = Math.floor(vista.b);
      else if (sobe) { const l = S.filter((s) => ok(s.v[c - x0])).sort((a, b) => (o.inverter ? 1 : -1) * (a.v[c - x0] - b.v[c - x0])), i = l.findIndex((s) => s.id === hot); id = l.length ? l[i < 0 ? 0 : lim(i + sobe, 0, l.length - 1)].id : null; }
      else if (e.key === "Enter" || e.key === " ") isola(hot);
      else if (e.key === "+" || e.key === "=") { const m = (vista.b - vista.a) / 4; zoom(c - m, c + m); } else if (e.key === "-") zoom(vista.a - (vista.b - vista.a) / 2, vista.b + (vista.b - vista.a) / 2);
      else if (e.key === "Escape") { isola(null); zoom(null); sai(); return; } else return;
      e.preventDefault(); c = lim(c, Math.ceil(alvo.a), Math.floor(alvo.b));
      if (id == null) { const l = S.filter((s) => ok(s.v[c - x0]) && (!iso.size || iso.has(s.id))).sort((a, b) => a.r - b.r); id = l.length ? l[0].id : null; }
      muda(c, id); const t = conteudo(); if (!t) return;
      const s = S.find((k) => k.id === hot), r = q.cena.getBoundingClientRect(); F1.tip.show(t, { x: r.left + X(c), y: r.top + (s && ok(s.v[c - x0]) ? lim(Y(s.v[c - x0]), M.t, H - M.b) : M.t) });
      if (s) F1.anunciar(nomeX(c) + ", " + s.nome + ", " + (ok(s.v[c - x0]) ? fmtD(s.v[c - x0]) : "sem dado"));
    });
    Object.assign(api, {
      destacar(id) { dest = id == null ? null : String(id); pede(); },
      isolar(ids) { iso.clear(); for (const i of [].concat(ids || [])) iso.add(String(i)); pede(); },
      intervalo(a, b) { janela = a == null ? null : [a, b]; pede(); },
      zoom: (a, b) => { if (q.vivo) zoom(a, b); },
      atualizar(novo, op) { if (op) Object.assign(o, op); if (novo !== undefined) { prepara(novo); dados = novo; } else prepara(dados); vista = null; if (botao) botao.hidden = true; q.pinta(); },
      marcador(x, texto) { marca = x == null ? null : { x, texto }; pede(); },
      recebe(m) { if (!q.vivo) return; if ("cur" in m) { cur = m.cur; hot = m.hot != null && S.some((s) => s.id === m.hot) ? m.hot : null; } if (m.iso) { iso.clear(); m.iso.forEach((i) => iso.add(i)); } if (m.zoom) zoom(m.zoom[0], m.zoom[1], true); pede(); },
      destroy: q.destroy,
    });
    grupoEntra(api, o.grupo);
    q.comeca();
    return api;
  }

  C.linhas = (el, dados, opcoes) => {
    const o = { ...opcoes }, nx = Math.max(0, ...((dados && dados.series) || []).map((s) => (s.valores || []).length));
    return tracado(el, dados, o, { titulo: "Gráfico de linhas", padrao: { curva: nx <= 30 ? "suave" : "reta", unidadeX: dados && dados.x ? "etapa" : "volta" }, altura: (w, n, peq) => (n > 8 ? (peq ? 420 : lim(w * 0.42, 420, 560)) : peq ? 300 : lim(w * 0.34, 300, 440)) });
  };

  const SAIU = (r) => r && (r.status === "abandonou" || r.status === "nao_largou");
  // SESSAO of the contract -> data for `linhas`. campo: "gap", "tempo" or "pos".
  C.deSessao = (s, campo = "gap") => ({
    faixas: s.pista || [], marcas: (s.momentos || []).filter((m) => ["punicao", "abandono", "lider", "incidente"].includes(m.tipo)).map((m) => ({ x: m.volta, texto: m.texto })),
    series: Object.keys(s.pilotos || {}).map((c) => { const p = s.pilotos[c], r = (s.resultado || []).find((x) => x.cod === c); return { id: c, equipe: p.equipe, valores: p[campo], limpa: campo === "tempo" ? p.limpa : null, stints: p.stints, ordem: r && r.pos, paradas: campo === "tempo" ? null : p.paradas, fim: SAIU(r) ? "abandono" : "saiu" }; }),
  });
  // Takes the SESSAO object as it is.
  C.posicoes = (el, sessao, opcoes) => tracado(el, sessao, { ...opcoes }, {
    posicoes: true, titulo: "Posição volta a volta",
    padrao: { curva: "degrau", inverter: true, min: 0.5, max: null, x0: 0, ajustarY: false, formato: (v) => Math.round(v) + "º" },
    dados(s, o) {
      const cods = Object.keys(s.pilotos || {}), res = Object.fromEntries((s.resultado || []).map((r) => [r.cod, r])); let m = 0;
      const series = cods.map((c) => { const p = s.pilotos[c], r = res[c] || {}, v = [ok(r.grid) && r.grid > 0 ? r.grid : (p.pos || []).find(ok), ...(p.pos || [])]; for (const x of v) if (ok(x)) m = Math.max(m, x); 
        // Lapped cars finish on an earlier lap: their position holds until the flag.
        if (!SAIU(r)) for (let j = v.length - 1, u = v.findLast(ok); j > 0 && !ok(v[j]) && v.length - j < 6; j--) v[j] = u;
        return { id: c, equipe: p.equipe, valores: v, stints: p.stints, ordem: r.pos, paradas: o.paradas === false ? null : p.paradas, fim: SAIU(r) ? "abandono" : "saiu" }; });
      // Pit lane starters come without a grid slot: put them at the back, one per row.
      const usados = new Set(); for (const r of series.filter((x) => (res[x.id] || {}).grid > 0)) usados.add(r.valores[0]);
      for (const r of series) if (!((res[r.id] || {}).grid > 0)) { let g0 = cods.length; while (usados.has(g0) && g0 > 1) g0--; usados.add(g0); r.valores[0] = g0; m = Math.max(m, g0); }
      o.max = m + 0.5; o.rotuloFim ||= (q, v, fim) => { const r = res[q.id]; return Math.round(v) + "º" + (fim && r && ok(r.pos) && r.classificado && r.pos !== Math.round(v) ? " → " + r.pos + "º" : ""); };
      return { series, faixas: s.pista || [], x0: 0 };
    },
    altura: (w, n, peq) => 62 + Math.max(8, n) * (peq ? 19 : 23),
  });

  /* ==================== 3: strategy ==================== */
  C.estrategia = (el, sessao, opcoes) => {
    const o = { ...opcoes }, id = "gxe" + ++uid; let geo = {};
    const linhasDe = (s) => (s.resultado && s.resultado.length ? s.resultado : Object.keys(s.pilotos || {}).map((cod) => ({ cod }))).filter((r) => s.pilotos[r.cod] && (s.pilotos[r.cod].stints || []).length);
    const nv = (s) => s.voltas || Math.max(1, ...Object.values(s.pilotos).flatMap((p) => (p.stints || []).map((t) => t.ate || 0)));
    return quadro(el, sessao, o, {
      apaga: true, ajuda: "A barra apaga conforme o pneu envelhece. O número conta as voltas do trecho e o arco liga quem parou antes a quem foi passado.",
      tem: (s) => s && s.pilotos && linhasDe(s).length > 0,
      alt: (s) => `Estratégia de pneus de ${linhasDe(s).length} pilotos em ${nv(s)} voltas. ` + linhasDe(s).slice(0, 3).map((r) => F1.driver(r.cod).sobrenome + ": " + s.pilotos[r.cod].stints.map((t) => F1.ui.pneuNome(t.pneu).toLowerCase()).join(", ")).join(". ") + ".",
      tabela: (s) => ({ cab: ["Piloto", "Paradas", "Trechos"], linhas: linhasDe(s).map((r) => { const p = s.pilotos[r.cod]; return [F1.driver(r.cod).completo, (p.paradas || []).filter((x) => !x.ignorada).length, p.stints.map((t) => `${F1.ui.pneuNome(t.pneu)} (${t.de} a ${t.ate}${t.idade ? ", com " + t.idade + " de uso" : ""})`).join(" · ")]; }) }),
      cursor: (x) => { const v = Math.round((x - geo.L) / geo.pv + 0.5); return v < 1 || v > geo.N ? null : v; }, xDe: (v) => geo.L + (v - 0.5) * geo.pv,
      des(w, s, oo, marca) {
        const peq = w < 620, L = peq ? 58 : 58, R = peq ? 12 : 146, N = nv(s), pv = (w - L - R) / N, T = 30, rh = peq ? 21 : 24, ls = linhasDe(s), B = T + ls.length * rh + 4, X = (v) => L + (v - 0.5) * pv, itens = [], yDe = {};
        geo = { L, pv, N };
        const corpo = ls.map((r, i) => {
          const p = s.pilotos[r.cod], q = quem({ id: r.cod, equipe: p.equipe }), y = T + i * rh + rh / 2; yDe[r.cod] = y;
          const barras = p.stints.map((t) => {
            const x = L + (t.de - 1) * pv, lw = Math.max(1, (t.ate - t.de + 1) * pv - 2), k = PNEU[t.pneu], ida = ok(t.idade) ? t.idade : 0, a0 = lim(0.95 - ida / 40, 0.4, 1), a1 = lim(0.95 - (ida + t.ate - t.de) / 34, 0.1, 1), gid = id + "-" + itens.length, nn = t.ate - t.de + 1, i2 = itens.length;
            const para = (p.paradas || []).find((x2) => Math.abs(x2.volta - t.ate) <= 1 && !x2.ignorada);
            itens.push({ id: r.cod, href: null, dica: dica(q.longo, null, `Pneu ${F1.ui.pneuNome(t.pneu).toLowerCase()}, ${t.novo === false || ida > 0 ? "com " + f.plural(ida, "volta", "voltas") + " de uso" : "novo"}. Voltas ${t.de} a ${t.ate}.${para && ok(para.segundos) ? " Parada na volta " + para.volta + ": " + f.num(para.segundos, 1) + " s no boxe." : ""}`) });
            const txt = String(nn), cabe = lw > larg(txt, 12, 700) + 10;
            return h`<g data-i="${i2}"><rect x="${n1(x)}" y="${y - rh / 2}" width="${n1(lw)}" height="${rh}" fill="transparent"/><linearGradient id="${gid}"><stop offset="0" stop-color="${k || INK.t3}" stop-opacity="${a0}"/><stop offset="1" stop-color="${k || INK.t3}" stop-opacity="${a1}"/></linearGradient><rect x="${n1(x)}" y="${y - 1.5}" width="${n1(lw)}" height="11" fill="url(#${gid})" opacity=".16"/><rect x="${n1(x)}" y="${y - 6}" width="${n1(lw)}" height="12" rx="1.5" fill="url(#${gid})"/><rect x="${n1(x)}" y="${y - 6}" width="2.5" height="12" fill="${claro(k || INK.t3, 0.6)}"/>${cabe && tx(x + 7, y + 0.5, txt, { s: 12, w: 750, c: "#0b0a09" })}</g>`;
          });
          const fora = SAIU(r), fim = p.stints[p.stints.length - 1].ate;
          return h`<g data-id="${r.cod}">${tx(18, y, r.classificado === false ? "–" : r.pos || i + 1, { a: "end", s: 12.5, c: INK.t3 })}<path d="M23 ${y}h7" stroke="${q.cor}" stroke-width="3"${q.traco ? F1.raw(' stroke-dasharray="3 1.5"') : ""}/>${tx(33, y, q.curto, { s: 13, w: 650, c: INK.t1 })}${barras}${fora && h`<path d="M${n1(L + fim * pv + 5)} ${y - 4}l8 8m0 -8l-8 8" stroke="${INK.perigo}" stroke-width="1.8"/>`}${!peq && r.tempo == null && null}</g>`;
        });
        const under = o.undercuts === false ? [] : (s.undercuts || []).filter((u) => yDe[u.cod] && yDe[u.rival] && (u.ganhou !== false || o.undercuts === "todos"));
        const setas = under.map((u) => {
          const x = X(u.volta) + pv / 2, a = yDe[u.cod], b = yDe[u.rival], q = quem({ id: u.cod }), i2 = itens.length, dx = Math.min(16, 7 + Math.abs(b - a) / 14);
          const nome = u.tipo === "overcut" ? "Overcut" : "Undercut";
          itens.push({ id: u.cod, dica: dica(nome + (u.ganhou === false ? " que não funcionou" : ""), null, `${q.nome} parou na volta ${u.volta} ${u.ganhou === false ? "e não passou" : "e ficou à frente de"} ${quem({ id: u.rival }).nome}.`) });
          return h`<g data-i="${i2}"><path d="M${n1(x)} ${a}C${n1(x - dx)} ${a} ${n1(x - dx)} ${b} ${n1(x)} ${b}" fill="none" stroke="transparent" stroke-width="12"/><path d="M${n1(x)} ${a}C${n1(x - dx)} ${a} ${n1(x - dx)} ${b} ${n1(x)} ${b}" fill="none" stroke="${INK.chao}" stroke-width="4"/><path d="M${n1(x)} ${a}C${n1(x - dx)} ${a} ${n1(x - dx)} ${b} ${n1(x)} ${b}" fill="none" stroke="${INK.t1}" stroke-width="1.5"${u.ganhou === false ? F1.raw(' stroke-dasharray="2 3"') : ""}/><circle cx="${n1(x)}" cy="${a}" r="3.5" fill="${INK.t1}" stroke="${INK.chao}" stroke-width="1.5"/></g>`;
        });
        const ts = passos(1, N, (w - L - R) / 90).filter((v) => v >= 1); if (ts[0] > 1 && X(ts[0]) - X(1) > 40) ts.unshift(1);
        return { h: B + 26, itens, svg: h`${svgFaixas(s.pista, X, T, B, id + "h")}${ts.map((v, i) => tx(X(v), B + 14, (i ? "" : "Volta ") + v, { a: "middle", s: 12.5, c: INK.t3 }))}${corpo}${setas}
          ${marca && h`<path d="M${n1(X(marca.x))} ${T}V${B}" stroke="${INK.t1}"/>${marca.texto && tx(X(marca.x), 6, marca.texto, { a: "middle", w: 650, c: INK.t1, halo: true })}`}<g class="gx-cursor" opacity="0" pointer-events="none"><path d="M0 ${T}V${B + 4}" stroke="${INK.t1}" stroke-opacity=".6"/></g>` };
      },
    });
  };

  /* ==================== 4: start and finish ==================== */
  // [{id|rotulo, curto, de, ate, fim: "abandonou", dica, href, equipe}]; orientacao "colunas" (rounds) or "linhas" (drivers)
  C.halteres = (el, dados, opcoes) => {
    const o = { max: 22, orientacao: "colunas", rotulos: ["Largada", "Chegada"], ...opcoes }, gid = "gxh" + ++uid;
    const cor = (i) => (o.id ? quem({ id: o.id }).cor : quem(i).cor), txt = (i) => i.dica || dica(quem(i).nome, null, [ok(i.de) ? o.rotulos[0] + ": " + i.de + "º" : "Largou do boxe ou sem posição", i.fim ? "abandonou" : ok(i.ate) ? o.rotulos[1].toLowerCase() + ": " + i.ate + "º" : "não correu", ok(i.de) && ok(i.ate) && !i.fim ? (i.de > i.ate ? "ganhou " + (i.de - i.ate) : i.de < i.ate ? "perdeu " + (i.ate - i.de) : "manteve a posição") : null].filter(Boolean).join(", "));
    return quadro(el, dados, o, {
      tem: (d) => Array.isArray(d) && d.some((i) => ok(i.de) || ok(i.ate)), apaga: o.orientacao === "linhas",
      alt: (d) => { const g = d.filter((i) => ok(i.de) && ok(i.ate) && !i.fim); return `${o.rotulos[0]} e ${o.rotulos[1].toLowerCase()}: ganhou posições em ${g.filter((i) => i.ate < i.de).length} de ${g.length}, perdeu em ${g.filter((i) => i.ate > i.de).length}.`; },
      tabela: (d) => ({ cab: ["", ...o.rotulos, "Saldo"], linhas: d.map((i) => [quem(i).nome, i.de, i.fim ? "abandonou" : i.ate, ok(i.de) && ok(i.ate) && !i.fim ? f.dif(i.de - i.ate, 0) : null]) }),
      des(w, d, oo) {
        const peq = w < 620, col = o.orientacao === "colunas", itens = d.map((i) => ({ id: quem(i).id, dica: txt(i), href: i.href !== undefined ? i.href : col ? null : quem(i).href }));
        const m = o.max, L = col ? 34 : peq ? 46 : 120, R = col ? 4 : peq ? 34 : 52, rh = peq ? 25 : 27, h1 = col ? o.altura || (peq ? 300 : 360) : 30 + d.length * rh, T = col ? 12 : 26, B = col ? h1 - 30 : h1 - 4;
        const P = (v) => (col ? T + (v - 1) / (m - 1) * (B - T) : w - R - (v - 1) / (m - 1) * (w - L - R)), pas = (w - L - R) / d.length;
        const grade = [1, 3, 10, ...(m > 16 ? [m] : [])].map((v) => col ? h`<path d="M${L} ${n1(P(v)) + 0.5}H${w - R}" stroke="${v === 10 || v === 3 ? "rgba(255,255,255,.14)" : INK.grade}"/>${tx(L - 8, P(v), v + "º", { a: "end", c: INK.t3, s: 12.5 })}` : h`<path d="M${n1(P(v))} ${T}V${B}" stroke="${INK.grade}"/>${tx(P(v), 9, v + "º", { a: "middle", c: INK.t3, s: 12.5 })}`);
        const marcas = d.map((i, j) => {
          const c = col ? L + pas * (j + 0.5) : T + rh * (j + 0.5), q = quem(i), k = cor(i), a = ok(i.de) ? P(i.de) : null, b = ok(i.ate) ? P(i.ate) : null, ganhou = a != null && b != null && i.ate < i.de && !i.fim, perdeu = a != null && b != null && i.ate > i.de || i.fim, tinta = perdeu ? INK.t3 : k, g = gid + j;
          const pt = (v) => (col ? [c, v] : [v, c]), [x1, y1] = a == null ? [0, 0] : pt(a), [x2, y2] = b == null ? [0, 0] : pt(b);
          const lab = col ? (pas > 24 || j % Math.ceil(24 / pas) === 0) && tx(c, B + 18, i.curto || q.curto, { a: "middle", s: 12, c: i.molhada ? "#a9c6ff" : INK.t3 }) : h`${tx(peq ? L - 10 : L - 14, c, peq ? q.curto : q.nome, { a: "end", s: 13.5, w: 600, c: INK.t1 })}${a != null && b != null && tx(w, c, i.fim ? "×" : i.de === i.ate ? "0" : f.dif(i.de - i.ate, 0), { a: "end", s: 13.5, w: 650, c: i.fim ? INK.perigo : ganhou ? INK.t1 : INK.t3 })}`;
          const reta = a != null && b != null && a !== b;
          return h`<g data-i="${j}" data-id="${q.id}"><rect class="liga" x="${n1(col ? c - pas / 2 : 0)}" y="${n1(col ? T - 10 : c - rh / 2)}" width="${n1(col ? pas : w)}" height="${n1(col ? B - T + 40 : rh)}" fill="#fff" fill-opacity=".06"/><rect x="${n1(col ? c - pas / 2 : 0)}" y="${n1(col ? T - 10 : c - rh / 2)}" width="${n1(col ? pas : w)}" height="${n1(col ? B - T + 40 : rh)}" fill="transparent"/>${lab}
            ${reta && h`<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}"><stop offset="0" stop-color="${tinta}" stop-opacity=".1"/><stop offset="1" stop-color="${tinta}"/></linearGradient>${ganhou && h`<path d="M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}" stroke="url(#${g})" stroke-width="10" stroke-opacity=".22" stroke-linecap="round"/>`}<path d="M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}" stroke="url(#${g})" stroke-width="${ganhou ? 3 : 2}"/>`}
            ${a != null && h`<circle cx="${n1(x1)}" cy="${n1(y1)}" r="3.2" fill="${INK.chao}" stroke="${perdeu ? INK.t3 : claro(k, 0.35)}" stroke-width="1.5"/>`}
            ${b != null && (i.fim ? h`<path d="M${n1(x2 - 4)} ${n1(y2 - 4)}l8 8m0 -8l-8 8" stroke="${INK.perigo}" stroke-width="2"/>` : h`<circle cx="${n1(x2)}" cy="${n1(y2)}" r="${ganhou ? 5 : 4.5}" fill="${perdeu ? INK.t2 : k}" stroke="${INK.chao}" stroke-width="1.5"/>${ganhou && h`<circle cx="${n1(x2)}" cy="${n1(y2)}" r="2" fill="#fff"/>`}`)}</g>`;
        });
        return { h: h1, itens, svg: h`${grade}${marcas}` };
      }, ajuda: "Anel: " + o.rotulos[0].toLowerCase() + ". Ponto cheio: " + o.rotulos[1].toLowerCase() + ". Rastro colorido ganhou posições, cinza perdeu.",
    });
  };

  /* ==================== html charts ==================== */
  // k: {tem, html(w), alt, tabela, depois(cena)}
  function folha(el, dados, o, k) {
    let d = dados, fixo = null;
    const q = moldura(el, o, {
      vazio: () => !k.tem(d), alt: () => k.alt(d), tabela: k.tabela && (() => k.tabela(d)), ajuda: k.ajuda,
      pinta(w) { k.pinta(q.cena, w, d); acende(); }, entrar: k.entrar && (() => k.entrar(q.cena, d)),
    });
    const acende = () => { const c = q.cena; let algum = false; for (const g of c.querySelectorAll("[data-id]")) { const on = fixo != null && g.dataset.id === fixo; g.classList.toggle("is-on", on); algum ||= on; } c.parentNode.classList.toggle("gx--foco", algum && k.apaga !== false); };
    q.comeca();
    return { destacar(id) { fixo = id == null ? null : String(id); acende(); }, atualizar(novo, op) { if (op) Object.assign(o, op); if (novo !== undefined) d = novo; q.pinta(); }, marcador(x) { this.destacar(x); }, destroy: q.destroy, cena: q.cena };
  }

  // {a:{id}, b:{id}, itens:[{rotulo, a, b, formato, menor}]}
  C.duelo = (el, dados, opcoes) => {
    const o = { ...opcoes }, fm = (i, v) => (i.formato ? i.formato(v) : f.pontos(v));
    return folha(el, dados, o, {
      tem: (d) => d && d.a && d.b && (d.itens || []).some((i) => ok(i.a) && ok(i.b)), apaga: false,
      alt: (d) => quem(d.a).nome + " contra " + quem(d.b).nome + ": " + d.itens.map((i) => i.rotulo + " " + fm(i, i.a) + " a " + fm(i, i.b)).join(", ") + ".",
      tabela: (d) => ({ cab: ["", quem(d.a).nome, quem(d.b).nome], linhas: d.itens.map((i) => [i.rotulo, fm(i, i.a), fm(i, i.b)]) }),
      pinta(c, w, d) {
        const a = quem(d.a), b = { ...quem(d.b) }; if (a.traco === b.traco) b.traco = !a.traco;
        F1.render(c, h`<div class="gx-du__nomes"><span><i class="${a.traco ? "tr" : ""}" style="--k:${a.cor}"></i>${a.nome}</span><span>${b.nome}<i class="${b.traco ? "tr" : ""}" style="--k:${b.cor}"></i></span></div><ul class="gx-du">${d.itens.map((i) => {
          const va = ok(i.a) ? Math.abs(+i.a) : 0, vb = ok(i.b) ? Math.abs(+i.b) : 0, s = va + vb || 1, ga = i.menor ? va < vb : va > vb, gb = i.menor ? vb < va : vb > va, pa = i.menor ? vb / s : va / s;
          return h`<li><div class="r"><b class="${ga ? "g" : ""}">${fm(i, i.a)}</b><span>${i.rotulo}</span><b class="${gb ? "g" : ""}">${fm(i, i.b)}</b></div><div class="d"><i class="${ga ? "g" : ""} ${a.traco ? "tr" : ""}" style="--k:${a.cor};--v:${pa}"></i><i class="${gb ? "g" : ""} ${b.traco ? "tr" : ""}" style="--k:${b.cor};--v:${1 - pa}"></i></div></li>`;
        })}</ul>`);
      },
    });
  };

  // [{id, valor 0..1, antes, dica, nota}]
  C.chances = (el, dados, opcoes) => {
    const o = { formato: (v) => f.pct(v), ordenar: true, ...opcoes };
    const prep = (d) => { let l = arr(d).filter((i) => ok(i.valor)); if (o.ordenar) l = [...l].sort((a, b) => b.valor - a.valor); return o.limite ? l.slice(0, o.limite) : l; };
    let zero = false;
    const r = folha(el, dados, o, {
      tem: (d) => prep(d).length > 0, alt: (d) => (o.titulo || "Chances") + ": " + prep(d).slice(0, 5).map((i) => quem(i).nome + " " + o.formato(i.valor)).join(", ") + ".",
      tabela: (d) => ({ cab: ["Nome", "Chance"], linhas: prep(d).map((i) => [quem(i).longo, o.formato(i.valor)]) }),
      pinta(c, w, d) {
        const l = prep(d), rh = o.linha || 38, topo = o.max || Math.max(0.01, ...l.map((i) => i.valor), ...l.map((i) => i.antes || 0)); let ol = c.querySelector(".gx-ch");
        if (!ol) { ol = document.createElement("ol"); ol.className = "gx-ch"; c.append(ol); }
        ol.style.height = c.style.height = l.length * rh + "px"; ol.style.setProperty("--rot", w < 480 ? "5.6rem" : "8.5rem");
        const vivos = new Set();
        l.forEach((i, j) => {
          const q = quem(i); vivos.add(q.id); let li = [...ol.children].find((x) => x.dataset.id === q.id);
          if (!li) {
            li = document.createElement("li"); li.dataset.id = q.id; li.style.height = rh + "px"; const href = i.href === null ? null : q.href;
            F1.render(li, h`${F1.raw(href ? `<a href="${F1.esc(href)}">` : '<div class="l">')}<span class="n">${q.nome}</span><span class="t"><i class="gx-luz ${q.traco ? "tr" : ""}" style="--k:${q.cor};--v:${ok(li._v) ? li._v : zero ? 0 : i.valor / topo}"></i><i class="ant" hidden></i></span><span class="v"></span>${F1.raw(href ? "</a>" : "</div>")}`); ol.append(li); li._v = zero ? 0 : i.valor;
          }
          li.style.transform = `translateY(${j * rh}px)`; li.style.opacity = ""; const luz = li.querySelector(".gx-luz"), v = li.querySelector(".v"), ant = li.querySelector(".ant"), de = li._v;
          luz.getBoundingClientRect(); luz.style.setProperty("--v", i.valor / topo); ant.hidden = !ok(i.antes); if (ok(i.antes)) ant.style.setProperty("--a", i.antes / topo);
          li._v = i.valor; li._t && li._t(); if (de === i.valor) v.textContent = o.formato(i.valor); else li._t = F1.tween({ from: de, to: i.valor, ms: 800, on: (x) => { v.textContent = o.formato(x); } });
          if (i.dica || ok(i.antes)) li.dataset.dica = i.dica || q.nome + ": " + o.formato(i.valor) + ", antes " + o.formato(i.antes); else delete li.dataset.dica;
        });
        for (const li of [...ol.children]) if (!vivos.has(li.dataset.id)) li.remove();
        // Reading order follows the ranking without restarting the transitions of the rows.
        l.forEach((i, j) => { [...ol.children].find((x) => x.dataset.id === quem(i).id).setAttribute("aria-posinset", j + 1); });
      },
      entrar(c, d) { zero = true; c.textContent = ""; r && r.atualizar(); zero = false; },
    });
    return r;
  };

  // 23 items in calendar order: {gp, pos | marca+forca, id|equipe, fraco, ruim, molhada, dica, href}
  C.faixa23 = (el, dados, opcoes) => {
    const o = { tabela: false, n: 22, ...opcoes };
    const itens = (d) => arr(d).map((i, j) => {
      const g = F1.gp(i.gp) || {}, ab = i.fim || i.status === "abandonou", c = { gp: i.gp, nome: g.nome || i.nome || i.gp, marca: i.marca != null ? i.marca : ab ? "×" : ok(i.pos) ? i.pos : "–", forca: ok(i.forca) ? lim(i.forca, 0, 1) : ab ? 0.04 : ok(i.pos) ? lim(1 - (i.pos - 1) / o.n, 0.1, 1) ** 1.7 : 0, molhada: i.molhada != null ? i.molhada : g.molhada };
      const k = i.id || i.equipe || o.id ? quem(i.id || i.equipe ? i : { id: o.id }).cor : "var(--team)";
      return { ...c, k, ruim: !!ab, fraco: i.fraco != null ? i.fraco : i.marca == null && !ab && !(i.pos <= 10), href: i.href === undefined ? "#corrida-" + i.gp : i.href, dica: i.dica || "GP " + c.nome + ": " + (ab ? "abandonou" : ok(i.pos) ? i.pos + "º lugar" : i.marca || "não correu"), j };
    });
    return folha(el, dados, o, {
      tem: (d) => Array.isArray(d) && d.length > 0, apaga: false, alt: (d) => (o.titulo || "As etapas do ano") + ": " + itens(d).map((i) => i.nome + " " + (i.ruim ? "abandono" : i.marca)).join(", ") + ".",
      tabela: (d) => ({ cab: ["Etapa", "Resultado"], linhas: itens(d).map((i) => [i.nome, i.ruim ? "abandonou" : i.marca]) }),
      pinta(c, w, d) {
        const l = itens(d), col = w / l.length >= 25 ? l.length : Math.ceil(l.length / 2);
        F1.render(c, h`<ol class="gx-f23" style="--col:${col};--alto:${o.alto || (col === l.length ? "4.5rem" : "3rem")}">${l.map((i) => { const cl = (i.href ? "" : "c ") + (i.fraco ? "fraco " : "") + (i.ruim ? "ruim " : "") + (i.molhada ? "molhada" : ""), dentro = h`<span class="m" aria-hidden="true">${i.marca}</span><span class="b"><i style="--v:${i.forca}"></i></span><span class="s" aria-hidden="true">${C.siglaGP(i.gp)}</span>`;
          return h`<li data-id="${i.gp}" style="--k:${i.k}">${i.href ? h`<a class="${cl}" href="${i.href}" aria-label="${i.dica}" data-dica="${i.dica}"${o.atual === i.gp ? F1.raw(' aria-current="page"') : ""}>${dentro}</a>` : h`<span class="${cl}" data-dica="${i.dica}">${dentro}</span>`}</li>`; })}</ol>`);
      },
      entrar(c) { const b = [...c.querySelectorAll(".b i")], v = b.map((x) => x.style.getPropertyValue("--v")); b.forEach((x) => x.style.setProperty("--v", 0)); c.getBoundingClientRect(); b.forEach((x, i) => { x.style.transitionDelay = i * 18 + "ms"; x.style.setProperty("--v", v[i]); }); setTimeout(() => b.forEach((x) => { x.style.transitionDelay = ""; }), 1300); },
    });
  };

  // [{rotulo, valor 0..1, bruto, outro 0..1, dica}]
  C.perfil = (el, dados, opcoes) => {
    const o = { pontas: ["mais fraco do grid", "mais forte do grid"], ...opcoes }, q = () => (o.id ? quem({ id: o.id }) : { nome: "", cor: "var(--team)" });
    const t = (i) => i.dica || `${i.rotulo}: ${i.bruto != null ? i.bruto + ", " : ""}à frente de ${f.pct(i.valor)} dos pilotos`;
    return folha(el, dados, o, {
      tem: (d) => Array.isArray(d) && d.some((i) => ok(i.valor)), apaga: false, alt: (d) => "Perfil" + (q().nome ? " de " + q().nome : "") + ": " + d.filter((i) => ok(i.valor)).map(t).join("; ") + ".",
      tabela: (d) => ({ cab: ["Métrica", "Valor", "À frente de"], linhas: d.map((i) => [i.rotulo, i.bruto, ok(i.valor) ? f.pct(i.valor) : null]) }),
      pinta(c, w, d) {
        const k = q(), out = o.compara && quem({ id: o.compara });
        F1.render(c, h`${out && h`<div class="gx-chaves"><span><i style="--k:${k.cor}"></i>${k.nome}</span><span><i style="width:.7em;height:.7em;border:2px solid var(--t2);border-radius:50%;background:none"></i>${out.nome}</span></div>`}<ul class="gx-pf">${d.map((i) => h`<li data-id="${i.id || i.rotulo}" data-dica="${ok(i.valor) ? t(i) : i.rotulo + ": sem dados suficientes"}"><span class="n">${i.rotulo}</span><span class="t">${ok(i.valor) && h`<i class="gx-luz" style="--k:${k.cor};--v:${lim(i.valor, 0, 1)}"></i>`}${ok(i.outro) && h`<i class="o" style="--o:${lim(i.outro, 0, 1)}"></i>`}</span><span class="v">${i.bruto == null ? (ok(i.valor) ? f.pct(i.valor) : "–") : i.bruto}</span></li>`)}</ul>
          <div class="gx-pf__eixo"><span>← ${o.pontas[0]}</span><span>${o.pontas[1]} →</span></div>`);
      },
      entrar(c) { const b = [...c.querySelectorAll(".gx-luz")], v = b.map((x) => x.style.getPropertyValue("--v")); b.forEach((x) => x.style.setProperty("--v", 0)); c.getBoundingClientRect(); b.forEach((x, i) => x.style.setProperty("--v", v[i])); },
    });
  };

  // Tiny inline chart, no axes. Keep the number beside it in text.
  C.mini = (el, valores, opcoes) => {
    const o = { largura: 110, altura: 28, ...opcoes }; let v = valores, morto = false;
    const pinta = () => {
      if (morto) return; const l = arr(v).map((x) => (ok(x) ? +x : null)), bons = l.filter((x) => x != null), k = o.cor || (o.id ? quem({ id: o.id }).cor : "var(--team)"), W = o.largura, A = o.altura;
      if (!bons.length) { F1.render(el, h`<span class="fraco">–</span>`); return; }
      const a = ok(o.min) ? o.min : Math.min(...bons, o.tipo === "barras" ? 0 : Infinity), b = ok(o.max) ? o.max : Math.max(...bons), y = (x) => { const t = (x - a) / (b - a || 1); return 4 + (o.inverter ? t : 1 - t) * (A - 8); }, x = (i) => 3 + i / Math.max(1, l.length - 1) * (W - 8);
      let d = "", pulou = true, ult; l.forEach((q, i) => { if (q == null) { pulou = true; return; } d += (pulou ? "M" : "L") + n1(x(i)) + " " + n1(y(q)); pulou = false; ult = i; });
      const corpo = o.tipo === "barras" ? l.map((q, i) => q != null && h`<rect x="${n1(i * W / l.length)}" y="${n1(Math.min(y(q), A - 1.5))}" width="${n1(Math.max(1.5, W / l.length - 2))}" height="${n1(Math.max(1.5, A - y(q)))}" fill="${k}" fill-opacity="${q > a ? 0.9 : 0.35}"/>`) : h`<path d="${d}" fill="none" stroke="${k}" stroke-opacity=".2" stroke-width="6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${k}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${n1(x(ult))}" cy="${n1(y(l[ult]))}" r="2.6" fill="#fff"/>`;
      F1.render(el, h`<svg width="${W}" height="${A}" viewBox="0 0 ${W} ${A}" role="img" aria-label="${o.alt || "De " + f.pontos(bons[0]) + " a " + f.pontos(bons[bons.length - 1])}" style="overflow:visible;display:inline-block;vertical-align:middle">${corpo}</svg>`);
    };
    pinta();
    return { destacar() {}, marcador() {}, atualizar(n, op) { if (op) Object.assign(o, op); if (n !== undefined) v = n; pinta(); }, destroy() { morto = true; el.textContent = ""; } };
  };

  /* ==================== 6: bars ==================== */
  // [{id|rotulo, valor | partes:[n], perdidos, dica, href}]. partes names in options.partes.
  C.barras = (el, dados, opcoes) => {
    const o = { orientacao: "linhas", formato: (v) => f.pontos(v), perdidosNome: "Perdidos", ...opcoes }, gid = "gxb" + ++uid;
    const partes = (i) => (i.partes || [i.valor]).map((v) => (ok(v) ? Math.max(0, +v) : 0)), soma = (i) => partes(i).reduce((a, b) => a + b, 0), nomes = o.partes || [];
    // One entity, ordered parts: same hue from dim to bright. Named by driver: solid and hatched.
    const op = (j, n) => (n < 2 || o.modo === "pilotos" ? 1 : mix(0.32, 1, j / (n - 1)));
    const txt = (i, q) => i.dica || dica(q.longo, partes(i).length > 1 ? partes(i).map((v, j) => h`<i style="--k:${q.cor};opacity:${op(j, partes(i).length)}" class="${o.modo === "pilotos" && j ? "tr" : ""}"></i><span class="o">${(i.nomes || nomes)[j] || ""}</span><span class="v">${o.formato(v)}</span>`) : null, o.formato(soma(i)) + (o.unidade ? " " + o.unidade : "") + (i.perdidos ? ", mais " + o.formato(i.perdidos) + " " + o.perdidosNome.toLowerCase() : ""));
    return quadro(el, dados, o, {
      tem: (d) => Array.isArray(d) && d.some((i) => ok(i.valor) || i.partes || i.perdidos), mistura: lerpItens(["valor", "partes", "perdidos"]), apaga: o.orientacao !== "colunas",
      alt: (d) => (o.titulo || "Barras") + ": " + [...d].sort((a, b) => soma(b) - soma(a)).slice(0, 5).map((i) => quem(i).nome + " " + o.formato(soma(i))).join(", ") + ".",
      tabela: (d) => ({ cab: ["Nome", ...(nomes.length ? nomes : []), "Total", ...(d.some((i) => i.perdidos) ? [o.perdidosNome] : [])], linhas: d.map((i) => [quem(i).longo, ...(nomes.length ? partes(i).map((v) => o.formato(v)) : []), o.formato(soma(i)), ...(d.some((x) => x.perdidos) ? [i.perdidos ? o.formato(i.perdidos) : null] : [])]) }),
      des(w, d) {
        const peq = w < 620, col = o.orientacao === "colunas", topo = o.max || Math.max(1e-9, ...d.map((i) => soma(i) + (+i.perdidos || 0))), itens = d.map((i) => ({ id: quem(i).id, dica: txt(i, quem(i)), href: i.href !== undefined ? i.href : quem(i).href }));
        const temLeg = nomes.length > 1 && o.legenda !== false, faint = `<pattern id="${gid}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="7" fill="${INK.chao}"/></pattern>`;
        let lx = 0, ly = 0; const kc = o.cor || (new Set(d.map((i) => quem(i).cor)).size === 1 ? quem(d[0]).cor : INK.t2);
        const leg = temLeg ? [...nomes.map((nm, j) => [nm, j]), ...(d.some((i) => i.perdidos) ? [[o.perdidosNome, -1]] : [])].map(([nm, j]) => { const lw = larg(nm, 13.5, 500, "semi-condensed") + 40; if (lx && lx + lw - 16 > w) { lx = 0; ly += 21; } const x = lx; lx += lw; return h`<g transform="translate(0 ${ly})">${j < 0 ? h`<rect x="${n1(x) + 0.5}" y="3.5" width="16" height="9" rx="1" fill="none" stroke="${INK.t2}" stroke-dasharray="3 2"/>` : h`<rect x="${n1(x)}" y="3" width="17" height="10" rx="1" fill="${kc}" fill-opacity="${op(j, nomes.length)}"/>${o.modo === "pilotos" && j ? h`<rect x="${n1(x)}" y="3" width="17" height="10" fill="url(#${gid}h)"/>` : null}`}${tx(x + 23, 8.5, nm, { s: 13.5, st: "semi-condensed" })}</g>`; }) : null, ch = temLeg ? 30 + ly : 0;
        if (!col) {
          const wn = Math.max(...d.map((i) => larg(peq ? quem(i).curto : quem(i).nome, 14.5, 600, "semi-condensed"))), L = Math.min(wn + 14, w * 0.42), wv = Math.max(...d.map((i) => larg(o.formato(soma(i)), 15, 650))) + 12, rh = o.linha || (peq ? 28 : 31), R = wv + (d.some((i) => i.perdidos) ? 34 : 0), E = (w - L - R) / topo, bh = o.espessura || 10;
          return { h: ch + d.length * rh + 4, itens, svg: h`<defs>${F1.raw(faint)}</defs>${leg}${d.map((i, j) => {
            const q = quem(i), y = ch + j * rh + rh / 2, ps = partes(i); let x = L;
            const tr = q.traco && ps.length < 2 && o.traco !== false;
            const bs = ps.map((v, m) => { const lw = v * E, a = x; x += lw; const u = m < ps.length - 1 && lw > 3 ? lw - 2 : lw; return u > 0.3 && h`<rect x="${n1(a)}" y="${y - bh / 2}" width="${n1(u)}" height="${bh}" rx="1.5" fill="${q.cor}" fill-opacity="${op(m, ps.length)}"/>${(o.modo === "pilotos" && m || tr) && h`<rect x="${n1(a)}" y="${y - bh / 2}" width="${n1(u)}" height="${bh}" fill="url(#${gid}h)"/>`}`; });
            const pw = (+i.perdidos || 0) * E;
            return h`<g data-i="${j}" data-id="${q.id}"><rect y="${y - rh / 2}" width="${w}" height="${rh}" fill="transparent"/>${tx(0, y, peq ? q.curto : q.nome, { s: 14.5, w: 600, c: INK.t1, st: "semi-condensed" })}<rect x="${L}" y="${y - bh / 2 - 5}" width="${n1(x - L)}" height="${bh + 10}" rx="6" fill="${q.cor}" fill-opacity=".09"/>${bs}${x - L > 2 && h`<rect x="${n1(x - 2.5)}" y="${y - bh / 2}" width="2.5" height="${bh}" rx="1" fill="${claro(q.cor, 0.8)}"/>`}${pw > 0.5 && h`<rect x="${n1(x + 2.5)}" y="${y - bh / 2 + 0.5}" width="${n1(Math.max(2, pw - 2.5))}" height="${bh - 1}" rx="1.5" fill="none" stroke="${INK.t2}" stroke-dasharray="3 2.5"/>`}${tx(x + pw + 9, y, o.formato(soma(i)), { s: 15, w: 650, c: INK.t1 })}${pw > 0.5 && tx(x + pw + 17 + larg(o.formato(soma(i)), 15, 650), y, "+" + o.formato(i.perdidos), { s: 13, c: INK.t3 })}</g>`;
          })}` };
        }
        const L = 34, R = 2, T = ch + 18, H = o.altura || (peq ? 240 : 300), B = H - 26, pas = (w - L - R) / d.length, bw = Math.min(16, pas - 3), E = (B - T) / topo;
        return { h: H, itens, svg: h`<defs>${F1.raw(faint)}</defs>${leg}${passos(0, topo, peq ? 3 : 4).map((v) => h`<path d="M${L} ${Math.round(B - v * E) + 0.5}H${w}" stroke="${v ? INK.grade : INK.eixo}"/>${tx(L - 8, B - v * E, o.formato(v), { a: "end", s: 12.5, c: INK.t3 })}`)}${d.map((i, j) => {
          const q = quem(i), k = o.cor || (i.id && !i.cor && o.id == null ? q.cor : i.cor || (o.id ? quem({ id: o.id }).cor : q.cor)), c = L + pas * (j + 0.5), ps = partes(i); let y = B;
          const bs = ps.map((v, m) => { const lh = v * E, a = y - lh; y = a; const u = m && lh > 3 ? lh - 2 : lh; return u > 0.3 && h`<rect x="${n1(c - bw / 2)}" y="${n1(a)}" width="${n1(bw)}" height="${n1(u)}" rx="1.5" fill="${m ? k : `url(#${gid}v${j})`}" fill-opacity="${m && o.modo !== "pilotos" ? 0.5 : 1}"/>`; }), pw = (+i.perdidos || 0) * E, s = soma(i);
          return h`<g data-i="${j}" data-id="${q.id}"><rect class="liga" x="${n1(c - pas / 2)}" y="${T - 14}" width="${n1(pas)}" height="${B - T + 40}" fill="#fff" fill-opacity=".07"/><rect x="${n1(c - pas / 2)}" y="${T - 14}" width="${n1(pas)}" height="${B - T + 40}" fill="transparent"/>${s > 0 && h`<rect x="${n1(c - bw / 2 - 4)}" y="${n1(y - 3)}" width="${n1(bw + 8)}" height="${n1(B - y + 3)}" rx="5" fill="${k}" fill-opacity=".1"/><linearGradient id="${gid}v${j}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${B}" y2="${n1(y - 1)}"><stop offset="0" stop-color="${k}" stop-opacity=".18"/><stop offset=".85" stop-color="${k}"/></linearGradient>`}${bs}${s > 0 && h`<rect x="${n1(c - bw / 2)}" y="${n1(y)}" width="${n1(bw)}" height="2.5" rx="1" fill="${claro(k, 0.8)}"/>`}${pw > 0.5 && h`<rect x="${n1(c - bw / 2 + 0.5)}" y="${n1(y - pw + 0.5)}" width="${n1(bw - 1)}" height="${n1(Math.max(2, pw - 2.5))}" rx="1.5" fill="none" stroke="${INK.t2}" stroke-dasharray="3 2.5"/>`}${s > 0 && pas > 19 && tx(c, pw > 20 ? y - 9 : y - pw - 9, o.formato(s), { a: "middle", s: 12.5, w: 600, c: INK.t2 })}${(pas > 24 || j % Math.ceil(24 / pas) === 0) && tx(c, B + 15, i.curto || q.curto, { a: "middle", s: 12, c: i.molhada ? "#a9c6ff" : INK.t3 })}</g>`;
        })}` };
      },
    });
  };

  // [{id|rotulo, valor, vazado}] around zero. orientacao "colunas" or "linhas"
  C.divergentes = (el, dados, opcoes) => {
    const o = { orientacao: "colunas", formato: (v) => f.dif(v, 0), pontas: ["ganhou", "perdeu"], ...opcoes };
    return quadro(el, dados, o, {
      tem: (d) => Array.isArray(d) && d.some((i) => ok(i.valor)), mistura: lerpItens(["valor"]), apaga: o.orientacao !== "colunas",
      alt: (d) => `${o.titulo || "Saldo"}: ${d.filter((i) => i.valor > 0).length} acima de zero, ${d.filter((i) => i.valor < 0).length} abaixo.`,
      tabela: (d) => ({ cab: ["", "Saldo"], linhas: d.map((i) => [quem(i).longo, ok(i.valor) ? o.formato(i.valor) : null]) }),
      des(w, d) {
        const peq = w < 620, col = o.orientacao === "colunas", v = d.map((i) => (ok(i.valor) ? +i.valor : 0)), mx = Math.max(1e-9, ...v), mn = Math.min(0, ...v), hi = Math.max(0, mx), cor = (i) => (o.id ? quem({ id: o.id }).cor : quem(i).cor);
        const itens = d.map((i) => ({ id: quem(i).id, dica: i.dica || dica(quem(i).longo, null, ok(i.valor) ? o.formato(i.valor) + (o.unidade ? " " + o.unidade : "") : "Sem dado"), href: i.href !== undefined ? i.href : quem(i).href }));
        const barra = (i, x, y, a, b, alto) => { const pos = i.valor > 0, k = pos ? cor(i) : INK.t3; return h`<rect x="${n1(x - (alto ? 4 : 0))}" y="${n1(y - (alto ? 0 : 4))}" width="${n1(a + (alto ? 8 : 0))}" height="${n1(b + (alto ? 0 : 8))}" rx="4" fill="${k}" fill-opacity="${pos ? 0.12 : 0}"/><rect x="${n1(x)}" y="${n1(y)}" width="${n1(a)}" height="${n1(b)}" rx="1.5" fill="${pos ? k : "none"}" stroke="${pos ? "none" : INK.t2}" stroke-width="1.3"/>`; };
        if (col) {
          const L = 2, pas = (w - L) / d.length, bw = Math.min(15, pas - 4), H = o.altura || (peq ? 220 : 260), T = 34, B = H - 42, E = (B - T) / (hi - mn || 1), z = T + hi * E;
          return { h: H, itens, svg: h`${tx(0, 8, "↑ " + o.pontas[0] + "    ↓ " + o.pontas[1], { s: 13, c: INK.t2 })}${d.map((i, j) => { const c = L + pas * (j + 0.5), a = Math.abs(v[j]) * E, up = v[j] > 0; return h`<g data-i="${j}" data-id="${quem(i).id}"><rect class="liga" x="${n1(c - pas / 2)}" y="${T - 14}" width="${n1(pas)}" height="${H - T - 6}" fill="#fff" fill-opacity=".07"/><rect x="${n1(c - pas / 2)}" y="0" width="${n1(pas)}" height="${H}" fill="transparent"/>${v[j] !== 0 && barra(i, c - bw / 2, up ? z - a : z, bw, a, true)}${v[j] !== 0 && pas > 17 && tx(c, up ? z - a - 9 : z + a + 10, o.formato(v[j]), { a: "middle", s: 12.5, w: 600, c: up ? INK.t1 : INK.t2 })}${v[j] === 0 && ok(i.valor) && h`<circle cx="${n1(c)}" cy="${n1(z)}" r="2.5" fill="${INK.t2}"/>`}${(pas > 24 || j % Math.ceil(24 / pas) === 0) && tx(c, H - 8, i.curto || quem(i).curto, { a: "middle", s: 12, c: INK.t3 })}</g>`; })}<path d="M0 ${n1(z)}H${w}" stroke="${INK.eixo}" pointer-events="none"/>` };
        }
        const wn = Math.max(...d.map((i) => larg(peq ? quem(i).curto : quem(i).nome, 14.5, 600, "semi-condensed"))) + 16, wv = Math.max(...v.map((x) => larg(o.formato(x), 13.5, 600))) + 8, rh = peq ? 27 : 30, a0 = wn + (mn < 0 ? wv : 4), E = (w - a0 - wv - 4) / (hi - mn || 1), z = a0 - mn * E, T = 24;
        return { h: T + d.length * rh, itens, svg: h`${mn < 0 && tx(z - 10, 7, "← " + o.pontas[1], { a: "end", s: 12.5, c: INK.t2 })}${tx(z + 10, 7, o.pontas[0] + " →", { s: 12.5, c: INK.t2 })}${d.map((i, j) => { const y = T + rh * (j + 0.5), a = Math.abs(v[j]) * E, up = v[j] > 0; return h`<g data-i="${j}" data-id="${quem(i).id}"><rect y="${y - rh / 2}" width="${w}" height="${rh}" fill="transparent"/>${tx(0, y, peq ? quem(i).curto : quem(i).nome, { s: 14.5, w: 600, c: INK.t1, st: "semi-condensed" })}${v[j] !== 0 && barra(i, up ? z : z - a, y - 4.5, a, 9)}${tx(up ? z + a + 7 : z - a - 7, y, ok(i.valor) ? o.formato(v[j]) : "–", { a: up ? "start" : "end", s: 13.5, w: 600, c: up ? INK.t1 : INK.t2 })}</g>`; })}<path d="M${n1(z)} ${T - 4}V${T + d.length * rh}" stroke="${INK.eixo}" pointer-events="none"/>` };
      },
    });
  };

  /* ==================== 7: scatter ==================== */
  // [{id, x, y, tam}]. melhorMenor: the smallest value sits at the right and at the top.
  C.dispersao = (el, dados, opcoes) => {
    const o = { formato: (v) => f.num(v, 2), melhorMenor: false, diagonal: false, quadrantes: null, rotuloX: "", rotuloY: "", ...opcoes }, val = (d) => arr(d).filter((i) => ok(i.x) && ok(i.y));
    return quadro(el, dados, o, {
      tem: (d) => val(d).length > 0, alt: (d) => `Dispersão de ${val(d).length} marcas. Horizontal: ${o.rotuloX}. Vertical: ${o.rotuloY}.`,
      tabela: (d) => ({ cab: ["Nome", o.dicaX || o.rotuloX, o.dicaY || o.rotuloY], linhas: val(d).map((i) => [quem(i).longo, o.formato(i.x), o.formato(i.y)]) }),
      des(w, d0) {
        const d = val(d0), peq = w < 620, H = o.altura || lim(w * (peq ? 1.02 : 0.58), 340, 600), L = peq ? 38 : 54, R = 14, T = 26, B = H - 46, ext = (k) => { const v = d.map((i) => +i[k]), a = Math.min(...v), b = Math.max(...v), p = (b - a) * 0.12 || 1; return [a >= 0 ? Math.max(0, a - p) - (a - p < 0 ? p * 0.35 : 0) : a - p, b + p]; };
        let ex = ext("x"), ey = ext("y"); if (o.diagonal) { const a = Math.min(ex[0], ey[0]), b = Math.max(ex[1], ey[1]); ex = ey = [a, b]; }
        const X = (v) => { const t = (v - ex[0]) / (ex[1] - ex[0]); return o.melhorMenor ? w - R - t * (w - L - R) : L + t * (w - L - R); }, Y = (v) => { const t = (v - ey[0]) / (ey[1] - ey[0]); return o.melhorMenor ? T + t * (B - T) : B - t * (B - T); };
        const mx = ok(o.meioX) ? o.meioX : d.map((i) => +i.x).sort((a, b) => a - b)[d.length >> 1], my = ok(o.meioY) ? o.meioY : d.map((i) => +i.y).sort((a, b) => a - b)[d.length >> 1], qd = o.quadrantes;
        const caixas = d.map((i) => [X(i.x) - 9, Y(i.y) - 9, X(i.x) + 9, Y(i.y) + 9]), bate = (a) => caixas.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
        const qs = qd ? [[qd[0], L + 8, T + 10, "start"], [qd[1], w - R - 4, T + 10, "end"], [qd[2], L + 8, B - 12, "start"], [qd[3], w - R - 4, B - 12, "end"]].filter((q) => q[0]) : [];
        for (const q of qs) { const lw = larg(q[0], 13, 500, "semi-condensed"); caixas.push(q[3] === "end" ? [q[1] - lw, q[2] - 9, q[1], q[2] + 9] : [q[1], q[2] - 9, q[1] + lw, q[2] + 9]); }
        const itens = [], marcas = d.map((i, j) => {
          const q = quem(i), x = X(i.x), y = Y(i.y), nm = peq && !o.nomes ? q.curto : q.nome, lw = larg(nm, 14, 620, "semi-condensed"), r = i.tam ? lim(i.tam, 4, 16) : 5.5;
          itens.push({ id: q.id, href: i.href !== undefined ? i.href : q.href, dica: i.dica || dica(q.longo, [h`<span></span><span class="o">${o.dicaX || o.rotuloX}</span><span class="v">${o.formato(i.x)}</span>`, h`<span></span><span class="o">${o.dicaY || o.rotuloY}</span><span class="v">${o.formato(i.y)}</span>`]) });
          let lb = null;
          for (const [a, dx, dy] of [["start", 13, 0], ["end", -13, 0], ["middle", 0, -18], ["middle", 0, 18], ["start", 11, -13], ["start", 11, 13], ["end", -11, -13], ["end", -11, 13], ["start", 24, -26], ["start", 24, 26], ["end", -24, -26], ["end", -24, 26]]) {
            const x1 = a === "start" ? x + dx : a === "end" ? x + dx - lw : x - lw / 2, c = [x1, y + dy - 8, x1 + lw, y + dy + 8];
            if (c[0] < L || c[2] > w || c[1] < 0 || c[3] > B || bate(c)) continue; caixas.push(c); lb = h`${Math.abs(dy) > 20 && h`<path d="M${n1(x)} ${n1(y)}L${n1(x + dx * 0.85)} ${n1(y + dy * 0.75)}" stroke="${INK.t3}"/>`}${tx(x + dx, y + dy, nm, { a, s: 14, w: 620, c: INK.t1, st: "semi-condensed", halo: true })}`; break;
          }
          return h`<g data-i="${j}" data-id="${q.id}"><circle cx="${n1(x)}" cy="${n1(y)}" r="22" fill="transparent"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${r * 3}" fill="${q.cor}" fill-opacity=".08"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${r * 1.8}" fill="${q.cor}" fill-opacity=".18"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${q.traco ? INK.chao : q.cor}" stroke="${q.traco ? q.cor : INK.chao}" stroke-width="${q.traco ? 2.5 : 1.5}"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${r * 0.42}" fill="#fff"/>${lb}</g>`;
        });
        const g1 = passos(ex[0], ex[1], (w - L - R) / 100).filter((v) => X(v) > L + 8 && X(v) < w - R + 1), g2 = passos(ey[0], ey[1], (B - T) / 70).filter((v) => Y(v) > T - 1 && Y(v) < B + 1);
        return { h: H, itens, svg: h`${g1.map((v) => h`<path d="M${n1(X(v))} ${T}V${B}" stroke="${INK.grade}"/>${tx(X(v), B + 14, o.formato(v), { a: "middle", s: 12.5, c: INK.t3 })}`)}${g2.map((v) => h`<path d="M${L} ${n1(Y(v))}H${w - R}" stroke="${INK.grade}"/>${tx(L - 8, Y(v), o.formato(v), { a: "end", s: 12.5, c: INK.t3 })}`)}
          ${qd && !o.diagonal && h`<path d="M${n1(X(mx))} ${T}V${B}M${L} ${n1(Y(my))}H${w - R}" stroke="${INK.eixo}"/>`}${o.diagonal && h`<path d="M${n1(X(ex[0]))} ${n1(Y(ex[0]))}L${n1(X(ex[1]))} ${n1(Y(ex[1]))}" stroke="${INK.t2}" stroke-width="1.5" stroke-dasharray="6 4" stroke-opacity=".7"/>`}
          ${qs.map((q) => tx(q[1], q[2], q[0], { a: q[3], s: 13, c: INK.t2, st: "semi-condensed" }))}${tx(w - R, H - 9, o.rotuloX + " →", { a: "end", s: 13, c: INK.t2, st: "semi-condensed" })}${tx(0, 7, "↑ " + o.rotuloY, { s: 13, c: INK.t2, st: "semi-condensed" })}${marcas}` };
      },
    });
  };

  /* ==================== 8: slope ==================== */
  // [{id, de, ate, dica}], both are ranks (1 on top)
  C.ligacao = (el, dados, opcoes) => {
    const o = { rotulos: ["Por ritmo", "Chegada"], ...opcoes }, val = (d) => arr(d).filter((i) => ok(i.de) || ok(i.ate));
    return quadro(el, dados, o, {
      tem: (d) => val(d).length > 0, alt: (d) => `${o.rotulos[0]} contra ${o.rotulos[1].toLowerCase()}. ` + val(d).filter((i) => ok(i.de) && ok(i.ate)).sort((a, b) => Math.abs(b.ate - b.de) - Math.abs(a.ate - a.de)).slice(0, 3).map((i) => `${quem(i).nome}: ${i.de}º para ${i.ate}º`).join(", ") + ".",
      tabela: (d) => ({ cab: ["Piloto", ...o.rotulos], linhas: val(d).sort((a, b) => (a.ate || 99) - (b.ate || 99)).map((i) => [quem(i).longo, i.de, i.ate]) }),
      ajuda: "Linha forte: três posições ou mais entre um lado e o outro.",
      des(w, d0) {
        const d = val(d0), peq = w < 520, m = Math.max(...d.flatMap((i) => [i.de || 0, i.ate || 0])), rh = o.linha || (peq ? 21 : 23), T = 34, lado = peq ? 74 : Math.min(160, w * 0.3), A = lado, Bx = w - lado, Y = (v) => T + (v - 0.5) * rh, itens = [];
        const mv = (i) => (ok(i.de) && ok(i.ate) ? i.de - i.ate : 0);
        const corpo = [...d].map((i, j) => [i, j]).sort((a, b) => Math.abs(mv(a[0])) - Math.abs(mv(b[0]))).map(([i, j]) => {
          const q = quem(i), k = Math.abs(mv(i)), f1 = k >= (o.destaque || 3), sub = mv(i) > 0, c = f1 ? q.cor : INK.t3, nm = peq ? q.curto : q.nome, p = ok(i.de) && ok(i.ate) ? `M${A} ${n1(Y(i.de))}C${n1(mix(A, Bx, 0.42))} ${n1(Y(i.de))} ${n1(mix(A, Bx, 0.58))} ${n1(Y(i.ate))} ${Bx} ${n1(Y(i.ate))}` : null;
          itens[j] = { id: q.id, href: i.href !== undefined ? i.href : null, dica: i.dica || dica(q.longo, null, `${o.rotulos[0]}: ${ok(i.de) ? i.de + "º" : "sem dado"}. ${o.rotulos[1]}: ${ok(i.ate) ? i.ate + "º" : "sem dado"}.${k ? ` ${sub ? "Chegou " + k + " à frente" : "Chegou " + k + " atrás"} do que o ritmo dizia.` : ""}`) };
          return h`<g data-i="${j}" data-id="${q.id}">${p && h`<path d="${p}" fill="none" stroke="transparent" stroke-width="14"/>${f1 && h`<path d="${p}" fill="none" stroke="${c}" stroke-opacity=".13" stroke-width="10"/>`}<path d="${p}" fill="none" stroke="${c}" stroke-width="${f1 ? 2.2 : 1.2}" stroke-opacity="${f1 ? 1 : 0.6}"${q.traco ? F1.raw(' stroke-dasharray="9 5"') : ""}/>${f1 && h`<path d="${p}" fill="none" stroke="${claro(c)}" stroke-width=".9"${q.traco ? F1.raw(' stroke-dasharray="9 5"') : ""}/>`}<path class="liga" d="${p}" fill="none" stroke="#fff" stroke-width="1.6"/>`}
            ${ok(i.de) && h`<circle cx="${A}" cy="${n1(Y(i.de))}" r="3.2" fill="${INK.chao}" stroke="${q.cor}" stroke-width="1.7"/>${tx(A - 11, Y(i.de), i.de, { a: "end", s: 13, c: INK.t3 })}${tx(A - 32, Y(i.de), nm, { a: "end", s: 13.5, w: f1 ? 650 : 520, c: f1 ? INK.t1 : INK.t2, st: "semi-condensed" })}`}
            ${ok(i.ate) && h`<circle cx="${Bx}" cy="${n1(Y(i.ate))}" r="4" fill="${q.cor}"/>${tx(Bx + 11, Y(i.ate), i.ate, { s: 13, c: INK.t3 })}${tx(Bx + 31, Y(i.ate), nm, { s: 13.5, w: f1 ? 650 : 520, c: f1 ? INK.t1 : INK.t2, st: "semi-condensed" })}`}</g>`;
        });
        return { h: T + m * rh + 4, itens, svg: h`${tx(A + 4, 10, o.rotulos[0], { a: "end", s: 14, w: 650, c: INK.t1 })}${tx(Bx - 4, 10, o.rotulos[1], { s: 14, w: 650, c: INK.t1 })}${corpo}` };
      },
    });
  };

  /* ==================== 9: heat ==================== */
  // {linhas:[{id, valores}], colunas:[{curto, nome, molhada}]}. Default: the smaller the value, the brighter the cell.
  C.calor = (el, dados, opcoes) => {
    const o = { formato: (v) => f.pct(v, 1), melhorMenor: true, legenda: ["mais lento", "mais rápido"], ...opcoes }, gid = "gxc" + ++uid, val = (d) => ((d && d.linhas) || []).filter((l) => (l.valores || []).some(ok));
    return quadro(el, dados, o, {
      tem: (d) => val(d).length > 0, apaga: false, alt: (d) => `${o.titulo || "Mapa de calor"}: ${val(d).length} linhas por ${(d.colunas || C.eixoGPs()).length} etapas. Quanto mais clara a célula, melhor.`,
      tabela: (d) => ({ cab: ["Nome", ...(d.colunas || C.eixoGPs()).map((c) => c.curto || c)], linhas: val(d).map((l) => [quem(l).longo, ...l.valores.map((v) => (ok(v) ? o.formato(v) : null))]) }),
      des(w, d) {
        const ls = val(d), cs = d.colunas || C.eixoGPs(), n = Math.max(cs.length, ...ls.map((l) => l.valores.length)), peq = w < 620, L = peq ? 38 : 124, T = 24, cw = (w - L) / n, rh = peq ? 26 : 32, todos = ls.flatMap((l) => l.valores.filter((v, j) => ok(v) && !(cs[j] || {}).molhada).map(Number)), a = ok(o.min) ? o.min : Math.min(...todos), b = ok(o.teto) ? o.teto : Math.max(...todos), itens = [], k = rgb(o.cor || "#b7cff2");
        const tom = (v) => { let t = lim((v - a) / (b - a || 1), 0, 1); if (o.melhorMenor) t = 1 - t; return t ** 2; };
        const fill = (t) => `rgb(${[23, 21, 20].map((c, i) => Math.round(mix(c, k[i], t))).join(",")})`, H = T + ls.length * rh;
        return { h: H + 34, itens, svg: h`<defs><pattern id="${gid}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.2" height="6" fill="${INK.chao}"/></pattern></defs>${cs.map((c, j) => (cw > 23 || j % Math.ceil(23 / cw) === 0) && tx(L + cw * (j + 0.5), 10, c.curto || c, { a: "middle", s: 12, c: c.molhada ? "#a9c6ff" : INK.t3 }))}${ls.map((l, i) => { const q = quem(l), y = T + i * rh; return h`<g data-id="${q.id}"><path d="M0 ${y + rh / 2}h${peq ? 5 : 12}" stroke="${q.cor}" stroke-width="3"/>${tx(peq ? 9 : 20, y + rh / 2, peq ? q.curto : q.nome, { s: 13.5, w: 600, c: INK.t1, st: peq ? "condensed" : "semi-condensed" })}${Array.from({ length: n }, (_, j) => { const v = l.valores[j], c = cs[j] || {}, x = L + j * cw; if (!ok(v)) return h`<circle cx="${n1(x + cw / 2)}" cy="${y + rh / 2}" r="1.3" fill="${INK.t3}"/>`; const t = tom(v), ii = itens.length; itens.push({ id: q.id, dica: dica(q.nome, null, `${c.nome || c.curto || "Etapa " + (j + 1)}: ${o.formato(v)}${c.molhada ? ". Pista molhada, fora da média." : ""}`) }); return h`<g data-i="${ii}"><rect x="${n1(x + 0.75)}" y="${y + 0.75}" width="${n1(cw - 1.5)}" height="${rh - 1.5}" rx="1.5" fill="${fill(t)}"/>${c.molhada && h`<rect x="${n1(x + 0.75)}" y="${y + 0.75}" width="${n1(cw - 1.5)}" height="${rh - 1.5}" fill="url(#${gid}h)" fill-opacity=".9"/><rect x="${n1(x + 0.75)}" y="${y + 0.75}" width="${n1(cw - 1.5)}" height="${rh - 1.5}" fill="${INK.chao}" fill-opacity=".45"/>`}${cw > 37 && !c.molhada && tx(x + cw / 2, y + rh / 2, o.formatoCelula ? o.formatoCelula(v) : o.formato(v), { a: "middle", s: 12, w: 550, c: t > 0.46 ? "#0b0a09" : INK.t2 })}<rect class="liga" x="${n1(x + 1)}" y="${y + 1}" width="${n1(cw - 2)}" height="${rh - 2}" rx="1.5" fill="none" stroke="#fff" stroke-width="0"/></g>`; })}</g>`; })}
          <linearGradient id="${gid}l">${[0, 0.25, 0.5, 0.75, 1].map((t) => h`<stop offset="${t}" stop-color="${fill(t ** 2)}"/>`)}</linearGradient>${tx(L, H + 22, `${o.legenda[0]} (${o.formato(o.melhorMenor ? b : a)}${ok(o.teto) && o.melhorMenor ? " ou mais" : ""})`, { s: 12.5 })}<rect x="${L + larg(`${o.legenda[0]} (${o.formato(o.melhorMenor ? b : a)}${ok(o.teto) && o.melhorMenor ? " ou mais" : ""})`, 12.5) + 10}" y="${H + 17}" width="${peq ? 60 : 120}" height="9" rx="1.5" fill="url(#${gid}l)"/>${tx(L + larg(`${o.legenda[0]} (${o.formato(o.melhorMenor ? b : a)}${ok(o.teto) && o.melhorMenor ? " ou mais" : ""})`, 12.5) + (peq ? 80 : 140), H + 22, o.legenda[1], { s: 12.5 })}` };
      },
    });
  };

  /* ==================== 10: densities ==================== */
  // {linhas:[{id, p:[prob], mediana, p10, p90}], bordas:[left edge of each bin]}
  C.densidade = (el, dados, opcoes) => {
    const o = { formato: (v) => f.pontos(Math.round(v)), unidade: "pontos", ...opcoes }, gid = "gxd" + ++uid, val = (d) => { const l = ((d && d.linhas) || []).filter((x) => (x.p || []).some((v) => v > 0)); if (o.ordenar !== false) l.sort((a, b) => (b.mediana || 0) - (a.mediana || 0)); return o.limite ? l.slice(0, o.limite) : l; };
    const faixa = (l) => (ok(l.p10) && ok(l.p90) ? `de ${o.formato(l.p10)} a ${o.formato(l.p90)} ${o.unidade} em 8 de cada 10 simulações` : "");
    return quadro(el, dados, o, {
      tem: (d) => val(d).length > 0, mistura: lerpItens(["p", "mediana", "p10", "p90"]), ajuda: "Cada crista mostra onde caíram os resultados simulados. O traço branco é o resultado do meio.",
      alt: (d) => "Resultados simulados. " + val(d).slice(0, 5).map((l) => quem(l).nome + ": " + (ok(l.mediana) ? o.formato(l.mediana) + " no meio, " : "") + faixa(l)).join("; ") + ".",
      tabela: (d) => ({ cab: ["Nome", "Meio", "1 em 10 abaixo de", "1 em 10 acima de"], linhas: val(d).map((l) => [quem(l).longo, ...[l.mediana, l.p10, l.p90].map((v) => (ok(v) ? o.formato(v) : null))]) }),
      des(w, d) {
        const ls = val(d), bo = d.bordas, passo = bo[1] - bo[0], peq = w < 620, L = peq ? 46 : 124, R = peq ? 42 : 60, rh = o.linha || (peq ? 34 : 40), alto = rh * (o.sobra || 2.8), topo = Math.max(...ls.flatMap((l) => l.p)), T = Math.max(rh * 0.7, ...ls.map((l, i) => Math.max(...l.p) / topo * alto - i * rh)) + 8, B = T + (ls.length - 1) * rh + 2, maxB = Math.max(...ls.map((l) => { for (let j = l.p.length - 1; j >= 0; j--) if (l.p[j] > 0.0015) return bo[Math.min(j, bo.length - 1)] + passo * 1.5; return 0; })), fim = o.max || maxB, X = (v) => L + lim((v - bo[0]) / (fim - bo[0]), 0, 1) * (w - L - R);
        const itens = ls.map((l) => ({ id: quem(l).id, href: quem(l).href, dica: l.dica || dica(quem(l).longo, null, (ok(l.mediana) ? `Resultado do meio: ${o.formato(l.mediana)} ${o.unidade}. ` : "") + (faixa(l) ? faixa(l)[0].toUpperCase() + faixa(l).slice(1) + "." : "")) }));
        return { h: B + 34, itens, svg: h`${passos(bo[0], fim, (w - L - R) / 95).map((v) => h`<path d="M${n1(X(v))} 0V${B}" stroke="${INK.grade}"/>${tx(X(v), B + 15, o.formato(v), { a: "middle", s: 12.5, c: INK.t3 })}`)}${ls.map((l, i) => {
          const q = quem(l), y = T + i * rh, P = [], a0 = Math.max(0, l.p.findIndex((v) => v > topo * 0.004)), a1 = l.p.findLastIndex((v) => v > topo * 0.004); l.p.forEach((v, j) => { const x = bo[0] + (j + 0.5) * passo; if (j >= a0 - 1 && j <= a1 + 1 && x <= fim) P.push([X(x), y - (j < a0 || j > a1 ? 0 : v) / topo * alto]); }); if (a0 < 1) P.unshift([X(bo[0]), y]);
          let c = `M${n1(P[0][0])} ${n1(P[0][1])}`; const cam = { moveTo() {}, lineTo(a, b) { c += `L${n1(a)} ${n1(b)}`; }, bezierCurveTo(...a) { c += "C" + a.map(n1).join(" "); } }; curva(cam, P, "suave");
          const em = (v) => { const u = (v - bo[0]) / passo - 0.5, j = lim(Math.floor(u), 0, l.p.length - 2); return y - lim(mix(l.p[j], l.p[j + 1], lim(u - j, 0, 1)), 0, 1) / topo * alto; };
          return h`<g data-i="${i}" data-id="${q.id}"><rect y="${y - rh}" width="${w}" height="${rh}" fill="transparent"/><path d="M${L} ${y}H${w - R}" stroke="${INK.grade}"/><linearGradient id="${gid + i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${q.cor}" stop-opacity=".55"/><stop offset="1" stop-color="${q.cor}" stop-opacity=".02"/></linearGradient><path d="${c}" fill="${INK.chao}" fill-opacity=".82"/><path d="${c}" fill="url(#${gid + i})"/><path d="${c}" fill="none" stroke="${q.cor}" stroke-opacity=".16" stroke-width="7"/><path d="${c}" fill="none" stroke="${q.cor}" stroke-width="1.8"${q.traco ? F1.raw(' stroke-dasharray="9 5"') : ""}/>${ok(l.mediana) && h`<path d="M${n1(X(l.mediana))} ${y}V${n1(em(l.mediana))}" stroke="#fff" stroke-width="1.6"/>`}${tx(L - 12, y - 6, peq ? q.curto : q.nome, { a: "end", s: 14, w: 620, c: INK.t1, st: "semi-condensed" })}${ok(l.mediana) && tx(w, y - 6, o.formato(l.mediana), { a: "end", s: 15, w: 650, c: INK.t1 })}</g>`;
        })}` };
      },
    });
  };
})();

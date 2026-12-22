/* Portal F1: one race weekend (#corrida-<gp>). Hero, replay linked both ways to the charts, qualifying. */
(function () {
  "use strict";
  const { h, f, ui } = F1, C = F1.chart;

  F1.css("corrida", `
  /* ---------- hero ---------- */
  .co-heroi { position: relative; isolation: isolate; overflow: clip; margin-top: calc(-1 * var(--topo-h)); padding-top: var(--topo-h); }
  .co-heroi__miolo { width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; position: relative; display: grid;
    grid-template-columns: minmax(0, 6fr) minmax(0, 7fr); gap: var(--e5) var(--e6); min-height: clamp(34rem, calc(100svh - 14rem), 46rem); align-items: center; }
  .co-pista { position: absolute; z-index: -3; right: -3%; top: 0; width: 60%; height: 92%; }
  .co-heroi__texto { display: grid; gap: var(--e4); padding-block: var(--e6); position: relative; z-index: 1; }
  .co-meta { color: var(--t2); font: 500 var(--tx-m)/1.4 var(--f-titulo); }
  .co-heroi h1 { font-size: clamp(2.7rem, min(9rem, calc(62vw / var(--n))), 9rem); font-stretch: 125%; font-weight: 800; letter-spacing: -.035em; line-height: .88; text-shadow: 0 0 .3em var(--asfalto); }
  .co-manchete { font: 600 clamp(1.4rem, 1.05rem + 1.2vw, 2.1rem)/1.14 var(--f-titulo); font-stretch: 106%; max-width: 24ch; text-wrap: balance; text-shadow: 0 0 .5em var(--asfalto); }
  .co-momento { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .1rem var(--e4); max-width: 37rem; margin-top: var(--e3); padding-top: var(--e4); border-top: 1px solid var(--linha-forte); }
  .co-momento b { font: 760 3.6rem/.82 var(--f-titulo); font-stretch: 118%; letter-spacing: -.03em; color: var(--team); font-variant-numeric: tabular-nums; }
  .co-momento b small { display: block; font-size: 1rem; line-height: 1.5; font-weight: 500; letter-spacing: 0; color: var(--t2); font-stretch: 100%; }
  .co-momento p { font-size: 1rem; line-height: 1.5; color: var(--t1); }
  .co-momento button { grid-column: 2; justify-self: start; }
  .co-link { min-height: 44px; display: inline-flex; align-items: center; gap: .6em; font: 640 1rem/1 var(--f-titulo); text-decoration: underline 1.5px var(--team); text-underline-offset: .35em; }
  .co-link::before { content: ""; width: .7em; height: .85em; background: var(--team); clip-path: polygon(0 0, 100% 50%, 0 100%); }
  .co-link:hover { text-decoration-thickness: 3px; }
  .co-podio { position: relative; align-self: end; display: grid; grid-template-columns: 1fr 1.24fr 1fr; align-items: end; list-style: none; padding: 0; height: min(100%, 43rem); }
  .co-podio li { position: relative; height: 82%; } .co-podio li:nth-child(2) { height: 100%; z-index: 1; }
  .co-podio a { position: absolute; inset: 0; text-decoration: none; display: flex; flex-direction: column; justify-content: flex-end; }
  .co-podio img { position: absolute; left: 50%; bottom: 0; translate: -50% 0; height: 100%; width: auto; max-width: none; object-fit: cover; object-position: top; aspect-ratio: 9 / 13; mask: linear-gradient(#000 62%, transparent 94%); filter: drop-shadow(0 0 34px #000c); }
  .co-podio span { position: relative; text-align: center; font: 400 1rem/1.2 var(--f-titulo); color: var(--t2); padding-bottom: var(--e3); border-bottom: 3px solid var(--team); text-shadow: 0 0 8px #000, 0 0 3px #000; }
  .co-podio b { display: block; color: var(--t1); font-weight: 720; font-stretch: 110%; font-size: clamp(1rem, .7rem + .75vw, 1.4rem); }
  .co-podio li:nth-child(2) b { font-size: clamp(1.2rem, .8rem + 1.1vw, 1.9rem); }
  .co-podio a:hover b { text-decoration: underline 2px var(--team); text-underline-offset: .2em; }

  .co-faixa { width: min(100% - 2 * var(--goteira), var(--largura)); margin: var(--e6) auto 0; display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 6fr) minmax(0, 4fr); gap: var(--e5) var(--e7); align-items: start; }
  .co-num { font: 700 clamp(2.6rem, 1.6rem + 2.6vw, 4.4rem)/.9 var(--f-titulo); font-stretch: 116%; letter-spacing: -.03em; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .co-num small { font-size: .38em; font-weight: 500; letter-spacing: 0; color: var(--t2); margin-left: .25em; }
  .co-faixa p { font-size: 1rem; line-height: 1.45; color: var(--t2); margin-top: .5rem; }
  .co-nota { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 var(--e5); }
  .co-nota ul { list-style: none; padding: 0; display: grid; gap: .32rem; }
  .co-nota li { display: grid; grid-template-columns: 11.5rem minmax(0, 1fr); gap: .8rem; align-items: center; font: 500 .95rem/1.25 var(--f-titulo); font-stretch: 92%; color: var(--t2); }
  .co-nota li i { height: 3px; background: linear-gradient(90deg, transparent, var(--team) 60%, #fff) 0 / calc(var(--v) * 100%) 100% no-repeat, var(--linha); }
  .co-nota > div p { max-width: 14ch; }
  .co-clima { display: grid; gap: .7rem; } .co-clima p { margin: 0; }

  @media (max-width: 1100px) { .co-faixa { grid-template-columns: 1fr 1fr; } .co-nota { order: 3; grid-column: 1 / -1; } }
  @media (max-width: 860px) {
    .co-heroi__miolo { grid-template-columns: minmax(0, 1fr); min-height: 0; gap: 0; }
    .co-heroi__texto { padding-block: var(--e5) 0; display: contents; }
    .co-meta { grid-row: 1; padding-top: var(--e5); } .co-heroi h1 { grid-row: 2; margin-top: .5rem; font-size: clamp(2.5rem, calc(118vw / var(--n)), 6.5rem); } .co-manchete { grid-row: 3; margin-top: .8rem; max-width: none; }
    .co-podio { grid-row: 4; height: 88vw; max-height: 34rem; margin-top: .4rem; } .co-momento { grid-row: 5; border-top: 0; margin-top: var(--e3); }
    .co-pista { grid-area: 4 / 1; width: 104%; right: -2%; top: 0; height: 90%; opacity: .85; }
    .co-podio img { height: 94%; }
  }
  @media (max-width: 560px) { .co-faixa { grid-template-columns: minmax(0, 1fr); } .co-nota { order: 0; } .co-nota li { grid-template-columns: 9.6rem minmax(0, 1fr); } .co-momento b { font-size: 2.9rem; } .co-nota > div p { display: none; } }

  /* ---------- session switch ---------- */
  .co-abas { position: sticky; top: var(--topo-h); z-index: 20; background: var(--asfalto); margin-top: var(--e6); box-shadow: inset 0 -1px var(--linha-forte); }
  .co-abas .abas { width: min(100% - 2 * var(--goteira), var(--largura)); margin: 0 auto; box-shadow: none; }
  .co-abas small { font-weight: 450; font-size: .86em; font-stretch: 92%; color: var(--t2); margin-left: .5em; }
  @media (max-width: 640px) { .co-abas .abas [role="tab"] { padding-inline: .9rem; flex: 1; } .co-abas small { display: none; } }
  .co-painel { scroll-margin-top: calc(var(--topo-h) + 60px); } .co-painel > :first-child { margin-top: var(--e6); }
  .co-aviso { width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; }
  .co-aviso .nota, .co-heroi .nota { border-top-color: #ffb020; max-width: 90ch; }
  .co-painel [data-adia] { min-height: var(--alt, 30rem); } .co-painel [data-adia][data-pronto] { min-height: 0; }
  .co-replay { padding-inline: clamp(0rem, 1.4vw, 1.5rem); }

  /* ---------- moments ---------- */
  .co-fatos { list-style: none; padding: 0; }
  .co-fatos button { --c: var(--t3); position: relative; width: 100%; text-align: left; display: grid; grid-template-columns: 3.6rem minmax(0, 1fr); gap: var(--e4); align-items: baseline; padding: .62rem .5rem .62rem 1rem; min-height: 44px; border-bottom: 1px solid #ffffff12; transition: background var(--d1); }
  .co-fatos button::before { content: ""; position: absolute; left: 0; top: .5rem; bottom: .5rem; width: 3px; background: var(--c); }
  .co-fatos [data-tipo="sc"] { --c: #ffb020; } .co-fatos [data-tipo="vermelha"] { --c: #ff3b30; } .co-fatos [data-tipo="chuva"] { --c: var(--pneu-wet); } .co-fatos [data-tipo="lider"] { --c: var(--team); }
  .co-fatos [data-tipo="vsc"]::before { background: repeating-linear-gradient(#ffb020 0 4px, transparent 4px 7px); }
  .co-fatos b { font: 720 1.55rem/1 var(--f-titulo); font-stretch: 110%; text-align: right; font-variant-numeric: tabular-nums; color: var(--t2); }
  .co-fatos button:hover, .co-fatos [aria-current] { background: linear-gradient(90deg, color-mix(in oklab, var(--c) 22%, transparent), transparent 70%); } .co-fatos button:hover b, .co-fatos [aria-current] b { color: var(--t1); }
  .co-fatos small { color: var(--t2); display: block; font-size: var(--tx-s); }
  .co-duas > ol { columns: 2; column-gap: var(--e7); } .co-duas li { break-inside: avoid; }
  @media (max-width: 800px) { .co-duas > ol { columns: 1; } }

  /* ---------- who passed whom ---------- */
  .co-troca { display: grid; gap: .15rem; list-style: none; padding: 0; }
  .co-troca li { display: grid; grid-template-columns: 8.5rem minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 0 .8rem; min-height: 2.3rem; font: 550 1rem/1.2 var(--f-titulo); }
  .co-troca li > a { text-decoration: none; } .co-troca li > a:hover { text-decoration: underline; }
  .co-troca span { display: flex; align-items: center; gap: .55rem; font-variant-numeric: tabular-nums; } .co-troca .foi { flex-direction: row-reverse; color: var(--t2); }
  .co-troca span i { height: 5px; width: calc(var(--v) * (100% - 2.2rem)); min-width: 1px; background: linear-gradient(90deg, color-mix(in oklab, var(--team) 40%, transparent), var(--team)); } .co-troca .foi i { background: var(--asfalto-4); }
  .co-troca__cab { color: var(--t2); font-weight: 500 !important; font-size: .94rem !important; min-height: 1.6rem !important; } .co-troca__cab span:first-of-type { justify-content: flex-end; }
  .co-duelos { list-style: none; padding: 0; display: grid; gap: var(--e5); }
  .co-duelos li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .1rem 1.1rem; align-items: center; }
  .co-duelos .rostos { display: flex; } .co-duelos img { width: 58px; height: 66px; object-fit: cover; object-position: top; border-bottom: 3px solid var(--team); } .co-duelos img + img { margin-left: -8px; }
  .co-duelos b { font: 680 1.2rem/1.2 var(--f-titulo); font-stretch: 108%; } .co-duelos p { color: var(--t2); font-size: var(--tx-s); }
  @media (max-width: 560px) { .co-troca li { grid-template-columns: 6.4rem minmax(0, 1fr) minmax(0, 1fr); } }

  /* ---------- tables ---------- */
  .co-pneus { display: inline-flex; gap: 2px; vertical-align: middle; } .co-pneus .pneu { font-size: .7rem; }
  .co-fora th[scope], .co-fora td { color: var(--t2); } .co-sep td { height: auto !important; padding: .5rem .6rem !important; color: var(--t2); font: 500 .94rem/1.35 var(--f-titulo); white-space: normal; border-bottom: 1px solid var(--linha-forte); background: linear-gradient(90deg, #ff6b5722, transparent 60%); }
  .co-painel .rolagem { position: relative; }
  .co-tab .fixa { left: 0; } .co-tab .delta { margin-left: .4em; min-width: 2.1em; } .co-tab td.fim { color: var(--perigo); }

  /* ---------- qualifying ruler ---------- */
  .co-regua { display: grid; gap: 1.6rem; }
  .co-regua__f { display: grid; grid-template-columns: 3rem minmax(0, 1fr); align-items: center; gap: var(--e4); }
  .co-regua__f > b { font: 740 1.6rem/1 var(--f-titulo); font-stretch: 112%; }
  .co-regua__e { position: relative; height: 5.6rem; border-bottom: 1px solid var(--linha-forte); }
  .co-regua__e a { position: absolute; left: calc(var(--x) * 100%); bottom: 0; width: 24px; height: 3.1rem; margin-left: -12px; display: grid; place-items: end center; }
  .co-regua__e a::before { content: ""; width: 4px; height: 2.1rem; background: linear-gradient(transparent, var(--team) 45%); transition: height var(--d2) var(--curva); }
  .co-regua__e a[data-traco]::before { mask: repeating-linear-gradient(#000 0 6px, transparent 6px 9px); }
  .co-regua__e a[data-cai]::before { opacity: .42; } .co-regua__e a:hover::before { height: 2.9rem; opacity: 1; } .co-regua__e a[data-um]::before { width: 6px; height: 2.8rem; }
  .co-regua__e span { position: absolute; left: calc(var(--x) * 100%); top: 0; font: 600 .95rem/1.2 var(--f-titulo); white-space: nowrap; color: var(--t1); } .co-regua__e span small { color: var(--t2); font-size: .9em; display: block; font-weight: 500; }
  .co-regua__e span[data-fim] { translate: -100% 0; text-align: right; }
  .co-regua__e em { position: absolute; left: calc(var(--x) * 100%); bottom: 0; width: 0; height: 2.7rem; border-left: 1px dashed var(--perigo); }
  .co-regua__e em::after { content: "corte"; position: absolute; bottom: -1.45rem; translate: -50% 0; font: 500 .84rem/1.2 var(--f-titulo); color: var(--perigo); font-style: normal; }
  @media (max-width: 560px) { .co-regua__f { grid-template-columns: minmax(0, 1fr); gap: .3rem; } }

  /* ---------- replay link ---------- */
  .co-elo { position: fixed; z-index: 40; left: 50%; bottom: calc(var(--barra-h) + env(safe-area-inset-bottom) + 1rem); translate: -50% 0; display: flex; align-items: center; background: var(--asfalto-3); box-shadow: 0 0 0 1px var(--linha-forte), 0 14px 40px #000c; border-radius: 4px; border-top: 3px solid var(--team); font: 600 1rem/1 var(--f-titulo); white-space: nowrap; animation: co-sobe .35s var(--curva); }
  .co-elo > span { padding-left: 1.1rem; font-variant-numeric: tabular-nums; } .co-elo button { min-height: 46px; padding: 0 .9rem; } .co-elo .co-link { padding-left: 1rem; }
  .co-elo [data-fecha] { color: var(--t2); font-size: 1.35rem; min-width: 44px; } .co-elo [data-fecha]:hover { color: var(--t1); }
  @keyframes co-sobe { from { opacity: 0; transform: translateY(12px); } }
  `);

  const ok = (x) => typeof x === "number" && Number.isFinite(x);
  const MULT = ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
  const porExtenso = (n) => MULT[n] || String(n);
  const junta = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
  const nomes = (l, s) => junta(l.map((r) => pil(s, r).sobrenome));
  const pil = (s, cod) => { const r = (s.resultado || []).find((x) => x.cod === cod); return F1.driver(cod, r && r.equipe); };
  const terminou = (r) => r.status === "terminou" && ok(r.pos);
  const relogioTotal = (t) => ok(t) ? `${Math.floor(t / 3600)}h${String(Math.floor(t / 60) % 60).padStart(2, "0")}min${f.num(t % 60, 3).padStart(6, "0")}` : "–";
  const COMPONENTES = { trocas: "trocas de posição", lideranca: "briga pela ponta", disputa: "2º perto do líder", recuperacao: "subida até o top 10", chegada: "chegada apertada" };

  /* ---------- facts taken from the session: every title is built here ---------- */
  function fatos(s) {
    const R = s.resultado, fim = R.filter(terminou), n = (s.lideres || []).length - 1, F = {}, N = s.ultimaVoltaDados || s.voltas;
    const v = pil(s, R[0].cod);
    F.lideranca = n <= 0 ? `${pil(s, (s.lideres[0] || R[0]).cod).sobrenome} liderou as ${N} voltas` : `A ponta mudou de mãos ${n === 1 ? "uma vez" : porExtenso(n) + " vezes"}${s.parcial ? " até a volta " + N : ""}`;
    const sobe = fim.filter((r) => ok(r.grid) && r.grid > 0), mx = Math.max(0, ...sobe.map((r) => r.grid - r.pos)), quem = sobe.filter((r) => r.grid - r.pos === mx).map((r) => r.cod);
    F.subida = mx === 0 ? "Ninguém terminou à frente de onde largou" : quem.length === 1 ? `${nomes(quem, s)} foi quem mais subiu: ${f.plural(mx, "posição", "posições")}`
      : quem.length <= 3 ? `${nomes(quem, s)} subiram ${f.plural(mx, "posição", "posições")} cada` : `${quem.length} pilotos subiram ${f.plural(mx, "posição", "posições")}, e ninguém mais que isso`;
    // Real lead only: laps under neutralization or with either car in the pits say nothing about pace.
    const neutra = (x) => (s.pista || []).some((p) => p.estado !== "chuva" && x >= p.de && x <= p.ate), nosBoxes = (c, x) => (s.pilotos[c].paradas || []).some((p) => p.volta === x || p.volta === x - 1);
    let top = null;
    for (let i = 0; i < N; i++) {
      if (neutra(i + 1)) continue;
      let l = null, g2 = null, c2 = null;
      for (const c in s.pilotos) { const p = s.pilotos[c]; if (p.pos[i] === 1) l = c; else if (p.pos[i] === 2 && ok(p.gap[i])) { g2 = p.gap[i]; c2 = c; } }
      if (l && g2 != null && !nosBoxes(l, i + 1) && !nosBoxes(c2, i + 1) && (!top || g2 > top.g)) top = { cod: l, g: g2, volta: i + 1 };
    }
    F.folga = top ? `${pil(s, top.cod).sobrenome} chegou a abrir ${f.num(top.g, 1)}\u00a0s na volta ${top.volta}` : "Diferença para quem liderava";
    const conta = {}; for (const r of fim) conta[r.paradas] = (conta[r.paradas] || 0) + 1;
    const [modo, q] = Object.entries(conta).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || [0, 0];
    const vez = +modo === 0 ? "não parou nos boxes" : +modo === 1 ? "parou uma vez" : `parou ${porExtenso(+modo)} vezes`;
    const naVermelha = fim.filter((r) => !r.paradas && ((s.pilotos[r.cod] || {}).paradas || []).some((x) => x.tipo === "vermelha")).length;
    F.paradas = +modo === 0 && naVermelha === q ? `${q} de ${fim.length} pilotos só trocaram pneus na bandeira vermelha` : q === fim.length ? (+modo ? `Todo mundo ${vez}` : "Ninguém trocou pneus com a corrida valendo") : q > fim.length / 2 ? `A maioria ${vez}: ${q} de ${fim.length} pilotos` : `A corrida se dividiu: ${q} de ${fim.length} ${+modo === 0 ? "não pararam" : +modo === 1 ? "pararam uma vez" : `pararam ${porExtenso(+modo)} vezes`}`;
    // Ranked again among those who finished, so both sides of the chart count the same cars.
    const rit = fim.filter((r) => ok(r.posRitmo)).sort((a, b) => a.posRitmo - b.posRitmo).map((r, i) => ({ cod: r.cod, equipe: r.equipe, pos: r.pos, posRitmo: i + 1 })), prim = rit[0], doVencedor = rit.find((r) => r.pos === 1);
    if (rit.length > 5 && rit.length >= fim.length * 0.8) {
      F.rit = rit;
      if (doVencedor && doVencedor.posRitmo > 1) F.ritmo = `${v.sobrenome} venceu com o ${f.ord(doVencedor.posRitmo)} melhor ritmo de quem terminou`;
      else if (rit.length < fim.length) F.ritmo = prim.pos === 1 ? `${v.sobrenome} teve o melhor ritmo e venceu` : `${pil(s, prim.cod).sobrenome} teve o melhor ritmo e chegou em ${f.ord(prim.pos)}`;
      else { const d = rit.reduce((a, b) => Math.abs(b.posRitmo - b.pos) > Math.abs(a.posRitmo - a.pos) ? b : a), k = d.posRitmo - d.pos;
        F.ritmo = k === 0 ? "Cada um chegou onde o ritmo mandava" : `${pil(s, d.cod).sobrenome} chegou ${f.plural(Math.abs(k), "posição", "posições")} ${k > 0 ? "à frente" : "atrás"} do próprio ritmo`; }
    }
    F.und = s.undercuts || [];
    return F;
  }
  function trocas(s) {
    const T = {}, D = {}, par = (s.trocas && s.trocas.pares) || [];
    for (const p of par) {
      (T[p.de] ||= { cod: p.de, fez: 0, foi: 0 }).fez++; (T[p.para] ||= { cod: p.para, fez: 0, foi: 0 }).foi++;
      const k = [p.de, p.para].sort().join("-"); (D[k] ||= []).push(p);
    }
    return { total: par.length, quem: Object.values(T).sort((a, b) => b.fez - a.fez || a.foi - b.foi), duelos: Object.values(D).filter((l) => l.length > 1).sort((a, b) => b.length - a.length || Math.min(...a.map((x) => x.pos)) - Math.min(...b.map((x) => x.pos))).slice(0, 3) };
  }

  /* ---------- race or sprint ---------- */
  function painelCorrida(el, d, s, ctx, sprint) {
    const F = fatos(s), T = trocas(s), R = s.resultado, N = s.ultimaVoltaDados || s.voltas, grupo = sprint ? "sprint" : "corrida", momento = sprint ? null : d.voltaMomento;
    const circ = F1.data.circuitos[d.gp], v = pil(s, R[0].cod), parou = R.some((r) => r.paradas > 0) && !sprint, nome = sprint ? "sprint" : "corrida";
    const avisos = sprint ? [] : (d.avisos || []).filter((a) => !/disputado/i.test(a)), relogio = avisos.filter((a) => /relógio/i.test(a)), gerais = avisos.filter((a) => !/relógio/i.test(a));
    const vel = {}; for (const r of R) if (ok(r.melhorVolta) && (!vel.t || r.melhorVolta < vel.t)) { vel.t = r.melhorVolta; vel.c = r.cod; }
    const certo = F.und.filter((u) => u.ganhou).length, max = Math.max(1, ...T.quem.map((q) => Math.max(q.fez, q.foi))), lista = T.quem.filter((q) => q.fez > 0).slice(0, 8);
    const mais = lista.filter((q) => q.fez === (lista[0] || {}).fez);
    const pneus = (cod) => { const p = s.pilotos[cod]; return p && p.stints ? p.stints.filter((t) => t.pneu) : []; };
    const linha = (r) => {
      const p = pil(s, r.cod), fora = r.status !== "terminou", volta = ok(r.voltas) ? r.voltas : null, g = r.largouDoBox ? null : r.grid;
      const atras = r.status === "nao_largou" ? "não largou" : r.status === "desclassificado" ? "desclassificado" : fora ? "abandonou, volta " + ((volta || 0) + 1) : r.pos === 1 ? relogioTotal(r.tempo) : ok(r.atras) ? f.dif(r.atras) : r.voltasAtras ? "+" + f.plural(r.voltasAtras, "volta", "voltas") : "–";
      return h`<tr data-team="${p.equipe}"${fora ? F1.raw(' class="co-fora"') : ""}><td class="pos" data-v="${r.pos || 99}">${r.pos || "–"}</td><th scope="row" class="fixa">${ui.eq(r.cod, p.equipe)}<a href="${p.href}">${p.sobrenome}</a></th><td class="so-largo fraco">${p.time.nome}</td>
        <td class="n" data-v="${ok(r.grid) ? r.grid : 99}">${r.largouDoBox ? "box" : ok(r.grid) ? f.ord(r.grid) : "–"}${terminou(r) && ok(g) && g > 0 ? ui.delta(g - r.pos) : null}</td>
        <td class="n${fora ? " fim" : ""}" data-v="${r.pos || 99}">${atras}</td>
        <td class="n${r.cod === vel.c ? " melhor" : ""}" data-v="${ok(r.melhorVolta) ? r.melhorVolta : 9e3}">${f.volta(r.melhorVolta)}</td>
        <td class="n fraco" data-v="${ok(r.melhorVoltaN) ? r.melhorVoltaN : 999}">${ok(r.melhorVoltaN) ? r.melhorVoltaN : "–"}</td>
        ${!sprint && h`<td class="n">${r.status === "nao_largou" ? "–" : r.paradas}</td>`}<td><span class="co-pneus">${pneus(r.cod).map((t) => ui.pneu(t.pneu, t.novo === false))}</span></td>
        <td class="n${ok(r.naLinha) && ok(r.pos) && r.naLinha !== r.pos && !fora ? "" : " fraco"}" data-v="${ok(r.naLinha) ? r.naLinha : 99}">${ok(r.naLinha) && !fora ? f.ord(r.naLinha) : "–"}</td>
        <td class="n" data-v="${r.punicao || 0}">${r.punicao ? "+" + f.num(r.punicao, 0) + " s" : h`<span class="fraco">–</span>`}</td><td class="n" data-v="${r.pontos || 0}">${r.pontos ? h`<b>${f.pontos(r.pontos)}</b>` : h`<span class="fraco">0</span>`}</td></tr>`;
    };
    const pun = R.filter((r) => ok(r.naLinha) && ok(r.pos) && terminou(r) && r.punicao && r.naLinha < r.pos), perdeu = pun.sort((a, b) => (b.pos - b.naLinha) - (a.pos - a.naLinha))[0], abn = R.filter((r) => r.status === "abandonou").length;
    const nl = R.filter((r) => r.status === "nao_largou").length, chegaram = R.filter(terminou).length;
    const tituloTab = perdeu ? `${pil(s, perdeu.cod).sobrenome} cruzou em ${f.ord(perdeu.naLinha)} e, com a punição, ficou em ${f.ord(perdeu.pos)}` : abn + nl === 0 ? "Todo mundo que largou chegou ao fim" : `${chegaram} dos ${R.length} inscritos receberam a bandeirada`;

    F1.render(el, h`
      ${gerais.length > 0 && h`<div class="co-aviso">${gerais.map((a) => h`<p class="nota"><b>Atenção.</b> ${a}</p>`)}</div>`}
      <section class="sec sec--larga"><div class="sec__cab sec__cab--linha"><h2>${F.lideranca}</h2>
        <p>Cada carro é um rastro de luz no traçado real. Escolha um carro para seguir; tocar numa volta dos gráficos ou num fato da lista leva o replay até lá.</p></div>
        <div class="co-replay" data-adia="replay" style="--alt:46rem"></div></section>

      <section class="sec ${sprint ? "" : "co-duas"}"><div class="sec__cab sec__cab--linha"><h2>${s.momentos.length > 6 ? `A ${nome} em ${s.momentos.length} fatos` : `O que aconteceu na ${nome}`}</h2><p>Toque para ver o momento no replay.</p></div>
        <ol class="co-fatos">${s.momentos.map((m) => h`<li data-team="${m.cods && m.cods[0] ? pil(s, m.cods[0]).equipe : null}"><button type="button" data-volta="${m.volta}" data-tipo="${m.tipo}"><b><span class="sr">Volta </span>${m.volta}</b><span>${m.texto}</span></button></li>`)}</ol></section>

      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${F.subida}</h2><p>Posição a cada volta, da largada à bandeirada. O fundo marca safety car, bandeira vermelha e pista molhada.</p></div>
        <div data-adia="posicoes" style="--alt:38rem"></div></section>

      <section class="sec sec--lado"><div class="sec__cab"><h2>${F.folga}</h2><p>Segundos atrás de quem liderava em cada volta. Linhas que se juntam mostram um safety car ou uma aproximação.</p>
        ${relogio.map((a) => h`<p class="nota">${a}</p>`)}${s.margemSobSC && h`<p class="nota">A ${nome} terminou sob safety car: a diferença final não veio de disputa.</p>`}${s.parcial && h`<p class="nota">O gráfico para na volta ${N}. A diferença oficial na chegada foi de ${f.num(s.margem, 3)} s.</p>`}</div>
        <div data-adia="gap" style="--alt:34rem"></div></section>

      ${parou && h`<section class="sec"><div class="sec__cab sec__cab--linha"><h2>${F.paradas}</h2><p>${pneus(R[0].cod).length > 0 && h`${v.sobrenome} venceu com ${junta(pneus(R[0].cod).map((t) => ui.pneuNome(t.pneu).toLowerCase()))}. `}${R.some((r) => s.pilotos[r.cod] && (s.pilotos[r.cod].paradas || []).some((x) => x.tipo === "vermelha")) && "Troca feita com a corrida parada pela bandeira vermelha não conta como parada. "}${F.und.length > 0 && `Trocar pneus em volta diferente do rival para passá-lo deu certo em ${certo} de ${F.und.length} ${F.und.length === 1 ? "tentativa" : "tentativas"}.`}</p></div>
        <div data-adia="estrategia" style="--alt:36rem"></div></section>`}

      ${F.ritmo && h`<section class="sec sec--lado sec--inversa"><div class="sec__cab"><h2>${F.ritmo}</h2><p>À esquerda, a ordem de quem terminou pelo ritmo em voltas limpas, já descontados pneu e combustível. À direita, a chegada. Linha que sobe ganhou mais do que o ritmo dava: estratégia, largada ou sorte.</p></div>
        <div data-adia="ritmo" style="--alt:34rem"></div></section>`}

      ${lista.length > 0 && h`<section class="sec"><div class="sec__cab sec__cab--linha"><h2>${mais.length === 1 ? `${nomes([mais[0].cod], s)} foi quem mais passou: ${f.plural(mais[0].fez, "vez", "vezes")}` : mais.length <= 3 ? `${nomes(mais.map((q) => q.cod), s)} passaram ${f.plural(mais[0].fez, "vez", "vezes")} cada` : f.plural(T.total, "troca de posição em pista", "trocas de posição em pista")}</h2>
        <p>${f.plural(T.total, "troca de posição", "trocas de posição")} em pista, sem contar paradas, abandonos e safety car.</p></div>
        <div class="colunas ${T.duelos.length ? "colunas--desiguais" : ""}"><ul class="co-troca"><li class="co-troca__cab" aria-hidden="true"><b></b><span>foi passado</span><span>passou</span></li>
          ${lista.map((q) => { const p = pil(s, q.cod); return h`<li data-team="${p.equipe}"><a href="${p.href}">${ui.eq(q.cod, p.equipe)}${p.sobrenome}</a><span class="foi" style="--v:${q.foi / max}">${q.foi}<i></i><span class="sr">vezes passado</span></span><span style="--v:${q.fez / max}">${q.fez}<i></i><span class="sr">vezes passou</span></span></li>`; })}</ul>
          ${T.duelos.length > 0 && h`<div class="pilha"><h3>${T.duelos[0].length > 2 ? "Os duelos que foram e voltaram" : "Quem trocou de posição mais de uma vez"}</h3><ol class="co-duelos">${T.duelos.map((l) => { const a = pil(s, l[0].de), b = pil(s, l[0].para), vs = [...new Set(l.map((x) => x.volta))].sort((x, y) => x - y);
            return h`<li><span class="rostos"><img data-team="${a.equipe}" src="${a.rosto}" alt="" loading="lazy"><img data-team="${b.equipe}" src="${b.rosto}" alt="" loading="lazy"></span><div><b>${a.sobrenome} e ${b.sobrenome}, ${l.length} vezes</b><p>${vs.length === 1 ? "Na volta " + vs[0] : vs.length > 4 ? `Entre as voltas ${vs[0]} e ${vs[vs.length - 1]}` : "Nas voltas " + junta(vs)}</p></div></li>`; })}</ol></div>`}</div></section>`}

      <section class="sec"><div class="sec__cab"><h2>${tituloTab}</h2></div><div class="rolagem"><table class="tempos co-tab"><caption>${s.parcial ? "Resultado oficial. Melhor volta e pneus vão só até a volta " + N + ", e a ordem na linha não foi registrada." : "Roxo é a volta mais rápida da " + nome + ". Na linha é a ordem em que cruzaram, antes das punições."} O triângulo mostra posições ganhas ou perdidas desde a largada.</caption>
        <thead><tr><th class="pos"><button>Pos</button></th><th class="fixa">Piloto</th><th class="so-largo">Equipe</th><th class="n"><button>Largada</button></th><th class="n">Tempo</th><th class="n"><button>Melhor volta</button></th><th class="n"><button>Na volta</button></th>${!sprint && h`<th class="n"><button>Paradas</button></th>`}<th>Pneus</th><th class="n"><button>Na linha</button></th><th class="n"><button>Punição</button></th><th class="n"><button>Pontos</button></th></tr></thead>
        <tbody>${R.map(linha)}</tbody></table></div></section>
      <div class="co-elo" hidden><span></span><button type="button" class="co-link" data-vai>Ver no replay</button><button type="button" data-fecha aria-label="Fechar">×</button></div><div data-sonda hidden></div>`);

    F1.ordenavel(el.querySelector(".co-tab"));

    /* ---------- replay <-> charts ---------- */
    const mapas = {}, elo = el.querySelector(".co-elo"), fato = [...el.querySelectorAll(".co-fatos button")], palco = el.querySelector('[data-adia="replay"]');
    let rp = null, cur = null, atual = null;
    // A hidden member of the chart group hears every cursor move, so a click knows its lap without touching chart internals.
    const sonda = C.linhas(el.querySelector("[data-sonda]"), { series: [{ id: R[0].cod, valores: [0, 0] }] }, { grupo, tabela: false, ajuda: false, altura: 40, entrada: false });
    sonda.recebe = (m) => { if ("cur" in m && m.cur != null) cur = m.cur; };
    const pinta = (g, k) => { if (k === "estrategia" || k === "ritmo") return; atual != null ? g.marcador(atual, "Replay: volta " + atual) : momento && g.marcador(momento, "Momento decisivo"); };
    const marca = (volta) => {
      atual = volta;
      for (const k in mapas) { pinta(mapas[k], k); if (k === "estrategia") mapas[k].recebe({ cur: volta }); }
      let m = null; for (const b of fato) if (+b.dataset.volta <= volta) m = b;
      for (const b of fato) b === m ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current");
    };
    const leva = (volta, rola) => {
      volta = Math.max(1, Math.min(N, Math.round(volta)));
      if (!rp) monta(palco);
      rp.parar(); rp.irParaVolta(volta); marca(volta);
      if (rola) { elo.hidden = true; palco.scrollIntoView({ block: "start", behavior: F1.reduzido() ? "instant" : "smooth" }); if (!F1.reduzido()) rp.tocar(); F1.anunciar("Replay na volta " + volta); }
      else { elo.hidden = false; elo.querySelector("span").textContent = "Volta " + volta; }
    };
    ctx.on(elo, "click", (e) => { if (e.target.closest("[data-vai]")) leva(atual, true); else if (e.target.closest("[data-fecha]")) elo.hidden = true; });
    for (const b of fato) ctx.on(b, "click", () => leva(+b.dataset.volta, true));

    const FAZ = {
      replay: (x) => { rp = F1.replay(x, { sessao: s, circuito: circ, gp: d, aoVolta: marca, aoCarro: (cod) => { for (const k in mapas) mapas[k].destacar(cod); } }); },
      posicoes: (x) => C.posicoes(x, s, { grupo }),
      gap: (x) => C.linhas(x, C.deSessao(s, "gap"), { grupo, inverter: true, min: 0, teto: 90, rotuloY: "Segundos atrás do líder", titulo: "Diferença para o líder", formato: (q) => f.num(q, 0), formatoDica: (q) => f.dif(q) + " s" }),
      estrategia: (x) => C.estrategia(x, s, { grupo }),
      ritmo: (x) => C.ligacao(x, F.rit.map((r) => ({ id: r.cod, equipe: r.equipe, de: r.posRitmo, ate: r.pos })), { rotulos: ["Por ritmo", "Chegada"], destaque: 4 }),
    };
    function monta(x) {
      const k = x.dataset.adia; if (x.dataset.pronto != null) return;
      io.unobserve(x); x.dataset.pronto = "";
      const g = FAZ[k](x);
      if (k === "replay") return;
      mapas[k] = g; pinta(g, k); if (atual != null && k === "estrategia") g.recebe({ cur: atual });
      if (k === "ritmo") return;
      let ini = null;
      ctx.on(x, "pointerdown", (e) => { ini = [e.clientX, e.clientY]; });
      ctx.on(x, "click", (e) => { if (e.target.closest("button, summary, table, a") || cur == null || cur < 1 || !ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 6) return; leva(cur); });
      ctx.on(x, "keydown", (e) => { if (e.key === "Enter" && !e.target.closest("button, summary, a") && cur >= 1) leva(cur); });
    }
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) monta(e.target); }, { rootMargin: "500px 0px" });
    for (const x of el.querySelectorAll("[data-adia]")) io.observe(x);
    ctx.aoSair(() => io.disconnect());
    return { sair() { if (rp) rp.parar(); elo.hidden = true; }, leva };
  }

  /* ---------- qualifying ---------- */
  function painelQuali(el, d, ctx) {
    const Q = d.quali, R = Q.resultado, com = R.filter((r) => ok(r.melhor)), a = com[0], b = com[1], pa = F1.driver(a.cod, a.equipe), eq = Object.fromEntries(R.map((r) => [r.cod, r.equipe])), P = (c) => F1.driver(c, eq[c]);
    const S = Q.melhoresSetores.map((x) => x.tempo);
    // Purple is the best sector of the session. Green and yellow compare each driver with that mark: own strongest and own weakest sector.
    const cor = (r) => { const t = r.setores || []; if (!t.every(ok) || t.length < 3) return ["", "", ""]; const p = t.map((x, i) => x / S[i]), mn = Math.min(...p), mx = Math.max(...p); return p.map((x, i) => t[i] <= S[i] ? "melhor" : x === mn ? "pessoal" : x === mx ? "lento" : ""); };
    const muda = R.filter((r) => ok(r.gridReal) && r.gridReal !== r.pos), pior = muda.filter((r) => ok(r.pos) && ok(r.melhor) && r.gridReal > r.pos).sort((x, y) => (y.gridReal - y.pos) - (x.gridReal - x.pos))[0];
    const fase = (k) => {
      const l = R.filter((r) => ok(r["q" + k])).map((r) => ({ cod: r.cod, t: r["q" + k], cai: r.caiuEm === k })).sort((x, y) => x.t - y.t); if (l.length < 2) return null;
      const t0 = l[0].t, c = Q.corte["q" + k], med = l[Math.floor(l.length * 0.8)].t - t0, lim = Math.min(l[l.length - 1].t - t0, Math.max(med * 1.9, 0.4)), x = (t) => Math.min(1, (t - t0) / (lim || 1));
      const seg = l[1], cc = c && l.find((z) => z.cod === c.cod), cs = c && l.find((z) => z.cod === c.salvo), xc = cc && cs ? (x(cc.t) + x(cs.t)) / 2 : null;
      return h`<div class="co-regua__f"><b>Q${k}</b><div class="co-regua__e">
        ${xc != null && h`<em style="--x:${xc}"></em><span ${xc > 0.45 ? F1.raw("data-fim ") : ""}style="--x:${xc}">${P(c.cod).sobrenome} caiu por ${f.num(c.margem, 3)} s<small>${P(c.salvo).sobrenome} passou</small></span>`}
        ${k === 3 && h`<span style="--x:0">${P(l[0].cod).sobrenome}, ${f.volta(l[0].t)}<small>${P(seg.cod).sobrenome} a ${f.num(seg.t - t0, 3)} s</small></span>`}
        ${l.map((z, i) => { const p = P(z.cod); return h`<a href="${p.href}" data-team="${p.equipe}"${p.traco ? F1.raw(" data-traco") : ""}${z.cai ? F1.raw(" data-cai") : ""}${i === 0 ? F1.raw(" data-um") : ""} style="--x:${x(z.t)}" tabindex="-1" aria-hidden="true" data-dica="${p.sobrenome}: ${f.volta(z.t)}${i ? ", " + f.dif(z.t - t0) + " s" : ", o mais rápido do Q" + k}${x(z.t) === 1 && z.t - t0 > lim ? " (fora da escala)" : ""}"></a>`; })}</div></div>`;
    };
    const corta = (r, i) => { const n = R[i + 1]; if (!n || !n.caiuEm || n.caiuEm === r.caiuEm) return null; const c = Q.corte["q" + n.caiuEm];
      return h`<tr class="co-sep"><td colspan="13">Daqui para baixo, fora no Q${n.caiuEm}. ${c && `${P(c.cod).sobrenome} ficou a ${f.num(c.margem, 3)} s de ${P(c.salvo).sobrenome}.`}</td></tr>`; };
    const cel = (r, k) => h`<td class="n${r.caiuEm === k ? "" : ok(r["q" + k]) ? "" : " fraco"}">${f.volta(r["q" + k])}</td>`;
    F1.render(el, h`
      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${pa.sobrenome} foi o mais rápido por ${f.num(b.atras, 3)}\u00a0s</h2><p>${Q.nota && Q.nota + " "}Cada risco é a melhor volta de um piloto na fase. Quanto mais à direita, mais lento.</p></div>
        <div class="co-regua">${[1, 2, 3].map(fase)}</div></section>
      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${pior && pior.gridReal - pior.pos > 1 ? `${P(pior.cod).sobrenome} fez o ${f.ord(pior.pos)} tempo e largou em ${f.ord(pior.gridReal)}` : muda.length ? `${f.plural(muda.length, "piloto largou", "pilotos largaram")} fora da ordem dos tempos` : "O grid foi exatamente a ordem dos tempos"}</h2>
        <p>Setores da melhor volta. <span class="melhor">Roxo</span> é o melhor setor de toda a classificação. <span class="pessoal">Verde</span> é o setor mais forte de cada piloto e <span class="lento">amarelo</span> o mais fraco, comparados com o melhor da sessão.</p></div>
        <div class="rolagem"><table class="tempos co-tab"><caption>Melhores setores: ${junta(Q.melhoresSetores.map((x, i) => `${P(x.cod).sobrenome} no ${i + 1}º (${f.num(x.tempo, 3)} s)`))}. Eles podem ser de uma volta que não foi a melhor do piloto.</caption>
        <thead><tr><th class="pos">Pos</th><th class="fixa">Piloto</th><th class="so-largo">Equipe</th><th class="n">Q1</th><th class="n">Q2</th><th class="n">Q3</th><th class="n">Atrás</th><th class="n">Setor 1</th><th class="n">Setor 2</th><th class="n">Setor 3</th><th class="n">Radar</th><th>Pneu</th><th class="n">Largou</th></tr></thead>
        <tbody>${R.map((r, i) => { const p = P(r.cod), k = cor(r), res = d.corrida.resultado.find((x) => x.cod === r.cod) || {}; return h`<tr data-team="${p.equipe}"><td class="pos">${r.pos || "–"}</td><th scope="row" class="fixa">${ui.eq(r.cod, p.equipe)}<a href="${p.href}">${p.sobrenome}</a></th><td class="so-largo fraco">${p.time.nome}</td>${cel(r, 1)}${cel(r, 2)}${cel(r, 3)}
          <td class="n">${ok(r.melhor) ? r.cod === a.cod ? h`<span class="fraco">–</span>` : f.dif(r.atras) : "sem tempo"}</td>${[0, 1, 2].map((j) => h`<td class="n ${k[j]}">${r.setores && ok(r.setores[j]) ? f.num(r.setores[j], 3) : "–"}</td>`)}
          <td class="n fraco">${ok(r.vmax) ? f.num(r.vmax, 0) + " km/h" : "–"}</td><td>${r.pneu ? ui.pneu(r.pneu) : h`<span class="fraco">–</span>`}</td><td class="n${r.gridReal === r.pos ? " fraco" : ""}">${res.status === "nao_largou" ? "não largou" : res.largouDoBox ? "do box" : ok(r.gridReal) ? h`${f.ord(r.gridReal)}${r.gridReal !== r.pos && ok(r.pos) ? ui.delta(r.pos - r.gridReal) : null}` : "–"}</td></tr>${corta(r, i)}`; })}</tbody></table></div></section>`);
    return { sair() {} };
  }

  F1.page("corrida", {
    title: (gp) => { const g = F1.gp(gp); return g ? g.nome : "Corrida"; },
    load: (gp) => ["gp-" + gp, "circuitos"],
    render(root, gp, ctx) {
      const g = F1.gp(gp), d = F1.data["gp-" + gp];
      if (!g || !d) ctx.naoEncontrado();
      const s = d.corrida, R = s.resultado, v = pil(s, R[0].cod), pod = R.filter((r) => r.pos && r.pos <= 3), gps = F1.data.base.gps, i = gps.indexOf(g), viz = (x) => x && { href: "#corrida-" + x.gp, rotulo: `Etapa ${x.etapa}`, titulo: x.nomeCurto || x.nome };
      ctx.equipe(v.equipe);
      const local = (d.avisos || []).filter((a) => /disputado/i.test(a)), conta = (e) => (s.pista || []).filter((p) => p.estado === e).length, pv = pil(s, R[1].cod);
      const sin = { sc: conta("sc"), vsc: conta("vsc"), vermelha: conta("vermelha"), molhada: conta("chuva") > 0, sprint: !!d.sprint };
      const comp = Object.entries(COMPONENTES).filter(([k]) => ok((d.componentes || {})[k])), palavra = Math.max(...d.nomeCurto.split(" ").map((x) => x.length));
      const rot = { quali: F1.driver(d.quali.resultado[0].cod, d.quali.resultado[0].equipe).sobrenome + " na frente" };
      const sessoes = [["corrida", "Corrida", d.voltas + " voltas"], d.sprint && ["sprint", "Sprint", `${pil(d.sprint, d.sprint.resultado[0].cod).sobrenome} venceu`], ["quali", "Classificação", rot.quali]].filter(Boolean);
      F1.render(root, h`
        <header class="co-heroi"><div class="co-heroi__miolo"><svg class="co-pista" viewBox="0 0 900 640" aria-hidden="true"></svg>
          <div class="co-heroi__texto"><p class="co-meta">${f.dataLonga(d.data)}, ${d.cidade}${d.circuito && F1.slug(d.circuito) !== F1.slug(d.cidade) ? h`, ${d.circuito}` : null}</p>
            <h1 style="--n:${Math.max(palavra, 6)}"><span class="sr">Grande Prêmio: </span>${d.nomeCurto}</h1><p class="co-manchete">${d.manchete}</p>
            <div class="co-momento">${ok(d.voltaMomento) ? h`<b><small>volta</small>${d.voltaMomento}</b>` : h`<b></b>`}<p>${d.momento}</p>${ok(d.voltaMomento) && h`<button type="button" class="co-link" data-decisivo>Ver esse momento no replay</button>`}</div></div>
          <ol class="co-podio" aria-label="Pódio">${[1, 0, 2].map((k) => pod[k]).filter(Boolean).map((r) => { const p = pil(s, r.cod); return h`<li data-team="${p.equipe}"><a href="${p.href}"><img src="${p.foto}" alt=""><span>${f.ord(r.pos)}<b>${p.sobrenome}</b></span></a></li>`; })}</ol></div>
          <div class="co-faixa">
            <div><div class="co-num">${f.num(s.margem, 3)}<small>s</small></div><p>${s.margemSobSC ? `de ${v.sobrenome} para ${pv.sobrenome}, em chegada sob safety car: a distância não veio de disputa.` : `de ${v.sobrenome} para ${pv.sobrenome} na chegada.`}</p></div>
            <div class="co-nota"><div><div class="co-num">${f.num(d.nota, 1)}<small>de 10</small></div><p>nota de movimento</p></div>
              <ul>${comp.map(([k, t]) => h`<li data-dica="${d.componentes[k] >= 1 ? "A mais alta das 23 corridas" : d.componentes[k] <= 0 ? "Entre as mais baixas do ano" : `Acima de ${f.pct(d.componentes[k], 0)} das corridas do ano`}"><span>${t}</span><i style="--v:${d.componentes[k]}"></i><span class="sr">${f.pct(d.componentes[k], 0)}</span></li>`)}</ul></div>
            <div class="co-clima">${F1.corridas.sinais(sin, "corrida sem interrupção")}<p>${d.clima.frase}</p>${local.map((a) => h`<p class="nota">${a}</p>`)}</div></div>
        </header>
        <div class="co-abas"><div class="abas" aria-label="Sessão">${sessoes.map(([k, t, x]) => h`<button type="button" role="tab" id="co-aba-${k}" aria-controls="co-${k}">${t}<small>${x}</small></button>`)}</div></div>
        ${sessoes.map(([k]) => h`<div class="co-painel" id="co-${k}"></div>`)}
        ${ui.sequencia(viz(gps[i - 1]), viz(gps[i + 1]))}`);
      F1.corridas.pista(root.querySelector(".co-pista"), F1.data.circuitos[gp], 5)(2800);

      const feito = {}; let aberto = null, pronto = false;
      const abas = F1.abas(root.querySelector(".abas"), { aoMudar(id) {
        const k = id.slice(3), el = document.getElementById(id);
        if (aberto && aberto !== k) feito[aberto].sair();
        aberto = k;
        if (!feito[k]) feito[k] = k === "quali" ? painelQuali(el, d, ctx) : painelCorrida(el, d, k === "sprint" ? d.sprint : s, ctx, k === "sprint");
        const topo = root.querySelector(".co-abas");
        if (pronto && topo.getBoundingClientRect().top <= parseFloat(getComputedStyle(topo).top) + 1) el.scrollIntoView({ block: "start", behavior: "instant" });
        pronto = true;
      } });
      const dec = root.querySelector("[data-decisivo]");
      if (dec) ctx.on(dec, "click", () => { abas.ir("co-corrida"); feito.corrida.leva(d.voltaMomento, true); });
    },
  });
})();

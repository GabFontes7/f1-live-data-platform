/* Pages #equipes and #equipe-<slug>. Data: equipes, equipe-<slug>. */
(function () {
  "use strict";
  const { h, f, ui } = F1, C = F1.chart, raw = F1.raw;
  const LAP = 5000; // metres of the reference lap used to turn a pace gap into a distance
  const metros = (g) => (g == null ? null : LAP * g / (1 + g));
  const ok = (v) => v != null && Number.isFinite(+v);
  const media = (a) => { const v = a.filter(ok); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const lista = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  const nomeGP = (gp) => { const g = F1.gp(gp); return g ? g.nome : gp; };
  const emGP = (gp) => nomeGP(gp).replace(/^GP d/, "GP d");
  const NUM = ["zero", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze"];
  const maiusc = (s) => s[0].toUpperCase() + s.slice(1);
  const etapasSecas = (E) => (F1.data.base.gps || []).map((g) => g.etapa).filter((e) => !(E.molhadas || []).includes(e));

  F1.css("equipes", `
  @property --g { syntax: "<number>"; inherits: true; initial-value: 0; }
  @property --l { syntax: "<number>"; inherits: true; initial-value: 0; }
  .eqp-ab { margin-top: clamp(1.2rem, 3vw, 2.4rem); gap: var(--e3); }
  .eqp-ab h1 { max-width: none; font-size: clamp(2.1rem, 1.2rem + 3.6vw, 4.2rem); }
  .eqp-ctl { display: flex; flex-wrap: wrap; gap: var(--e3) var(--e6); align-items: end; }
  .eqp-ctl p { flex: 1 1 26rem; font-size: 1.1rem; min-height: 3.1em; }
  .eqp-reta { --pista: clamp(3rem, 5.8svh, 4rem); --nome: 8.4rem; --fim: 7.6rem; --carro: min(17.5vw, calc(var(--pista) * 4.1));
    --vao: calc(100% - var(--fim) - var(--nome) - var(--carro)); position: relative; width: min(100% - 2 * var(--goteira), 104rem); margin: var(--e5) auto 0; padding-top: 1.8rem; }
  .eqp-pistas { position: relative; height: calc(11 * var(--pista)); }
  .eqp-regua i { position: absolute; top: 1.6rem; bottom: 0; right: calc(var(--fim) + var(--r) * var(--vao)); border-right: 1px solid #ffffff14; }
  .eqp-regua i::before { content: attr(data-m); position: absolute; right: 0; top: -1.6rem; translate: 50% 0; font: 500 .82rem/1.4rem var(--f-titulo); font-style: normal; color: var(--t3); white-space: nowrap; }
  .eqp-regua i:first-child { border-right: 2px solid var(--t1); box-shadow: 6px 0 26px #fff5; }
  .eqp-regua i:first-child::before { color: var(--t1); }
  .eqp-lane { position: absolute; inset: 0 0 auto; height: var(--pista); translate: 0 calc(var(--l) * var(--pista)); text-decoration: none; display: block;
    border-bottom: 1px solid #ffffff0d; --dir: calc(var(--fim) + var(--g) * var(--vao)); transition: --g 1.15s cubic-bezier(.3, .9, .25, 1), --l .9s var(--curva), opacity var(--d2); }
  .eqp-lane b { position: absolute; left: 0; top: 50%; translate: 0 -50%; z-index: 2; font: 650 1.12rem/1.1 var(--f-titulo); font-stretch: 100%; white-space: nowrap; }
  .eqp-lane b small { display: inline-block; width: 1.9rem; color: var(--t3); font: 600 .95rem/1 var(--f-titulo); font-variant-numeric: tabular-nums; }
  .eqp-lane img { position: absolute; right: var(--dir); bottom: 9%; width: var(--carro); height: auto; max-height: 92%; object-fit: contain; object-position: right bottom; z-index: 1; filter: drop-shadow(0 6px 5px #000c); }
  .eqp-luz { position: absolute; left: var(--nome); right: calc(var(--dir) + var(--carro) * .93); top: 22%; bottom: 20%; overflow: hidden; mask: linear-gradient(90deg, transparent, #000 85%);
    background: linear-gradient(var(--team), var(--team)) 0 12% / 100% 3px no-repeat, linear-gradient(color-mix(in oklab, var(--team) 60%, transparent), color-mix(in oklab, var(--team) 60%, transparent)) 0 52% / 100% 1px no-repeat,
      linear-gradient(color-mix(in oklab, var(--team) 40%, #fff), var(--team)) 0 94% / 100% 2px no-repeat, linear-gradient(transparent, color-mix(in oklab, var(--team) 16%, transparent), transparent); }
  .eqp-luz::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 150px, #ffffff2e 210px, transparent 260px); animation: eqp-corre 1.5s linear infinite; }
  @keyframes eqp-corre { from { translate: 0; } to { translate: -260px; } }
  .eqp-luz::after { right: -260px; }
  .eqp-falta { position: absolute; right: var(--fim); width: calc(var(--g) * var(--vao)); top: 74%; border-top: 1px dashed color-mix(in oklab, var(--team) 55%, transparent); }
  .eqp-gap { white-space: nowrap; position: absolute; right: calc(var(--dir) - var(--fim)); width: var(--fim); padding-left: .7rem; top: 50%; translate: 0 -56%; z-index: 2; font: 700 1.2rem/1 var(--f-titulo); font-stretch: 108%; font-variant-numeric: tabular-nums; }
  .eqp-gap span { background: var(--asfalto); padding: .15rem .35rem; margin-left: -.1rem; }
  .eqp-gap small { color: var(--t2); font-size: .82rem; font-weight: 500; font-stretch: 90%; margin-left: .3rem; }
  .eqp-lane:hover { background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--team) 14%, transparent)); }
  .eqp-pistas:hover .eqp-lane:not(:hover) { opacity: .5; }
  .eqp-reta + .nota { width: min(100% - 2 * var(--goteira), var(--largura)); max-width: none; margin: var(--e5) auto 0; }
  @media (max-width: 760px) {
    .eqp-regua i:nth-child(even)::before { content: none; }
    .eqp-reta { --nome: 0rem; --fim: 3.7rem; --carro: 7.6rem; --pista: 3.55rem; }
    .eqp-lane b { top: .2rem; translate: none; font-size: .92rem; color: var(--t2); } .eqp-lane b small { width: 1.4rem; font-size: .85rem; }
    .eqp-lane img { bottom: 5%; max-height: 58%; } .eqp-luz { top: 48%; bottom: 10%; } .eqp-falta { top: 82%; }
    .eqp-gap { top: 68%; padding-left: .4rem; font-size: 1.05rem; } .eqp-gap small { display: none; }
    .eqp-ctl p { flex-basis: 100%; min-height: 6em; font-size: 1rem; } .eqp-ctl .segmento { width: 100%; } .eqp-ctl .segmento label { flex: 1; padding: 0 .5rem; }
  }
  .eqp-int { display: grid; }
  .eqp-int > div, .eqp-int > a { display: grid; grid-template-columns: 7.4rem minmax(0, 1fr) 4.6rem; gap: 0 var(--e4); align-items: center; min-height: 2.35rem; text-decoration: none; border-bottom: 1px solid #ffffff0d; font: 600 1rem/1.1 var(--f-titulo); }
  .eqp-int > a:hover { background: #ffffff0a; } .eqp-int > a.eu { background: linear-gradient(90deg, color-mix(in oklab, var(--team) 26%, transparent), transparent); }
  .eqp-int > div { border: 0; color: var(--t2); font-weight: 500; font-size: .85rem; min-height: 1.7rem; }
  .eqp-int > div span { display: flex; justify-content: space-between; grid-column: 2; }
  .eqp-int > a > span:last-child { text-align: right; font-variant-numeric: tabular-nums; }
  .eqp-int [data-neutro] { --team: var(--t3); color: var(--t2); }
  .eqp-tr { position: relative; height: 1.6rem; background: linear-gradient(90deg, #ffffff3d, #ffffff3d) calc(var(--z) * 100%) 0 / 1px 100% no-repeat; }
  .eqp-tr i { position: absolute; left: calc(var(--a) * 100%); width: calc((var(--b) - var(--a)) * 100%); top: calc(50% - 3px); height: 6px; background: color-mix(in oklab, var(--team) 45%, transparent); }
  .eqp-tr u { position: absolute; left: calc(var(--m) * 100% - 2px); width: 4px; top: 15%; bottom: 15%; background: var(--team); box-shadow: 0 0 12px var(--team); }
  @media (max-width: 1100px) { .eqp-int > div span { grid-column: 2 / -1; white-space: nowrap; } }
  @media (max-width: 560px) { .eqp-int > div, .eqp-int > a { grid-template-columns: 6rem minmax(0, 1fr) 3.9rem; gap: 0 .6rem; font-size: .93rem; } }
  .eqp-ab2 { display: grid; }
  .eqp-ab2 a, .eqp-ab2 > div { display: grid; grid-template-columns: minmax(0, 1fr) 8.6rem minmax(0, 1fr); align-items: center; min-height: 2.5rem; text-decoration: none; font: 600 1.02rem/1.1 var(--f-titulo); border-bottom: 1px solid #ffffff0d; }
  .eqp-ab2 > div { color: var(--t2); font-weight: 500; font-size: .95rem; } .eqp-ab2 > div span:first-child { text-align: right; }
  .eqp-ab2 a:hover { background: #ffffff0a; } .eqp-ab2 a > b { text-align: center; font-weight: 600; } .eqp-ab2 > div b { font-weight: 500; }
  .eqp-xs { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 3px; } .eqp-xs i { width: 4px; height: 1.25rem; background: var(--t2); transform: skewX(-18deg); } .eqp-xs span { margin-right: .5rem; }
  .eqp-pd { display: flex; align-items: center; gap: .6rem; } .eqp-pd i { height: 10px; width: calc(var(--v) * (100% - 3rem)); min-width: 1px; background: linear-gradient(90deg, color-mix(in oklab, var(--team) 30%, transparent), var(--team)); }
  .eqp-xs .zero, .eqp-pd .zero { color: var(--t3); }
  @media (max-width: 560px) { .eqp-ab2 a, .eqp-ab2 > div { grid-template-columns: minmax(0, 1.15fr) 6.2rem minmax(0, 1fr); } .eqp-xs i { width: 2px; height: 1rem; } .eqp-xs { gap: 1.5px; flex-wrap: nowrap; padding-right: .3rem; } .eqp-pd { padding-left: .5rem; } }

  .eqq-lead { font: 500 clamp(1.35rem, 1rem + 1.5vw, 2.1rem)/1.3 var(--f-titulo); max-width: 40ch; color: var(--t1); }
  .eqq-par { display: grid; gap: var(--e6) var(--e7); align-items: start; } @media (min-width: 1000px) { .eqq-par { grid-template-columns: 5fr 6fr; } }
  .eqq-div { display: flex; height: 12px; gap: 3px; margin-bottom: var(--e4); } .eqq-div i { flex: var(--v) 0 0; background: linear-gradient(90deg, color-mix(in oklab, var(--team) 40%, transparent), var(--team)); min-width: 2px; }
  .eqq-div i + i { background: repeating-linear-gradient(90deg, var(--team) 0 12px, transparent 12px 16px); }
  .eqq-fins { display: grid; gap: var(--e6) var(--e7); margin-top: var(--e6); } @media (min-width: 800px) { .eqq-fins { grid-template-columns: 1fr 1fr; } }
  .eqq-fins a { text-decoration: none; display: grid; grid-template-columns: auto 1fr; gap: .2rem 1.4rem; align-items: center; } .eqq-fins a:hover h3 { text-decoration: underline; text-decoration-color: var(--team); }
  .eqq-fins b { font: 780 clamp(3rem, 2rem + 3.4vw, 5.2rem)/.9 var(--f-titulo); font-stretch: 118%; font-variant-numeric: tabular-nums; min-width: 1.5ch; } .eqq-fins a:first-child b { color: var(--team); } .eqq-fins a:last-child b { color: var(--t2); }
  .eqq-fins p { color: var(--t2); font-size: var(--tx-s); }
  .eqq-tipo { display: grid; gap: var(--e6); }
  .eqq-tipo > div { display: grid; gap: .3rem; } .eqq-tipo h3 { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; } .eqq-tipo h3 small { color: var(--t2); font-weight: 500; font-size: .95rem; }
  .eqq-reta { position: relative; height: 5.2rem; --carro: clamp(8.5rem, 17vw, 12.5rem); --vao: calc(100% - var(--carro) - .5rem); border-bottom: 1px solid var(--linha); border-right: 2px solid var(--t1); }
  .eqq-reta > i { position: absolute; bottom: 0; right: calc(var(--g) * var(--vao)); width: 2px; height: 1.1rem; background: var(--team); }
  .eqq-reta > img { position: absolute; bottom: 1.3rem; right: calc(var(--g) * var(--vao)); width: var(--carro); }
  .eqq-reta > span { position: absolute; left: 0; bottom: 2rem; height: 2.2rem; right: calc(var(--g) * var(--vao) + var(--carro) * .95); background: linear-gradient(90deg, transparent, var(--team)) 0 0 / 100% 2px no-repeat, linear-gradient(90deg, transparent, color-mix(in oklab, var(--team) 40%, #fff)) 0 100% / 100% 2px no-repeat; }
  .eqq-fim { display: grid; gap: .9rem; }
  .eqq-ano { display: grid; grid-template-columns: 5.4rem repeat(23, minmax(0, 1fr)); gap: 3px; align-items: center; font: 600 .95rem/1 var(--f-titulo); }
  .eqq-ano > b { font-weight: 600; font-stretch: 88%; overflow: hidden; text-overflow: ellipsis; }
  .eqq-ano > a, .eqq-ano > span { height: 2.5rem; background: color-mix(in oklab, var(--team) 20%, var(--asfalto-2)); display: grid; place-items: center; text-decoration: none; font-variant-numeric: tabular-nums; font-size: .88rem; }
  .eqq-ano > span[data-fora] { background: none; border-bottom: 1px dashed var(--linha-forte); }
  .eqq-ano > a { background: linear-gradient(to top right, transparent 47%, var(--perigo) 47% 53%, transparent 53%), linear-gradient(to top left, transparent 47%, var(--perigo) 47% 53%, transparent 53%), var(--asfalto-3); }
  .eqq-ano > a:hover { outline: 1px solid var(--t1); } .eqq-ano > small { color: var(--t3); text-align: center; font-size: .75rem; }
  @media (max-width: 760px) { .eqq-ano { grid-template-columns: 2.4rem repeat(23, minmax(0, 1fr)); gap: 1px; } .eqq-ano > a, .eqq-ano > span { height: 2.2rem; } .eqq-ano > small:not(:nth-child(4n+2)) { visibility: hidden; } .eqq-ano > small { white-space: nowrap; } }
  .eqq-sig { display: none; } @media (max-width: 640px) { .eqq-sig { display: inline; } }
  .eqq-perdas { padding: 0; margin-top: var(--e5); display: grid; } .eqq-perdas li { display: flex; gap: .3rem 1rem; align-items: baseline; padding: .55rem 0; border-bottom: 1px solid #ffffff12; } .eqq-perdas b { font: 700 1.3rem/1 var(--f-titulo); min-width: 3.2rem; color: var(--t1); } .eqq-perdas span { color: var(--t2); font-size: var(--tx-s); }
  `);

  // Interval rows: {equipe, a, m, b, valor, dica, neutro, eu}. domain [lo, hi]
  const intervalos = (rows, [lo, hi], pontas) => {
    const p = (v) => Math.max(0, Math.min(1, (v - lo) / (hi - lo))).toFixed(4);
    return h`<div class="eqp-int"><div><span><span>← ${pontas[0]}</span><span>${pontas[1]} →</span></span></div>${rows.map((r) => {
      const t = F1.team(r.equipe);
      return h`<a href="${t.href}" data-team="${t.slug}" class="${r.eu ? "eu" : ""}" data-dica="${r.dica}"${r.neutro ? raw(" data-neutro") : ""}><span>${t.nome}</span><span class="eqp-tr" style="--z:${p(0)};--a:${p(r.a)};--b:${p(r.b)};--m:${p(r.m)}"><i></i><u></u></span><span>${r.valor}</span></a>`;
    })}</div>`;
  };
  const linhasBoxe = (E, eu) => [...E.lista].filter((t) => t.boxe && ok(t.boxe.mediana)).sort((a, b) => a.boxe.mediana - b.boxe.mediana).map((t) => ({ equipe: t.equipe, a: t.boxe.p25, m: t.boxe.mediana, b: t.boxe.p75, eu: t.equipe === eu,
    valor: f.dif(t.boxe.mediana, 1) + " s", dica: `${F1.team(t.equipe).nome}: parada do meio ${f.dif(t.boxe.mediana, 2)} s. Metade das ${t.boxe.n} paradas ficou entre ${f.dif(t.boxe.p25, 1)} e ${f.dif(t.boxe.p75, 1)} s.` }));
  const dominioBoxe = (E) => [Math.min(...E.lista.map((t) => t.boxe.p25)) * 1.05, Math.max(...E.lista.map((t) => t.boxe.p75)) * 1.02];
  const TEXTO_BOXE = "Tempo total no pit lane, da entrada à saída, contra a parada típica da mesma etapa. A faixa cobre metade das paradas; o traço forte é a do meio. Só paradas em bandeira verde.";

  /* ==================== #equipes ==================== */
  F1.page("equipes", {
    title: "Equipes",
    load: ["equipes"],
    render(root, _p, ctx) {
      const E = F1.data.equipes, L = E.lista, secas = etapasSecas(E), meio = 11;
      const vista = (dia, parte) => Object.fromEntries(L.map((t) => [t.equipe, media(secas.filter((e) => parte === "ano" || (parte === "1") === (e <= meio)).map((e) => ((E.ritmo[t.equipe] || {})[dia] || [])[e - 1]))]));
      const V = {}; for (const d of ["quali", "corrida"]) for (const p of ["ano", "1", "2"]) V[d + p] = vista(d, p);
      const max = Math.max(...Object.values(V).flatMap((v) => Object.values(v)));
      // The front group ends where the pace jumps by more than half a percent.
      const porRitmo = [...L].sort((a, b) => a.qualiMedio + a.corridaMedio - b.qualiMedio - b.corridaMedio);
      let ponta = porRitmo.findIndex((t, i) => i && (t.qualiMedio + t.corridaMedio - porRitmo[i - 1].qualiMedio - porRitmo[i - 1].corridaMedio) / 2 > 0.005); if (ponta < 1) ponta = L.length;
      const h1 = ponta < L.length ? `${maiusc(NUM[ponta])} ${ponta === 1 ? "dispara" : "disputam"}, ${NUM[L.length - ponta]} ${L.length - ponta === 1 ? "persegue" : "perseguem"}` : "Onze carros no mesmo vácuo";

      const lideres = L.filter((t) => t.pontos >= 100), parte1 = (t) => t.pilotos[0].pontos / t.pontos;
      const par = [...lideres].sort((a, b) => parte1(a) - parte1(b)), igual = par[0], desig = par[par.length - 1];
      const sd = [...L].sort((a, b) => b.sabadoDomingo - a.sabadoDomingo), certo = (t) => t.sabadoDomingoIntervalo[0] > 0 || t.sabadoDomingoIntervalo[1] < 0;
      const sobem = sd.filter((t) => certo(t) && t.sabadoDomingo > 0), caem = sd.filter((t) => certo(t) && t.sabadoDomingo < 0).reverse();
      const nomes = (a) => lista(a.map((t) => F1.team(t.equipe).nome));
      const ev = L.map((t) => ({ t, d: V.corrida1[t.equipe] - V.corrida2[t.equipe] })).sort((a, b) => b.d - a.d);
      const evTopo = ev.filter((x) => porRitmo.indexOf(x.t) < ponta)[0];
      const maisAb = [...L].sort((a, b) => b.abandonos - a.abandonos)[0], maisPd = [...L].sort((a, b) => b.perdidos - a.perdidos)[0], mxPd = Math.max(1, maisPd.perdidos);
      const vm = [...L].sort((a, b) => b.vmax - a.vmax), bx = linhasBoxe(E);
      const dz = 100 * Math.max(...L.flatMap((t) => t.sabadoDomingoIntervalo.map(Math.abs)));

      F1.render(root, h`
      <header class="abertura eqp-ab"><h1>${h1}</h1>
        <div class="eqp-ctl"><p id="eqp-fala" aria-live="polite"></p>${F1.segmento("Dia", [["quali", "Sábado"], ["corrida", "Domingo"]], "quali")}${F1.segmento("Parte do ano", [["ano", "Ano inteiro"], ["1", "Até a 11ª"], ["2", "Da 12ª em diante"]], "ano")}</div></header>
      <div class="eqp-reta"><div class="eqp-regua" aria-hidden="true">${[0, 50, 100, 150, 200, 250].filter((m) => m / (LAP - m) <= max * 1.02).map((m) => h`<i style="--r:${(m / (LAP - m) / max).toFixed(4)}" data-m="${m ? m + " m" : "a mais rápida"}"></i>`)}</div>
        <div class="eqp-pistas">${L.map((t, i) => { const x = F1.team(t.equipe); return h`<a class="eqp-lane" href="${x.href}" data-team="${x.slug}" data-e="${x.slug}" style="--g:1.3;--l:${i}"><b><small></small>${x.nome}</b><span class="eqp-luz"></span><span class="eqp-falta"></span><img src="${x.carro}" alt="" width="1000" height="220"><span class="eqp-gap"></span></a>`; })}</div></div>
      <p class="nota"><b>Como ler a reta.</b> Se todos cruzassem a linha juntos, depois de uma volta de 5 km cada carro estaria aqui: a distância é a diferença média de ritmo para o carro mais rápido de cada etapa. Os carros estão ampliados e alinhados pelo bico. ${E.molhadas.length ? h`Etapa de pista molhada (${lista(E.molhadas.map((e) => f.ord(e, true)))}) fora da conta.` : null}</p>

      <section class="sec sec--lado"><div class="sec__cab"><h2>${F1.team(igual.equipe).nome} divide os pontos quase meio a meio. Na ${F1.team(desig.equipe).nome}, ${F1.driver(desig.pilotos[0].cod, desig.equipe).sobrenome} fez ${f.pct(parte1(desig))}</h2><p>Pontos no campeonato, divididos por quem marcou. Cheio para quem fez mais; riscado para os demais.</p></div><div id="eqp-pts"></div></section>

      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${ev[0].d > 0 ? h`${F1.team(ev[0].t.equipe).nome} foi quem mais encurtou a distância no domingo` : h`Ninguém encurtou a distância no domingo`}</h2><p>${evTopo && evTopo.d > 0 && evTopo !== ev[0] ? h`Na ponta, quem mais avançou foi a ${F1.team(evTopo.t.equipe).nome}: de ${f.pct(V.corrida1[evTopo.t.equipe], 1)} para ${f.pct(V.corrida2[evTopo.t.equipe], 1)} de atraso médio. ` : null}Ritmo de corrida contra o carro mais rápido da etapa, em média móvel de cinco etapas.</p></div><div id="eqp-evo"></div></section>

      <section class="sec"><div class="colunas">
        <div class="pilha"><div class="sec__cab"><h2>${sobem.length ? h`${nomes(sobem)} ${sobem.length > 1 ? "crescem" : "cresce"} no domingo` : "Ninguém cresce de verdade no domingo"}</h2><p>${caem.length ? h`${nomes(caem)} ${caem.length > 1 ? "perdem" : "perde"} terreno da classificação para a corrida. ` : null}Comparação com a equipe típica de cada etapa. À direita, melhor no domingo. Em cinza, a diferença cabe na margem de erro.</p></div>
          ${intervalos(sd.map((t) => ({ equipe: t.equipe, a: t.sabadoDomingoIntervalo[0] * 100, b: t.sabadoDomingoIntervalo[1] * 100, m: t.sabadoDomingo * 100, neutro: !certo(t), valor: f.dif(t.sabadoDomingo * 100, 1) + "%",
            dica: `${F1.team(t.equipe).nome}: ${f.dif(t.sabadoDomingo * 100, 2)}% da volta. Margem de 95%: de ${f.dif(t.sabadoDomingoIntervalo[0] * 100, 2)}% a ${f.dif(t.sabadoDomingoIntervalo[1] * 100, 2)}%.` })), [-dz, dz], ["sábado", "domingo"])}</div>
        <div class="pilha"><div class="sec__cab"><h2>Na reta, ninguém pega a ${F1.team(vm[0].equipe).nome}</h2><p>Velocidade no radar na melhor volta de classificação, em km/h acima ou abaixo do carro típico da etapa. A ${F1.team(vm[0].equipe).nome} passa a ${f.num(vm[0].vmaxMediana, 0)} km/h.</p></div><div id="eqp-vmax"></div></div>
      </div></section>

      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>O ano inteiro, etapa por etapa</h2><div class="pilha"><p>Quanto mais clara a célula, mais perto do carro mais rápido daquela etapa.</p>${F1.segmento("Sessão", [["quali", "Classificação"], ["corrida", "Corrida"]], "corrida")}</div></div><div id="eqp-calor"></div></section>

      <section class="sec sec--lado sec--inversa"><div class="sec__cab"><h2>${maisAb === maisPd ? h`${F1.team(maisAb.equipe).nome} parou mais e perdeu mais` : h`${F1.team(maisAb.equipe).nome} parou ${maisAb.abandonos} vezes, mas foi a ${F1.team(maisPd.equipe).nome} quem mais perdeu`}</h2><p>À esquerda, cada risco é um abandono. À direita, os pontos que valia a posição do carro quando ele parou.</p></div>
        <div class="eqp-ab2"><div><span>Abandonos</span><b></b><span>Pontos perdidos</span></div>${[...L].sort((a, b) => b.perdidos - a.perdidos || b.abandonos - a.abandonos).map((t) => { const x = F1.team(t.equipe); return h`<a href="${x.href}" data-team="${x.slug}"><span class="eqp-xs"><span>${t.abandonos}</span>${Array.from({ length: t.abandonos }, () => h`<i></i>`)}</span><b>${x.nome}</b><span class="eqp-pd" style="--v:${(t.perdidos / mxPd).toFixed(3)}">${t.perdidos ? h`<i></i><span>${f.pontos(t.perdidos)}</span>` : h`<span class="zero">0</span>`}</span></a>`; })}</div></section>

      <section class="sec sec--lado"><div class="sec__cab"><h2>Nos boxes, ${F1.team(bx[0].equipe).nome} ganha e ${F1.team(bx[bx.length - 1].equipe).nome} perde</h2><p>${TEXTO_BOXE}</p></div><div>${intervalos(bx, dominioBoxe(E), ["mais rápida", "mais lenta"])}</div></section>`);

      /* the straight */
      const lanes = [...root.querySelectorAll(".eqp-lane")], fala = root.querySelector("#eqp-fala"), sel = { dia: "quali", parte: "ano" };
      const pinta = () => {
        const v = V[sel.dia + sel.parte], ord = [...lanes].sort((a, b) => v[a.dataset.e] - v[b.dataset.e]);
        ord.forEach((a, i) => {
          const g = v[a.dataset.e], m = metros(g);
          a.style.setProperty("--g", (g / max).toFixed(4)); a.style.setProperty("--l", i);
          a.querySelector("b small").textContent = i + 1;
          F1.render(a.querySelector(".eqp-gap"), h`<span>${f.num(m, 0)} m<small>${f.num(g * 100, 2)}%</small></span>`);
          a.setAttribute("aria-label", `${i + 1}º, ${F1.team(a.dataset.e).nome}: ${f.num(m, 0)} metros por volta, ${f.num(g * 100, 2)}%`);
        });
        const n = (i) => F1.team(ord[i].dataset.e).nome, d = (i) => Math.round(metros(v[ord[i].dataset.e]));
        const quando = { ano: "", 1: " até a 11ª etapa", 2: " da 12ª etapa em diante" }[sel.parte];
        let extra = ` A ${n(ord.length - 1)}, última, perde ${f.num(d(ord.length - 1), 0)} m por volta.`;
        if (sel.parte !== "ano") {
          const o = V[sel.dia + (sel.parte === "1" ? "2" : "1")], g = Object.keys(v).map((k) => [k, metros(o[k]) - metros(v[k])]).sort((a, b) => (sel.parte === "2" ? b[1] - a[1] : a[1] - b[1]))[0];
          extra = sel.parte === "2" ? ` Quem mais avançou foi a ${F1.team(g[0]).nome}: ${f.num(Math.abs(g[1]), 0)} m por volta.` : ` A ${F1.team(g[0]).nome} ainda tinha ${f.num(Math.abs(g[1]), 0)} m por volta para recuperar depois.`;
        }
        fala.textContent = `${sel.dia === "quali" ? "Na classificação" : "No ritmo de corrida"}${quando}, a ${n(0)} fica mais perto da linha e a ${n(1)} aparece ${f.num(d(1) - d(0), 0)} m atrás.${extra}`;
      };
      const [sDia, sParte] = root.querySelectorAll(".eqp-ctl .segmento");
      ctx.on(sDia, "change", (e) => { sel.dia = e.target.value; pinta(); });
      ctx.on(sParte, "change", (e) => { sel.parte = e.target.value; pinta(); });
      root.querySelector(".eqp-pistas").offsetWidth; // commit the off-stage position so the entry animates
      pinta();

      const $ = (s) => root.querySelector(s), np = Math.max(...L.map((t) => t.pilotos.length));
      C.barras($("#eqp-pts"), L.map((t) => ({ id: t.equipe, partes: t.pilotos.map((p) => p.pontos), nomes: t.pilotos.map((p) => F1.driver(p.cod, t.equipe).sobrenome) })), { modo: "pilotos", partes: Array.from({ length: np }, (_, i) => f.ord(i + 1) + " piloto"), legenda: false, titulo: "Pontos por equipe", unidade: "pontos" });
      C.linhas($("#eqp-evo"), { x: C.eixoGPs(), series: porRitmo.map((t) => ({ id: t.equipe, valores: E.ritmo[t.equipe].corrida.map((v, i) => (ok(v) && !E.molhadas.includes(i + 1) ? v * 100 : null)) })) },
        { inverter: true, min: 0, media: 5, ponte: 1, foco: porRitmo.slice(0, ponta).map((t) => t.equipe).concat(ponta < 8 ? [ev[0].t.equipe] : []), rotuloY: "% atrás do mais rápido", formato: (v) => f.num(v, 1) + "%", titulo: "Atraso no ritmo de corrida", altura: (w) => (w < 620 ? 340 : 440) });
      C.divergentes($("#eqp-vmax"), vm.map((t) => ({ id: t.equipe, valor: t.vmax, dica: h`<b>${F1.team(t.equipe).nome}</b><small>${f.num(t.vmaxMediana, 0)} km/h no radar, ${f.dif(t.vmax, 1)} km/h contra o carro típico</small>` })), { orientacao: "linhas", formato: (v) => f.dif(v, Number.isInteger(v) ? 0 : 1), pontas: ["acima", "abaixo"], titulo: "km/h contra o carro típico" });
      const colunas = C.eixoGPs().map((c, i) => ({ ...c, molhada: E.molhadas.includes(i + 1) }));
      const dCal = (k) => ({ colunas, linhas: porRitmo.map((t) => ({ id: t.equipe, valores: E.ritmo[t.equipe][k] })) });
      const cal = C.calor($("#eqp-calor"), dCal("corrida"), { teto: 0.04, formato: (v) => f.pct(v, 1), formatoCelula: (v) => f.num(v * 100, 1), titulo: "Distância para o mais rápido" });
      ctx.on($("#eqp-calor").previousElementSibling.querySelector(".segmento"), "change", (e) => cal.atualizar(dCal(e.target.value)));
    },
  });

  /* ==================== #equipe-<slug> ==================== */
  const TIPOS = [["lenta", "Pista lenta"], ["media", "Pista média"], ["rapida", "Pista rápida"]];
  F1.page("equipe", {
    title: (s) => F1.team(s).nome,
    load: (s) => {
      const todas = Object.keys((F1.data.base || {}).equipes || {});
      return todas.includes(s) ? ["equipes", ...todas.map((k) => "equipe-" + k)] : [];
    },
    render(root, slug, ctx) {
      const D = F1.data["equipe-" + slug], E = F1.data.equipes;
      if (!D || !E) ctx.naoEncontrado();
      ctx.equipe(slug);
      const t = F1.team(slug), T = D.totais, L = E.lista, gps = F1.data.base.gps, n = gps.length;
      const pil = D.pilotos.map((p) => ({ ...p, d: F1.driver(p.cod, slug) }));
      const coroa = /^Campeã na etapa \d+, em [^,.]+/.exec(D.frase), resto = D.frase.replace(/^.*?[^\d]\.\s+/, "");
      const comPontos = D.pontosEtapa.filter((p) => p > 0).length;
      const nums = [[T.vitorias, "vitória", "vitórias"], [T.podios, "pódio", "pódios"], [T.poles, "pole", "poles"], [T.voltasLideradas, "volta na liderança", "voltas na liderança"], [comPontos, "etapa com pontos", "etapas com pontos"]]
        .filter((x) => x[0] > 0).slice(0, 3).map(([v, a, b]) => ({ valor: f.pontos(v), rotulo: v === 1 ? a : b }));
      if (nums.length < 3) nums.push({ valor: f.pontos(T.abandonos), rotulo: T.abandonos === 1 ? "abandono" : "abandonos" });
      if (D.vmax && ok(D.vmax.mediana)) nums.push({ valor: f.num(D.vmax.mediana, 0), unidade: "km/h", rotulo: "no radar, na classificação" });

      /* titles */
      const quem = pil[0], share = T.pontos ? quem.pontos / T.pontos : 0;
      const hPts = !T.pontos ? `Nenhum ponto para ${lista(pil.map((p) => p.d.sobrenome))}`
        : share < 0.55 ? `${lista(pil.slice(0, 2).map((p) => p.d.sobrenome))} dividiram a conta` : share > 0.995 ? `Todos os pontos vieram de ${quem.d.sobrenome}` : `${quem.d.sobrenome} trouxe ${f.pct(share)} dos pontos`;
      const pMin = Math.min(...D.posEtapa), pMax = Math.max(...D.posEtapa);
      const hEt = !comPontos ? "Nenhum ponto em 23 etapas".replace("23", n) : comPontos === n ? `Pontuou em todas as ${n} etapas` : `Pontuou em ${comPontos} das ${n} etapas`;
      const pTxt = pMin === pMax ? `Ficou em ${f.ord(pMin)} no campeonato da primeira à última etapa.` : `No campeonato, andou entre ${f.ord(pMin)} e ${f.ord(pMax)}. Terminou em ${f.ord(T.pos)}.`;
      const secas = etapasSecas(E), corr = secas.map((e) => [e, D.ritmo.corrida[e - 1]]).filter((x) => ok(x[1])), zeros = corr.filter((x) => x[1] < 5e-6), perto = [...corr].sort((a, b) => a[1] - b[1])[0];
      const hRit = zeros.length ? `Teve o melhor ritmo de corrida em ${zeros.length} de ${corr.length} etapas` : `O mais perto da ponta foi ${f.pct(perto[1], 1)}, no ${emGP(gps[perto[0] - 1].gp)}`;
      const tipos = TIPOS.map(([k, nome]) => {
        const todos = L.map((x) => ({ e: x.equipe, v: (((F1.data["equipe-" + x.equipe] || {}).porVelocidade || {})[k] || {}).corrida })).filter((x) => ok(x.v)).sort((a, b) => a.v - b.v);
        return { k, nome, todos, v: (D.porVelocidade[k] || {}).corrida, q: (D.porVelocidade[k] || {}).quali, n: (D.porVelocidade[k] || {}).n, r: todos.findIndex((x) => x.e === slug) + 1 };
      }).filter((x) => x.r > 0), mxT = Math.max(...tipos.flatMap((x) => x.todos.map((y) => y.v)));
      const tb = [...tipos].sort((a, b) => a.r - b.r || a.v - b.v)[0], tw = [...tipos].sort((a, b) => b.r - a.r || b.v - a.v)[0];
      const hTipo = !tb ? "" : tb.r === tw.r ? `${f.ord(tb.r)} ritmo de corrida em qualquer tipo de pista` : `${f.ord(tb.r)} ritmo em ${tb.nome.toLowerCase()}, ${f.ord(tw.r)} em ${tw.nome.toLowerCase()}`;
      const ab = D.abandonos, porP = pil.map((p) => ({ p, n: ab.filter((a) => a.cod === p.cod).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
      const vezes = (k) => (k === 1 ? "uma vez" : (NUM[k] || k) + " vezes");
      const hAb = !ab.length ? "Nenhum abandono no ano" : porP.length === 1 ? `Só ${porP[0].p.d.sobrenome} abandonou: ${vezes(porP[0].n)}`
        : porP[0].n === porP[porP.length - 1].n ? `${lista(porP.map((x) => x.p.d.sobrenome))} pararam ${vezes(porP[0].n)} cada` : `${porP[0].p.d.sobrenome} parou ${vezes(porP[0].n)}; ${lista(porP.slice(1).map((x) => x.p.d.sobrenome + ", " + vezes(x.n)))}`;
      const custo = ab.filter((a) => a.pontos > 0).sort((a, b) => b.pontos - a.pontos);
      const bx = linhasBoxe(E, slug), rb = bx.findIndex((x) => x.eu) + 1;
      const hBx = !rb ? "" : rb === 1 ? "As paradas mais rápidas do grid" : rb === bx.length ? "As paradas mais lentas do grid" : `${f.ord(rb, true)} parada mais rápida entre as ${bx.length} equipes`;
      const viz = (i) => { const x = L.find((y) => y.pos === T.pos + i); return x && { href: "#equipe-" + x.equipe, rotulo: f.ord(x.pos) + " no campeonato", titulo: F1.team(x.equipe).nome }; };

      F1.render(root, h`
      ${ui.heroi({ equipe: slug, carro: true, foto: t.carro, sobrenome: t.nome, serie: D.pontosEtapa,
        linha: h`<b>${f.ord(T.pos)}</b><img src="${t.logo}" alt="">${coroa ? coroa[0] : `entre as ${L.length} equipes de 2026`}`,
        numeros: ui.numeros([{ valor: f.pontos(T.pontos), rotulo: T.pontos === 1 ? "ponto" : "pontos", maior: true }, ...nums]) })}
      <section class="sec sec--junto eqq-par"><p class="eqq-lead">${resto}</p>
        <div><h2 class="sr">${hPts}</h2><div class="sec__cab" aria-hidden="true"><h3>${hPts}</h3></div>${T.pontos > 0 && h`<div class="eqq-div" aria-hidden="true">${pil.filter((p) => p.pontos).map((p) => h`<i style="--v:${p.pontos}"></i>`)}</div>`}
          <div class="pilotos">${pil.map((p) => ui.piloto({ cod: p.cod, equipe: slug, pos: p.d.numero || "", valor: f.pontos(p.pontos), unidade: p.pontos === 1 ? "pt" : "pts", frac: 0, sub: p.etapas.length === n ? "O ano inteiro" : p.etapas.length === 1 ? `Só a ${f.ord(p.etapas[0], true)} etapa` : `${p.etapas.length} etapas, da ${f.ord(p.etapas[0], true)} à ${f.ord(p.etapas[p.etapas.length - 1], true)}` }))}</div></div></section>

      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${hEt}</h2><p>${comPontos ? "Pontos dos dois carros em cada etapa, sprints incluídas. " : null}${pTxt}</p></div>${comPontos > 0 && h`<div id="eqq-pts"></div>`}
        <div class="eqq-fins">${[[D.melhorFim, "O melhor fim de semana"], [D.piorFim, "O pior"]].filter((x) => x[0]).map(([x, r]) => h`<a href="#corrida-${x.gp}"><b>${f.pontos(x.pontos)}</b><div><h3>${r}: ${nomeGP(x.gp)}</h3><p>${x.texto.replace(/ ?A etapa (rendeu [\d,]+ pontos?|não rendeu pontos)(, contando a sprint)?\.$/, (_m, _a, s) => (s ? " Pontos com a sprint." : ""))}</p></div></a>`)}</div></section>

      <section class="sec sec--lado"><div class="sec__cab"><h2>${hRit}</h2><p>Distância para o carro mais rápido de cada etapa. Quanto mais alto, mais perto. Traço interrompido: classificação.</p></div><div id="eqq-rit"></div></section>

      <section class="sec sec--lado sec--inversa"><div class="sec__cab"><h2>${hTipo}</h2><p>Atraso médio no ritmo de corrida, com o bico do carro na posição certa. Os riscos no chão são as outras equipes. São só sete ou oito etapas de cada tipo: diferença pequena pode ser acaso.</p></div>
        <div class="eqq-tipo">${tipos.map((x) => h`<div><h3>${x.nome}<small>${f.ord(x.r)} · ${f.pct(x.v, 1)} atrás</small></h3><div class="eqq-reta" style="--g:${(x.v / mxT).toFixed(4)}" role="img" aria-label="${`${x.nome}: ${t.nome} é a ${f.ord(x.r, true)}, ${f.pct(x.v, 2)} atrás.`}"><span></span><img src="${t.carro}" alt="" loading="lazy">${x.todos.map((y) => h`<i data-team="${y.e}" style="--g:${(y.v / mxT).toFixed(4)}" data-dica="${`${F1.team(y.e).nome}: ${f.pct(y.v, 2)}`}"></i>`)}</div></div>`)}</div></section>

      <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${hAb}</h2><p>Cada quadro é uma corrida; o × marca o abandono.${ab.length ? " Passe o cursor ou toque para ver a volta e a posição." : ""}</p></div>
        <div class="eqq-ano" data-team="${slug}"><small></small>${gps.map((g) => h`<small>${g.etapa}</small>`)}${pil.map((p) => h`<b><span class="so-largo">${p.d.sobrenome}</span><span class="eqq-sig">${p.d.sigla}</span></b>${gps.map((g) => {
          const a = ab.find((x) => x.cod === p.cod && x.gp === g.gp);
          return a ? h`<a href="#corrida-${g.gp}" aria-label="${`${p.d.sobrenome} abandonou no ${g.nome}`}" data-dica="${`${p.d.sobrenome}, ${g.nome}: parou na volta ${a.volta == null ? "de abertura" : a.volta}${a.pos ? `, em ${f.ord(a.pos)}` : ""}${a.pontos ? `. Perdeu ${f.plural(a.pontos, "ponto", "pontos")}` : ""}`}"></a>` : p.etapas.includes(g.etapa) ? h`<span></span>` : h`<span data-fora data-dica="${p.d.sobrenome + " não correu pela equipe nesta etapa"}"></span>`;
        })}`)}</div>
        ${custo.length > 0 && h`<ul class="eqq-perdas">${custo.map((a) => h`<li><b>−${f.pontos(a.pontos)}</b><span>${F1.driver(a.cod, slug).sobrenome} estava em ${f.ord(a.pos)} no <a href="#corrida-${a.gp}">${nomeGP(a.gp)}</a> quando parou, na volta ${a.volta}.</span></li>`)}</ul>`}</section>

      ${rb > 0 && h`<section class="sec sec--lado"><div class="sec__cab"><h2>${hBx}</h2><p>${TEXTO_BOXE}</p></div><div>${intervalos(bx, dominioBoxe(E), ["mais rápida", "mais lenta"])}</div></section>`}
      ${ui.sequencia(viz(-1), viz(1))}`);

      const $ = (s) => root.querySelector(s);
      if (comPontos) C.barras($("#eqq-pts"), gps.map((g, i) => ({ rotulo: g.nome, curto: C.siglaGP(g.gp), valor: D.pontosEtapa[i], molhada: g.molhada, href: "#corrida-" + g.gp })), { orientacao: "colunas", id: slug, titulo: "Pontos por etapa", unidade: "pontos" });
      const seca = (v) => v.map((x, i) => (ok(x) && !E.molhadas.includes(i + 1) ? x * 100 : null));
      C.linhas($("#eqq-rit"), { x: C.eixoGPs(), series: [{ id: slug, nome: "Corrida", curto: "Corrida", valores: seca(D.ritmo.corrida) }, { id: slug + "-q", nome: "Classificação", curto: "Classif.", cor: t.cor, traco: true, valores: seca(D.ritmo.quali) }] },
        { inverter: true, min: 0, ponte: 1, rotuloY: "% atrás do mais rápido", formato: (v) => f.num(v, 1) + "%", formatoDica: (v) => f.num(v, 2) + "%", titulo: "Atraso por etapa" });
    },
  });
})();

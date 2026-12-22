/* Portal F1: drivers page (#pilotos). The season as a starting line-up, plus a two-driver comparison.
   #pilotos-ant-ver opens the comparison with those two already chosen. */
(function () {
  "use strict";
  const { h, f, ui } = F1;
  const ORDENS = {
    pontos: { nome: "Pontos", un: ["ponto", "pontos"] },
    vitorias: { nome: "Vitórias", un: ["vitória", "vitórias"] },
    poles: { nome: "Poles", un: ["pole", "poles"] },
    voltasLideradas: { nome: "Voltas na liderança", un: ["volta", "voltas"] },
  };
  // Kept while the site is open, so going back from a driver finds the page as it was.
  const estado = { ordem: "pontos", equipe: "" };

  F1.css("pilotos", `
    .pl-fora { overflow-x: clip; }
    .pl { position: relative; width: min(100% - 2 * var(--goteira), var(--largura)); margin: clamp(1.2rem, 2vw, 2rem) auto 0; }
    .pl__texto { display: grid; gap: var(--e5); position: relative; z-index: 6; }
    .pl__texto h1 { font-size: clamp(2.3rem, 1.2rem + 3.1vw, 4.3rem); font-stretch: 122%; font-weight: 780; letter-spacing: -.03em; line-height: .94; }
    .pl__texto > p { color: var(--t2); max-width: 42ch; }
    .pl__times { border: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(44px, 1fr)); max-width: 24rem; min-width: 0; }
    .pl__times label { position: relative; display: grid; place-items: center; height: 46px; cursor: pointer; font: 600 .95rem/1 var(--f-titulo); color: var(--t2); box-shadow: inset 0 -1px var(--linha-forte); }
    .pl__times input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .pl__times img { width: 26px; height: 26px; object-fit: contain; opacity: .62; transition: opacity var(--d1), scale var(--d2) var(--curva); }
    .pl__times label:hover img, .pl__times :checked + img { opacity: 1; } .pl__times :checked + img { scale: 1.15; }
    .pl__times label::after { content: ""; position: absolute; inset: auto 0 0; height: 3px; background: var(--team); transform: scaleX(0); transform-origin: left; transition: transform var(--d2) var(--curva); }
    .pl__times label:has(:checked) { color: var(--t1); background: linear-gradient(transparent 30%, color-mix(in oklab, var(--team) 24%, transparent)); }
    .pl__times label:has(:checked)::after { transform: none; }
    .pl__times label:has(:focus-visible) { outline: 2px solid var(--t1); outline-offset: 2px; }

    .pl__grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--e6) var(--e4); margin-top: var(--e6); }
    .pl__vaga { --alto: 11.5rem; --foto: 150%; --nome: .98rem; --val: 1.15rem; grid-column: span 2; min-width: 0; position: relative; }
    .pl__vaga:nth-child(-n+7) { --alto: 16rem; --nome: 1.2rem; --val: 1.6rem; grid-column: span 3; }
    .pl__vaga:nth-child(-n+3) { --alto: 18rem; --nome: 1.3rem; --val: 1.9rem; }
    .pl__vaga:first-child { --alto: 27rem; --foto: 142%; --nome: 2.6rem; --val: 3.6rem; grid-column: 1 / -1; }
    .pl__vaga a { display: block; text-decoration: none; position: relative; }
    .pl__cena { display: block; position: relative; height: var(--alto); isolation: isolate; }
    /* the light behind each driver rises with the number being ranked */
    .pl__cena::before { content: ""; position: absolute; z-index: -2; left: 50%; bottom: 0; width: 86%; translate: -50% 0; height: calc(12% + var(--v) * 88%);
      background: radial-gradient(50% 100% at 50% 100%, color-mix(in oklab, var(--team) calc(22% + var(--v) * 46%), transparent), transparent); transition: height var(--d3) var(--curva); }
    .pl__num { position: absolute; z-index: -1; left: 0; top: 0; font: 800 calc(var(--alto) * .3)/.8 var(--f-titulo); font-stretch: 125%; letter-spacing: -.06em; color: var(--t1); opacity: .4; font-variant-numeric: tabular-nums; }
    .pl__vaga:nth-child(n+8) .pl__num { z-index: 1; font-size: 1.7rem; letter-spacing: -.02em; opacity: .8; }
    .pl__corte { position: absolute; inset: 0 -40% 0; overflow: clip; overflow-clip-margin: 0; mask: linear-gradient(#000 66%, transparent 99%); pointer-events: none; }
    .pl__corte img { position: absolute; left: 50%; top: 0; height: var(--foto); width: auto; max-width: none; translate: -51% 0; filter: brightness(calc(.72 + var(--v) * .34)) saturate(calc(.75 + var(--v) * .3)); transition: scale var(--d3) var(--curva), filter var(--d2); transform-origin: 50% 40%; }
    a:hover > .pl__cena img, a:focus-visible > .pl__cena img { scale: 1.045; filter: brightness(1.1); }
    /* painted grid box */
    .pl__pe { display: grid; gap: .12rem .8rem; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; position: relative; padding: .7rem .55rem 0; font-family: var(--f-titulo); }
    .pl__pe::before { content: ""; position: absolute; inset: 0 0 auto; height: 1.5rem; border: 2px solid var(--linha-forte); border-bottom: 0; mask: linear-gradient(#000 20%, transparent); }
    .pl__pe::after { content: ""; position: absolute; left: 0; top: 0; height: 2px; width: calc(var(--v) * 100%); background: linear-gradient(90deg, var(--team), color-mix(in oklab, var(--team) 40%, #fff)); transition: width var(--d3) var(--curva); }
    .pl__nome { font-size: max(.75rem, calc(var(--nome) * .72)); line-height: 1.12; min-width: 0; color: var(--t2); }
    .pl__nome b { display: block; font-size: var(--nome); font-weight: 740; font-stretch: 108%; letter-spacing: -.015em; color: var(--t1); }
    .pl__nome small { display: block; font: 400 .8125rem/1.3 var(--f-texto); color: var(--t2); margin-top: .2rem; }
    .pl__valor { font-size: var(--val); font-weight: 720; font-stretch: 112%; line-height: 1; font-variant-numeric: tabular-nums; }
    .pl__vaga[data-zero] .pl__valor { color: var(--t3); }
    .pl__vaga:first-child .pl__valor { color: var(--team); }
    @media (max-width: 999px) {
      .pl__vaga:nth-child(n+8) .pl__pe { grid-template-columns: minmax(0, 1fr); } .pl__vaga:nth-child(n+8) .pl__nome b { font-stretch: 82%; }
      .pl__vaga:nth-child(n+8) .pl__corte { inset-inline: -12%; } .pl__vaga:nth-child(n+2):nth-child(-n+7) .pl__nome b { font-stretch: 92%; }
      .pl__vaga:first-child .pl__corte { inset-inline: 0; }
    }
    @media (min-width: 700px) and (max-width: 999px) { .pl__grid { grid-template-columns: repeat(12, minmax(0, 1fr)); } .pl__vaga, .pl__vaga:nth-child(-n+7) { grid-column: span 3; } .pl__vaga:nth-child(-n+3) { grid-column: span 6; --alto: 24rem; } .pl__vaga:first-child { grid-column: 1 / -1; } }
    @media (min-width: 1000px) {
      .pl__texto { position: absolute; left: 0; top: 0; width: 35%; }
      .pl__grid { grid-template-columns: repeat(56, minmax(0, 1fr)); gap: 3.4rem 0; margin: 0; align-items: end; }
      .pl__vaga, .pl__vaga:nth-child(-n+7) { grid-column: span 8; }
      .pl__vaga a { margin-inline: .5rem; }
      .pl__vaga { --alto: 12rem; --nome: 1.05rem; --val: 1.25rem; }
      .pl__vaga:nth-child(-n+10) { --alto: 17.5rem; --nome: 1.25rem; --val: 1.6rem; }
      .pl__vaga:nth-child(n+11) { grid-column: span 7; }
      .pl__vaga:nth-child(-n+3) { --alto: clamp(22rem, 58vh, 32rem); --foto: 146%; --nome: 1.8rem; --val: 2.2rem; }
      .pl__vaga:nth-child(1) { --alto: clamp(27rem, 72vh, 42rem); --foto: 142%; --nome: 3.1rem; --val: 4.2rem; grid-column: 20 / span 16; z-index: 3; }
      .pl__vaga:nth-child(2) { grid-column: 36 / span 11; z-index: 2; } .pl__vaga:nth-child(3) { grid-column: 47 / span 10; }
      /* staggered like a real grid */
      .pl__vaga:nth-child(n+4):nth-child(even) { margin-bottom: 1.8rem; } .pl__vaga:nth-child(n+4):nth-child(odd) { margin-bottom: -.4rem; }
      .pl__grid[data-n="1"] .pl__vaga:first-child, .pl__grid[data-n="2"] .pl__vaga:first-child { grid-column: 21 / span 19; }
      .pl__grid[data-n="2"] .pl__vaga:nth-child(2) { grid-column: 41 / span 15; }
    }

    .cmp { scroll-margin-top: calc(var(--topo-h) + 1rem); }
    .cmp__arena { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--e4); position: relative; }
    .cmp__lado { position: relative; min-width: 0; } .cmp__lado--b { text-align: right; }
    .cmp__foto { display: block; height: clamp(13rem, 30vw, 27rem); position: relative; overflow: clip; mask: linear-gradient(#000 60%, transparent); }
    .cmp__foto::before { content: ""; position: absolute; inset: 20% 0 0; background: radial-gradient(50% 100% at 50% 100%, color-mix(in oklab, var(--team) 55%, transparent), transparent); }
    .cmp__foto img { position: absolute; left: 50%; top: 0; translate: -50% 0; height: 165%; width: auto; max-width: none; }
    .cmp select { appearance: none; width: 100%; min-height: 3.2rem; background: none; border: 0; border-bottom: 3px solid var(--team); padding: 0; cursor: pointer;
      font: 780 clamp(1.3rem, .8rem + 1.9vw, 2.6rem)/1.15 var(--f-titulo); font-stretch: 108%; letter-spacing: -.02em; text-overflow: ellipsis; }
    .cmp .cmp__lado--b select { text-align: right; text-align-last: right; } .cmp select:hover { color: var(--team); }
    .cmp option { background: var(--asfalto-3); color: var(--t1); font: 500 1rem/1.4 var(--f-texto); }
    .cmp__troca { font-size: var(--tx-s); color: var(--t2); display: flex; justify-content: space-between; gap: var(--e3); padding-top: .4rem; } .cmp__lado--b .cmp__troca { flex-direction: row-reverse; }
    .cmp__troca a { min-height: 32px; white-space: nowrap; } @media (max-width: 560px) { .cmp .cmp__troca { flex-direction: column; } }
    .cmp__meio { grid-column: 1 / -1; margin-top: var(--e6); min-width: 0; }
    @media (min-width: 1000px) {
      .cmp__arena { grid-template-columns: minmax(0, 3fr) minmax(0, 6fr) minmax(0, 3fr); gap: var(--e6); align-items: end; }
      .cmp__meio { grid-column: 2; grid-row: 1; margin: 0; } .cmp__lado--b { grid-column: 3; }
    }
    .cmp__linha { margin-top: var(--e7); }
  `);

  const pos = (l, p, k) => 1 + l.filter((x) => x[k] > p[k]).length;

  function manchete(lista, k, equipe) {
    const n = (cod) => F1.driver(cod).sobrenome, a = lista[0], b = lista[1], v = a[k];
    const time = equipe && F1.team(equipe).nome, total = F1.data.base.gps.length;
    if (!v) return k === "pontos" ? time + " fechou o ano sem pontos" : k === "vitorias" ? time + ": nenhuma vitória em 2026" : k === "poles" ? time + ": nenhuma pole em 2026" : time + " não liderou nenhuma volta";
    if (b && b[k] === v) {
      const iguais = lista.filter((x) => x[k] === v).map((x) => n(x.cod));
      return iguais.slice(0, -1).join(", ") + " e " + iguais.at(-1) + ": " + f.plural(v, ...ORDENS[k].un) + " para cada";
    }
    if (k === "pontos") return b ? n(a.cod) + " somou " + f.plural(v - b[k], "ponto", "pontos") + " a mais que " + n(b.cod) : n(a.cod) + " somou " + f.plural(v, "ponto", "pontos");
    if (k === "vitorias") return n(a.cod) + " venceu " + v + " das " + total + " corridas";
    if (k === "poles") return n(a.cod) + " fez " + v + " das " + total + " poles";
    return n(a.cod) + " liderou " + f.plural(v, "volta", "voltas");
  }
  const apoio = (lista, k, equipe) => {
    const com = lista.filter((p) => p[k] > 0).length, t = lista.length;
    const que = { pontos: "pontuaram", vitorias: "venceram", poles: "fizeram pole", voltasLideradas: "lideraram alguma volta" }[k];
    const um = { pontos: "pontuou", vitorias: "venceu", poles: "fez pole", voltasLideradas: "liderou alguma volta" }[k];
    if (equipe) return t + " pilotos correram pela equipe" + (com ? ", " + (com === t ? (t === 2 ? "e os dois " : "e todos ") + que : com + " " + (com === 1 ? um : que)) : "") + "." + (lista.some((p) => p.equipes.length > 1) ? " Os números são do ano inteiro de cada um." : "");
    return "Dos " + t + " pilotos que correram em 2026, " + com + " " + (com === 1 ? um : que) + ". Quanto mais alta a luz atrás de cada um, maior o número.";
  };

  function vaga(p, i, lista, k, equipe) {
    const d = F1.driver(p.cod, equipe || p.equipe), max = Math.max(1, ...lista.map((x) => x[k]));
    const rank = k === "pontos" ? p.pos : p[k] ? pos(F1.data.pilotos, p, k) : null;
    const outra = equipe && p.equipes.length > 1 && p.equipes.find((e) => e !== equipe);
    const sub = outra ? "Também correu pela " + F1.team(outra).nome : p.corridas < 5 ? f.plural(p.corridas, "corrida", "corridas") + " no ano" : null;
    return h`<li class="pl__vaga" data-cod="${p.cod}" data-team="${d.equipe}"${p[k] ? "" : F1.raw(" data-zero")} style="--v:${(p[k] / max).toFixed(3)}"><a href="${d.href}">
      <span class="pl__cena">${rank && h`<span class="pl__num" aria-hidden="true">${rank}</span>`}<span class="pl__corte"><img src="${d.foto}" alt="" width="720" height="1282" decoding="async"${i > 9 ? F1.raw(' loading="lazy"') : ""}></span></span>
      <span class="pl__pe"><span class="pl__nome">${rank && h`<span class="sr">${f.ord(rank)}, </span>`}${d.nome} <b>${d.sobrenome}</b>${sub && h`<small>${sub}</small>`}</span>
      <span class="pl__valor">${f.pontos(p[k])}<span class="sr"> ${p[k] === 1 ? ORDENS[k].un[0] : ORDENS[k].un[1]}</span></span></span></a></li>`;
  }

  function desenhar(root, animar) {
    const { ordem: k, equipe } = estado, ol = root.querySelector(".pl__grid");
    const antes = new Map([...ol.children].map((li) => [li.dataset.cod, li.getBoundingClientRect()]));
    const lista = F1.data.pilotos.filter((p) => !equipe || p.equipes.includes(equipe)).sort((a, b) => b[k] - a[k] || a.pos - b.pos);
    root.querySelector(".pl h1").textContent = manchete(lista, k, equipe);
    root.querySelector(".pl__texto > p").textContent = apoio(lista, k, equipe);
    ol.dataset.n = lista.length;
    F1.render(ol, h`${lista.map((p, i) => vaga(p, i, lista, k, equipe))}`);
    if (!animar || F1.reduzido()) return;
    for (const li of ol.children) {
      const a = antes.get(li.dataset.cod), b = li.getBoundingClientRect(), t = { duration: 720, easing: "cubic-bezier(.16,1,.3,1)" };
      if (!a) { li.animate([{ opacity: 0, transform: "translateY(40px)" }, { opacity: 1, transform: "none" }], t); continue; }
      if (a.top > innerHeight * 1.5 && b.top > innerHeight * 1.5) continue;
      li.animate([{ transformOrigin: "0 0", transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.height / b.height})` }, { transformOrigin: "0 0", transform: "none" }], t);
    }
  }

  /* ---------- comparison ---------- */
  const etapas = (d) => Object.fromEntries(d.etapas.map((e) => [e.gp, e]));
  function frente(a, b, campo) {       // rounds where both have the value; lower wins
    const eb = etapas(b), r = [0, 0];
    for (const e of a.etapas) { const x = e[campo], o = eb[e.gp] && eb[e.gp][campo]; if (e.status !== "ausente" && x != null && o != null && (campo !== "chegada" || (e.status === "terminou" && eb[e.gp].status === "terminou"))) r[x < o ? 0 : 1]++; }
    return r;
  }
  const conta = (r) => r[0] + r[1];

  async function comparar(root, a, b, vivo) {
    const [da, db] = await Promise.all([F1.load("piloto-" + a), F1.load("piloto-" + b)]);
    if (!vivo()) return;
    const A = F1.driver(a), B = F1.driver(b), ta = da.totais, tb = db.totais;
    const chegou = frente(da, db, "chegada"), largou = frente(da, db, "grid");
    // Two marks of the same colour must still be told apart.
    const estA = { id: a }, estB = { id: b };
    if (A.cor === B.cor) { estA.traco = false; estB.traco = true; }
    const dif = Math.abs(ta.pontos - tb.pontos), [m, n] = ta.pontos >= tb.pontos ? [A, B] : [B, A];
    root.querySelector(".cmp h2").textContent = dif ? m.sobrenome + " fez " + f.plural(dif, "ponto", "pontos") + " a mais que " + n.sobrenome : A.sobrenome + " e " + B.sobrenome + (ta.pontos ? " terminaram o ano empatados em pontos" : " passaram o ano sem pontuar");
    const quem = chegou[0] >= chegou[1] ? [A, chegou[0]] : [B, chegou[1]];
    root.querySelector(".cmp .sec__cab p").textContent = !conta(chegou) ? "Nunca terminaram a mesma corrida."
      : chegou[0] === chegou[1] ? "Nas " + conta(chegou) + " corridas em que os dois terminaram, cada um chegou na frente " + f.plural(chegou[0], "vez", "vezes") + "."
      : conta(chegou) === 1 ? "Os dois só terminaram juntos uma corrida, e " + quem[0].sobrenome + " chegou na frente."
      : "Das " + conta(chegou) + " corridas em que os dois terminaram, " + quem[0].sobrenome + " chegou na frente em " + (quem[1] === conta(chegou) ? "todas" : quem[1]) + ".";
    for (const [s, d] of [["a", A], ["b", B]]) {
      const l = root.querySelector(".cmp__lado--" + s); l.dataset.team = d.equipe;
      l.querySelector("img").src = d.foto; l.querySelector("select").value = d.cod;
      F1.render(l.querySelector(".cmp__troca"), h`<span>${d.time.nome}, ${f.ord(d.pos)} no campeonato</span><a href="${d.href}">Ver perfil</a>`);
    }
    const um = (v) => f.num(v, 1), rr = (d) => d.ritmoResultado && d.ritmoResultado.n >= 3 ? d.ritmoResultado.ritmoMedio : null;
    const ca = da.conversao, cb = db.conversao, itens = [
      { rotulo: "Pontos", a: ta.pontos, b: tb.pontos }, { rotulo: "Vitórias", a: ta.vitorias, b: tb.vitorias },
      { rotulo: "Pódios", a: ta.podios, b: tb.podios }, { rotulo: "Poles", a: ta.poles, b: tb.poles },
      { rotulo: "Poles que viraram vitória", a: ca.poleVitoria, b: cb.poleVitoria },
      { rotulo: "Largou no top 3 e foi ao pódio", a: ca.top3Podio, b: cb.top3Podio },
      { rotulo: "Voltas na liderança", a: ta.voltasLideradas, b: tb.voltasLideradas },
    ].filter((i) => i.a || i.b).concat([
      { rotulo: "Largou na frente do outro", a: largou[0], b: largou[1] }, { rotulo: "Chegou na frente do outro", a: chegou[0], b: chegou[1] },
    ].filter((i) => i.a || i.b), [
      { rotulo: "Posição média de largada", a: ta.mediaGrid, b: tb.mediaGrid, menor: true, formato: um },
      { rotulo: "Posição média em ritmo de corrida", a: rr(da), b: rr(db), menor: true, formato: um },
      { rotulo: "Posição média de chegada", a: ta.mediaChegada, b: tb.mediaChegada, menor: true, formato: um },
      { rotulo: "Abandonos", a: ta.abandonos, b: tb.abandonos, menor: true },
    ].filter((i) => i.a != null && i.b != null && (i.a || i.b)));
    const duelo = root.querySelector(".cmp__duelo"); duelo.textContent = "";
    F1.chart.duelo(duelo, { a: estA, b: estB, itens }, { titulo: "Comparação entre " + A.completo + " e " + B.completo });

    const linha = () => {
      const alvo = root.querySelector(".cmp__grafico"), acum = root.querySelector(".cmp__linha input:checked").value === "acum";
      alvo.textContent = "";
      const serie = (d) => { let s = 0; return d.pontosEtapa.map((v, i) => { s += v || 0; return acum ? s : d.etapas[i].status === "ausente" ? null : v; }); };
      F1.chart.linhas(alvo, { x: F1.chart.eixoGPs(), series: [{ ...estA, valores: serie(da) }, { ...estB, valores: serie(db) }] },
        { rotuloY: acum ? "Pontos somados" : "Pontos na etapa", min: 0, zoom: false, titulo: "Pontos de " + A.sobrenome + " e " + B.sobrenome });
    };
    linha();
    return linha;
  }

  F1.page("pilotos", {
    title: "Pilotos",
    load: () => ["pilotos"],
    render(root, param, ctx) {
      const P = F1.data.pilotos, cods = P.map((p) => p.cod);
      let par = param ? param.split("-") : [P[0].cod, P[1].cod];
      if (par.length !== 2 || par[0] === par[1] || par.some((c) => !cods.includes(c))) ctx.naoEncontrado();
      const times = Object.keys(F1.data.base.equipes).sort((a, b) => F1.team(a).pos - F1.team(b).pos);
      const opcoes = P.map((p) => { const d = F1.driver(p.cod); return h`<option value="${p.cod}">${d.sobrenome}</option>`; });
      const lado = (s, txt) => h`<div class="cmp__lado cmp__lado--${s}"><span class="cmp__foto"><img src="${F1.SILHUETA}" alt=""></span>
        <select aria-label="${txt}" data-lado="${s}">${opcoes}</select><div class="cmp__troca"></div></div>`;
      F1.render(root, h`<div class="pl-fora"><div class="pl"><div class="pl__texto"><h1></h1><p></p>
          ${F1.segmento("Ordenar por", Object.entries(ORDENS).map(([k, o]) => [k, o.nome]), estado.ordem)}
          <fieldset class="pl__times"><legend class="sr">Filtrar por equipe</legend><label data-dica="Todas as equipes"><input type="radio" name="pl-time" value=""${estado.equipe ? "" : F1.raw(" checked")}>Todas</label>
          ${times.map((t) => { const e = F1.team(t); return h`<label data-team="${t}" data-dica="${e.nome}"><input type="radio" name="pl-time" value="${t}" aria-label="${e.nome}"${estado.equipe === t ? F1.raw(" checked") : ""}><img src="${e.logo}" alt=""></label>`; })}</fieldset>
          <p><button class="botao botao--leve" type="button" data-cmp>Comparar dois pilotos</button></p></div>
        <ol class="pl__grid"></ol></div></div>
        <section class="sec cmp"><div class="sec__cab sec__cab--linha"><h2></h2><p></p></div>
          <div class="cmp__arena">${lado("a", "Primeiro piloto da comparação")}${lado("b", "Segundo piloto da comparação")}<div class="cmp__meio"><div class="cmp__duelo"></div></div></div>
          <figure class="painel cmp__linha"><div class="painel__cab"><h3>Pontos ao longo das etapas</h3>${F1.segmento("Como contar", [["acum", "Somando"], ["etapa", "Etapa a etapa"]], "acum")}</div><div class="cmp__grafico"></div></figure></section>`);
      desenhar(root, false);
      const seg = root.querySelector(".pl .segmento"), fs = root.querySelector(".pl__times");
      ctx.on(seg, "change", (e) => { estado.ordem = e.target.value; desenhar(root, true); F1.anunciar(root.querySelector(".pl h1").textContent); });
      ctx.on(fs, "change", (e) => { estado.equipe = e.target.value; F1.tip.hide(); desenhar(root, true); F1.anunciar(root.querySelector(".pl h1").textContent); });

      const sec = root.querySelector(".cmp"), rolar = (b) => sec.scrollIntoView({ behavior: b && !F1.reduzido() ? "smooth" : "instant", block: "start" });
      ctx.on(root.querySelector("[data-cmp]"), "click", () => { rolar(true); sec.querySelector("select").focus({ preventScroll: true }); });
      let vez = 0, linha = null;
      const novo = () => { const v = ++vez; return comparar(root, par[0], par[1], () => v === vez && !ctx.signal.aborted).then((l) => { if (l) linha = l; }).catch((e) => { console.error(e); F1.render(root.querySelector(".cmp__duelo"), ui.vazio("A comparação não carregou", "Confira se a pasta data está ao lado do index.html.")); }); };
      ctx.on(root.querySelector(".cmp__linha .segmento"), "change", () => linha && linha());
      for (const s of sec.querySelectorAll("select")) ctx.on(s, "change", () => {
        const i = s.dataset.lado === "a" ? 0 : 1, antigo = par[i];
        par[i] = s.value; if (par[0] === par[1]) par[1 - i] = antigo;      // picking the other one swaps sides
        try { history.replaceState(history.state, "", "#pilotos-" + par.join("-")); } catch (e) { /* sandboxed */ }
        novo().then(() => F1.anunciar(sec.querySelector("h2").textContent));
      });
      novo().then(() => { if (param && scrollY < 10 && !ctx.signal.aborted) rolar(false); });
    },
  });
})();

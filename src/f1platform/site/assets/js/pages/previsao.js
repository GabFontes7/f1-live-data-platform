/* Page #previsao: title chances for the next season. Data: previsao. */
(function () {
  "use strict";
  const { h, f, ui } = F1, C = F1.chart, raw = F1.raw;
  const lista = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  const soma = (a) => a.reduce((x, y) => x + y, 0);
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const N = 100;

  F1.css("previsao", `
  .prv-palco { position: relative; isolation: isolate; margin-top: calc(-1 * var(--topo-h)); }
  .prv-ceu { position: absolute; z-index: 1; pointer-events: none; top: calc(var(--topo-h) + clamp(1rem, 4vh, 3rem)); left: max(var(--goteira), calc(50% - var(--largura) / 2)); width: min(43vw, 40rem); display: grid; gap: var(--e4); }
  .prv-ceu h1 { font-size: clamp(2.5rem, 1.2rem + 3.9vw, 5.2rem); font-weight: 800; font-stretch: 122%; letter-spacing: -.035em; line-height: .92; max-width: 12ch; }
  .prv-ceu > p { color: var(--t2); font-size: 1.1rem; max-width: 38ch; }
  .prv-num { display: flex; gap: var(--e6); margin-top: var(--e2); }
  .prv-num b { display: block; font: 780 clamp(3rem, 1.4rem + 4.3vw, 5.6rem)/.88 var(--f-titulo); font-stretch: 118%; font-variant-numeric: tabular-nums; color: var(--team); transition: color var(--d3); }
  .prv-num small { font-size: .5em; font-weight: 600; } .prv-num span { display: block; margin-top: .5rem; font: 600 1.1rem/1.25 var(--f-titulo); } .prv-num span i { display: block; font-style: normal; font-weight: 400; color: var(--t2); font-size: .95rem; }
  .prv-leque { position: relative; height: clamp(38rem, 100svh - 7.5rem, 56rem); --rot: 15.5rem; }
  .prv-leque canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .prv-rot { position: absolute; top: 0; right: max(var(--goteira), calc(50% - var(--largura) / 2)); width: calc(var(--rot) - 1rem); height: 2.5rem; margin-top: -1.25rem; display: grid; grid-template-columns: 2.4rem 1fr auto; gap: .7rem; align-items: center; text-decoration: none;
    font: 600 1.05rem/1 var(--f-titulo); transition: opacity var(--d2); will-change: translate; }
  .prv-rot img { width: 2.4rem; height: 2.5rem; object-fit: contain; object-position: bottom; } .prv-rot b { font: 750 1.35rem/1 var(--f-titulo); font-stretch: 110%; font-variant-numeric: tabular-nums; color: var(--team); }
  .prv-rot[data-outros] { color: var(--t2); } .prv-rot[data-outros] b { color: var(--t2); } .prv-rot:hover span { text-decoration: underline; }
  .prv-pe { width: min(100% - 2 * var(--goteira), var(--largura)); margin: var(--e3) auto 0; display: grid; gap: var(--e3) var(--e7); align-items: start; }
  @media (min-width: 1000px) { .prv-pe { grid-template-columns: 17rem minmax(0, 1fr) 21rem; } }
  .prv-pe h2 { font-size: 1.35rem; line-height: 1.15; } .prv-pe > p { color: var(--t2); font-size: var(--tx-s); min-height: 4.6em; }
  .prv-ticks { position: relative; height: 1.5rem; margin: .1rem calc(6.5ch + 2.6rem) 0 calc(46px + var(--e4)); font: 500 .88rem/1 var(--f-titulo); color: var(--t3); }
  .prv-ticks span { position: absolute; white-space: nowrap; } .prv-ticks span:nth-child(2) { translate: -50% 0; color: var(--t1); left: calc(var(--p) * 100%); } .prv-ticks span:last-child { right: 0; }
  @media (max-width: 1000px) {
    .prv-palco { padding-top: var(--topo-h); } .prv-ceu { position: static; width: auto; margin: var(--e4) var(--goteira) 0; } .prv-ceu h1 { max-width: 14ch; font-stretch: 114%; }
    .prv-leque { height: 29rem; --rot: 10.3rem; margin-top: var(--e4); } .prv-rot { grid-template-columns: 1.8rem 1fr auto; gap: .4rem; font-size: .93rem; font-stretch: 86%; height: 2rem; margin-top: -1rem; } .prv-rot img { width: 1.8rem; height: 2rem; } .prv-rot b { font-size: 1.08rem; }
    .prv-num b { font-size: clamp(3.2rem, 17vw, 5rem); }
  }
  .prv-sorte { display: grid; gap: var(--e6) var(--e7); } @media (min-width: 1000px) { .prv-sorte { grid-template-columns: 7fr 6fr; } }
  .prv-cena { position: relative; min-height: 31rem; overflow: clip; display: grid; align-content: end; isolation: isolate; }
  .prv-cena::before { content: ""; position: absolute; inset: 0 0 20% 20%; z-index: -2; background: radial-gradient(48% 52% at 52% 48%, color-mix(in oklab, var(--team) 34%, transparent), transparent); transition: --team var(--d3); }
  .prv-cena > img { position: absolute; z-index: -1; right: 0; top: 0; height: 128%; max-width: none; mask: linear-gradient(#000 42%, transparent 66%); }
  .prv-cena[data-novo] > img { animation: prv-entra .7s var(--curva); } @keyframes prv-entra { from { opacity: 0; translate: 5rem 0; } }
  .prv-cena h3 { font-size: clamp(2.2rem, 1.4rem + 3vw, 4.4rem); font-weight: 800; font-stretch: 118%; letter-spacing: -.03em; line-height: .92; text-shadow: 0 0 .4em var(--asfalto); min-height: 1.84em; display: flex; flex-direction: column; justify-content: flex-end; }
  .prv-cena h3 small { font-size: 1.1rem; font-weight: 500; font-stretch: 100%; letter-spacing: 0; line-height: 1.5; color: var(--t2); }
  @media (max-width: 640px) { .prv-cena { min-height: 38rem; } .prv-cena > img { height: 72%; right: -1rem; mask: linear-gradient(#000 52%, transparent 80%); } .prv-ticks span:first-child { display: none; } }
  .prv-seis { display: grid; margin-top: var(--e4); padding: 0; } .prv-seis li { display: grid; grid-template-columns: 1.6rem 7.6rem minmax(0, 1fr) 2.8rem; gap: .7rem; align-items: center; min-height: 1.95rem; font: 600 1rem/1 var(--f-titulo); }
  .prv-seis li > :first-child { color: var(--t3); text-align: right; } .prv-seis li > :last-child { text-align: right; font-variant-numeric: tabular-nums; } .prv-seis i { height: 7px; width: calc(var(--v) * 100%); background: linear-gradient(90deg, color-mix(in oklab, var(--team) 20%, transparent), var(--team)); transition: width var(--d3) var(--curva); }
  .prv-bot { display: flex; flex-wrap: wrap; gap: var(--e3); margin-bottom: var(--e5); }
  .prv-placar { display: grid; } .prv-placar > div { display: grid; grid-template-columns: 7rem minmax(0, 1fr) 6.4rem; gap: .8rem; align-items: center; min-height: 2.4rem; font: 600 1.02rem/1 var(--f-titulo); }
  .prv-placar > div > :last-child { text-align: right; font-variant-numeric: tabular-nums; } .prv-placar small { color: var(--t2); font-weight: 500; margin-left: .4rem; }
  .prv-placar .bar { position: relative; height: 1.5rem; border-bottom: 1px solid var(--linha); } .prv-placar .bar i { position: absolute; left: 0; bottom: 0; height: 9px; width: calc(var(--v) * 100%); background: linear-gradient(90deg, color-mix(in oklab, var(--team) 25%, transparent), var(--team)); transition: width var(--d2) var(--curva); }
  .prv-placar .bar u { position: absolute; left: calc(var(--m) * 100%); width: 2px; top: 0; bottom: -1px; background: var(--t1); }
  .prv-fita { display: flex; height: 3.2rem; margin-top: var(--e5); gap: 1px; } .prv-fita i { flex: 1; background: #ffffff0e; min-width: 0; } .prv-fita i[data-team] { background: linear-gradient(color-mix(in oklab, var(--team) 55%, #fff), var(--team) 30%, color-mix(in oklab, var(--team) 25%, transparent)); }
  .prv-conta { color: var(--t2); margin-top: var(--e3); min-height: 3.2em; font-size: var(--tx-s); }
  .prv-puxa { display: grid; } .prv-puxa a { display: grid; grid-template-columns: 7rem minmax(0, 1fr) 2.6rem; gap: 0 1rem; align-items: center; min-height: 2.7rem; text-decoration: none; font: 600 1.02rem/1 var(--f-titulo); border-bottom: 1px solid #ffffff0d; } .prv-puxa a:hover { background: #ffffff0a; }
  .prv-puxa a > span:nth-child(2) { position: relative; height: 1.4rem; background: linear-gradient(var(--linha-forte), var(--linha-forte)) calc(var(--z) * 100%) 0 / 1px 100% no-repeat; }
  .prv-puxa i { position: absolute; top: 5px; height: 12px; left: calc(var(--a) * 100%); width: calc(var(--w) * 100% - 2px); min-width: 1px; } .prv-puxa em { font-style: normal; text-align: right; font-variant-numeric: tabular-nums; }
  .prv-carro { background: var(--team); } .prv-piloto { background: #fff; } .prv-conf { background: var(--t3); }
  .prv-leg { display: flex; flex-wrap: wrap; gap: .4rem 1.3rem; font: 500 .95rem/1.2 var(--f-titulo); color: var(--t2); margin-bottom: var(--e4); } .prv-leg i { display: inline-block; width: 1.3rem; height: 10px; margin-right: .5rem; }
  .prv-cen td { position: relative; } .prv-cen td i { position: absolute; left: .6rem; bottom: 2px; height: 3px; width: calc(var(--v) * (100% - 1.2rem)); background: var(--team); } .prv-cen th small { display: block; white-space: normal; font-stretch: 100%; font-weight: 400; font-size: .84rem; line-height: 1.35; min-width: 9.5rem; max-width: 15rem; margin: .3rem 0 0 auto; font-family: var(--f-texto); } .prv-cen thead th { white-space: normal; } @media (max-width: 900px) { .prv-cen th small { min-width: 7.6rem; } }
  .prv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: var(--e5) var(--e6); padding: 0; }
  .prv-grid li { display: grid; grid-template-columns: auto 1fr; gap: 0 1rem; align-items: end; border-bottom: 2px solid var(--team); } .prv-grid li > span { display: flex; } .prv-grid img { width: 3.5rem; height: 3.9rem; object-fit: cover; object-position: top; } .prv-grid img + img { margin-left: -.7rem; }
  .prv-grid div { font: 500 1rem/1.25 var(--f-titulo); padding-bottom: .5rem; } .prv-grid div a:first-child { display: block; font-weight: 700; text-decoration: none; font-size: 1.12rem; } .prv-grid small { font-size: .95rem; color: var(--t2); } .prv-grid small a { text-decoration: none; } .prv-grid a:hover { text-decoration: underline !important; }
  .prv-regra { padding: 0; } .prv-regra li { padding: .8rem 0; border-bottom: 1px solid #ffffff14; } .prv-regra small { display: block; color: var(--t2); font-size: .9rem; margin-top: .2rem; } .prv-regra .duvida { color: var(--t1); font-weight: 600; } .prv-regra .duvida::before { content: "? "; font-family: var(--f-titulo); font-weight: 800; }
  .prv-prova { display: grid; } .prv-prova > div { display: grid; grid-template-columns: minmax(0, 1fr) auto 3.6rem; gap: 0 1.2rem; align-items: center; padding: .75rem 0; border-bottom: 1px solid #ffffff14; } .prv-prova b { font: 650 1.1rem/1.2 var(--f-titulo); } .prv-prova small { display: block; color: var(--t2); font-size: .9rem; line-height: 1.35; }
  .prv-prova .cs { display: flex; gap: 5px; } .prv-prova .cs i { width: clamp(14px, 2.2vw, 30px); height: 1.5rem; } .prv-prova .cs .sim { background: var(--t1); } .prv-prova .cs .nao { box-shadow: inset 0 0 0 1.5px var(--perigo); background: linear-gradient(to top right, transparent 46%, var(--perigo) 46% 54%, transparent 54%); }
  .prv-prova > div > span:last-child { text-align: right; font: 700 1.1rem/1 var(--f-titulo); } .prv-prova .perdeu > span:last-child { color: var(--perigo); }
  .prv-met { padding: 0; list-style: none; display: grid; gap: var(--e4); } .prv-met li { padding-left: 1.4rem; border-left: 2px solid var(--team); font-size: var(--tx-l); line-height: 1.45; max-width: 62ch; } .prv-lim li { border-left: 1px dashed var(--t3); font-size: var(--tx-m); color: var(--t2); }
  .prv-font { font-size: var(--tx-s); color: var(--t2); margin-top: var(--e6); } .prv-font a { margin-right: 1rem; }
  `);

  // Split n units among shares: largest remainder, so the parts always add up to n.
  const repartir = (v, n) => {
    const t = soma(v) || 1, q = v.map((x) => x / t * n), r = q.map(Math.floor);
    q.map((x, i) => [x - r[i], i]).sort((a, b) => b[0] - a[0]).slice(0, n - soma(r)).forEach(([, i]) => r[i]++);
    return r;
  };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } };
  const elo = (u, t) => /^https:\/\//.test(u) ? h`<a href="${u}" target="_blank" rel="noopener noreferrer">${t || host(u)}</a>` : null;

  function desenhar(root, P, ctx) {
    const codP = P.ordem_pilotos, codE = P.ordem_equipes, central = Math.max(0, P.niveis.findIndex((n) => n.central));
    const rank = [...P.pilotos].sort((a, b) => b.titulo - a.titulo), rankE = [...P.equipes].sort((a, b) => b.titulo - a.titulo);
    const lider = rank[0], ld = F1.driver(lider.cod, lider.equipe), ano = P.temporada;
    ctx.equipe(lider.equipe);
    const dp = Object.fromEntries(P.pilotos.map((p) => [p.cod, F1.driver(p.cod, p.equipe)]));
    const nome = (c) => (dp[c] || F1.driver(c)).sobrenome;
    const MODOS = {
      pilotos: { cods: codP, ordem: rank.map((p) => p.cod), n: rank.filter((p) => p.titulo >= 0.01).length, cor: (c) => dp[c].cor, time: (c) => dp[c].equipe, nome, href: (c) => dp[c].href, img: (c) => dp[c].rosto, outros: (k) => `Outros ${k}` },
      equipes: { cods: codE, ordem: rankE.map((e) => e.equipe), n: rankE.filter((e) => e.titulo >= 0.01).length, cor: (c) => F1.team(c).cor, time: (c) => c, nome: (c) => F1.team(c).nome, href: (c) => F1.team(c).href, img: (c) => F1.team(c).logo, outros: (k) => `Outras ${k}` },
    };
    const top = MODOS.pilotos.ordem.slice(0, MODOS.pilotos.n), resto = rank.slice(top.length);
    const cents = Math.round(lider.titulo * 100), top3E = [...P.equipes].sort((a, b) => b.top3 - a.top3)[0];
    const dez = [...P.pilotos].sort((a, b) => b.pontos - a.pontos).slice(0, 10), braco = [...dez].sort((a, b) => b.decomposicao.pontos_piloto - a.decomposicao.pontos_piloto)[0];
    const lideraCen = P.cenarios.filter((c) => codP[c.pilotos.titulo.indexOf(Math.max(...c.pilotos.titulo))] === lider.cod).length;

    /* grid and calendar news */
    const b26 = F1.data.base.pilotos, trocas = P.pilotos.filter((p) => !b26[p.cod] || b26[p.cod].equipe !== p.equipe), fora = Object.keys(b26).filter((c) => !dp[c]);
    const semOk = P.pilotos.filter((p) => !p.confirmado);
    // Reading of the sources on that date (docs/site/PREVISAO.md); a newer lookup drops the caveat.
    const ressalva = P.grid.consultado_em === "2026-12-22" && ["alo", "str"].every((c) => dp[c] && dp[c].equipe === "astonmartin");
    const alias = { "Grã-Bretanha": "Inglaterra", "Espanha (Madri)": "Espanha", "Estados Unidos (Austin)": "Estados Unidos" }, limpo = (s) => String(s).replace(/^(GP )?(d[aeo]s? )?/, "");
    const cal26 = F1.data.base.gps.map((g) => limpo(g.nome)), cal27 = P.calendario.map((c) => alias[c.gp] || c.gp);
    const entram = P.calendario.filter((c, i) => !cal26.includes(cal27[i])).map((c) => c.gp), saem = cal26.filter((c) => !cal27.includes(c));

    /* validation: one mark per cut */
    const MET = { log_loss_vitoria: "Confiança dada a quem venceu", brier_vitoria: "Chance de vitória de cada piloto", brier_podio: "Quem vai ao pódio", brier_top10: "Quem termina no top 10", erro_medio_pontos: "Pontos de cada piloto", ordem_spearman: "Ordem final dos pilotos" };
    const REF = { pontos: "contra supor que tudo segue como os pontos até ali", frequencia: "contra repetir a taxa de vitórias e pódios até ali" };
    const prova = P.placar_validacao.map((x) => ({ ...x, cortes: P.validacao.map((v) => { const a = v.metricas.modelo[x.metrica], b = v.metricas[x.referencia][x.metrica]; return { v, win: x.metrica === "ordem_spearman" ? a > b : a < b }; }) })).sort((a, b) => b.ganhou / b.de - a.ganhou / a.de);
    const perdeu = prova.filter((x) => x.ganhou * 2 < x.de), curto = { brier_podio: "no pódio", ordem_spearman: "na ordem final", erro_medio_pontos: "nos pontos", brier_vitoria: "na chance de vitória", log_loss_vitoria: "em quem venceu", brier_top10: "no top 10" };
    const sempreLider = P.validacao.every((v) => v.lider_na_epoca === v.campeao_real);

    F1.render(root, h`
    <div class="prv-palco"><div class="prv-ceu"><h1>${ld.sobrenome} começa ${ano} na frente</h1>
      <p>Mas em ${100 - cents} de cada 100 temporadas simuladas o título vai para outro nome. É brincadeira séria: estatística, não profecia.</p>
      <div class="prv-num">${["pilotos", "equipes"].map((m) => h`<div data-num="${m}"><b></b><span></span></div>`)}</div></div>
      <div class="prv-leque" role="group" aria-label="Chances de título"><canvas aria-hidden="true"></canvas></div>
      <div class="prv-pe"><div><h2>Quanto o inverno muda os carros?</h2>${F1.segmento("Título de", [["pilotos", "Pilotos"], ["equipes", "Construtores"]], "pilotos")}</div>
        <div><div id="prv-tempo"></div><div class="prv-ticks" style="--p:${central / Math.max(1, P.niveis.length - 1)}"><span>Nada</span><span>aposta do modelo</span><span>Tudo</span></div></div>
        <p id="prv-fala" aria-live="polite"></p></div></div>

    <section class="sec"><div class="sec__cab sec__cab--linha"><h2>Sorteie uma temporada</h2><p>O computador correu ${ano} ${f.num(P.simulacoes, 0)} vezes. Aqui estão ${P.amostra.length} delas. Tire uma por vez e veja o placar se aproximar da previsão, que é o risco branco em cada barra.</p></div>
      <div class="prv-sorte"><div class="prv-cena"></div>
        <div><div class="prv-bot"><button class="botao" type="button" data-n="1">Sortear uma temporada</button><button class="botao botao--leve" type="button" data-n="10">Mais 10</button><button class="botao botao--leve" type="button" data-n="0">Recomeçar</button></div>
          <div class="prv-placar"></div><div class="prv-fita" aria-hidden="true">${P.amostra.map(() => h`<i></i>`)}</div><p class="prv-conta" aria-live="polite"></p></div></div></section>

    <section class="sec sec--lado"><div class="sec__cab"><h2>${ld.sobrenome} pode fazer ${f.pontos(lider.p10)} ou ${f.pontos(lider.p90)} pontos</h2><p>Os dez pilotos com mais pontos nas simulações. Crista larga é futuro incerto: em 8 de cada 10 temporadas simuladas, ${ld.sobrenome} fica entre esses dois números.</p></div><div id="prv-dens"></div></section>

    <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${F1.team(top3E.equipe).nome} termina no top 3 em ${f.pct(top3E.top3)} das simulações</h2><p>Chance de cada equipe terminar em cada posição entre os construtores. Quanto mais clara a célula, mais provável.</p></div><div id="prv-eq"></div></section>

    <section class="sec sec--lado sec--inversa"><div class="sec__cab"><h2>${nome(braco.cod)} é quem mais tira do próprio braço</h2><p>Quantos pontos cada parte soma, ou custa, quando comparada com uma média do grid no lugar dela. O número à direita é a parte do piloto, medida só contra o companheiro de equipe.</p></div>
      <div><div class="prv-leg"><span><i style="background:linear-gradient(90deg,var(--mercedes),var(--ferrari),var(--redbullracing))"></i>Carro</span><span><i class="prv-piloto"></i>Piloto</span><span><i class="prv-conf"></i>Confiabilidade</span></div><div class="prv-puxa"></div></div></section>

    <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${ld.sobrenome} lidera em ${lideraCen === P.cenarios.length ? "todos os" : `${lideraCen} de ${P.cenarios.length}`} cenários</h2><p>A mesma conta, com hipóteses diferentes sobre o inverno e sobre o que valeu em 2026. Porcentagem é a chance de título.</p></div>
      <div class="rolagem"><table class="tempos prv-cen"><caption class="sr">Chance de título por cenário</caption><thead><tr><th class="fixa">Piloto</th>${P.cenarios.map((c) => h`<th class="n">${c.nome}<small>${c.texto}</small></th>`)}</tr></thead>
        <tbody>${top.map((c) => h`<tr data-team="${dp[c].equipe}"><th scope="row" class="fixa">${ui.eq(c, dp[c].equipe)}<a href="${dp[c].href}">${nome(c)}</a></th>${P.cenarios.map((s) => { const v = s.pilotos.titulo[codP.indexOf(c)]; return h`<td class="n ${v === Math.max(...s.pilotos.titulo) ? "cor" : ""}">${f.pct(v)}<i style="--v:${v.toFixed(4)}"></i></td>`; })}</tr>`)}
        <tr><th scope="row" class="fixa">Outros ${resto.length}</th>${P.cenarios.map((s) => h`<td class="n">${f.pct(soma(resto.map((p) => s.pilotos.titulo[codP.indexOf(p.cod)])))}</td>`)}</tr></tbody></table></div></section>

    <section class="sec"><div class="sec__cab sec__cab--linha"><h2>${trocas.length ? `${lista(trocas.map((p) => nome(p.cod)))} ${trocas.length > 1 ? "mudam" : "muda"} de lugar no grid` : `O grid de ${ano} é o mesmo que terminou 2026`}</h2><p>${fora.length ? `${lista(fora.map((c) => F1.driver(c).sobrenome))} correram em 2026 e não estão na lista. ` : ""}Consulta feita em ${f.dataLonga(P.grid.consultado_em)}.</p></div>
      <ul class="prv-grid">${codE.map((e) => { const t = F1.team(e), ps = P.pilotos.filter((p) => p.equipe === e); return h`<li data-team="${e}"><span>${ps.map((p) => h`<img src="${dp[p.cod].rosto}" alt="" loading="lazy">`)}</span><div><a href="${t.href}">${t.nome}</a><small>${ps.map((p, i) => h`${i ? " e " : ""}<a href="${dp[p.cod].href}">${nome(p.cod)}</a>${p.confirmado ? null : " (não confirmado)"}`)}</small></div></li>`; })}</ul>
      <div class="colunas" style="margin-top:var(--e7)"><div><h3>Regras que mudam</h3><ul class="prv-regra">${P.grid.regulamento.map((r) => h`<li>${r.texto}<small>${r.situacao === "ratificado" ? "Ratificado" : h`<span class="duvida">${r.situacao[0].toUpperCase() + r.situacao.slice(1)}</span>`}, em ${f.dataLonga(r.data)}. ${elo(r.fontes[0])}</small></li>`)}</ul></div>
        <div><h3>Calendário e vagas</h3><ul class="prv-regra"><li>${P.calendario.length} etapas e ${P.calendario.filter((c) => c.sprint).length} sprints.${entram.length ? ` Entram ${lista(entram)}.` : ""}${saem.length ? ` ${saem.length > 1 ? "Saem" : "Sai"} ${lista(saem)}.` : ""}<small>Primeira etapa: ${P.calendario[0].gp}. Última: ${P.calendario[P.calendario.length - 1].gp}.</small></li>
          <li>${semOk.length ? h`<span class="duvida">Sem confirmação: ${lista(semOk.map((p) => nome(p.cod)))}.</span>` : `As ${P.pilotos.length} vagas constam na lista oficial da F1.`}${ressalva ? h` <span class="duvida">A Crash trata Alonso e Stroll, da Aston Martin, só como esperados.</span>` : null}<small>${P.grid.fontes.filter((x) => x.assunto === "grid").map((x, i) => h`${i ? " · " : ""}${elo(x.url)}, ${f.data(x.data)}`)}</small></li>
          <li>Nenhuma mudança de regra entra na conta.<small>O efeito delas sobre a ordem das equipes não dá para medir antes da primeira corrida.</small></li></ul></div></div></section>

    <section class="sec sec--lado"><div class="sec__cab"><h2>Nos testes, ganhou ${soma(prova.map((x) => x.ganhou))} de ${soma(prova.map((x) => x.de))} comparações${perdeu.length ? ` e perdeu ${lista(perdeu.map((x) => curto[x.metrica] || x.metrica))}` : ""}</h2>
      <p>O modelo viu 2026 só até a etapa ${lista(P.validacao.map((v) => v.treino_ate_etapa))} e tentou prever o resto. Cada quadro é um desses testes: cheio quando errou menos que a conta simples, riscado quando errou mais.</p></div>
      <div><div class="prv-prova">${prova.map((x) => h`<div class="${x.ganhou * 2 < x.de ? "perdeu" : ""}"><span><b>${MET[x.metrica] || x.metrica}</b><small>${REF[x.referencia] || x.referencia}</small></span><span class="cs" aria-hidden="true">${x.cortes.map((c) => h`<i class="${c.win ? "sim" : "nao"}" data-dica="${`Até a etapa ${c.v.treino_ate_etapa}: ${c.win ? "errou menos" : "errou mais"}`}"></i>`)}</span><span>${x.ganhou} de ${x.de}</span></div>`)}</div>
      <p class="nota" style="margin-top:var(--e5)"><b>Sem exagero.</b> Os testes se sobrepõem, então não são ${P.validacao.length} provas independentes.${sempreLider ? ` ${nome(P.validacao[0].campeao_real)} já liderava em todos eles: acertar o campeão de 2026 prova pouco.` : ""} E a virada de ano, a maior incerteza de todas, não pôde ser testada.</p></div></section>

    <section class="sec sec--lado"><div class="sec__cab"><h2>Como a conta é feita</h2><p>Sem inteligência artificial: só estatística comum e sorteio repetido.</p></div><ol class="prv-met">${P.metodologia.map((m) => h`<li>${m}</li>`)}</ol></section>
    <section class="sec sec--lado sec--junto"><div class="sec__cab"><h2>O que ela não sabe</h2></div><div><ul class="prv-met prv-lim">${P.limitacoes.map((m) => h`<li>${m}</li>`)}</ul></div></section>`);

    const $ = (s) => root.querySelector(s);
    leque(root, P, MODOS, central, ctx);
    sorteio(root, P, top, dp, ctx);

    const D = P.densidade.pilotos;
    C.densidade($("#prv-dens"), { bordas: D.bordas, linhas: codP.map((c, i) => { const p = P.pilotos.find((x) => x.cod === c); return { id: c, p: D.linhas[i], mediana: p.mediana, p10: p.p10, p90: p.p90 }; }) }, { limite: 10, titulo: "Pontos simulados em " + ano });
    C.calor($("#prv-eq"), { colunas: codE.map((_, i) => ({ curto: f.ord(i + 1), nome: f.ord(i + 1) + " lugar" })), linhas: [...P.equipes].sort((a, b) => b.pontos - a.pontos).map((e) => ({ id: e.equipe, valores: e.posicoes })) },
      { melhorMenor: false, min: 0, teto: 0.6, formato: (v) => (v ? f.pct(v) : "0%"), formatoCelula: (v) => (v >= 0.005 ? f.pct(v) : ""), legenda: ["improvável", "provável"], titulo: "Chance por posição" });

    const K = [["pontos_carro", "carro", "Carro"], ["pontos_piloto", "piloto", "Piloto"], ["pontos_confiabilidade", "conf", "Confiabilidade"]];
    const lados = dez.map((p) => { let a = 0, b = 0; const seg = K.map(([k, cl]) => { const v = p.decomposicao[k]; if (v < 0) { b += v; return [cl, b, -v]; } a += v; return [cl, a - v, v]; }); return { p, seg, a, b }; });
    const lo = Math.min(...lados.map((l) => l.b)) * 1.1, hi = Math.max(...lados.map((l) => l.a)) * 1.02, amp = hi - lo;
    F1.render($(".prv-puxa"), lados.map(({ p, seg }) => { const d = p.decomposicao, s = (v) => f.dif(v, 0); return h`<a href="${dp[p.cod].href}" data-team="${p.equipe}" data-dica="${`${nome(p.cod)}: carro ${s(d.pontos_carro)}, piloto ${s(d.pontos_piloto)}, confiabilidade ${s(d.pontos_confiabilidade)} pontos`}"><span>${nome(p.cod)}</span><span style="--z:${(-lo / amp).toFixed(4)}">${seg.map(([cl, x, w]) => h`<i class="prv-${cl}" style="--a:${((x - lo) / amp).toFixed(4)};--w:${(w / amp).toFixed(4)}"></i>`)}</span><em>${s(d.pontos_piloto)}</em></a>`; }));
  }

  /* ---------- the fan: 100 light trails, one per simulated season out of 100 ---------- */
  function leque(root, P, MODOS, central, ctx) {
    const box = root.querySelector(".prv-leque"), cv = box.querySelector("canvas"), fala = root.querySelector("#prv-fala");
    const st = { modo: "pilotos", nivel: central, foco: null };
    let sem = 7; const rnd = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
    const tr = Array.from({ length: N }, () => ({ y: F1.spring(0.5, 4 + rnd() * 3), c: [120, 120, 120], k: [120, 120, 120], a: 1, g: null, f1: rnd() * 6.28, f2: rnd() * 6.28, r: rnd(), v: 0.10 + rnd() * 0.12 }));
    const caos = F1.spring(0, 4); let rot = [], W = 1, H = 1, nasce = 0;
    const alvo = () => {
      const M = MODOS[st.modo], T = P.niveis[st.nivel][st.modo].titulo, val = (c) => T[M.cods.indexOf(c)] || 0, qt = repartir(M.ordem.map(val), N);
      const grupos = M.ordem.slice(0, M.n).map((c, i) => ({ id: c, v: val(c), n: qt[i], donos: Array(qt[i]).fill(c) }));
      const rs = M.ordem.slice(M.n); grupos.push({ id: "outros", v: soma(rs.map(val)), n: soma(qt.slice(M.n)), donos: rs.flatMap((c, i) => Array(qt[M.n + i]).fill(c)), k: rs.length });
      const vivos = grupos.filter((g) => g.n).length, vao = 0.026, m0 = innerWidth < 1000 ? 0.03 : 0.105, passo = (1 - m0 - 0.03 - vao * (vivos - 1)) / N;
      let y = m0, i = 0;
      for (const g of grupos) { const a = y; for (const c of g.donos) { const t = tr[i++]; t.y.to = y + passo / 2; t.k = rgb(M.cor(c)); t.g = g.id; y += passo; } g.y = (a + y) / 2; if (g.n) y += vao; }
      caos.to = P.niveis[st.nivel].nivel / 100;
      return { M, grupos };
    };
    const rotulos = ({ M, grupos }, novo) => {
      if (novo) {
        box.querySelectorAll(".prv-rot").forEach((e) => e.remove());
        rot = grupos.map((g) => { const a = document.createElement(g.id === "outros" ? "div" : "a"); a.className = "prv-rot"; a.dataset.g = g.id; if (g.id === "outros") a.dataset.outros = ""; else { a.href = M.href(g.id); a.dataset.team = M.time(g.id); }
          F1.render(a, h`${g.id === "outros" ? h`<i></i>` : h`<img src="${M.img(g.id)}" alt="">`}<span>${g.id === "outros" ? M.outros(g.k) : M.nome(g.id)}</span><b></b>`); box.append(a); return { el: a, id: g.id, y: F1.spring(g.y, 7), num: g.v }; });
      }
      // Push labels apart, then back inside the box.
      const min = (innerWidth < 1000 ? 36 : 43) / H, ys = grupos.map((g) => g.y);
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + min);
      let fim = 1 - min / 2; for (let i = ys.length - 1; i >= 0; i--) { ys[i] = Math.min(ys[i], fim); fim = ys[i] - min; }
      grupos.forEach((g, i) => { const r = rot[i]; r.y.to = ys[i]; if (novo) r.y.v = ys[i]; r.el.querySelector("b").textContent = f.pct(g.v); });
    };
    const nums = () => ["pilotos", "equipes"].forEach((m) => {
      const M = MODOS[m], T = P.niveis[st.nivel][m].titulo, v = Math.max(...T), c = M.cods[T.indexOf(v)], el = root.querySelector(`[data-num="${m}"]`), b = el.querySelector("b"), de = +(b.dataset.v || 0);
      el.dataset.team = M.time(c); b.dataset.v = v; F1.render(el.querySelector("span"), h`${M.nome(c)}<i>${m === "pilotos" ? "título de pilotos" : "título de construtores"}</i>`);
      F1.tween({ from: de, to: v, ms: 700, on: (x) => { if (+b.dataset.v === v) F1.render(b, h`${Math.round(x * 100)}<small>%</small>`); } });
    });
    const texto = () => {
      const n = P.niveis[st.nivel], M = MODOS[st.modo], T = n[st.modo].titulo, v = Math.max(...T), c = M.cods[T.indexOf(v)];
      const como = !n.nivel ? "Os carros voltam iguais aos do fim de 2026." : n.nivel === 100 ? "As forças são sorteadas de novo." : `Em média, cada carro ganha ou perde ${f.num(n.mudanca_media_pct, 2)}% do tempo de volta.`;
      fala.textContent = `${como} ${M.nome(c)} fica com ${f.pct(v)} das temporadas. Cada traço é uma em cada 100, na cor de quem leva o título. Porcentagens arredondadas podem não somar 100%.`;
    };
    const mudar = (novo) => { rotulos(alvo(), novo); nums(); texto(); pinta.redraw(); };
    let lt = null;

    const pinta = F1.canvas(cv, (g, w, hh, { t, dt, reduzido }) => {
      if (w !== W || hh !== H) { W = w; H = hh; if (rot.length) { rotulos(alvo(), false); rot.forEach((r) => { r.y.v = r.y.to; }); } }
      nasce = reduzido ? 1 : Math.min(1, nasce + dt / 1.6);
      const peq = w < 1000, cs = getComputedStyle(box), rw = parseFloat(cs.getPropertyValue("--rot")) * 16, dir = rot[0] ? parseFloat(getComputedStyle(rot[0].el).right) : 20;
      const x0 = peq ? -10 : Math.max(0, (w - 1440) / 2) - 10, y0 = peq ? hh * 0.5 : hh * 0.86, x1 = w - dir - rw, dx = x1 - x0, ate = 1 - (1 - nasce) ** 3, SEG = 44;
      caos.step(dt || 0.016);
      g.lineCap = "round"; g.globalCompositeOperation = "lighter";
      for (const q of tr) {
        q.y.step(dt || 0.016); const kk = reduzido ? 1 : 1 - Math.exp(-5 * (dt || 0.016)); for (let i = 0; i < 3; i++) q.c[i] += (q.k[i] - q.c[i]) * kk;
        q.a += ((st.foco && st.foco !== q.g ? 0.1 : 1) - q.a) * (reduzido ? 1 : Math.min(1, dt * 9));
        const y1 = q.y.v * hh, cor = q.c.map(Math.round).join(","), pt = (u) => {
          const e = u < 0.12 ? 0 : (u - 0.12) / 0.88, s = e * e * e * (e * (6 * e - 15) + 10), env = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 1.5;
          const onda = (Math.sin(u * 9 + q.f1 + t * 0.22) * 0.6 + Math.sin(u * 17 + q.f2 - t * 0.3) * 0.4) * env * (0.006 + caos.v * 0.075) * hh;
          return [x0 + dx * u, y0 + (q.r - 0.5) * hh * 0.035 + (y1 - y0 - (q.r - 0.5) * hh * 0.035) * s + onda];
        };
        g.beginPath(); const nS = Math.max(2, Math.round(SEG * ate)); for (let i = 0; i <= nS; i++) { const p = pt(i / SEG); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
        const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, `rgba(${cor},0)`); gr.addColorStop(0.4, `rgba(${cor},${0.28 * q.a})`); gr.addColorStop(1, `rgba(${cor},${0.9 * q.a})`);
        g.strokeStyle = gr; g.lineWidth = peq ? 1.1 : 1.6; g.stroke(); g.globalAlpha = 0.09; g.lineWidth = peq ? 5 : 8; g.stroke(); g.globalAlpha = 1;
        if (!reduzido && nasce === 1 && q.r < 0.3) { const u = ((t * q.v + q.r * 9) % 1.25); if (u < 1) { const a = pt(Math.max(0, u - 0.045)), b = pt(u); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = `rgba(255,255,255,${0.75 * u * q.a})`; g.lineWidth = 1.6; g.stroke(); } }
        if (nasce === 1) { g.fillStyle = `rgba(255,255,255,${0.75 * q.a})`; g.fillRect(x1 - 3, y1 - 1, 4, 2); }
      }
      for (const r of rot) { r.y.step(dt || 0.016); r.el.style.translate = `0 ${(r.y.v * hh).toFixed(1)}px`; }
      return true;
    });
    const foco = (e) => { const a = e.target.closest(".prv-rot"); st.foco = a ? a.dataset.g : null; rot.forEach((r) => { r.el.style.opacity = st.foco && st.foco !== r.id ? 0.35 : 1; }); pinta.redraw(); };
    ctx.on(box, "pointerover", foco); ctx.on(box, "pointerleave", foco); ctx.on(box, "focusin", foco); ctx.on(box, "focusout", () => foco({ target: box }));
    ctx.on(root.querySelector(".prv-pe .segmento"), "change", (e) => { st.modo = e.target.value; st.foco = null; mudar(true); });
    lt = F1.linhaTempo(root.querySelector("#prv-tempo"), { min: 0, max: P.niveis.length - 1, valor: central, segundos: 11, rotulo: "Quanto o inverno muda os carros", texto: (i) => P.niveis[i].nivel + "%", aoMudar: (i) => { st.nivel = i; mudar(false); } });
    H = cv.clientHeight || 600; mudar(true);
    return lt;
  }

  /* ---------- draw a season ---------- */
  function sorteio(root, P, top, dp, ctx) {
    const cena = root.querySelector(".prv-cena"), placar = root.querySelector(".prv-placar"), fita = [...root.querySelectorAll(".prv-fita i")], conta = root.querySelector(".prv-conta"), bots = [...root.querySelectorAll(".prv-bot button")];
    const alvo = (c) => P.pilotos.find((p) => p.cod === c).titulo, esc = Math.max(0.6, alvo(top[0]) + 0.1);
    let fila = [], feitas = 0, cont = {}, giro = 0;
    ctx.aoSair(() => clearInterval(giro));
    F1.render(placar, [...top, "outros"].map((c) => h`<div data-c="${c}"${c === "outros" ? "" : h` data-team="${dp[c].equipe}"`}><span>${c === "outros" ? "Outros " + (P.pilotos.length - top.length) : dp[c].sobrenome}</span><span class="bar"><i></i><u style="--m:${(Math.min(1, (c === "outros" ? 1 - soma(top.map(alvo)) : alvo(c)) / esc)).toFixed(4)}"></u></span><span></span></div>`));
    const reset = () => { fila = P.amostra.map((_, i) => i); for (let i = fila.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [fila[i], fila[j]] = [fila[j], fila[i]]; } feitas = 0; cont = {}; fita.forEach((e) => { e.removeAttribute("data-team"); }); };
    const mostra = (s) => {
      const d = dp[s.campeao] || F1.driver(s.campeao), mx = s.top6[0][1];
      cena.dataset.team = d.equipe; cena.removeAttribute("data-novo");
      F1.render(cena, h`<img src="${d.foto}" alt=""><h3><small>Título de ${P.temporada} na ${f.ord(feitas, true)} temporada sorteada</small><span>${d.sobrenome}</span></h3><ol class="prv-seis">${s.top6.map(([c, p], i) => h`<li data-team="${(dp[c] || {}).equipe}"><span>${i + 1}</span><span>${(dp[c] || {}).sobrenome || c}</span><i style="--v:${(p / mx).toFixed(3)}"></i><span>${f.pontos(p)}</span></li>`)}</ol><p class="nota" style="border:0">Construtores: ${F1.team(s.equipe_campea).nome}. ${s.top6.length > 1 ? `Vantagem de ${f.plural(mx - s.top6[1][1], "ponto", "pontos")} para ${dp[s.top6[1][0]].sobrenome}.` : ""}</p>`);
      cena.offsetWidth; cena.dataset.novo = "";
    };
    const tabela = () => {
      const todos = [...top, "outros"], q = (c) => (c === "outros" ? feitas - soma(top.map((x) => cont[x] || 0)) : cont[c] || 0), p = (c) => (c === "outros" ? 1 - soma(top.map(alvo)) : alvo(c));
      for (const c of todos) { const el = placar.querySelector(`[data-c="${c}"]`); el.querySelector("i").style.setProperty("--v", Math.min(1, q(c) / feitas / esc).toFixed(4)); F1.render(el.lastElementChild, h`${q(c)}<small>${f.pct(q(c) / feitas)}</small>`); }
      const err = soma(todos.map((c) => Math.abs(q(c) / feitas - p(c)))) / todos.length * 100, fim = feitas === P.amostra.length;
      conta.textContent = `${f.plural(feitas, "temporada sorteada", "temporadas sorteadas")}. O placar está, em média, a ${f.plural(+err.toFixed(1), "ponto percentual", "pontos percentuais")} da previsão.` + (fim ? ` Acabaram as ${feitas}. O que ainda sobra de diferença é sorte: a previsão usa ${f.num(P.simulacoes, 0)}.` : feitas < 15 ? " Com tão poucas, a sorte manda." : "");
      bots[0].disabled = bots[1].disabled = fim;
    };
    const tira = (n) => { let s; for (; n > 0 && feitas < fila.length; n--) { s = P.amostra[fila[feitas]]; fita[feitas].dataset.team = (dp[s.campeao] || {}).equipe || ""; feitas++; cont[s.campeao] = (cont[s.campeao] || 0) + 1; } if (s) { mostra(s); tabela(); } };
    for (const b of bots) ctx.on(b, "click", () => {
      const n = +b.dataset.n; clearInterval(giro);
      if (!n) { reset(); tira(1); return; }
      if (F1.reduzido() || n > 1) { tira(n); return; }
      let k = 0; const alvoNome = cena.querySelector("h3 span"); // name roulette before the reveal
      giro = setInterval(() => { if (++k > 9) { clearInterval(giro); tira(1); } else if (alvoNome) alvoNome.textContent = dp[top[(k + feitas) % top.length]].sobrenome; }, 55);
    });
    reset(); tira(1);
  }

  F1.page("previsao", {
    title: "Previsão 2027",
    load: [],
    render(root, param, ctx) {
      if (param) ctx.naoEncontrado();
      if (F1.data.previsao) { desenhar(root, F1.data.previsao, ctx); return; }
      F1.render(root, h`<div class="carregando" role="status"><span><i></i>Carregando a previsão</span></div>`);
      // The forecast is optional in the build, so its absence is a normal state and not an error.
      F1.load("previsao").then((P) => { if (!ctx.signal.aborted) desenhar(root, P, ctx); }).catch((e) => {
        if (ctx.signal.aborted) return;
        if (!e.ausente) console.error(e);
        F1.render(root, h`<div class="abertura">${e.ausente ? ui.vazio("A previsão ainda não foi gerada", "Gere o portal sem a opção --sem-previsao para calcular as chances da próxima temporada.") : ui.vazio("A previsão não pôde ser desenhada", "O restante do portal continua funcionando.")}</div>`);
      });
    },
  });
})();

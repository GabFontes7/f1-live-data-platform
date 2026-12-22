/* Portal F1: driver profile (#piloto-<cod>). Every block is skipped when the driver has nothing to show in it. */
(function () {
  "use strict";
  const { h, f, ui } = F1;
  const POUCAS = 5;                       // below this, the races are told one by one instead of charted
  const MOLHADA = 20;                     // round kept out of every pace figure (CONTRATO.md, temporada.molhadas)
  const VOLTA = 80;                       // seconds; turns "fraction behind" into something a fan can feel
  const nomeGP = (gp) => (F1.gp(gp) || {}).nome || gp;
  const curto = (gp) => (F1.gp(gp) || {}).nomeCurto || gp;
  const linkGP = (gp, txt) => h`<a href="#corrida-${gp}">${txt || nomeGP(gp)}</a>`;
  const lista = (xs) => xs.length < 2 ? xs : xs.map((x, i) => [i ? (i === xs.length - 1 ? " e " : ", ") : "", x]);
  const posicoes = (n) => f.pontos(n) + (Math.abs(n) < 2 ? " posição" : " posições");
  const faixa = (r) => { const s = []; for (const n of r) { const u = s.at(-1); u && u[1] === n - 1 ? (u[1] = n) : s.push([n, n]); }
    return (r.length === 1 ? "etapa " : "etapas ") + s.map(([a, b]) => a === b ? a : a + (b === a + 1 ? " e " : " a ") + b).join(s.length > 2 ? ", " : " e "); };

  F1.css("piloto", `
    .pp-frase { display: grid; gap: var(--e6); margin-top: var(--e7); }
    .pp-frase p { font: 450 clamp(1.35rem, .9rem + 1.75vw, 2.35rem)/1.28 var(--f-titulo); letter-spacing: -.012em; max-width: 36ch; color: var(--t2); text-wrap: pretty; }
    .pp-frase p b { font-weight: 650; color: var(--t1); }
    .pp-acoes { display: flex; flex-wrap: wrap; gap: var(--e3); }
    @media (min-width: 1000px) { .pp-frase { grid-template-columns: minmax(0, 1fr) auto; align-items: end; } }

    .pp-rostos { display: flex; margin: 0 0 var(--e2); } .pp-rostos a { display: block; width: clamp(6.5rem, 11vw, 9.5rem); border-bottom: 3px solid var(--team); overflow: clip; }
    .pp-rostos a + a { border-bottom-style: dashed; margin-left: var(--e3); }
    .pp-rostos a:first-child:has(+ a)[data-traco] { border-bottom-style: dashed; } .pp-rostos a[data-traco] + a { border-bottom-style: solid; }
    .pp-rostos img { width: 100%; height: auto; } .pp-rostos a:last-child:not(:first-child) img { filter: brightness(.72) saturate(.8); }
    .pp-mais { margin-top: var(--e7); } .pp-mais h3 { margin-top: var(--e4); }
    @media (min-width: 900px) { .pp-um { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); gap: var(--e6) var(--e7); align-items: end; } }
    .pp-topo { display: flex; flex-wrap: wrap; align-items: end; gap: var(--e5) var(--e6); margin-bottom: var(--e6); } .pp-topo > .pilha { flex: 1 1 20rem; } .pp-topo h2 { max-width: 24ch; } .pp-topo p { color: var(--t2); } .pp-topo .pilha > * + * { margin-top: var(--e3); }
    .pp-ritmo { color: var(--t2); margin-top: var(--e4); font-size: var(--tx-s); }

    .pp-provas { display: grid; }
    .pp-prova { display: grid; gap: var(--e3) var(--e6); padding: var(--e5) 0; border-top: 1px solid var(--linha); }
    .pp-prova h3 { font-size: var(--tt-m); font-stretch: 112%; } .pp-prova p { color: var(--t2); }
    .pp-de { font: 760 clamp(2.6rem, 1.6rem + 3.6vw, 5rem)/.95 var(--f-titulo); font-stretch: 116%; letter-spacing: -.03em; font-variant-numeric: tabular-nums; white-space: nowrap; display: flex; align-items: center; gap: .22em; }
    .pp-de span:first-child { color: var(--t3); } .pp-de i { flex: none; width: 1.1em; height: 4px; background: linear-gradient(90deg, transparent, var(--team) 60%, #fff); }
    .pp-de small { font-size: max(.8rem, .32em); font-stretch: 100%; letter-spacing: 0; font-weight: 600; color: var(--t2); }
    @media (min-width: 800px) { .pp-prova { grid-template-columns: minmax(16rem, 2fr) minmax(0, 3fr); align-items: center; } }

    .pp-fins { display: grid; gap: var(--e7); }
    .pp-fim { position: relative; isolation: isolate; display: grid; gap: var(--e4); align-content: end; }
    .pp-fim h3 { font-size: var(--tt-m); font-stretch: 116%; } .pp-fim p { color: var(--t2); max-width: 46ch; }
    .pp-fim .fecho { font: 550 var(--tx-l)/1.3 var(--f-titulo); color: var(--t1); }
    .pp-fim svg { width: 100%; height: clamp(14rem, 27vw, 24rem); overflow: visible; fill: none; stroke: var(--team); stroke-width: 9; stroke-linejoin: round; margin-bottom: var(--e3); }
    .pp-fim svg path:first-child { stroke-width: 34; opacity: .16; } .pp-fim svg path:last-child { stroke: color-mix(in oklab, var(--team) 45%, #fff); stroke-dasharray: 1; stroke-width: 7; }
    .pp-fim--pior svg { height: clamp(9rem, 15vw, 13rem); stroke: var(--t3); } .pp-fim--pior svg path:first-child { opacity: 0; } .pp-fim--pior svg path:last-child { stroke: var(--t3); stroke-dasharray: 14 12; stroke-width: 9; }
    .pp-fim--pior h3 { font-size: var(--tt-s); } .pp-fim--pior .pp-de { font-size: clamp(2rem, 1.4rem + 2vw, 3rem); }
    @media (min-width: 900px) { .pp-fins { grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); } }

    .pp-conv { display: grid; gap: var(--e6); }
    .pp-conv > div { display: grid; gap: var(--e3); }
    .pp-conv p { font: 500 var(--tx-l)/1.3 var(--f-titulo); color: var(--t2); } .pp-conv p b { color: var(--t1); font-weight: 750; font-size: 1.7em; font-stretch: 112%; margin-right: .1em; }
    .pp-riscos { display: flex; gap: clamp(4px, .7vw, 9px); height: 3.2rem; }
    .pp-riscos i { flex: 0 1 1.5rem; background: var(--linha); transform: skewX(-14deg); }
    .pp-riscos i[data-on] { background: linear-gradient(0deg, color-mix(in oklab, var(--team) 45%, transparent), var(--team) 70%, #fff); }

    .pp-perdas { display: grid; }
    .pp-perda { display: grid; grid-template-columns: 5.2rem minmax(0, 1fr); gap: var(--e4); align-items: baseline; padding: var(--e4) 0; border-top: 1px solid var(--linha); }
    .pp-perda b { font: 740 2.3rem/1 var(--f-titulo); font-stretch: 112%; font-variant-numeric: tabular-nums; } .pp-perda b small { font-size: .42em; font-weight: 500; color: var(--t2); margin-left: .2em; }
    .pp-perda span { font: 600 var(--tx-l)/1.25 var(--f-titulo); } .pp-perda span small { display: block; font: 400 var(--tx-s)/1.4 var(--f-texto); color: var(--t2); }
    .pp-outros { color: var(--t2); padding-top: var(--e4); border-top: 1px solid var(--linha); } .pp-outros a { color: var(--t1); }

    .pp-mapa { width: 100%; max-width: 40rem; margin-inline: auto; }
    .pp-mapa svg { width: 100%; height: auto; overflow: visible; font-family: var(--f-titulo); }
    .pp-mapa text { fill: var(--t2); font-size: 13px; } .pp-mapa .g { stroke: rgba(255,255,255,.07); } .pp-mapa .d { stroke: var(--linha-forte); stroke-dasharray: 5 6; }
    .pp-mapa circle { fill: var(--team); fill-opacity: .82; } .pp-mapa circle[data-pior] { fill-opacity: .16; stroke: var(--team); stroke-width: 1.6; }
    .pp-mapa .n { fill: #0b0a09; font-weight: 750; text-anchor: middle; dominant-baseline: central; pointer-events: none; } .pp-mapa .n[data-pior] { fill: var(--t1); }
    .pp-mapa .r { fill: var(--t1); font-weight: 550; font-size: 14px; paint-order: stroke; stroke: var(--asfalto); stroke-width: 4px; }

    @media (max-width: 560px) { .pp-mapa text { font-size: 21px; } .pp-mapa .r { font-size: 22px; } .pp-mapa .n { font-size: 17px; } }
    .pp-saida { display: grid; gap: var(--e6) var(--e7); margin-top: var(--e8); }
    .pp-saida a { display: grid; align-content: end; gap: var(--e3); text-decoration: none; padding-top: var(--e5); position: relative; }
    .pp-saida b { font: 780 var(--tt-l)/.96 var(--f-titulo); font-stretch: 120%; letter-spacing: -.028em; text-wrap: balance; } .pp-saida span { color: var(--t2); max-width: 44ch; }
    .pp-saida a::after { content: ""; height: 3px; background: linear-gradient(90deg, var(--team), color-mix(in oklab, var(--team) 35%, #fff)); transform: scaleX(.18); transform-origin: left; transition: transform var(--d3) var(--curva); margin-top: var(--e3); }
    .pp-saida a:hover::after, .pp-saida a:focus-visible::after { transform: none; }
    .pp-barras { display: flex; align-items: end; gap: 3px; height: 9rem; } .pp-barras i { flex: 1; height: calc(3px + var(--v) * 100%); background: linear-gradient(0deg, color-mix(in oklab, var(--team) 25%, transparent), var(--team)); }
    .pp-barras i[data-fora] { background: none; border-bottom: 3px dotted var(--linha-forte); } .pp-barras i[data-zero] { background: var(--linha-forte); }
    .pp-chance b { font-size: clamp(3.6rem, 2rem + 6vw, 7.5rem); color: var(--team); } .pp-chance[data-fora] b { font-size: var(--tt-m); color: var(--t1); }
    @media (min-width: 900px) { .pp-saida { grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); } }
  `);

  /* ---------- hero ---------- */
  function heroi(d, D) {
    const t = D.totais, itens = [{ valor: f.pontos(t.pontos), rotulo: t.pontos === 1 ? "ponto" : "pontos", maior: true }];
    for (const [k, um, varios] of [["vitorias", "vitória", "vitórias"], ["podios", "pódio", "pódios"], ["poles", "pole", "poles"]])
      if (t[k]) itens.push({ valor: t[k], rotulo: t[k] === 1 ? um : varios });
    if (!t.vitorias && t.melhor) itens.push({ valor: f.ord(t.melhor), rotulo: "melhor chegada" + (t.melhorVezes > 1 ? ", " + t.melhorVezes + " vezes" : "") });
    itens.push({ valor: t.corridas, rotulo: t.corridas === 1 ? "corrida" : "corridas" });
    if (t.corridas > 1 && !t.podios) itens.push({ valor: f.num(t.mediaGrid, 1), rotulo: "posição média de largada" });
    const fora = d.equipes.filter((e) => e !== d.equipe).map((e) => {
      const r = D.etapas.filter((x) => x.equipe === e && x.status !== "ausente").map((x) => x.etapa);
      return h`<span>e <a href="${F1.team(e).href}">${F1.team(e).nome}</a> nas ${faixa(r)}</span>`;
    });
    return ui.heroi({ equipe: d.equipe, foto: d.foto, nome: d.nome, sobrenome: d.sobrenome, serie: D.pontosEtapa, numeros: ui.numeros(itens.slice(0, 5)),
      linha: h`<b>${d.numero}</b><span>${f.ord(t.pos)} no campeonato</span><img src="${d.time.logo}" alt=""><a href="${d.time.href}">${d.time.nome}</a>${fora}<span class="so-largo">${d.pais}</span>` });
  }

  /* ---------- team mate ---------- */
  const sinal = (r) => Math.sign(r[0] - r[1]);
  function tituloDuelo(d, u) {
    const r = F1.driver(u.rival).sobrenome, q = sinal(u.quali), c = sinal(u.corrida), tem = u.corrida[0] + u.corrida[1] > 0;
    if (!tem || !c && !q) return q > 0 ? "Ficou à frente de " + r + " na classificação" : q < 0 ? r + " ficou à frente na classificação" : "Tudo igual contra " + r;
    if (q > 0 && c > 0) return "Superou " + r + " na classificação e na corrida";
    if (q < 0 && c < 0) return r + " levou a melhor na classificação e na corrida";
    const w = { 1: "vantagem", 0: "empate", "-1": "desvantagem" };
    return "Contra " + r + ": " + w[q] + " na classificação, " + w[c] + " na corrida";
  }
  const frasePace = (u) => {
    const p = (v, un) => f.num(Math.abs(v), 3) + " s " + un + (v < 0 ? "mais rápido" : "mais lento");
    const s = [];
    if (u.qualiDif != null) s.push("O tempo de classificação foi tipicamente " + p(u.qualiDif, "") + ".");
    if (u.ritmo != null) s.push("O ritmo de corrida foi " + p(u.ritmo, "por volta ") + (u.ritmoN < 5 ? ", em só " + f.plural(u.ritmoN, "corrida comparável", "corridas comparáveis") : "") + ".");
    return s.join(" ");
  };
  const ladoALado = (d, u) => {
    const a = F1.driver(d.cod, u.equipe), b = F1.driver(u.rival, u.equipe);
    return h`<div class="pp-rostos" data-team="${u.equipe}"><a href="${a.href}" tabindex="-1" aria-hidden="true"${d.traco ? F1.raw(" data-traco") : ""}><img src="${a.rosto}" alt="" width="160" height="160"></a><a href="${b.href}" aria-label="${"Perfil de " + b.completo}"><img src="${b.rosto}" alt="" width="160" height="160"></a></div>`;
  };

  /* ---------- pace against result: how many times each pair (pace rank, finish) happened ---------- */
  function mapa(rr) {
    const N = Math.max(10, ...rr.etapas.flatMap((e) => [e.posRitmo, e.chegada])), S = 600, m = 44, p = (v) => m + (v - 1) / (N - 1) * (S - m - 14);
    const g = new Map();
    for (const e of rr.etapas) { const k = e.posRitmo + "," + e.chegada; g.has(k) ? g.get(k).push(e) : g.set(k, [e]); }
    const pts = [...g.values()], ext = [...rr.etapas].sort((a, b) => Math.abs(b.posRitmo - b.chegada) - Math.abs(a.posRitmo - a.chegada)).filter((e) => Math.abs(e.posRitmo - e.chegada) >= 3).slice(0, 4);
    const marcas = []; for (let v = 1; v <= N; v += v === 1 ? 4 : 5) marcas.push(v);
    return h`<div class="pp-mapa"><svg viewBox="0 0 ${S} ${S + 46}" role="img" aria-label="${"Posição em ritmo e posição de chegada. " + rr.etapas.map((e) => curto(e.gp) + ": ritmo " + e.posRitmo + "º, chegada " + e.chegada + "º").join("; ")}">
      ${marcas.map((v) => h`<path class="g" d="M${p(v)} ${m - 12}V${S}M${m - 12} ${p(v)}H${S}"/><text x="${p(v)}" y="${S + 16}" text-anchor="middle">${v}º</text><text x="${m - 18}" y="${p(v) + 4}" text-anchor="end">${v}º</text>`)}
      <path class="d" d="M${p(1)} ${p(1)}L${p(N)} ${p(N)}"/>
      <text x="${S}" y="14" text-anchor="end">Chegou melhor que o ritmo</text><text x="${m}" y="${S - 10}">Chegou pior que o ritmo</text><text x="${S}" y="${S + 42}" text-anchor="end">Posição em ritmo</text><text x="0" y="14">Posição de chegada</text>
      ${pts.map((es) => { const e = es[0], pior = e.chegada > e.posRitmo, r = 9 + 5 * Math.sqrt(es.length - 1);
        return h`<circle cx="${p(e.posRitmo)}" cy="${p(e.chegada)}" r="${r}"${pior ? F1.raw(" data-pior") : ""} data-dica="${es.map((x) => curto(x.gp)).join(", ") + ": " + e.posRitmo + "º em ritmo, " + e.chegada + "º na chegada"}"/>${es.length > 1 && h`<text class="n" x="${p(e.posRitmo)}" y="${p(e.chegada)}"${pior ? F1.raw(" data-pior") : ""}>${es.length}</text>`}`; })}
      ${ext.map((e) => { // the label goes to whichever side has no neighbour; with both taken the tooltip still names it
        const livre = (l) => !pts.some(([o]) => o.chegada === e.chegada && (o.posRitmo - e.posRitmo) * l > 0 && (o.posRitmo - e.posRitmo) * l < N / 4);
        const l = p(e.posRitmo) < S * .72 && livre(1) ? 1 : p(e.posRitmo) > S * .3 && livre(-1) ? -1 : 0;
        return l !== 0 && h`<text class="r" x="${p(e.posRitmo) + l * 17}" y="${p(e.chegada) + 5}"${l < 0 ? F1.raw(' text-anchor="end"') : ""}>${curto(e.gp)}</text>`; })}
    </svg></div>`;
  }
  function tituloRitmo(rr) {
    const x = rr.ritmoMedio - rr.chegadaMedia;
    return Math.abs(x) < .5 ? "Chegou onde o ritmo mandava" : x > 0 ? "Chegou " + posicoes(x) + " à frente do que o ritmo indicava" : "Terminou " + posicoes(-x) + " atrás do que o ritmo indicava";
  }

  /* ---------- conversion in counts ---------- */
  function conversao(D) {
    const c = D.conversao, correu = D.etapas.filter((e) => e.grid != null && e.status !== "ausente" && e.status !== "nao_largou");
    const dez = correu.filter((e) => e.grid <= 10), dezP = dez.filter((e) => e.chegada && e.chegada <= 10).length;
    const tras = correu.filter((e) => e.grid > 10 && e.chegada && e.chegada <= 10).length, linhas = [];
    if (c.poles) linhas.push([c.poleVitoria, c.poles, c.poles === 1 ? "pole virou vitória" : "poles viraram vitória"]);
    if (c.primeiroGrid && (c.primeiroGrid !== c.poles || c.primeiroGridVitoria !== c.poleVitoria)) linhas.push([c.primeiroGridVitoria, c.primeiroGrid, c.primeiroGrid === 1 ? "largada na ponta virou vitória" : "largadas na ponta viraram vitória"]);
    if (c.top3Grid) linhas.push([c.top3Podio, c.top3Grid, c.top3Grid === 1 ? "largada entre os três primeiros virou pódio" : "largadas entre os três primeiros viraram pódio"]);
    if (dez.length && (c.top3Grid < 8 || !c.top3Grid)) linhas.push([dezP, dez.length, dez.length === 1 ? "largada entre os dez primeiros valeu pontos" : "largadas entre os dez primeiros valeram pontos"]);
    const extra = c.podioDeTras ? (c.podioDeTras === 1 ? "Um pódio veio" : c.podioDeTras + " pódios vieram") + " largando do 4º lugar para trás."
      : tras ? (tras === 1 ? "Uma vez pontuou" : "Em " + tras + " corridas pontuou") + " largando fora dos dez primeiros." : null;
    if (!linhas.length && !tras) return null;
    const chave = c.poles > 1 ? "vitória" : c.top3Grid > 1 ? "três" : dez.length ? "dez" : null;
    if (chave) { const k = linhas.findIndex((l) => l[2].includes(chave)); if (k > 0) linhas.unshift(linhas.splice(k, 1)[0]); }
    const n = (v) => v === 0 ? "nenhuma" : v === 1 ? "só uma" : v;
    const titulo = c.poles > 1 ? (c.poleVitoria === c.poles ? (c.poles === 2 ? "As duas" : "Todas as " + c.poles) : c.poleVitoria + " das " + c.poles) + " poles viraram vitória"
      : c.top3Grid > 1 ? "Das " + c.top3Grid + " largadas no top 3, " + n(c.top3Podio) + (c.top3Podio > 1 ? " viraram pódio" : " virou pódio")
      : dez.length > 1 ? (dezP ? "Pontuou em " + dezP + " das " + dez.length + " vezes que largou no top 10" : "Largou " + dez.length + " vezes no top 10 e não pontuou em nenhuma")
      : dez.length ? "Largou uma vez no top 10 e " + (dezP ? "pontuou" : "não pontuou") : "Todos os pontos vieram de trás";
    return { titulo, html: h`<div class="pp-conv">${linhas.map(([a, b, t], k) => h`<div><p${!k && chave ? F1.raw(' class="sr"') : ""}><b>${a}</b> de ${b} ${t}</p><div class="pp-riscos" aria-hidden="true">${Array.from({ length: b }, (_, i) => h`<i${i < a ? F1.raw(" data-on") : ""}></i>`)}</div></div>`)}${extra && h`<p>${extra}</p>`}</div>` };
  }

  /* ---------- points left behind ---------- */
  function perdas(D) {
    const p = D.perdidos, com = p.casos.filter((c) => c.pontos > 0).sort((a, b) => b.pontos - a.pontos), sem = p.casos.filter((c) => !c.pontos);
    if (!p.casos.length) return null;
    const n = p.casos.length;
    const titulo = p.pontos ? f.plural(p.pontos, "ponto ficou", "pontos ficaram") + " pelo caminho" : n === 1 ? "O único abandono não custou pontos" : n + " abandonos, nenhum com pontos na mão";
    const outros = sem.map((c) => h`${linkGP(c.gp, curto(c.gp))} (${c.primeirasVoltas ? "logo no começo" : h`volta ${c.volta}, em ${f.ord(c.pos)}`})`);
    return { titulo, html: h`<div class="pp-perdas">${com.map((c) => h`<div class="pp-perda"><b>${c.pontos}<small>${c.pontos === 1 ? "pt" : "pts"}</small></b><span>${linkGP(c.gp)}<small>Parou na volta ${c.volta}, quando estava ${c.pos === 1 ? "na liderança" : "em " + f.ord(c.pos)}</small></span></div>`)}
      ${sem.length > 0 && h`<p class="pp-outros">${com.length ? "Sem custo em pontos: " : "Parou em: "}${lista(outros)}.</p>`}</div>` };
  }

  /* ---------- percentiles ---------- */
  const FORTE = { quali: "em ritmo de classificação", corrida: "em ritmo de corrida", chegada: "em posição média de chegada", qualiCompanheiro: "na classificação contra o carro ao lado", ritmoCompanheiro: "em ritmo de corrida contra o carro ao lado" };
  const posto = (m) => 1 + Math.round((1 - m.percentil) * (m.entre - 1));
  function tituloPerfil(perfil) {
    const [k, m] = Object.entries(perfil).sort((a, b) => b[1].percentil - a[1].percentil)[0], r = posto(m);
    return r === 1 ? "Ninguém foi melhor " + FORTE[k] : r <= 11 ? "Teve a " + f.ord(r, true) + " melhor marca do grid " + FORTE[k] : "O melhor índice foi o " + f.ord(r) + " do grid, " + FORTE[k];
  }

  const de = (e) => h`<div class="pp-de"><span>${e.largouDoBox ? h`<small>Boxes</small>` : f.ord(e.grid)}</span><i></i><span>${e.status === "terminou" || !e.status ? f.ord(e.chegada) : e.status === "desclassificado" ? h`<small>Desclassificado</small>` : h`<small>Abandono</small>`}</span></div>`;

  F1.page("piloto", {
    title: (cod) => F1.driver(cod).completo,
    load(cod) {
      const all = F1.data.base.pilotos, p = all[cod];
      if (!p) return [];
      const colegas = Object.keys(all).filter((c) => c !== cod && all[c].equipes.some((e) => p.equipes.includes(e)));
      return ["piloto-" + cod, "ano-" + cod, ...colegas.map((c) => "piloto-" + c)];
    },
    render(root, cod, ctx) {
      const base = F1.data.base.pilotos;
      if (!base[cod]) ctx.naoEncontrado();
      const d = F1.driver(cod), D = F1.data["piloto-" + cod], ano = F1.data["ano-" + cod], t = D.totais, poucas = t.corridas < POUCAS;
      ctx.equipe(d.equipe);
      const duelos = [...D.duelos].sort((a, b) => b.rodadas.length - a.rodadas.length), u0 = duelos[0];
      const correu = D.etapas.filter((e) => e.status !== "ausente");
      const fim = correu.filter((e) => e.status === "terminou" && e.grid != null && e.chegada != null);
      const sobe = fim.filter((e) => e.chegada < e.grid).length, desce = fim.filter((e) => e.chegada > e.grid).length;
      const partes = (n) => n === fim.length ? "todas as " + n : n + " das " + fim.length;
      const saldo = fim.reduce((s, e) => s + e.grid - e.chegada, 0) / (fim.length || 1);
      const rr = !poucas && D.ritmoResultado && D.ritmoResultado.n >= 5 ? D.ritmoResultado : null;
      const conv = poucas ? null : conversao(D), perd = perdas(D), perfil = Object.keys(D.perfil || {}).length ? D.perfil : null;
      const ABSURDO = 5;           // seconds: a lap that far off was not a real attempt, and would flatten the chart
      const gapFora = ano.etapas.filter((e) => e.atrasCompanheiroQuali != null && (e.etapa === MOLHADA || Math.abs(e.atrasCompanheiroQuali) > ABSURDO));
      const gapQ = ano.etapas.filter((e) => e.atrasCompanheiroQuali != null && !gapFora.includes(e));
      const [abre, ...resto] = D.frase.split(/(?<=\.) (?=[A-ZÀ-Ú0-9])/);
      // The hero already gave position and totals: with enough left to say, the summary skips straight to it.
      const dizeres = resto.length > 1 && /^\d+º no campeonato/.test(abre) ? resto : [abre, ...resto];
      const ordem = Object.keys(base).sort((a, b) => base[a].pos - base[b].pos), i = ordem.indexOf(cod);
      const viz = (c) => c && { href: "#piloto-" + c, rotulo: f.ord(base[c].pos) + " no campeonato", titulo: F1.driver(c).sobrenome };
      const rival0 = u0 ? u0.rival : ordem[i ? 0 : 1], maxP = Math.max(1, ...D.pontosEtapa);
      const outra = u0 && perfil && Object.keys((F1.data["piloto-" + u0.rival] || {}).perfil || {}).length ? F1.data["piloto-" + u0.rival].perfil : null;

      const secProvas = () => h`<section class="sec sec--junto"><div class="sec__cab"><h2>${t.corridas === 1 ? "Uma corrida em 2026" : "As " + t.corridas + " corridas de 2026"}</h2><p>Da posição de largada à de chegada.</p></div>
        <div class="pp-provas">${correu.map((e) => { const a = ano.etapas.find((x) => x.gp === e.gp) || {}; return h`<article class="pp-prova">${de(e)}<div><h3>${linkGP(e.gp)}</h3><p>${a.texto}</p></div></article>`; })}</div>
        <p class="nota"><b>Amostra pequena.</b> Com menos de dez corridas, não dá para comparar o desempenho com o do resto do grid.</p></section>`;
      const fimSem = (x, pior) => h`<article class="pp-fim${pior ? " pp-fim--pior" : ""}"><div data-pista="${x.gp}"></div>${de(x)}<h3>${linkGP(x.gp)}</h3><p>${x.texto}</p></article>`;
      const bloco = (cls, b) => h`<section class="sec ${cls}"><div class="sec__cab"><h2>${b.titulo}</h2></div><div>${b.html}</div></section>`;

      F1.render(root, h`${heroi(d, D)}
        <section class="sec pp-frase" aria-label="Resumo"><p><b>${dizeres[0]}</b> ${dizeres.slice(1).join(" ")}</p>
          <div class="pp-acoes"><a class="botao" href="#ano-${cod}">Ver o ano etapa por etapa</a><a class="botao botao--leve" href="#pilotos-${cod}-${rival0}">Comparar com outro piloto</a></div></section>
        ${poucas && secProvas()}
        ${u0 && h`<section class="sec"><div class="${gapQ.length >= POUCAS ? "" : "sec--lado"}">
          <div class="${gapQ.length >= POUCAS ? "pp-topo" : "sec__cab"}"><div>${ladoALado(d, u0)}</div><div class="pilha"><h2>${tituloDuelo(d, u0)}</h2><p>${frasePace(u0)}${duelos.length > 1 && " Dividiram a equipe em " + f.plural(u0.rodadas.length, "etapa", "etapas") + "."}</p></div></div>
          <div class="${gapQ.length >= POUCAS ? "colunas colunas--desiguais" : ""}">${gapQ.length >= POUCAS && h`<figure class="painel"><div class="painel__cab"><h3>Diferença na classificação, em segundos</h3></div><div data-g="gap"></div>${gapFora.map((e) => h`<p class="pp-ritmo">Fora do gráfico: ${curto(e.gp)}${e.etapa === MOLHADA && ", com pista molhada"}, ${f.num(Math.abs(e.atrasCompanheiroQuali), 3)} s ${e.atrasCompanheiroQuali < 0 ? "mais rápido" : "mais lento"}.</p>`)}</figure>`}<div data-duelo="0"></div></div></div>
          ${duelos.length > 1 && h`<div class="${duelos.length === 2 ? "" : "colunas "}pp-mais">${duelos.slice(1).map((u, k) => h`<div class="${duelos.length === 2 ? "pp-um" : "pilha"}"><div>${ladoALado(d, u)}<h3>${tituloDuelo(d, u)}</h3><p class="pp-ritmo">${F1.team(u.equipe).nome}, ${faixa(u.rodadas)}. ${frasePace(u)}</p></div><div data-duelo="${k + 1}"></div></div>`)}</div>`}</section>`}
        ${!poucas && h`<section class="sec"><div class="sec__cab sec__cab--linha"><h2>${sobe >= desce ? "Ganhou posições em " + partes(sobe) + " corridas que terminou" : "Perdeu posições em " + partes(desce) + " corridas que terminou"}</h2>
          <p>Cada traço vai da posição de largada à de chegada. ${Math.abs(saldo) < .05 ? "Na média do ano, chegou onde largou." : "Na média, " + (saldo > 0 ? "ganhou " : "perdeu ") + posicoes(Math.abs(saldo)) + " por corrida."}${sobe >= desce ? desce > 0 && " Perdeu posições em " + desce + "." : sobe > 0 && " Ganhou em " + sobe + "."}${saldo >= 2 && t.mediaGrid > 15 && " Quem larga lá atrás também sobe quando outros abandonam."}</p></div><div data-g="grid"></div></section>
        <section class="sec"><div class="sec__cab"><h2>O melhor veio no ${nomeGP(D.melhorFim.gp)}${D.piorFim && "; o pior, no " + nomeGP(D.piorFim.gp)}</h2></div><div class="pp-fins">${fimSem(D.melhorFim)}${D.piorFim && fimSem(D.piorFim, true)}</div></section>`}
        ${rr && h`<section class="sec sec--lado sec--inversa"><div class="sec__cab"><h2>${tituloRitmo(rr)}</h2><p>Em ritmo puro, foi em média o ${f.num(rr.ritmoMedio, 1)}º; na chegada, ${f.num(rr.chegadaMedia, 1)}º. Conta as ${rr.n} corridas em que deu para medir as duas coisas.</p><p>Bola cheia: chegou igual ou melhor que o ritmo. Vazada: chegou pior. Número dentro: quantas vezes se repetiu.</p></div>${mapa(rr)}</section>`}
        ${conv && perd ? h`<div class="sec colunas"><section class="pilha"><h2>${conv.titulo}</h2>${conv.html}</section><section class="pilha"><h2>${perd.titulo}</h2>${perd.html}</section></div>` : conv ? bloco("sec--lado", conv) : perd && bloco("sec--lado", perd)}
        ${perfil && h`<section class="sec sec--lado"><div class="sec__cab"><h2>${tituloPerfil(perfil)}</h2><p>Quanto mais à direita, melhor no grid: a ponta direita é a melhor marca entre os ${Object.values(perfil)[0].entre} pilotos com pelo menos dez corridas.</p>
          <p>As diferenças de ritmo estão em segundos, numa volta de 1min20. Contra o carro ao lado, sinal de menos quer dizer mais rápido.</p></div><div data-g="perfil"></div></section>`}
        <div class="sec pp-saida"><a href="#ano-${cod}"><div class="pp-barras"${t.pontos ? "" : F1.raw(' style="height:4px"')} aria-hidden="true">${D.pontosEtapa.map((v, k) => h`<i style="--v:${((v || 0) / maxP).toFixed(3)}"${D.etapas[k].status === "ausente" ? F1.raw(" data-fora") : !v ? F1.raw(" data-zero") : ""}></i>`)}</div><b>O ano de ${d.sobrenome}, etapa por etapa</b><span>${poucas ? "O que aconteceu em cada fim de semana, da classificação à bandeirada." : "As " + t.corridas + " corridas, da classificação à bandeirada, e as sequências que marcaram a temporada."}</span></a>
          <a class="pp-chance" href="#previsao" data-fora><b>Previsão para 2027</b><span>As chances de título de cada piloto e de cada equipe.</span></a></div>
        ${ui.sequencia(viz(ordem[i - 1]), viz(ordem[i + 1]))}`);

      const el = (s) => root.querySelector(s), C = F1.chart;
      duelos.forEach((u, k) => {
        const r = F1.driver(u.rival), itens = [{ rotulo: "Classificação", a: u.quali[0], b: u.quali[1] }, { rotulo: "Corrida, quando os dois terminaram", a: u.corrida[0], b: u.corrida[1] }, { rotulo: "Pontos", a: u.pontos[0], b: u.pontos[1] }].filter((x) => x.a || x.b);
        C.duelo(el(`[data-duelo="${k}"]`), { a: { id: cod, equipe: u.equipe, traco: d.traco }, b: { id: u.rival, equipe: u.equipe, traco: !d.traco }, itens }, { titulo: d.sobrenome + " contra " + r.sobrenome, tabela: false });
      });
      if (el('[data-g="gap"]')) C.divergentes(el('[data-g="gap"]'), ano.etapas.map((e) => ({ rotulo: curto(e.gp), curto: C.siglaGP(e.gp), valor: !gapQ.includes(e) ? null : -e.atrasCompanheiroQuali, href: "#corrida-" + e.gp,
        dica: !gapQ.includes(e) ? null : h`<b>${nomeGP(e.gp)}</b><small>${f.num(Math.abs(e.atrasCompanheiroQuali), 3)} s ${e.atrasCompanheiroQuali < 0 ? "mais rápido" : "mais lento"} que ${F1.driver(e.companheiro).sobrenome}</small>` })),
        { id: cod, pontas: ["mais rápido", "mais lento"], formato: (v) => f.num(Math.abs(v), 2), titulo: "Diferença para o carro ao lado na classificação" });
      if (el('[data-g="grid"]')) C.halteres(el('[data-g="grid"]'), D.etapas.map((e) => ({ id: e.gp, rotulo: nomeGP(e.gp), curto: C.siglaGP(e.gp), de: e.status === "ausente" ? null : e.grid, ate: e.status === "ausente" ? null : e.chegada ?? e.ordem,
        fim: { abandonou: "abandonou", nao_largou: "não largou", desclassificado: "desclassificado" }[e.status] || null, href: "#corrida-" + e.gp })), { id: cod, titulo: "Largada e chegada por etapa" });
      if (el('[data-g="perfil"]')) C.perfil(el('[data-g="perfil"]'), Object.entries(perfil).map(([k, m]) => ({ rotulo: m.nome, valor: m.percentil, outro: outra && outra[k] ? outra[k].percentil : null,
        bruto: (m.unidade === "fracao" ? f.dif(m.valor * VOLTA, 2) + " s" : f.num(m.valor, 1) + "º") + " · " + f.ord(posto(m)) + " de " + m.entre })), { id: cod, compara: outra ? u0.rival : null });

      F1.load("circuitos").then((c) => {
        if (ctx.signal.aborted) return;
        for (const p of root.querySelectorAll("[data-pista]")) { const x = c[p.dataset.pista]; if (x) F1.render(p, h`<svg viewBox="0 0 1000 1000" preserveAspectRatio="xMinYMax" aria-hidden="true"><path d="${x.path}"/><path d="${x.path}"/><path d="${x.path}"/></svg>`); }
      }).catch(() => {});
      F1.load("previsao").then((pv) => {
        if (ctx.signal.aborted) return;
        const a = el(".pp-chance"), p = pv.pilotos.find((x) => x.cod === cod), n = f.pontos(pv.simulacoes);
        if (!p) { F1.render(a, h`<b>Fora do grid de ${pv.temporada}</b><span>${d.sobrenome} não está entre os pilotos confirmados que entram na previsão. Veja quem está.</span>`); return; }
        const r = 1 + pv.pilotos.filter((x) => x.titulo > p.titulo).length, empatado = pv.pilotos.filter((x) => x.titulo === p.titulo).length > 1;
        a.removeAttribute("data-fora");
        F1.render(a, h`<b>${f.pct(p.titulo)}</b><span>${p.titulo ? "de chance de título em " + pv.temporada + (empatado ? "" : r === 1 ? ", a maior do grid" : ", a " + f.ord(r, true) + " maior do grid") + ", em " + n + " temporadas simuladas." : "de chance de título em " + pv.temporada + ": não venceu nenhuma das " + n + " temporadas simuladas. " + (Math.round(p.mediana) ? "A pontuação típica fica perto de " + f.plural(Math.round(p.mediana), "ponto", "pontos") + "." : "Na maioria delas, terminou sem pontos.")}</span>`);
      }).catch(() => {});
    },
  });
})();

/* Portal F1: the calendar (#corridas). Shares F1.corridas helpers with corrida.js, which loads right after. */
(function () {
  "use strict";
  const { h, f } = F1;

  F1.css("corridas-comum", `
  .cs { display: flex; flex-wrap: wrap; gap: .25rem .95rem; font: 500 .94rem/1.3 var(--f-titulo); font-stretch: 92%; color: var(--t2); list-style: none; padding: 0; }
  .cs li { display: inline-flex; align-items: center; gap: .45em; white-space: nowrap; }
  .cs i { width: .95em; height: .8em; flex: none; background: #ffb020; }
  .cs [data-s="vsc"] i { background: repeating-linear-gradient(115deg, #ffb020 0 3px, #ffb02044 3px 6px); }
  .cs [data-s="vermelha"] i { background: #ff3b30; clip-path: polygon(0 0, 100% 0, 78% 50%, 100% 100%, 0 100%); }
  .cs [data-s="chuva"] i { background: var(--pneu-wet); width: .7em; height: .95em; clip-path: polygon(50% 0, 88% 52%, 82% 84%, 50% 100%, 18% 84%, 12% 52%); }
  .cs [data-s="sprint"] i { background: var(--t2); clip-path: polygon(0 0, 45% 0, 100% 50%, 45% 100%, 0 100%, 52% 50%); }
  .cs-cometa { fill: none; stroke: #fff; stroke-linecap: round; stroke-dasharray: .07 .93; stroke-dashoffset: .07; opacity: 0; }
  .cs-cometa[data-on] { animation: cs-volta var(--cs-ms, 2.2s) cubic-bezier(.45, .05, .4, 1) both; }
  @keyframes cs-volta { 0% { opacity: 0; stroke-dashoffset: .07; } 8% { opacity: 1; } 88% { opacity: 1; } 100% { opacity: 0; stroke-dashoffset: -.93; } }
  @media (prefers-reduced-motion: reduce) { .cs-cometa { display: none; } }
  `);

  F1.corridas = {
    // Race signals. The word carries the meaning, the shape only helps to find it.
    sinais(c, extra) {
      const l = [
        c.vermelha > 0 && ["vermelha", c.vermelha > 1 ? c.vermelha + " bandeiras vermelhas" : "bandeira vermelha"],
        c.sc > 0 && ["sc", c.sc > 1 ? c.sc + " safety cars" : "safety car"],
        c.vsc > 0 && ["vsc", c.vsc > 1 ? c.vsc + " safety cars virtuais" : "safety car virtual"],
        c.molhada && ["chuva", "chuva"], c.sprint && ["sprint", "sprint"],
      ].filter(Boolean);
      if (!l.length) return extra ? h`<ul class="cs"><li>${extra}</li></ul>` : null;
      return h`<ul class="cs">${l.map(([k, t]) => h`<li data-s="${k}"><i aria-hidden="true"></i>${t}</li>`)}</ul>`;
    },
    // Circuit in light plus a hidden comet that runs one lap on demand.
    pista(svg, circ, espessura) {
      const none = () => {};
      if (!circ) return none;
      F1.pista(svg, circ, { espessura });
      // F1.pista leaves a hairline between the pieces of the SVG version: stretch each one to where the next begins.
      const g = [...svg.querySelectorAll("g > path")].slice(2);
      g.forEach((q, i) => { const n = g[(i + 1) % g.length].getAttribute("d"); q.setAttribute("d", q.getAttribute("d") + "L" + n.slice(1, n.indexOf("L"))); });
      const p = svg.querySelector("path");
      if (!p) return none;
      const c = p.cloneNode(); c.setAttribute("pathLength", "1"); c.setAttribute("class", "cs-cometa");
      c.setAttribute("stroke-width", espessura * 1.5); c.removeAttribute("stroke-opacity");
      svg.append(c);
      c.addEventListener("animationend", () => c.removeAttribute("data-on"));
      return (ms) => { if (ms) c.style.setProperty("--cs-ms", ms + "ms"); c.setAttribute("data-on", ""); };
    },
  };

  F1.css("corridas", `
  .cl-palco { position: relative; isolation: isolate; overflow: clip; margin-top: calc(-1 * var(--topo-h)); padding-top: var(--topo-h); }
  .cl-palco__miolo { position: relative; width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; min-height: clamp(34rem, 82svh, 50rem);
    display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 7fr); align-items: center; gap: var(--e6); }
  .cl-pista { position: absolute; z-index: -1; right: -2%; top: 3%; width: 64%; height: 90%; }
  .cl-palco__texto { display: grid; gap: var(--e5); justify-items: start; grid-column: 1; padding-block: var(--e6); position: relative; }
  .cl-palco h1 { font-size: clamp(2.5rem, 1.2rem + 4.4vw, 5.4rem); font-stretch: 122%; font-weight: 780; letter-spacing: -.025em; line-height: .95; text-shadow: 0 0 .4em var(--asfalto); }
  .cl-palco__texto > p { font-size: var(--tx-l); color: var(--t2); max-width: 40ch; text-shadow: 0 0 .5em var(--asfalto); }
  .cl-foto { position: absolute; z-index: -1; right: 0; bottom: 0; height: 76%; width: auto; max-width: none; mask: linear-gradient(#000 60%, transparent 97%); filter: drop-shadow(0 0 50px #000); }
  .cl-luz { animation: cl-surge .6s var(--curva) both; }
  @keyframes cl-surge { from { opacity: 0; translate: 0 10px; } }
  .cl-gosto { width: min(100% - 2 * var(--goteira), var(--largura)); margin-inline: auto; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-top: 1px solid var(--linha-forte); }
  .cl-gosto button { position: relative; text-align: left; padding: 1rem .8rem 1.1rem 0; min-height: 44px; color: var(--t2); font: 500 .98rem/1.3 var(--f-titulo); display: grid; gap: .25rem; align-content: start; }
  .cl-gosto b { font-weight: 680; font-size: 1.3rem; font-stretch: 112%; line-height: 1.1; color: var(--t1); }
  .cl-gosto button::before { content: ""; position: absolute; left: 0; right: .8rem; top: -2px; height: 3px; background: linear-gradient(90deg, var(--team), color-mix(in oklab, var(--team) 35%, #fff)); transform: scaleX(0); transform-origin: left; transition: transform var(--d3) var(--curva); }
  .cl-gosto button:hover { color: var(--t1); } .cl-gosto button[aria-pressed="true"]::before { transform: none; }
  @media (max-width: 860px) {
    .cl-palco__miolo { grid-template-columns: minmax(0, 1fr); min-height: 0; padding-top: 58vw; align-items: end; }
    .cl-pista { right: 0; top: 1rem; width: 100%; height: 62vw; }
    .cl-palco__texto { padding-top: 0; gap: var(--e4); }
    .cl-foto { display: none; }
    .cl-gosto { display: flex; overflow-x: auto; scrollbar-width: none; width: auto; margin: 0; padding-inline: var(--goteira); scroll-padding: var(--goteira); scroll-snap-type: x proximity; border: 0; }
    .cl-gosto button { flex: 0 0 11rem; scroll-snap-align: start; border-top: 1px solid var(--linha-forte); }
  }

  .cl-mesa { display: flex; flex-wrap: wrap; gap: var(--e4) var(--e6); align-items: end; margin-bottom: var(--e5); }
  .cl-filtros { display: flex; flex-wrap: wrap; gap: .2rem .4rem; align-items: center; }
  .cl-filtros button { min-height: 44px; padding: 0 .8rem; display: inline-flex; align-items: center; gap: .5em; color: var(--t2); font: 550 1rem/1 var(--f-titulo); position: relative; }
  .cl-filtros button:hover, .cl-filtros [aria-pressed="true"] { color: var(--t1); }
  .cl-filtros button::after { content: ""; position: absolute; inset: auto .4rem 0; height: 3px; background: linear-gradient(90deg, var(--team), color-mix(in oklab, var(--team) 35%, #fff)); transform: scaleX(0); transform-origin: left; transition: transform var(--d2) var(--curva); }
  .cl-filtros [aria-pressed="true"]::after { transform: none; }
  .cl-filtros img { width: 34px; height: 38px; object-fit: cover; object-position: top; align-self: end; opacity: .75; }
  .cl-filtros [aria-pressed="true"] img, .cl-filtros button:hover img { opacity: 1; }
  .cl-filtros small { color: var(--t3); font-size: .9rem; }
  .cl-conta { color: var(--t2); font: 500 1rem/1.4 var(--f-titulo); display: flex; gap: 1rem; align-items: center; min-height: 44px; }
  .cl-conta button { text-decoration: underline; text-underline-offset: .25em; min-height: 44px; color: var(--t1); }

  .cl-lista { display: flex; flex-wrap: wrap; align-items: flex-end; gap: clamp(2.5rem, 5vw, 5rem) clamp(1.4rem, 3.4vw, 3.6rem); list-style: none; padding: 0; }
  .cl-gp { flex: 1 1 14.5rem; min-width: 0; max-width: 22rem; }
  .cl-gp[data-t="m"] { flex-basis: 20rem; max-width: 30rem; } .cl-gp[data-t="g"] { flex: 2 1 32rem; max-width: none; }
  .cl-gp a { display: grid; gap: .55rem; text-decoration: none; }
  .cl-gp svg { width: 100%; height: 7.5rem; overflow: visible; transition: scale var(--d3) var(--curva); }
  .cl-gp[data-t="m"] svg { height: 12.5rem; } .cl-gp[data-t="g"] svg { height: 21rem; }
  .cl-gp a:hover svg { scale: 1.035; }
  .cl-gp h3 { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; font-size: 1.35rem; font-stretch: 116%; font-weight: 720; line-height: 1.05; }
  .cl-gp[data-t="m"] h3 { font-size: 1.75rem; } .cl-gp[data-t="g"] h3 { font-size: clamp(2.2rem, 1.4rem + 2.4vw, 3.6rem); letter-spacing: -.02em; }
  .cl-gp h3 b { font-weight: 560; font-stretch: 96%; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: .86em; color: var(--t1); }
  .cl-gp h3 b small { font-size: max(.75rem, .55em); color: var(--t2); font-weight: 500; }
  .cl-gp p { color: var(--t2); font-size: .98rem; line-height: 1.42; min-height: 2.84em; }
  .cl-gp[data-t="g"] p { font-size: var(--tx-l); color: var(--t1); min-height: 0; }
  .cl-gp a:hover h3 span { text-decoration: underline 2px var(--team); text-underline-offset: .18em; }
  .cl-pe { display: flex; align-items: flex-end; gap: .7rem; border-bottom: 1px solid var(--linha); min-height: 3.4rem; }
  .cl-pe img { width: 46px; height: 52px; object-fit: cover; object-position: top; flex: none; } .cl-gp[data-t="g"] .cl-pe img { width: 64px; height: 72px; }
  .cl-pe > span { padding-bottom: .5rem; font: 640 1.05rem/1.25 var(--f-titulo); min-width: 0; } .cl-pe small { display: block; font-weight: 450; font-size: .92rem; color: var(--t2); }
  .cl-gp .cs { min-height: 1.3em; }
  @media (max-width: 640px) {
    .cl-gp, .cl-gp[data-t="m"], .cl-gp[data-t="g"] { flex: 1 1 100%; max-width: none; }
    .cl-gp[data-t="g"] svg { height: 62vw; } .cl-gp[data-t="m"] svg { height: 40vw; }
    .cl-gp[data-t="p"] a { grid-template-columns: 7rem minmax(0, 1fr); column-gap: 1rem; } .cl-gp[data-t="p"] a > * { grid-column: 2; }
    .cl-gp[data-t="p"] svg { grid-column: 1; grid-row: 1 / 4; height: 7rem; } .cl-gp p { min-height: 0; }
    .cl-mesa .segmento { display: grid; grid-template-columns: 1fr 1fr; width: 100%; }
    .cl-filtros button { padding-inline: .5rem; }
  }
  `);

  const VIEW = { p: [240, 120, 2], m: [360, 200, 2.6], g: [640, 330, 3.6] };
  const ganho = (c) => c.recuperacao ? c.recuperacao.de - c.recuperacao.para : 0;
  // margin says nothing about pace when the race ended behind the safety car: it goes to the end of the list
  const folga = (c) => c.margem == null ? 1e6 : c.margemSobSC ? 1e5 : c.margem;
  const ORDENS = {
    calendario: { nome: "Calendário", titulo: "23 pistas, na ordem do ano", texto: "Cada traçado tem a cor de quem venceu. Quanto maior o desenho, mais movimentada foi a corrida.",
      cmp: (a, b) => a.etapa - b.etapa, peso: (c) => c.nota >= 7.5 ? "g" : c.nota >= 4.7 ? "m" : "p", valor: (c) => h`${f.num(c.nota, 1)}<small> de 10</small>` },
    nota: { nome: "Mais movimentada", titulo: "Da mais agitada à mais parada", texto: "A nota junta trocas de posição, briga pela ponta, disputa perto, recuperação e margem final. Desenho maior, nota maior.",
      cmp: (a, b) => b.nota - a.nota, peso: (c) => c.nota >= 7.5 ? "g" : c.nota >= 4.7 ? "m" : "p", valor: (c) => h`${f.num(c.nota, 1)}<small> de 10</small>` },
    margem: { nome: "Chegada mais apertada", titulo: "Da chegada mais colada à mais folgada", texto: "Tempo entre o 1º e o 2º. Corrida que acabou sob safety car vai para o fim, porque a distância ali não veio de disputa.",
      cmp: (a, b) => folga(a) - folga(b), peso: (c) => folga(c) < 0.9 ? "g" : folga(c) < 5 ? "m" : "p", valor: (c) => h`${f.num(c.margem, 3)}<small> s</small>` },
    recuperacao: { nome: "Maior recuperação", titulo: "Quem veio de mais longe", texto: "A maior subida entre a largada e a chegada de quem terminou entre os dez primeiros.",
      cmp: (a, b) => ganho(b) - ganho(a) || b.nota - a.nota, peso: (c) => ganho(c) >= 15 ? "g" : ganho(c) >= 7 ? "m" : "p",
      valor: (c) => c.recuperacao ? h`${f.ord(c.recuperacao.de)} → ${f.ord(c.recuperacao.para)}` : "–" },
  };
  const melhor = (l, nota) => l.length ? l.reduce((a, b) => nota(b) > nota(a) ? b : a) : null;

  F1.page("corridas", {
    title: "Corridas de 2026",
    load: ["corridas", "circuitos"],
    render(root, _p, ctx) {
      const L = F1.data.corridas, circ = F1.data.circuitos, eqDe = (gp) => (F1.gp(gp) || {}).equipeVencedora;
      const venc = (c) => F1.driver(c.vencedor, eqDe(c.gp));
      const vezes = {};
      for (const c of L) vezes[c.vencedor] = (vezes[c.vencedor] || 0) + 1;
      const vencedores = Object.keys(vezes).sort((a, b) => vezes[b] - vezes[a]);

      const limpa = L.filter((c) => !c.margemSobSC && c.margem != null);
      const dica = (rotulo, c, frase) => c && { rotulo, c, frase: frase(c) };
      const gostos = [
        dica("A mais movimentada", melhor(L, (c) => c.nota), (c) => `${c.nomeCurto} teve ${Math.round(c.trocasPorVolta * c.voltas)} trocas de posição`),
        dica("A chegada mais apertada", melhor(limpa, (c) => -c.margem), (c) => `${F1.driver(c.podio[1]).sobrenome} chegou colado em ${F1.driver(c.vencedor).sobrenome}`),
        dica("A maior recuperação", melhor(L, ganho), (c) => `${F1.driver(c.recuperacao.cod).sobrenome} foi de ${f.ord(c.recuperacao.de)} a ${f.ord(c.recuperacao.para)}`),
        dica("A melhor na chuva", melhor(L.filter((c) => c.molhada), (c) => c.nota), (c) => `${c.cidade} largou na pista molhada`),
        dica("A melhor com bandeira vermelha", melhor(L.filter((c) => c.vermelha), (c) => c.nota), (c) => `${c.cidade} parou e recomeçou`),
      ].filter(Boolean);

      const filtro = (k, t, n) => h`<button type="button" aria-pressed="false" data-f="${k}">${t} <small>${n}</small></button>`;
      F1.render(root, h`
        <section class="cl-palco" aria-label="Por onde começar">
          <div class="cl-palco__miolo"></div>
          <div class="cl-gosto" role="group" aria-label="Escolha pelo que você quer ver">${gostos.map((g, i) =>
            h`<button type="button" aria-pressed="false" data-g="${i}" data-team="${eqDe(g.c.gp)}">${g.rotulo}<b>${g.c.nomeCurto}</b></button>`)}</div>
        </section>
        <section class="sec"><div class="sec__cab sec__cab--linha"><h2 id="cl-titulo"></h2><p id="cl-texto"></p></div>
          <div class="cl-mesa">${F1.segmento("Ordenar por", Object.entries(ORDENS).map(([k, o]) => [k, o.nome]), "calendario")}
            <div class="cl-filtros" role="group" aria-label="Filtrar por acontecimento">
              ${filtro("sprint", "Com sprint", L.filter((c) => c.sprint).length)}${filtro("molhada", "Com chuva", L.filter((c) => c.molhada).length)}${filtro("vermelha", "Com vermelha", L.filter((c) => c.vermelha).length)}</div>
            <div class="cl-filtros" role="group" aria-label="Filtrar por quem venceu">${vencedores.map((v) => { const d = F1.driver(v);
              return h`<button type="button" aria-pressed="false" data-v="${v}" data-team="${d.equipe}"><img src="${d.rosto}" alt="" width="34" height="38">${d.sobrenome} <small>${vezes[v]}</small></button>`; })}</div>
          </div>
          <div class="cl-conta" role="status" hidden></div>
          <ol class="cl-lista"></ol></section>`);

      /* ---------- stage: one suggestion at a time ---------- */
      const miolo = root.querySelector(".cl-palco__miolo"), palco = root.querySelector(".cl-palco");
      const mostra = (i, foco) => {
        const { c, frase } = gostos[i], d = venc(c);
        palco.dataset.team = d.equipe; ctx.equipe(d.equipe);
        for (const b of root.querySelectorAll("[data-g]")) b.setAttribute("aria-pressed", +b.dataset.g === i);
        F1.render(miolo, h`<svg class="cl-pista cl-luz" viewBox="0 0 900 640" aria-hidden="true"></svg><img class="cl-foto cl-luz" src="${d.foto}" alt="">
          <div class="cl-palco__texto cl-luz"><h1>${frase}</h1><p>${c.manchete}. ${f.data(c.data)}, ${c.cidade}.</p>${F1.corridas.sinais(c)}
          <a class="botao" href="#corrida-${c.gp}">Ver a corrida</a></div>`);
        const volta = F1.corridas.pista(miolo.querySelector("svg"), circ[c.gp], 5);
        volta(2600);
        if (foco) F1.anunciar(frase + ". " + c.manchete);
      };
      ctx.on(root.querySelector(".cl-gosto"), "click", (e) => { const b = e.target.closest("[data-g]"); if (b) mostra(+b.dataset.g, true); });
      mostra(0);

      /* ---------- the 23 circuits ---------- */
      const lista = root.querySelector(".cl-lista"), conta = root.querySelector(".cl-conta");
      const itens = L.map((c) => {
        const d = venc(c), li = document.createElement("li"); li.className = "cl-gp"; li.dataset.team = d.equipe;
        F1.render(li, h`<a href="#corrida-${c.gp}"><svg aria-hidden="true"></svg><h3><span>${c.nomeCurto}</span><b></b></h3><p>${c.manchete}</p>
          <div class="cl-pe"><img src="${d.rosto}" alt="" loading="lazy"><span>${d.sobrenome}<small>${f.dataCurta(c.data)}${c.margem != null && `, por ${f.num(c.margem, 1)} s${c.margemSobSC ? " sob safety car" : ""}`}</small></span></div>
          ${F1.corridas.sinais(c, "sem interrupção")}</a>`);
        const it = { c, li, svg: li.querySelector("svg"), val: li.querySelector("h3 b"), t: null, visto: false, volta: () => {} };
        ctx.on(li, "pointerenter", (e) => { if (e.pointerType === "mouse") it.volta(1700); });
        return it;
      });
      const desenha = (it) => { const [w, hh, e] = VIEW[it.t]; it.svg.setAttribute("viewBox", `0 0 ${w} ${hh}`); it.volta = F1.corridas.pista(it.svg, circ[it.c.gp], e); };
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const it = itens.find((x) => x.svg === e.target); io.unobserve(e.target); it.visto = true; desenha(it); it.volta(1700); } }, { rootMargin: "120px" });
      ctx.aoSair(() => io.disconnect());

      const est = { ordem: "calendario", f: new Set(), v: null };
      const aplica = (anima) => {
        const o = ORDENS[est.ordem], antes = anima && !F1.reduzido() ? new Map(itens.filter((i) => !i.li.hidden && i.li.isConnected).map((i) => [i, i.li.getBoundingClientRect()])) : null;
        const ok = (c) => [...est.f].every((k) => c[k]) && (!est.v || c.vencedor === est.v);
        root.querySelector("#cl-titulo").textContent = o.titulo; root.querySelector("#cl-texto").textContent = o.texto;
        let n = 0;
        for (const it of [...itens].sort((a, b) => o.cmp(a.c, b.c))) {
          const t = o.peso(it.c); it.li.hidden = !ok(it.c); if (!it.li.hidden) n++;
          F1.render(it.val, h`${o.valor(it.c)}`); it.val.dataset.dica = est.ordem === "calendario" || est.ordem === "nota" ? "Nota de movimento" : o.nome;
          if (t !== it.t) { it.t = t; it.li.dataset.t = t; if (it.visto) desenha(it); }
          lista.append(it.li);
          if (!it.visto) io.observe(it.svg);
        }
        const tem = est.f.size || est.v;
        conta.hidden = !tem;
        F1.render(conta, h`<span>${n ? f.plural(n, "corrida", "corridas") + " de " + L.length : "Nenhuma corrida junta tudo isso"}</span><button type="button" data-limpa>Limpar filtros</button>`);
        if (antes) for (const it of itens) {
          if (it.li.hidden) continue;
          const a = antes.get(it), b = it.li.getBoundingClientRect();
          if (b.top > innerHeight * 1.5 && (!a || a.top > innerHeight * 1.5)) continue;
          it.li.animate(a ? [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: "none" }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 620, easing: "cubic-bezier(.16,1,.3,1)" });
        }
      };
      ctx.on(root.querySelector(".cl-mesa"), "change", (e) => { est.ordem = e.target.value; aplica(true); });
      ctx.on(root.querySelector(".cl-mesa"), "click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.f) est.f.has(b.dataset.f) ? est.f.delete(b.dataset.f) : est.f.add(b.dataset.f); else est.v = est.v === b.dataset.v ? null : b.dataset.v;
        marca(); aplica(true);
      });
      const marca = () => { for (const b of root.querySelectorAll("[data-f]")) b.setAttribute("aria-pressed", est.f.has(b.dataset.f)); for (const b of root.querySelectorAll("[data-v]")) b.setAttribute("aria-pressed", est.v === b.dataset.v); };
      ctx.on(conta, "click", (e) => { if (e.target.closest("[data-limpa]")) { est.f.clear(); est.v = null; marca(); aplica(true); root.querySelector("[data-f]").focus(); } });
      aplica(false);
    },
  });
})();

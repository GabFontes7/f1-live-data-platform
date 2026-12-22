/* Portal F1: core. Router, data loading, templates, formatting and shared UI behaviour.
   Classic script on window.F1, no dependencies, works from file://. API in docs/site/DESIGN.md. */
(function () {
  "use strict";
  const F1 = (window.F1 = window.F1 || {});
  F1.data = F1.data || {};
  const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");
  F1.reduzido = () => reducedQuery.matches;

  /* ---------- html templates: every interpolation is escaped unless it is F1.h / F1.raw ---------- */
  class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ESC[c]);
  const part = (v) => v == null || v === false || v === true ? "" : v instanceof Html ? v.s
    : Array.isArray(v) ? v.map(part).join("") : esc(v);
  F1.esc = esc;
  F1.raw = (s) => new Html(s == null ? "" : String(s));
  F1.h = (st, ...vals) => new Html(st.reduce((out, s, i) => out + part(vals[i - 1]) + s));
  F1.render = (el, html) => { el.innerHTML = part(html); return el; };
  F1.css = (id, text) => {
    if (document.getElementById("css-" + id)) return;
    const s = document.createElement("style");
    s.id = "css-" + id; s.textContent = "@layer paginas {" + text + "}";
    document.head.append(s);
  };

  /* ---------- pt-BR formatting: null, undefined and NaN become an en dash ---------- */
  const NIL = "–";
  const bad = (n) => n == null || n === "" || !Number.isFinite(+n);
  const cache = {};
  const nf = (min, max) => (cache[min + "," + max] ||= new Intl.NumberFormat("pt-BR",
    { minimumFractionDigits: min, maximumFractionDigits: max }));
  const date = (v) => {
    if (v == null || v === "") return null;
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    return isNaN(d) ? null : d;
  };
  const f = (F1.f = {
    num: (n, dec) => bad(n) ? NIL : nf(dec || 0, dec == null ? 2 : dec).format(n),
    pontos: (n) => bad(n) ? NIL : nf(0, 1).format(n),
    volta: (s, dec = 3) => {
      if (bad(s)) return NIL;
      const k = 10 ** dec, t = Math.round(s * k), m = Math.floor(t / (60 * k));
      const sec = nf(dec, dec).format((t - m * 60 * k) / k);
      return m ? m + ":" + (t - m * 60 * k < 10 * k ? "0" : "") + sec : sec;
    },
    dif: (n, dec = 3) => bad(n) ? NIL
      : (Math.abs(n) < 0.5 / 10 ** dec ? "" : n > 0 ? "+" : "−") + nf(dec, dec).format(Math.abs(n)),
    duracao: (s) => {
      if (bad(s)) return NIL;
      const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
      return h ? h + "h" + String(m).padStart(2, "0") + "min" : m + "min" + String(t % 60).padStart(2, "0") + "s";
    },
    pct: (x, dec = 0) => bad(x) ? NIL : x > 0 && x < 0.5 / 100 / 10 ** dec ? "<" + nf(dec, dec).format(1 / 10 ** dec) + "%"
      : nf(dec, dec).format(x * 100) + "%",
    ord: (n, fem) => bad(n) ? NIL : n + (fem ? "ª" : "º"),
    data: (v) => { const d = date(v); return d ? d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) : NIL; },
    dataCurta: (v) => { const d = date(v); return d ? d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(/ de |\./g, (s) => s === "." ? "" : " ") : NIL; },
    dataLonga: (v) => { const d = date(v); return d ? d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) : NIL; },
    plural: (n, um, varios) => f.pontos(n) + " " + (+n === 1 ? um : varios),
  });

  /* ---------- teams, drivers, images ---------- */
  // The single-file build (bundle.py) embeds the images and lists them here.
  F1.src = (path) => (F1.arquivos || {})[path] || path;
  const TEAMS = {
    mercedes: ["Mercedes", "#1fe3c2"], ferrari: ["Ferrari", "#ff2a3c"], mclaren: ["McLaren", "#ff8b1a"],
    redbullracing: ["Red Bull", "#4b74ff"], williams: ["Williams", "#22b4ff"], racingbulls: ["Racing Bulls", "#c3cbff"],
    alpine: ["Alpine", "#ff78c4"], astonmartin: ["Aston Martin", "#22a06b"], haasf1team: ["Haas", "#edeff1"],
    cadillac: ["Cadillac", "#cdb276"], audi: ["Audi", "#c9756a"],
  };
  const base = () => F1.data.base || {};
  F1.slug = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  F1.team = (slug) => {
    const k = F1.slug(slug), b = (base().equipes || {})[k] || {}, t = TEAMS[k] || [];
    return { ...b, slug: k, nome: b.nome || t[0] || slug || "Equipe", cor: t[1] || b.cor || "#d9dee4",
      logo: t[0] ? F1.src("img/equipes/" + k + ".webp") : F1.SILHUETA, carro: t[0] ? F1.src("img/carros/" + k + ".webp") : F1.SILHUETA, href: "#equipe-" + k };
  };
  // Second driver of a team (dashed mark): everyone but the team's best scorer.
  let seconds, secondsFor;
  const isSecond = (cod) => {
    const p = base().pilotos || {};
    if (secondsFor !== p) {
      secondsFor = p; seconds = new Set(); const lead = {};
      const all = Object.keys(p).sort((a, b) => (p[b].pontos || 0) - (p[a].pontos || 0));
      for (const c of all) { const t = p[c].equipe; if (lead[t]) seconds.add(c); else lead[t] = c; }
    }
    return seconds.has(cod);
  };
  F1.driver = (cod, equipe) => {
    const c = String(cod || "").toLowerCase(), all = base().pilotos || {};
    const key = all[c] ? c : all[c.toUpperCase()] ? c.toUpperCase() : null, d = key ? all[key] : {};
    const t = F1.team(equipe || d.equipe);
    return { ...d, cod: c, sigla: c.toUpperCase(), nome: d.nome || "", sobrenome: d.sobrenome || c.toUpperCase(),
      completo: [d.nome, d.sobrenome].filter(Boolean).join(" ") || c.toUpperCase(), equipe: t.slug, time: t, cor: t.cor,
      traco: key ? isSecond(key) : false, foto: F1.photo(c, t.slug, "corpo"), rosto: F1.photo(c, t.slug, "rosto"), href: "#piloto-" + c };
  };
  F1.gp = (gp) => (base().gps || []).find((g) => g.gp === gp) || null;
  F1.SILHUETA = "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 160'><path fill='#2a2724' d='M80 26c20 0 32 15 32 34 0 14-6 25-14 31v11c22 5 42 16 48 58H14c6-42 26-53 48-58V91c-8-6-14-17-14-31 0-19 12-34 32-34z'/></svg>");
  F1.photo = (cod, equipe, tipo) => {
    const c = F1.slug(cod), all = base().pilotos || {}, d = all[c] || all[c.toUpperCase()] || {};
    const t = F1.slug(equipe || d.equipe);
    return c && t ? F1.src("img/pilotos/" + (tipo === "rosto" ? "rosto-" : "") + c + "-" + t + ".webp") : F1.SILHUETA;
  };
  // A missing picture falls back once to a silhouette instead of a broken icon.
  document.addEventListener("error", (e) => {
    const i = e.target;
    if (i.tagName === "IMG" && i.src !== F1.SILHUETA) i.src = F1.SILHUETA;
  }, true);

  /* ---------- small html helpers ---------- */
  const TYRES = { SOFT: ["S", "Macio"], MEDIUM: ["M", "Médio"], HARD: ["H", "Duro"], INTERMEDIATE: ["I", "Intermediário"], WET: ["W", "Chuva"] };
  const h = F1.h;
  F1.ui = {
    pneuNome: (c) => (TYRES[String(c).toUpperCase()] || [0, "Desconhecido"])[1],
    pneu: (c, usado) => {
      const k = String(c || "").toUpperCase(), t = TYRES[k] || ["?", "Desconhecido"];
      const nome = t[1] + (usado ? ", usado" : "");
      return h`<span class="pneu" data-c="${k}"${usado ? F1.raw(" data-usado") : ""} role="img" aria-label="${"Pneu " + nome.toLowerCase()}" data-dica="${nome}">${t[0]}</span>`;
    },
    delta: (n, txt) => bad(n) ? h`<span class="fraco">–</span>`
      : h`<span class="delta" data-s="${n > 0 ? "+" : n < 0 ? "-" : "0"}"><span class="sr">${n > 0 ? "ganhou" : n < 0 ? "perdeu" : "manteve"} </span>${txt || Math.abs(n)}</span>`,
    eq: (cod, equipe) => { const d = F1.driver(cod, equipe); return h`<i class="eq" data-team="${d.equipe}"${d.traco ? F1.raw(" data-traco") : ""}></i>`; },
    // o: {cod, equipe, pos, valor, unidade, sub, frac 0..1, href}
    piloto: (o) => {
      const d = F1.driver(o.cod, o.equipe);
      return h`<a class="piloto" href="${o.href || d.href}" data-team="${d.equipe}"${d.traco ? F1.raw(" data-traco") : ""} style="--v:${Math.max(0, Math.min(1, +o.frac || 0))}">
        <span class="piloto__pos">${o.pos}</span><img class="piloto__rosto" src="${d.rosto}" alt="" width="52" height="58" loading="lazy">
        <span class="piloto__nome">${d.nome} <b>${d.sobrenome}</b><small>${o.sub == null ? d.time.nome : o.sub}</small></span>
        <span class="piloto__valor">${o.valor}${o.unidade && h` <small>${o.unidade}</small>`}</span></a>`;
    },
    // o: {equipe, foto, carro:bool, nome, sobrenome, linha:html, numeros:html, serie:[n]}
    heroi: (o) => h`<header class="heroi${o.carro ? " heroi--carro" : ""}" data-team="${F1.slug(o.equipe)}">
      <canvas class="heroi__luz" data-luz="${(o.serie || []).map((v) => bad(v) ? "" : +v).join(" ")}" aria-hidden="true"></canvas>
      ${o.foto && h`<img class="heroi__foto" src="${o.foto}" alt="">`}
      <div class="heroi__texto"><h1>${o.nome && h`<small>${o.nome}</small> `}${o.sobrenome}</h1>
      ${o.linha && h`<p class="heroi__linha">${o.linha}</p>`}${o.numeros}</div></header>`,
    // itens: [{valor, unidade, rotulo, maior}]
    numeros: (itens) => h`<dl class="numeros">${itens.map((i) => h`<div${i.maior ? F1.raw(' class="maior"') : ""}><dt>${i.rotulo}</dt><dd>${i.valor}${i.unidade && h`<small>${i.unidade}</small>`}</dd></div>`)}</dl>`,
    // ant / prox: {href, rotulo, titulo} or null
    sequencia: (ant, prox) => h`<nav class="sequencia" aria-label="Anterior e próximo">${ant && h`<a class="ant" href="${ant.href}">${ant.rotulo}<b>${ant.titulo}</b></a>`}${prox && h`<a class="prox" href="${prox.href}">${prox.rotulo}<b>${prox.titulo}</b></a>`}</nav>`,
    vazio: (titulo, texto) => h`<div class="vazio"><h3>${titulo}</h3>${texto && h`<p>${texto}</p>`}</div>`,
  };

  /* ---------- page lifetime: whatever is created while a page is open dies with it ---------- */
  let current = null;
  const own = (fn) => { if (current) current.bin.push(fn); return fn; };
  F1.aoSair = own;

  /* ---------- data on demand ---------- */
  const pending = {};
  F1.load = (key) => {
    if (F1.data[key] !== undefined) return Promise.resolve(F1.data[key]);
    if (!/^[\w-]+$/.test(key)) return Promise.reject(new Error("Chave inválida: " + key));
    return (pending[key] ||= new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "data/" + key + ".js";
      s.onload = () => { s.remove(); delete pending[key]; F1.data[key] !== undefined ? ok(F1.data[key]) : fail(new Error("data/" + key + ".js não definiu F1.data")); };
      s.onerror = () => { s.remove(); delete pending[key]; const e = new Error("Arquivo data/" + key + ".js não encontrado"); e.ausente = true; fail(e); };
      document.head.append(s);
    }));
  };

  /* ---------- router ---------- */
  const pages = {}, SITE = "F1 em dados";
  F1.page = (name, def) => { pages[name] = def; };
  F1.go = (hash) => { location.hash = hash; };
  F1.rota = () => {
    let raw = location.hash.slice(1) || "temporada";
    try { raw = decodeURIComponent(raw); } catch (e) { /* malformed escape: use as is */ }
    const i = raw.indexOf("-");
    return { nome: i < 0 ? raw : raw.slice(0, i), param: i < 0 ? null : raw.slice(i + 1), hash: raw };
  };
  const scrolls = {};
  let entry = null, ticket = 0, firstPaint = true;
  const keepScroll = () => { if (entry) scrolls[entry] = scrollY; };

  function leave() {
    if (!current) return;
    const c = current; current = null;
    F1.tip.hide(); c.abort.abort();
    for (const fn of c.bin.splice(0)) try { fn(); } catch (e) { console.error(e); }
    try { c.def.destroy && c.def.destroy(); } catch (e) { console.error(e); }
  }

  function markNav(name) {
    for (const a of document.querySelectorAll("[data-nav]"))
      a.dataset.nav.split(" ").includes(name) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  }

  function message(main, title, text, extra) {
    F1.render(main, h`<div class="abertura"><div class="vazio"><h1>${title}</h1><p>${text}</p>${extra}</div></div>`);
  }

  async function navigate() {
    const mine = ++ticket, main = document.getElementById("conteudo");
    const r = F1.rota(), def = pages[r.nome];
    // A history entry that already has a key means back/forward: restore its scroll.
    const st = history.state && history.state.f1;
    let y = 0;
    entry = null;
    const id = st || Date.now().toString(36) + mine;
    if (st) y = scrolls[st] || 0; else try { history.replaceState({ f1: id }, ""); } catch (e) { /* sandboxed */ }

    let failure = null, slow = 0;
    if (def) {
      const keys = typeof def.load === "function" ? def.load(r.param) : (def.load || []).map((k) => k.replace("{param}", r.param || ""));
      slow = setTimeout(() => {
        if (mine !== ticket) return;
        leave(); scrollTo(0, 0);
        F1.render(main, h`<div class="carregando" role="status"><span><i></i>Carregando os dados</span></div>`);
      }, 180);
      try { await Promise.all(keys.filter(Boolean).map(F1.load)); } catch (e) { failure = e; }
      clearTimeout(slow);
      if (mine !== ticket) return;
    }

    const swap = () => {
      if (mine !== ticket) return;
      leave();
      document.body.removeAttribute("data-team");
      markNav(r.nome);
      let title = "Página não encontrada";
      if (!def || (failure && failure.ausente && r.param)) {
        message(main, "Esta página saiu da pista", "Não há nada no endereço #" + r.hash + ".", h`<a class="botao" href="#temporada">Voltar para a temporada</a>`);
      } else if (failure) {
        title = "Erro ao carregar";
        console.error(failure);
        message(main, "Os dados não carregaram", failure.message + ". Gere o portal de novo ou confira se a pasta data está ao lado do index.html.", h`<button class="botao" type="button" data-denovo>Tentar de novo</button>`);
      } else {
        const abort = new AbortController();
        current = { def, abort, bin: [] };
        const ctx = {
          param: r.param, rota: r, signal: abort.signal, aoSair: own,
          on: (el, ev, fn, o) => el.addEventListener(ev, fn, { ...o, signal: abort.signal }),
          titulo: (t) => { title = t; document.title = t + " · " + SITE; },
          equipe: (slug) => { document.body.dataset.team = F1.slug(slug); },
          naoEncontrado: () => { const e = new Error("404"); e.nf = true; throw e; },
        };
        title = (typeof def.title === "function" ? def.title(r.param) : def.title) || SITE;
        main.textContent = "";
        try { def.render(main, r.param, ctx); autoplay(main); }
        catch (e) {
          leave(); document.body.removeAttribute("data-team");
          title = e.nf ? "Página não encontrada" : "Erro";
          if (!e.nf) console.error(e);
          message(main, e.nf ? "Esta página saiu da pista" : "Algo quebrou nesta página",
            e.nf ? "Não há nada no endereço #" + r.hash + "." : "O restante do portal continua funcionando.", h`<a class="botao" href="#temporada">Voltar para a temporada</a>`);
        }
      }
      document.title = title === SITE ? SITE : title + " · " + SITE;
      if (!firstPaint) main.focus({ preventScroll: true });
      scrollTo({ top: y, behavior: "instant" });
      entry = id; firstPaint = false;
    };
    if (document.startViewTransition && !F1.reduzido() && !firstPaint && document.visibilityState === "visible") {
      const vt = document.startViewTransition(swap);
      vt.ready.catch(() => {}); vt.finished.catch(() => {});
    } else swap();
  }

  function autoplay(root) { root.querySelectorAll("canvas[data-luz]").forEach((c) => F1.luz(c)); }

  F1.start = () => {
    try { history.scrollRestoration = "manual"; } catch (e) { /* ignored */ }
    addEventListener("scroll", keepScroll, { passive: true });
    addEventListener("hashchange", navigate);
    document.addEventListener("click", (e) => {
      const t = e.target.closest && e.target.closest("[data-busca],[data-denovo],[data-pular],a[href^='#']");
      if (!t) return;
      if (t.matches("[data-busca]")) F1.busca();
      else if (t.matches("[data-denovo]")) navigate();
      else if (t.matches("[data-pular]")) { e.preventDefault(); document.getElementById("conteudo").focus(); }
      else if (t.getAttribute("href") === location.hash) scrollTo({ top: 0, behavior: F1.reduzido() ? "instant" : "smooth" });
    });
    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "radio" && e.target.type !== "range";
      if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); F1.busca(); }
    });
    const b = base();
    if (b.atualizado) document.getElementById("atualizado").textContent = "Dados atualizados em " + f.dataLonga(b.atualizado) + ".";
    navigate();
  };

  /* ---------- tooltip: one element for everything ---------- */
  let tipEl, tipOwner;
  F1.tip = {
    // where: {x, y} in viewport pixels, or an element
    show(content, where) {
      if (!tipEl) {
        tipEl = document.createElement("div"); tipEl.className = "dica"; tipEl.id = "dica"; tipEl.setAttribute("role", "tooltip");
        document.body.append(tipEl);
      }
      F1.render(tipEl, content);
      const el = where instanceof Element, r = el ? where.getBoundingClientRect() : null;
      const x = el ? r.left + r.width / 2 : where.x, y = el ? r.top : where.y;
      const w = tipEl.offsetWidth, hh = tipEl.offsetHeight, gap = el ? 8 : 16;
      let left = el ? x - w / 2 : x + gap, top = y - hh - gap;
      if (!el && left + w > innerWidth - 8) left = x - w - gap;
      if (top < 8) top = (el ? r.bottom : y) + gap;
      tipEl.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, left)))}px,${Math.round(Math.min(innerHeight - hh - 8, top))}px)`;
      tipEl.dataset.on = "";
    },
    hide() { if (tipEl) delete tipEl.dataset.on; if (tipOwner) tipOwner.removeAttribute("aria-describedby"); tipOwner = null; },
    // fn(event) returns the content or null; covers mouse and touch
    bind(el, fn) {
      const move = (e) => { const c = fn(e); c == null ? F1.tip.hide() : F1.tip.show(c, { x: e.clientX, y: e.clientY }); };
      const out = (e) => { if (e.pointerType === "mouse") F1.tip.hide(); };
      el.addEventListener("pointermove", move); el.addEventListener("pointerdown", move); el.addEventListener("pointerleave", out);
      return own(() => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", move); el.removeEventListener("pointerleave", out); });
    },
  };
  const declTip = (e) => {
    const t = e.target.closest && e.target.closest("[data-dica]");
    if (t === tipOwner && t) return;
    if (t) { F1.tip.hide(); tipOwner = t; F1.tip.show(t.dataset.dica, t); t.setAttribute("aria-describedby", "dica"); }
    else if (tipOwner) F1.tip.hide();
  };
  document.addEventListener("pointerover", declTip);
  document.addEventListener("pointerdown", (e) => { declTip(e); });
  document.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) declTip(e); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") F1.tip.hide(); });
  addEventListener("scroll", () => { if (tipEl && "on" in tipEl.dataset) F1.tip.hide(); }, { passive: true, capture: true });

  /* ---------- live region ---------- */
  let live;
  F1.anunciar = (txt) => {
    if (!live) { live = document.createElement("div"); live.className = "sr"; live.setAttribute("aria-live", "polite"); document.body.append(live); }
    live.textContent = txt;
  };

  /* ---------- drawing and motion ---------- */
  // draw(g, w, h, {t, dt, reduzido}) in CSS pixels. Return true to ask for another frame.
  F1.canvas = (el, draw) => {
    const g = el.getContext("2d");
    let raf = 0, seen = true, last = 0, t0 = 0, w = 0, hh = 0, dead = false, wants = true;
    const frame = (now) => {
      raf = 0;
      if (dead || !w || !hh) return;
      t0 ||= now;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      const dpr = Math.min(2, devicePixelRatio || 1);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
      wants = !!draw(g, w, hh, { t: (now - t0) / 1000, dt, reduzido: F1.reduzido() }) && !F1.reduzido();
      if (wants && seen) raf = requestAnimationFrame(frame); else last = 0;
    };
    const kick = () => { wants = true; if (!raf && seen && !dead) raf = requestAnimationFrame(frame); };
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = el.clientWidth; hh = el.clientHeight;
      const W = Math.round(w * dpr), H = Math.round(hh * dpr);
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      kick();
    };
    const ro = new ResizeObserver(fit); ro.observe(el);
    const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && wants) kick(); }); io.observe(el);
    if (document.fonts) document.fonts.ready.then(kick);
    const destroy = () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
    own(destroy);
    return { redraw: kick, destroy };
  };
  F1.ease = { out: (x) => 1 - (1 - x) ** 4, io: (x) => x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, lin: (x) => x };
  // Returns stop(). With reduced motion it jumps to the end.
  F1.tween = ({ from = 0, to = 1, ms = 600, ease = F1.ease.out, on, done }) => {
    if (F1.reduzido() || ms <= 0) { on(to); done && done(); return () => {}; }
    let raf, t0;
    const step = (now) => { t0 ||= now; const p = Math.min(1, (now - t0) / ms); on(from + (to - from) * ease(p)); p < 1 ? (raf = requestAnimationFrame(step)) : done && done(); };
    raf = requestAnimationFrame(step);
    return own(() => cancelAnimationFrame(raf));
  };
  // Critically damped follower for frame loops: s.to = x; s.step(dt) returns true while moving.
  F1.spring = (v = 0, speed = 9) => ({
    v, to: v, vel: 0,
    step(dt) {
      if (F1.reduzido()) { this.v = this.to; this.vel = 0; return false; }
      const d = this.v - this.to, e = Math.exp(-speed * dt), k = (this.vel + speed * d) * dt;
      this.vel = (this.vel - speed * k) * e; this.v = this.to + (d + k) * e;
      if (Math.abs(this.v - this.to) < 1e-4 && Math.abs(this.vel) < 1e-3) { this.v = this.to; this.vel = 0; return false; }
      return true;
    },
  });

  /* ---------- controls ---------- */
  // Tabs: .abas holds buttons role=tab with aria-controls. lembrar keeps the choice for the session.
  F1.abas = (el, { aoMudar, lembrar } = {}) => {
    const tabs = [...el.querySelectorAll('[role="tab"]')], store = "f1-aba-" + lembrar;
    el.setAttribute("role", "tablist");
    const pick = (tab, focus) => {
      for (const t of tabs) {
        const on = t === tab, panel = document.getElementById(t.getAttribute("aria-controls"));
        t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
        if (panel) { panel.hidden = !on; panel.setAttribute("role", "tabpanel"); if (t.id) panel.setAttribute("aria-labelledby", t.id); }
      }
      if (focus) { tab.focus(); tab.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      if (lembrar) try { sessionStorage.setItem(store, tabs.indexOf(tab)); } catch (e) { /* ignored */ }
      aoMudar && aoMudar(tab.getAttribute("aria-controls"), tab);
    };
    el.addEventListener("click", (e) => { const t = e.target.closest('[role="tab"]'); if (t) pick(t); });
    el.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(document.activeElement), n = tabs.length;
      const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (i >= 0 && j !== undefined) { e.preventDefault(); pick(tabs[j], true); }
    });
    let start = tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0];
    if (lembrar) try { start = tabs[sessionStorage.getItem(store) ?? -1] || start; } catch (e) { /* ignored */ }
    if (start) pick(start);
    return { ir: (id) => { const t = tabs.find((x) => x.getAttribute("aria-controls") === id); if (t) pick(t); } };
  };
  let uid = 0;
  // Segmented control html. itens: [[valor, texto], ...]
  F1.segmento = (rotulo, itens, valor, visivel) => {
    const n = "seg" + ++uid;
    return h`<fieldset class="segmento"><legend${visivel ? "" : F1.raw(' class="sr"')}>${rotulo}</legend>${itens.map(([v, t]) =>
      h`<label><input type="radio" name="${n}" value="${v}"${String(v) === String(valor) ? F1.raw(" checked") : ""}>${t}</label>`)}</fieldset>`;
  };
  // Timeline with play. aoMudar(v) on every change, float while playing if passo is "fluido".
  F1.linhaTempo = (el, { min = 0, max, valor = min, rotulo = "Linha do tempo", texto = String, aoMudar, segundos = 12, fluido = false }) => {
    F1.render(el, h`<div class="linha-tempo"><button class="tocar" type="button" aria-label="Reproduzir" aria-pressed="false"></button>
      <input type="range" min="${min}" max="${max}" step="${fluido ? "any" : 1}" value="${valor}" aria-label="${rotulo}"><output></output></div>`);
    const btn = el.querySelector("button"), inp = el.querySelector("input"), out = el.querySelector("output");
    let v = valor, raf = 0, last = 0, shown = null;
    const set = (x, silent) => {
      v = Math.max(min, Math.min(max, x));
      const s = fluido ? v : Math.round(v);
      inp.style.setProperty("--p", max > min ? (v - min) / (max - min) : 0);
      if (s === shown) return;
      shown = s; inp.value = s; out.textContent = texto(s); inp.setAttribute("aria-valuetext", texto(s));
      if (!silent && aoMudar) aoMudar(s);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; btn.setAttribute("aria-pressed", "false"); btn.setAttribute("aria-label", "Reproduzir"); };
    const tick = (now) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      set(v + (max - min) / segundos * dt);
      if (v >= max) stop(); else raf = requestAnimationFrame(tick);
    };
    const play = () => { if (raf) return; if (v >= max) set(min); btn.setAttribute("aria-pressed", "true"); btn.setAttribute("aria-label", "Pausar"); raf = requestAnimationFrame(tick); };
    btn.addEventListener("click", () => (raf ? stop() : play()));
    inp.addEventListener("input", () => { stop(); set(+inp.value); });
    set(valor, true); own(stop);
    return { set: (x) => { stop(); set(x); }, sincronizar: (x) => set(x, true), tocar: play, parar: stop, get valor() { return shown; } };
  };
  // Sortable timing table: <th><button>…</button></th>, cells may carry data-v with the raw number.
  F1.ordenavel = (table) => {
    table.tHead.addEventListener("click", (e) => {
      const b = e.target.closest("button"), th = b && b.closest("th");
      if (!th) return;
      const i = [...th.parentNode.children].indexOf(th), dir = th.getAttribute("aria-sort") === "ascending" ? -1 : 1;
      for (const o of th.parentNode.children) o.removeAttribute("aria-sort");
      th.setAttribute("aria-sort", dir > 0 ? "ascending" : "descending");
      const val = (r) => { const c = r.cells[i]; return c.dataset.v !== undefined ? c.dataset.v : c.textContent.trim(); };
      const nil = (x) => x === "" || x === NIL || x === "null";
      const body = table.tBodies[0];
      body.append(...[...body.rows].sort((a, c) => {
        const x = val(a), y = val(c);
        if (nil(x) || nil(y)) return nil(x) - nil(y);
        return dir * (isNaN(x) || isNaN(y) ? x.localeCompare(y, "pt-BR") : x - y);
      }));
    });
  };

  /* ---------- quick search ---------- */
  let dlg, items, hits, sel = 0;
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function index() {
    const b = base(), out = [];
    for (const g of b.gps || []) out.push({ t: "GP " + (g.nome || g.gp), s: "Etapa " + g.etapa + ", " + f.dataCurta(g.data), k: [g.gp, g.nome, g.cidade, g.pais, "corrida gp"].join(" "), href: "#corrida-" + g.gp, n: g.etapa, team: g.vencedor && F1.driver(g.vencedor).equipe });
    for (const c of Object.keys(b.pilotos || {})) { const d = F1.driver(c); out.push({ t: d.completo, s: d.time.nome, k: [c, d.completo, d.numero, d.time.nome, "piloto"].join(" "), href: d.href, img: d.rosto, team: d.equipe }); }
    for (const c of Object.keys(b.equipes || {})) { const t = F1.team(c); out.push({ t: t.nome, s: "Equipe", k: t.nome + " " + c + " equipe", href: t.href, img: t.logo, team: c }); }
    out.push({ t: "Previsão 2027", s: "Chances de título", k: "previsao 2027 chances titulo", href: "#previsao", n: "" });
    for (const i of out) i.k = norm(i.k);
    return out;
  }
  function filter(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    hits = items.filter((i) => words.every((w) => i.k.includes(w)));
    if (words.length) { const start = (i) => (norm(i.t).split(" ").some((x) => x.startsWith(words[0])) ? 0 : 1); hits.sort((a, c) => start(a) - start(c)); }
    sel = 0; paint();
  }
  function paint() {
    const ul = dlg.querySelector("ul"), inp = dlg.querySelector("input");
    F1.render(ul, hits.length ? hits.map((i, n) => h`<li role="option" id="busca-${n}" data-n="${n}" data-team="${i.team || ""}" aria-selected="${String(n === sel)}">${i.img ? h`<img src="${i.img}" alt="" loading="lazy">` : h`<span>${i.n}</span>`}<span>${i.t}</span><small>${i.s}</small></li>`)
      : h`<li role="presentation"><span></span><span>Nada com esse nome.</span></li>`);
    hits.length ? inp.setAttribute("aria-activedescendant", "busca-" + sel) : inp.removeAttribute("aria-activedescendant");
  }
  function moveSel(n) {
    const old = dlg.querySelector('[aria-selected="true"]'), el = dlg.querySelector("#busca-" + n);
    if (!el) return;
    if (old) old.setAttribute("aria-selected", "false");
    sel = n; el.setAttribute("aria-selected", "true"); el.scrollIntoView({ block: "nearest" });
    dlg.querySelector("input").setAttribute("aria-activedescendant", el.id);
  }
  const choose = () => { const i = hits[sel]; if (i) { dlg.close(); F1.go(i.href); } };
  F1.busca = () => {
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.className = "busca"; dlg.setAttribute("aria-label", "Busca rápida");
      F1.render(dlg, h`<input type="text" role="combobox" aria-expanded="true" aria-controls="busca-lista" aria-autocomplete="list" aria-label="Buscar corrida, piloto ou equipe" placeholder="Monza, Antonelli, Ferrari" autocomplete="off" spellcheck="false" enterkeyhint="go"><ul id="busca-lista" role="listbox" aria-label="Resultados"></ul>`);
      document.body.append(dlg);
      const inp = dlg.querySelector("input");
      inp.addEventListener("input", () => filter(inp.value));
      inp.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); moveSel((sel + 1) % hits.length); }
        else if (e.key === "ArrowUp") { e.preventDefault(); moveSel((sel - 1 + hits.length) % hits.length); }
        else if (e.key === "Enter") { e.preventDefault(); choose(); }
      });
      dlg.addEventListener("pointermove", (e) => { const li = e.target.closest("[data-n]"); if (li && +li.dataset.n !== sel) moveSel(+li.dataset.n); });
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); else { const li = e.target.closest("[data-n]"); if (li) { sel = +li.dataset.n; choose(); } } });
    }
    if (dlg.open) return;
    items = index(); dlg.querySelector("input").value = ""; filter(""); dlg.showModal(); dlg.querySelector("input").focus();
  };
})();

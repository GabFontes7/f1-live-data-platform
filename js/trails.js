/* Portal F1: light trails. F1.trails draws data series as long-exposure light in perspective
   (WebGL, additive canvas 2D as fallback); F1.luz draws the light behind an entity hero. */
(function () {
  "use strict";
  const F1 = window.F1;
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const SUB = 10; // samples between two data points

  const VERT = `attribute vec2 p; attribute vec4 a; attribute vec4 c; attribute float k;
    uniform vec2 res; varying vec4 va; varying vec4 vc; varying float vk;
    void main(){ va=a; vc=c; vk=k; gl_Position=vec4(p.x/res.x*2.-1., 1.-p.y/res.y*2., 0., 1.); }`;
  // a: side in px, halo half width in px, position along the season 0..1, core width in px
  // c: colour, strength   k: 0 light, 1 reflection, +2 when dashed
  const FRAG = `precision highp float; varying vec4 va; varying vec4 vc; varying float vk;
    uniform float time, prog, seed;
    float g(float x, float s){ x/=s; return exp(-x*x); }
    void main(){
      float u=va.z, d=va.x, w=va.w; float dash=step(1.5,vk); float refl=vk-2.*dash;
      float vis=smoothstep(prog+.001,prog-.007,u); if(vis<=0.) discard;
      float o1=w*(2.+1.5*sin(u*11.+seed*2.1)), o2=-w*(2.3+1.6*sin(u*8.+seed*3.7)), o3=w*4.6*sin(u*5.+seed), o4=w*4.2*cos(u*6.5+seed*1.9);
      float core=g(d,w*.62);
      float thin=.34*g(d-o1,max(.55,w*.26))+.26*g(d-o2,max(.55,w*.24))+.2*g(d-o3,max(.5,w*.2))+.15*g(d-o4,max(.5,w*.2));
      float r=abs(d)/va.y; float halo=pow(max(0.,1.-r),2.6);
      if(dash>.5){ float q=abs(fract(u*92.)-.5)*2.; core*=smoothstep(.78,.66,q); }
      halo*=smoothstep(prog,prog-.03,u); thin*=smoothstep(prog,prog-.012,u);
      float ph=fract(time*.055+seed*.137)*1.5-.2; float back=ph-u;
      float pulse=back>0.?exp(-back*13.):exp(back*160.);
      float head=exp(-abs(prog-u)*34.);
      float s=vc.a;
      vec3 hot=mix(vc.rgb,vec3(1.),.5);
      vec3 col=hot*core*(.82+pulse*.9+head*.5)+vc.rgb*thin*(.9+pulse)+vc.rgb*halo*(.24+.4*pulse+.3*head);
      if(refl>.5) col=vc.rgb*(g(d,w*2.4)*.2+halo*.16)*(1.+pulse*1.2);
      col*=s*vis*smoothstep(0.,.05,u+.012);
      gl_FragColor=vec4(col,max(col.r,max(col.g,col.b))*.6);
    }`;

  /* series: [{id, nome, curto, cor, traco, valores:[n|null], href}]
     opts: {eixo:[{curto, nome}], formato(v), unidade, max, linhas:[v], rotulo (aria), rotulos: max labels,
            area:{x0,x1,chao0,chao1,topo} fractions, aoEscolher(id), aoPassar(id, i), aoAvancar(p), intro:ms|0}
     returns {progresso(p), destacar(id|null), destroy()} */
  F1.trails = (canvas, series, opts = {}) => {
    const box = canvas.parentElement, over = document.createElement("canvas");
    over.setAttribute("aria-hidden", "true"); canvas.after(over);
    const g = over.getContext("2d");
    const n = Math.max(2, ...series.map((s) => s.valores.length));
    const fmt = opts.formato || F1.f.pontos, unit = opts.unidade == null ? "pontos" : opts.unidade, axis = opts.eixo || [];
    // Missing rounds keep the last value: a cumulative line that pauses, not one that drops.
    const S = series.map((s, i) => {
      let last = 0;
      const v = Array.from({ length: n }, (_, j) => (s.valores[j] == null ? last : (last = +s.valores[j])));
      return { ...s, v, i, rgb: rgb(/^#[0-9a-f]{6}$/i.test(s.cor || "") ? s.cor : "#d9dee4"), on: F1.spring(1, 14), lab: null };
    });
    const top = opts.max || Math.max(1, ...S.map((s) => Math.max(...s.v))) * 1.02;
    const steps = opts.linhas || [100, 200, 300, 400, 500, 600, 700].filter((x) => x < top);
    // The first sample is the start line, value zero, one step before round 1.
    const M = n * SUB + 1;
    const at = (s, u) => { // monotone cubic: never overshoots the real points
      const x = u * n, j = Math.min(n - 1, Math.floor(x)), t = x - j;
      const y = (q) => (q <= 0 ? 0 : s.v[Math.min(n, q) - 1]);
      const y0 = y(j), y1 = y(j + 1), d = y1 - y0, a = y0 - y(j - 1), b = j + 2 > n ? d : y(j + 2) - y1;
      const m = (p, q) => (p * q <= 0 ? 0 : 2 * p * q / (p + q)), m0 = m(a, d), m1 = m(d, b), t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
    };
    S.forEach((s) => { s.y = Float32Array.from({ length: M }, (_, q) => at(s, q / (M - 1))); s.px = new Float32Array(M * 2); s.pr = new Float32Array(M * 2); });
    const order = [...S].sort((a, b) => a.v[n - 1] - b.v[n - 1]);
    // Where many trails run together their light is shared, otherwise the bottom of the table burns to white.
    S.forEach((s) => {
      s.dim = Float32Array.from({ length: M }, (_, q) => { let c = 0; for (const o of S) if (o !== s) c += Math.max(0, 1 - Math.abs(o.y[q] - s.y[q]) / (top * 0.02)); return 1 / (1 + 1.5 * c); });
    });
    order.forEach((s, i) => { s.lane = i / Math.max(1, S.length - 1) - 0.5; });

    /* renderer */
    let gl = null, prog, buf, idx, U = {};
    const STRIDE = 11, verts = new Float32Array(S.length * 2 * M * 2 * STRIDE);
    const setup = () => {
      gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
      if (!gl) return;
      const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(prog, o); };
      prog = gl.createProgram(); sh(gl.VERTEX_SHADER, VERT); sh(gl.FRAGMENT_SHADER, FRAG); gl.linkProgram(prog); gl.useProgram(prog);
      buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
      let o = 0;
      for (const [name, size] of [["p", 2], ["a", 4], ["c", 4], ["k", 1]]) { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, STRIDE * 4, o * 4); o += size; }
      for (const u of ["res", "time", "prog", "seed"]) U[u] = gl.getUniformLocation(prog, u);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    };
    try { setup(); } catch (e) { console.warn("WebGL indisponível, usando canvas 2D", e); gl = null; }
    let g2 = gl ? null : canvas.getContext("2d");

    /* camera: chosen by where the season starts and ends on screen, then moved by the pointer */
    let W = 0, H = 0, dpr = 1, small = false, cam, dirty = true;
    const mx = F1.spring(0, 5), my = F1.spring(0, 5);
    let p = opts.intro === 0 || F1.reduzido() ? 1 : 0, hover = null, pinned = null, dead = false, seen = true, raf = 0, last = 0, clock = 0;
    const layout = () => {
      W = box.clientWidth; H = box.clientHeight; if (!W || !H) return;
      dpr = Math.min(2, devicePixelRatio || 1); small = W < 760;
      for (const c of [canvas, over]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const m = Math.max(18, (W - 1440) / 2 + 40), a = opts.area || {};
      const labelW = small ? 74 : 186;
      const ratio = small ? 2.1 : 2.7, x0 = (a.x0 != null ? a.x0 * W : small ? 6 : m * 0.4), x1 = (a.x1 != null ? a.x1 * W : W - labelW - (small ? 4 : Math.min(m, 120)));
      const g0 = H * (a.chao0 || (small ? 0.74 : 0.72)), g1 = H * (a.chao1 || (small ? 0.88 : 0.865)), t1 = H * (a.topo || (small ? 0.06 : 0.125));
      const hc = (g1 - g0) / (1 - 1 / ratio), hor = g1 - hc;
      cam = { ratio, hor, hc, cx: W * 0.5, X0: (x0 - W * 0.5) * ratio, X1: x1 - W * 0.5, k: (g1 - t1) / top, x1, labelW };
      dirty = true; kick();
    };
    // u 0..1 along the season; the exponent gives the early rounds back some of the room perspective takes
    const proj = (u, val, lane, out, o) => {
      const t = Math.pow(u, small ? 0.8 : 0.74), z = cam.ratio + (1 - cam.ratio) * t + lane * 0.1 * cam.ratio * (1 - t * 0.7);
      const x = cam.X0 + (cam.X1 - cam.X0) * t - mx.v * 46, y = cam.hc + my.v * 26 - val * cam.k;
      out[o] = cam.cx + x / z + mx.v * 46 * 0.75; out[o + 1] = cam.hor + y / z - my.v * 26 * 0.75;
      return z;
    };
    const tmp = [0, 0];

    const geometry = () => {
      let o = 0; const base = small ? 1.3 : 2;
      S.forEach((s) => {
        for (const mirror of [1, 0]) {
          const P = mirror ? s.pr : s.px;
          s.zs ||= new Float32Array(M);
          for (let q = 0; q < M; q++) s.zs[q] = proj(q / (M - 1), mirror ? -s.y[q] * 0.42 : s.y[q], s.lane, P, q * 2);
          for (let q = 0; q < M; q++) {
            const R = small ? 5 : 3, a = Math.max(0, q - R) * 2, b = Math.min(M - 1, q + R) * 2;
            let nx = -(P[b + 1] - P[a + 1]), ny = P[b] - P[a]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
            const w = (base * (s.traco ? 0.85 : 1) * (0.7 + 0.5 * s.on.v)) * 1.9 / s.zs[q], hw = Math.max(5, w * (mirror ? 9 : small ? 7 : 8.5));
            const fade = mirror ? clamp(1 - s.y[q] / top * 1.5, 0.12, 1) : 1, own = s.on.v > 1 ? 1 : s.dim[q];
            for (const side of [-1, 1]) {
              verts[o++] = P[q * 2] + nx * hw * side; verts[o++] = P[q * 2 + 1] + ny * hw * side;
              verts[o++] = hw * side; verts[o++] = hw; verts[o++] = q / (M - 1); verts[o++] = w;
              verts[o++] = s.rgb[0]; verts[o++] = s.rgb[1]; verts[o++] = s.rgb[2]; verts[o++] = s.on.v * fade * own;
              verts[o++] = mirror + (s.traco ? 2 : 0);
            }
          }
        }
      });
    };
    const paintGL = () => {
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
      gl.uniform2f(U.res, W, H); gl.uniform1f(U.time, clock); gl.uniform1f(U.prog, p >= 1 ? 1.01 : p);
      S.forEach((s, i) => { gl.uniform1f(U.seed, i * 1.37 + 0.6); gl.drawArrays(gl.TRIANGLE_STRIP, i * M * 4, M * 2); gl.drawArrays(gl.TRIANGLE_STRIP, i * M * 4 + M * 2, M * 2); });
    };
    const paint2D = () => {
      const c = g2; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter"; c.lineJoin = "round";
      const end = Math.floor(p * (M - 1)), parts = 8;
      for (const s of S) for (let b = 0; b < parts; b++) {
        const a = Math.floor(b * (M - 1) / parts), z = Math.min(end, Math.floor((b + 1) * (M - 1) / parts)); if (z <= a) continue;
        c.beginPath(); for (let q = a; q <= z; q++) c.lineTo(s.px[q * 2], s.px[q * 2 + 1]);
        const w = (small ? 1.2 : 1.7) * 1.9 / s.zs[a];
        c.strokeStyle = s.cor; c.setLineDash([]); c.globalAlpha = 0.13 * s.on.v; c.lineWidth = w * 6; c.stroke();
        if (s.traco) c.setLineDash([12, 6]); c.globalAlpha = s.on.v; c.lineWidth = w * 1.4; c.stroke();
      }
      c.globalAlpha = 1; c.setLineDash([]);
    };

    const font = (px, wt, st) => { g.font = `${wt} ${px}px Saira, "Arial Narrow", sans-serif`; if ("fontStretch" in g) g.fontStretch = st || "normal"; };
    const paintOver = (dt) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineWidth = 1; g.textBaseline = "middle";
      // value lines, converging with the trails
      font(small ? 12 : 13, 500);
      for (const v of [0, ...steps]) {
        g.beginPath(); for (let q = 0; q <= 24; q++) { proj(q / 24, v, 0, tmp, 0); g.lineTo(tmp[0], tmp[1]); }
        g.strokeStyle = v ? "rgba(255,255,255,.075)" : "rgba(255,255,255,.3)"; g.stroke();
        if (!v) continue;
        proj(small ? 0.02 : 0.012, v, 0, tmp, 0); g.fillStyle = "#868c93"; g.textAlign = "left"; g.fillText(v, tmp[0], tmp[1] - 8);
      }
      // rounds on the ground
      const act = hover && hover.j; let lastX = -99; g.textAlign = "center";
      const ticks = [];
      for (let j = n; j >= 1; j--) {
        proj(j / n, 0, 0, tmp, 0); const x = tmp[0], y = tmp[1], z = proj(j / n, 0, 0, tmp, 0);
        const name = axis[j - 1] ? axis[j - 1].curto || axis[j - 1].nome : String(j);
        g.strokeStyle = j === act ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.3)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 12 / z); g.stroke();
        font(clamp(15 / z, 11.5, 14), 500, "condensed"); ticks.push([name, x, y + 12 / z + 11, g.measureText(name).width, g.font, j]);
      }
      let room = Infinity;
      for (const [name, x0, y, w, fnt, j] of ticks) {
        const x = Math.min(x0, cam.x1 - w / 2 - 6);
        if (x + w / 2 > room || x - w / 2 < 2 || (act && Math.abs(j - act) < 3 && j !== act)) continue;
        if (j === act) continue;
        room = x - w / 2 - 15; g.font = fnt; g.lineWidth = 4; g.strokeStyle = "rgba(11,10,9,.75)"; g.strokeText(name, x, y); g.lineWidth = 1; g.fillStyle = "#c4c9cf"; g.fillText(name, x, y);
      }
      if (act) {
        const t = ticks.find((q) => q[5] === act); font(15, 700); g.fillStyle = "#f1f4f8"; g.lineWidth = 4; g.strokeStyle = "#0b0a09"; const tx = Math.min(Math.max(t[1], 40), cam.x1 - t[3] / 2 - 8); g.strokeText(t[0], tx, t[2]); g.fillText(t[0], tx, t[2]); g.lineWidth = 1;
        const q = act * SUB, s = hover.s;
        g.strokeStyle = "rgba(255,255,255,.5)"; g.setLineDash([2, 4]); g.beginPath(); proj(act / n, 0, s.lane, tmp, 0); g.moveTo(tmp[0], tmp[1]); g.lineTo(s.px[q * 2], s.px[q * 2 + 1]); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#fff"; g.beginPath(); g.arc(s.px[q * 2], s.px[q * 2 + 1], 5, 0, 7); g.fill();
        g.strokeStyle = s.cor; g.lineWidth = 2; g.beginPath(); g.arc(s.px[q * 2], s.px[q * 2 + 1], 9, 0, 7); g.stroke(); g.lineWidth = 1;
      }
      // labels ride the head of each trail and make room for each other
      const uq = p * (M - 1), q0 = Math.floor(uq), fr = uq - q0, q1 = Math.min(M - 1, q0 + 1);
      const list = S.map((s) => ({ s, val: s.y[q0] + (s.y[q1] - s.y[q0]) * fr, x: s.px[q0 * 2] + (s.px[q1 * 2] - s.px[q0 * 2]) * fr, y: s.px[q0 * 2 + 1] + (s.px[q1 * 2 + 1] - s.px[q0 * 2 + 1]) * fr }))
        .sort((a, b) => b.val - a.val || b.s.v[n - 1] - a.s.v[n - 1] || a.s.i - b.s.i);
      const max = opts.rotulos || (small ? 10 : 22), shown = list.slice(0, max), hv = hover && list.find((l) => l.s === hover.s);
      if (hv && !shown.includes(hv)) shown[shown.length - 1] = hv;
      const size = (r) => (small ? 12.5 : r === 0 ? 21 : r < 7 ? 16 : 13), gap = (r) => size(r) * 1.24;
      const bottom = H * 0.965; let y = 0; const ys = [];
      shown.forEach((l, r) => { y = Math.max(l.y, r ? y + (gap(r) + gap(r - 1)) / 2 : gap(0) / 2); ys[r] = y; });
      for (let r = shown.length - 1, lim = bottom; r >= 0; r--) { ys[r] = Math.min(ys[r], lim); lim = ys[r] - (r ? (gap(r) + gap(r - 1)) / 2 : 0); }
      let moving = false; g.textAlign = "left";
      shown.forEach((l, r) => {
        const s = l.s, k = s.lab == null || F1.reduzido() ? 1 : 1 - Math.exp(-dt * 12);
        s.lab = s.lab == null ? ys[r] : s.lab + (ys[r] - s.lab) * k; if (Math.abs(s.lab - ys[r]) > 0.3) moving = true;
        const px = size(r), lead = small ? 9 : 26, x = l.x + lead, a = clamp(s.on.v * 1.1, 0.25, 1) * clamp(p * 12, 0, 1);
        g.globalAlpha = a * 0.6; g.strokeStyle = s.cor; g.beginPath(); g.moveTo(l.x + 3, l.y); g.lineTo(x - 4, s.lab); g.stroke();
        g.globalAlpha = a; font(px, r === 0 ? 800 : 650, r === 0 ? "expanded" : "normal"); g.fillStyle = s === (hover && hover.s) ? "#fff" : r < 7 || small ? "#f1f4f8" : "#b0b6bd";
        const name = small ? s.curto || s.nome : s.nome; g.fillText(name, x, s.lab); const w = g.measureText(name).width;
        font(px, 500, "condensed"); g.fillStyle = s.cor; g.fillText(fmt(Math.round(l.val)), x + w + px * 0.45, s.lab);
        s.hit = { x0: x - 4, x1: x + w + 60, y: s.lab, h: gap(r) };
      });
      S.forEach((s) => { if (!shown.some((l) => l.s === s)) { s.lab = null; s.hit = null; } });
      g.globalAlpha = 1;
      return moving;
    };

    const frame = (now) => {
      raf = 0; if (dead || !W) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; clock += dt;
      let mv = mx.step(dt); mv = my.step(dt) || mv;
      const hot = hover ? hover.s : pinned;
      for (const s of S) { s.on.to = !hot ? 1 : s === hot ? 1.25 : 0.13; mv = s.on.step(dt) || mv; }
      if (mv || dirty) { geometry(); dirty = false; }
      gl ? paintGL() : paint2D();
      mv = paintOver(dt) || mv;
      // WebGL keeps the light flowing; the 2D fallback and reduced motion only draw on change.
      if (seen && !F1.reduzido() && (gl || mv)) raf = requestAnimationFrame(frame); else last = 0;
    };
    const kick = () => { if (!raf && !dead && seen) raf = requestAnimationFrame(frame); };

    /* reading: nearest trail in screen space, by pointer, touch or keyboard */
    const rank = (s, j) => 1 + S.filter((o) => o.v[j - 1] > s.v[j - 1]).length;
    const text = (s, j) => { const ax = axis[j - 1] || {}; return { ax, v: fmt(s.v[j - 1]), r: rank(s, j) }; };
    const setHover = (s, j, x, y, say) => {
      hover = s ? { s, j } : null; canvas.style.cursor = s && (s.href || opts.aoEscolher) ? "pointer" : "";
      if (s) {
        const t = text(s, j), where = t.ax.nome || "Etapa " + j;
        F1.tip.show(F1.h`<b style="color:${s.cor}">${s.nome}</b><br>${t.v} ${unit}, ${F1.f.ord(t.r)} lugar<small>${where}${t.ax.nome ? ", etapa " + j : ""}</small>`, { x, y });
        if (say) F1.anunciar(`${s.nome}, ${where}: ${t.v} ${unit}, ${t.r}º lugar`);
      } else F1.tip.hide();
      if (opts.aoPassar) opts.aoPassar(s ? s.id : null, s ? j : null);
      kick();
    };
    const find = (x, y, reach) => {
      for (const s of S) if (s.hit && x > s.hit.x0 && x < s.hit.x1 && Math.abs(y - s.hit.y) < s.hit.h / 2) return { s, j: Math.max(1, Math.round(p * n)) };
      let best = null, bd = reach;
      const end = Math.floor(p * n);
      for (const s of S) for (let q = SUB >> 1; q <= end * SUB; q++) {
        const dx = s.px[q * 2] - x; if (Math.abs(dx) > bd) continue;
        const d = Math.hypot(dx, s.px[q * 2 + 1] - y); if (d < bd) { bd = d; best = { s, j: clamp(Math.round(q / SUB), 1, end || 1) }; }
      }
      return best;
    };
    let kb = null, down = null;
    const pos = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const move = (e) => {
      const [x, y] = pos(e); kb = null;
      if (e.pointerType === "mouse") { mx.to = x / W * 2 - 1; my.to = y / H * 2 - 1; }
      const b = find(x, y, e.pointerType === "mouse" ? 30 : 44); b ? setHover(b.s, b.j, e.clientX, e.clientY) : hover && setHover(null); kick();
    };
    const pick = (s) => (opts.aoEscolher ? opts.aoEscolher(s.id) : s.href && F1.go(s.href));
    const H$ = {
      pointermove: move,
      pointerdown: (e) => { const b = hover; down = b && b.s; if (e.pointerType !== "mouse") { move(e); down = b && hover && b.s === hover.s ? b.s : null; } },
      // On touch the first tap reads the value and a second tap on the same trail opens it.
      click: () => { if (down && hover && hover.s === down) pick(down); },
      pointerleave: (e) => { if (e.pointerType === "mouse") { mx.to = my.to = 0; setHover(null); } },
      blur: () => { kb = null; setHover(null); },
      keydown: (e) => {
        if (e.key === "Enter" && kb) return pick(kb.s);
        if (e.key === "Escape") { kb = null; return setHover(null); }
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return;
        e.preventDefault();
        const best = order[order.length - 1];
        if (!kb) kb = { s: best, j: n };
        else {
          kb.j = clamp(kb.j + d[0], 1, n);
          if (d[1]) { const o = [...S].sort((a, b) => a.v[kb.j - 1] - b.v[kb.j - 1] || b.i - a.i); kb.s = o[clamp(o.indexOf(kb.s) + d[1], 0, o.length - 1)]; }
        }
        if (p < 1) api.progresso(1);
        if (dirty) { geometry(); dirty = false; }
        const r = box.getBoundingClientRect(), q = kb.j * SUB * 2; setHover(kb.s, kb.j, r.left + kb.s.px[q], r.top + kb.s.px[q + 1], true);
      },
    };
    for (const k in H$) canvas.addEventListener(k, H$[k]);
    canvas.tabIndex = 0; canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-roledescription", "gráfico interativo");
    canvas.setAttribute("aria-label", (opts.rotulo || "Evolução por etapa") + ". Use as setas para percorrer etapas e séries, Enter para abrir.");

    const lost = (e) => { e.preventDefault(); gl = null; g2 = null; cancelAnimationFrame(raf); raf = -1; };
    const back = () => { raf = 0; try { setup(); } catch (e) { gl = null; } layout(); };
    canvas.addEventListener("webglcontextlost", lost); canvas.addEventListener("webglcontextrestored", back);
    const ro = new ResizeObserver(layout); ro.observe(box);
    const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) kick(); }); io.observe(box);
    if (document.fonts) document.fonts.ready.then(() => { dirty = true; kick(); });

    let stop = null;
    const api = {
      progresso(x) { if (stop) { stop(); stop = null; } p = clamp(x, 0, 1); kick(); },
      destacar(id) { pinned = id == null ? null : S.find((s) => s.id === id) || null; kick(); },
      destroy() {
        if (dead) return; dead = true; cancelAnimationFrame(raf); if (stop) stop(); ro.disconnect(); io.disconnect();
        for (const k in H$) canvas.removeEventListener(k, H$[k]);
        canvas.removeEventListener("webglcontextlost", lost); canvas.removeEventListener("webglcontextrestored", back);
        if (gl) { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); } over.remove();
      },
    };
    if (F1.aoSair) F1.aoSair(api.destroy);
    // The exposure: the shutter opens and the season draws itself.
    if (p < 1) stop = F1.tween({ ms: opts.intro || 3200, ease: F1.ease.io, on: (x) => { p = x; if (opts.aoAvancar) opts.aoAvancar(x); kick(); } });
    else if (opts.aoAvancar) queueMicrotask(() => dead || opts.aoAvancar(1));
    layout();
    return api;
  };

  /* Light behind an entity hero. data-luz holds one number per race: each race is one pass of light,
     brighter and wider the more it scored; no numbers gives an even bundle. */
  F1.luz = (canvas) => {
    const raw = (canvas.dataset.luz || "").split(" ").filter((x) => x !== "").map(Number);
    const vals = raw.length ? raw : Array.from({ length: 16 }, (_, i) => 0.45 + 0.4 * Math.sin(i * 2.4)), max = Math.max(1e-6, ...vals);
    let t = F1.reduzido() ? 1 : 0;
    const c = F1.canvas(canvas, (g, w, h) => {
      const cor = getComputedStyle(canvas).getPropertyValue("--team").trim() || "#d9dee4", slim = w < 700;
      g.globalCompositeOperation = "lighter"; g.lineCap = "round";
      const e = F1.ease.io(t), n = vals.length, vx = -w * 0.06, vy = h * (slim ? 0.5 : 0.6);
      const clip = vx + (w * 1.12 - vx) * e; g.save(); g.beginPath(); g.rect(0, 0, clip, h); g.clip();
      const grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, "transparent"); grad.addColorStop(0.3, cor); grad.addColorStop(1, cor);
      const hot = g.createLinearGradient(0, 0, w, 0); hot.addColorStop(0, "transparent"); hot.addColorStop(0.45, cor); hot.addColorStop(0.85, "#fff");
      vals.forEach((v, i) => {
        const s = Math.pow(Math.max(0, v / max), 1.5), f = n > 1 ? i / (n - 1) : 0.5, y1 = h * (0.94 - 0.86 * Math.pow(f, 0.9));
        const path = new Path2D(); path.moveTo(vx, vy + (f - 0.5) * -14);
        path.bezierCurveTo(w * 0.36, vy + 6, w * (0.58 + 0.05 * Math.sin(i * 1.7)), y1 + (vy - y1) * 0.12, w * 1.08, y1);
        g.strokeStyle = grad;
        g.globalAlpha = 0.035 + 0.075 * s; g.lineWidth = 12 + 34 * s; g.stroke(path);
        g.globalAlpha = 0.1 + 0.3 * s; g.lineWidth = 2 + 6 * s; g.stroke(path);
        g.strokeStyle = hot; g.globalAlpha = 0.16 + 0.84 * s; g.lineWidth = 0.7 + 2.1 * s; g.stroke(path);
      });
      g.restore();
      return false;
    });
    if (t < 1) F1.tween({ ms: 1500, ease: F1.ease.lin, on: (x) => { t = x; c.redraw(); } });
    return c;
  };
})();

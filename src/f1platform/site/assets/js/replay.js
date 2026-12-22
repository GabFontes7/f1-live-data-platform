/* Portal F1: race replay and circuit thumbnails. Hand-written WebGL (2D canvas fallback), no dependencies.
   Load after core.js.

   F1.replay(el, { sessao, circuito, gp, aoVolta(volta), aoCarro(cod | null) })
     sessao    SESSAO of the data contract (gp.corrida or gp.sprint)
     circuito  F1.data.circuitos[gp.gp]
     gp        the whole gp-<gp> object. voltaMomento, momento and ultimaVoltaDados only apply when sessao === gp.corrida
     aoVolta   called when the leader starts another lap, by playing or by the user. NOT called by irParaVolta
     aoCarro   called when the user picks or releases a car. NOT called by destacar
     returns { irParaVolta(v), tocar(), parar(), destacar(cod | null), destroy() }
     Safe to link both ways with a chart: aoVolta -> chart cursor, chart click -> irParaVolta.
     It sizes itself: give it a full-width container. Needs about 16rem of width at least.

   F1.pista(canvasOrSvg, circuito, { cor, espessura, giro, luz, largada })
     The circuit as a line of light. cor: any CSS colour (default: the --team in scope). espessura: core width in px (2).
     giro: rotation in degrees (default: the turn that best fills the box, false keeps north up).
     luz: 0..1 where on the lap the light is brightest (default 1, just before the line). largada: false hides the line mark.
     <svg>: static, scales with CSS, keeps aria attributes. <canvas>: redrawn on resize. Returns { destroy }.

   How a car is placed: between two timing points (line, sector 1, sector 2, line) the time is spread by a speed profile taken
   from the curvature of the circuit, the same for every car. Order at every timing point is exact, in between it is estimated. */
(function () {
  "use strict";
  const F1 = window.F1, { h, f, ui } = F1;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const mod1 = (x) => x - Math.floor(x);
  const num = (x) => typeof x === "number" && Number.isFinite(x);

  /* ---------- circuit geometry: M points, unit plane, normals, time profile ---------- */
  const M = 1200, INV = 2048;
  const shapes = new WeakMap();
  function shape(circ) {
    if (shapes.has(circ)) return shapes.get(circ);
    const src = circ.pts, n = src.length;
    let X = new Float64Array(M), Y = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const u = i / M * n, k = Math.floor(u), t = u - k;
      const [a, b, c, d] = [src[(k + n - 1) % n], src[k % n], src[(k + 1) % n], src[(k + 2) % n]];
      const cr = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      X[i] = (cr(0) - 500) / 500; Y[i] = (cr(1) - 500) / 500;
    }
    for (let pass = 0; pass < 10; pass++) {   // the source outline is a coarse polygon: round it
      const A = new Float64Array(M), B = new Float64Array(M);
      for (let i = 0; i < M; i++) {
        const p = (i + M - 1) % M, q = (i + 1) % M;
        A[i] = X[i] / 2 + (X[p] + X[q]) / 4; B[i] = Y[i] / 2 + (Y[p] + Y[q]) / 4;
      }
      X = A; Y = B;
    }
    const NX = new Float32Array(M), NY = new Float32Array(M);
    let area = 0;
    for (let i = 0; i < M; i++) {
      const p = (i + M - 3) % M, q = (i + 3) % M, dx = X[q] - X[p], dy = Y[q] - Y[p], l = Math.hypot(dx, dy) || 1;
      NX[i] = -dy / l; NY[i] = dx / l;
      area += X[i] * Y[(i + 1) % M] - X[(i + 1) % M] * Y[i];
    }
    // Speed from curvature with grip, traction and braking limits; two rounds so the lap closes.
    const step = (circ.km || 5) * 1000 / M, v = new Float64Array(M), W = 7;
    for (let i = 0; i < M; i++) {
      const p = (i + M - W) % M, q = (i + W) % M;
      let turn = Math.atan2(Y[q] - Y[i], X[q] - X[i]) - Math.atan2(Y[i] - Y[p], X[i] - X[p]);
      turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      v[i] = clamp(Math.sqrt(34 * W * step / Math.max(turn, 1e-4)), 17, 90);
    }
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < M; i++) { const q = (i + 1) % M; v[q] = Math.min(v[q], Math.sqrt(v[i] ** 2 + 2 * 11 * step)); }
      for (let i = M; i > 0; i--) { const q = i % M; v[i - 1] = Math.min(v[i - 1], Math.sqrt(v[q] ** 2 + 2 * 38 * step)); }
    }
    const tau = new Float64Array(M + 1), inv = new Float32Array(INV + 1);
    for (let i = 0; i < M; i++) tau[i + 1] = tau[i] + 2 / (v[i] + v[(i + 1) % M]);
    const lapTime = tau[M];
    for (let i = 0; i <= M; i++) tau[i] /= lapTime;
    for (let k = 0, i = 0; k <= INV; k++) {
      const t = k / INV;
      while (i < M - 1 && tau[i + 1] < t) i++;
      inv[k] = (i + clamp((t - tau[i]) / (tau[i + 1] - tau[i] || 1), 0, 1)) / M;
    }
    const s = {
      X, Y, NX, NY, km: circ.km || 5, inside: area > 0 ? 1 : -1,
      // time share of the lap -> distance share, and back
      pos(u) { const n = Math.floor(u), x = (u - n) * INV, i = Math.floor(x); return n + lerp(inv[i], inv[Math.min(INV, i + 1)], x - i); },
      time(p) { const n = Math.floor(p), x = (p - n) * M, i = Math.floor(x); return n + lerp(tau[i], tau[i + 1], x - i); },
    };
    shapes.set(circ, s);
    return s;
  }

  /* ---------- race model: everything on one clock that starts at the lights and skips the stoppages ---------- */
  const FLAGS = { sc: "Safety car", vsc: "Safety car virtual", vermelha: "Bandeira vermelha", chuva: "Pista molhada" };
  function model(sess, circ, gp) {
    const S = shape(circ), rp = sess.replay, main = !gp || sess === gp.corrida;
    const cuts = (rp.cortes || []).filter((c) => num(c.de) && num(c.ate)).sort((a, b) => a.de - b.de);
    const clock = (T) => { let r = T - rp.t0; for (const c of cuts) r -= clamp(T - c.de, 0, c.ate - c.de); return r; };
    const laps = sess.voltas || (gp && gp.voltas) || 1, res = sess.resultado || [], cars = [], byCode = {};
    const teams = [...new Set(res.map((r) => r.equipe))];
    const grid = res.filter((r) => rp.pilotos[r.cod]).map((r) => [r.cod, r.grid > 0 && !r.largouDoBox ? r.grid : 90 + (r.pos || 30)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    const firstLaps = Object.values(rp.pilotos).map((p) => p.fim && p.fim[0]).filter(num).map(clock).sort((a, b) => a - b);
    const firstLap = firstLaps[firstLaps.length >> 1] || 100;
    let id = 0;
    for (const cod of Object.keys(rp.pilotos)) {
      const p = rp.pilotos[cod], r = res.find((x) => x.cod === cod) || {}, info = (sess.pilotos || {})[cod] || {};
      const d = F1.driver(cod, info.equipe || r.equipe);
      let fim = (p.fim || []).slice();
      while (fim.length && !num(fim[fim.length - 1])) fim.pop();
      fim = fim.map((x, i) => clock(num(x) ? x : (p.fim[i - 1] || rp.t0) + 90));
      const c = { id: id++, cod, d, r, info, fim, points: [], order: grid.indexOf(cod), boxes: [], hidden: (p.garagem || []).map((g) => [clock(g[0]), g[1] == null ? Infinity : clock(g[1])]) };
      const T = [], U = [], add = (t, u) => { if (num(t)) T.push([t, u]); };
      c.start = -(10 + 8 * Math.max(0, c.order)) / 1000 / S.km;
      if (!p.boxNaLargada) { add(0, S.time(c.start)); add(5.5, S.time(c.start + 0.17 / S.km)); }
      fim.forEach((end, i) => {
        const from = i ? fim[i - 1] : 0, dur = end - from;
        const at = (x, share) => { const t = num(x) ? clock(x) : NaN; return t > from && t < end ? t : from + share * dur; };
        const a = at((p.s1 || [])[i], rp.f1), b = Math.max(a, at((p.s2 || [])[i], rp.f2));
        c.points.push(a, b, end);
        add(a, i + rp.f1); add(b, i + rp.f2); add(end, i + 1);
      });
      const done = fim.length, lastEnd = done ? fim[done - 1] : 0;
      const pace = done > 1 ? fim[done - 1] - fim[done - 2] : firstLap;
      c.out = null;
      if (p.abandono || (r.status === "abandonou" && done < laps)) {
        c.out = Math.max(lastEnd + 2, p.abandono && num(p.abandono.t) ? clock(p.abandono.t) : lastEnd + 0.4 * pace);
        add(c.out + 4, done + clamp((c.out + 4 - lastEnd) / Math.min(pace, 1.4 * firstLap), 0.01, 0.6));
      }
      c.end = lastEnd;
      if (!c.out) add(lastEnd + 14, done + 14 / Math.max(60, pace));
      // Pit visits replace whatever falls inside them: drive in, stand at the team's box, drive out.
      const slot = (teams.indexOf(d.equipe) / Math.max(1, teams.length - 1) - 0.5) * 0.2 / S.km;
      // Pit lane start without a recorded exit: the exit is what the first lap took beyond a typical one.
      const list = (p.box || []).slice();
      if (p.boxNaLargada && !(list[0] && (list[0][0] == null || clock(list[0][0]) < 20))) list.unshift([null, rp.t0 + Math.max(6, (fim[0] || 0) - 0.97 * firstLap)]);
      for (const b of list) {
        const open = b[1] == null, A = b[0] == null ? 0 : clock(b[0]), B = open ? A + 40 : clock(b[1]);
        if (!(B > A)) continue;
        let n = fim.findIndex((e) => e > A - 16 && e < B + 1) + 1;
        const first = p.boxNaLargada && A < 20;
        if (first) n = 0; else if (!n) n = fim.filter((e) => e <= A).length + 1;
        const before = first || (n && fim[n - 1] < A), drive = Math.min(9, (B - A) * 0.4);
        for (let i = T.length - 1; i >= 0; i--) if (T[i][0] >= A && T[i][0] <= B) T.splice(i, 1);
        if (first) add(0, S.time(slot)); else { add(A, S.time(n + (before ? 0.002 : -0.17 / S.km))); add(A + drive, S.time(n + slot)); }
        if (open) c.out = Math.max(A + drive + 3, Math.min(c.out || Infinity, A + 30)); else { add(B - (first ? 1 : drive), S.time(n + slot)); add(B, S.time(n + 0.3 / S.km)); }
        c.boxes.push([A, open ? Infinity : B]);
      }
      T.sort((a, b) => a[0] - b[0]);
      let top = -1;
      for (const x of T) { top = Math.max(top, x[1]); U.push(top); }
      c.T = T.map((x) => x[0]); c.U = U;
      c.lane = 0;
      byCode[cod] = c; cars.push(c);
    }
    cars.forEach((c, i) => { c.lane = ((i * 0.618034) % 1) * 2 - 1; });   // spread over the width, neighbours apart
    const dataLap = Math.max(...cars.map((c) => c.fim.length));
    // Leader's clock at the end of each lap; starts[v - 1] = when lap v begins.
    const starts = [0];
    for (let i = 0; i < dataLap; i++) starts.push(Math.min(...cars.map((c) => (i < c.fim.length ? c.fim[i] : Infinity))));
    const end = Math.max(clock(rp.fim), ...cars.map((c) => c.end));
    for (const c of cars) if (c.out != null) c.out = Math.min(c.out, end - 0.01);   // stopped after the winner's flag: still a retirement
    const lapStart = (v) => starts[clamp(Math.round(v) - 1, 0, dataLap - 1)];
    const lapEnd = (v) => (v >= dataLap ? end : starts[clamp(v, 1, dataLap)]);
    const states = (sess.pista || []).filter((x) => FLAGS[x.estado]).map((x) => ({ s: x.estado, a: lapStart(x.de), b: lapEnd(x.ate), de: x.de, ate: x.ate }));
    for (const x of cuts) {   // the red flag lasts until the restart, even if the lap count already moved on
      const at = clock(x.de), red = states.filter((q) => q.s === "vermelha").sort((p, q) => Math.abs(p.a - at) - Math.abs(q.a - at))[0];
      if (red) { red.a = Math.min(red.a, at); red.b = Math.max(red.b, at + 8); }
    }
    const leads = [];
    for (let i = 0; i < dataLap; i++) {
      const c = cars.find((k) => k.fim[i] === starts[i + 1]), last = leads[leads.length - 1];
      if (last && last.c === c) last.b = starts[i + 1]; else leads.push({ c, a: starts[i], b: starts[i + 1] });
    }
    if (leads.length) leads[leads.length - 1].b = end;
    const fast = [];
    for (const x of cars.flatMap((c) => c.fim.map((t, i) => ({ t, c, v: i + 1, s: (c.info.tempo || [])[i] }))).filter((x) => num(x.s)).sort((a, b) => a.t - b.t))
      if (!fast.length || x.s < fast[fast.length - 1].s) fast.push(x);
    const moments = (sess.momentos || []).filter((m) => num(m.volta)).map((m) => {
      const c = byCode[(m.cods || [])[0]];
      let t = lapStart(m.volta);
      if (m.tipo === "abandono" && c && c.out != null) t = Math.max(0, c.out - 6);
      else if (m.tipo === "lider") t = lapEnd(m.volta) - 1;
      else if (m.tipo === "largada") t = 0;
      return { ...m, t: Math.min(t, end) };
    }).sort((a, b) => a.t - b.t);
    let key = main && gp && num(gp.voltaMomento) ? { volta: gp.voltaMomento, texto: gp.momento } : null;
    if (!key) { const l = moments.filter((m) => m.tipo === "lider").pop(); if (l) key = { volta: l.volta, texto: l.texto }; }
    if (key) key.t = Math.max(0, lapStart(key.volta) - 4);
    return { S, cars, byCode, laps, dataLap, starts, end, states, leads, fast, fastAt: fast.map((x) => x.t), moments, key, lapStart, res, teams,
      partial: dataLap < laps && main && gp && num(gp.ultimaVoltaDados) && gp.ultimaVoltaDados < laps,
      cuts: cuts.map((c) => ({ t: clock(c.de), min: num(c.min) ? c.min : Math.round((c.ate - c.de) / 60) })) };
  }
  const upTo = (arr, t) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; arr[m] <= t ? (a = m + 1) : (b = m); } return a; };
  function where(c, t) {   // laps done plus time share of the current one
    const i = upTo(c.T, t);
    if (!i) return c.U[0]; if (i === c.T.length) return c.U[i - 1];
    return lerp(c.U[i - 1], c.U[i], (t - c.T[i - 1]) / (c.T[i] - c.T[i - 1] || 1));
  }
  const inPit = (c, t) => { let v = 0; for (const [a, b] of c.boxes) v = Math.max(v, smooth((t - a) / 2.5) * smooth((b - t) / 2.5)); return v; };
  const visible = (c, t) => {
    let v = c.out != null ? 1 - smooth((t - c.out) / 6) : 1 - smooth((t - c.end - 3) / 10);
    for (const [a, b] of c.hidden) if (t > a && t < b) v = 0;
    return v;
  };

  // Timing screen at t. Order only changes at timing points, exactly like the real one.
  function board(m, t) {
    const rows = m.cars.map((c) => {
      const k = upTo(c.points, t + 1e-6);
      return { c, k, at: k ? c.points[k - 1] : 0, out: c.out != null && t >= c.out, box: c.boxes.some((b) => t >= b[0] && t < b[1]) };
    });
    rows.sort((a, b) => a.out - b.out || b.k - a.k || (a.k ? a.at - b.at : a.c.order - b.c.order));
    const gap = (a, b) => {
      if (!a.k || a.k > b.c.points.length) return null;
      let lost = 0;
      while (a.k + 3 * (lost + 1) <= b.k && b.c.points[a.k - 1 + 3 * (lost + 1)] <= a.at) lost++;
      return lost ? { laps: lost } : { s: Math.max(0, a.at - b.c.points[a.k - 1]) };
    };
    rows.forEach((r, i) => {
      r.pos = i + 1; r.toLead = i && !r.out ? gap(r, rows[0]) : null; r.toNext = i && !r.out ? gap(r, rows[i - 1]) : null;
      const lap = Math.min(r.c.fim.length || 1, Math.floor(r.k / 3) + 1);
      const st = (r.c.info.stints || []).find((s) => lap >= s.de && lap <= s.ate);
      r.tyre = st ? st.pneu : null; r.used = st ? st.novo === false : false;
      r.age = st ? lap - st.de + (num(st.idade) ? st.idade : 1) : null;
    });
    return rows;
  }

  /* ---------- WebGL ---------- */
  const VIEW = `uniform vec4 u_cam; uniform vec4 u_fit; uniform vec2 u_res;
    vec4 view(vec2 p){ float x=p.x*u_cam.x-p.y*u_cam.y, y=p.x*u_cam.y+p.y*u_cam.x, w=1.-y*u_cam.w*.3125;
      vec2 s=vec2(x,y*u_cam.z)*u_fit.x+u_fit.yz*w; return vec4((s/u_res*2.-w)*vec2(1.,-1.),0.,w); }`;
  const HEAD = "precision highp float;";
  const SHADERS = {
    road: [`${HEAD}${VIEW} attribute vec2 a_p,a_n; attribute vec2 a_s; uniform float u_hw; varying float v; varying float d;
      void main(){ v=a_s.x; d=a_s.y; gl_Position=view(a_p+a_n*a_s.x*u_hw); }`,
    `${HEAD} varying float v,d; uniform float u_px,u_wet; uniform vec3 u_line;
      void main(){ float e=(1.-abs(v))*u_px;
        float a=smoothstep(0.,1.2,e), l=smoothstep(0.,1.,e)*(1.-smoothstep(1.2,2.4,e));
        float wet=u_wet*(.45+.55*sin(d*61.)*sin(d*23.+v*2.))*(1.-v*v);
        vec3 c=vec3(.098,.092,.086)+vec3(.05,.09,.15)*wet+u_line*l;
        gl_FragColor=vec4(c*a,a); }`],
    // floodlight haze over the ground: overlapping soft dots, so tight corners leave no seams
    haze: [`${HEAD}${VIEW} attribute vec2 a_p; uniform float u_px; void main(){ gl_Position=view(a_p); gl_PointSize=u_px; }`,
    `${HEAD} uniform vec3 u_line; void main(){ vec2 q=gl_PointCoord*2.-1.; float g=max(0.,exp(-dot(q,q)*4.)-.0183);
        vec3 c=(vec3(1.,.95,.9)*.008+u_line*.012)*g; gl_FragColor=vec4(c,c.r); }`],
    trail: [`${HEAD}${VIEW} attribute vec2 a_p; attribute vec4 a_t; attribute vec4 a_c; varying vec4 t,c;
      void main(){ t=a_t; c=a_c; gl_Position=view(a_p); }`,
    `${HEAD} varying vec4 t,c; uniform float u_gama;
      void main(){ float d=t.x*t.x, k=pow(clamp(t.y,0.,1.),u_gama);
        float dash=t.w<.5?1.:mix(1.,.14,smoothstep(.31,.36,abs(fract(t.z/22.)-.5)));
        float core=exp(-d*95.), halo=exp(-d*6.5)-.0015;
        vec3 o=(c.rgb*(core*1.05+halo*.11)+vec3(core*.4*k*k*k))*k*dash*c.a;
        gl_FragColor=vec4(min(o,1.),min(1.,max(o.r,max(o.g,o.b)))); }`],
    dot: [`${HEAD}${VIEW} attribute vec2 a_p; attribute vec4 a_c; attribute float a_z; varying vec4 c;
      void main(){ c=a_c; gl_Position=view(a_p); gl_PointSize=a_z; }`,
    `${HEAD} varying vec4 c; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.)discard;
        vec3 o=min((c.rgb*exp(-d*7.)*.6+(c.rgb*.35+.75)*exp(-d*70.))*c.a*(1.-d),1.); gl_FragColor=vec4(o,max(o.r,max(o.g,o.b))); }`],
  };
  const SEG = 110;
  function glRenderer(canvas, S, count) {
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const prog = {}, build = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    for (const k in SHADERS) {
      const p = gl.createProgram();
      gl.attachShader(p, build(gl.VERTEX_SHADER, SHADERS[k][0])); gl.attachShader(p, build(gl.FRAGMENT_SHADER, SHADERS[k][1])); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error("replay", k, gl.getProgramInfoLog(p)); return null; }
      const u = {}, a = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); }
      prog[k] = { p, u, a };
    }
    const road = new Float32Array((M + 1) * 12);
    for (let i = 0, o = 0; i <= M; i++) for (const s of [-1, 1]) { const k = i % M; road.set([S.X[k], S.Y[k], S.NX[k], S.NY[k], s, i / M * 40], o); o += 6; }
    const roadBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, roadBuf); gl.bufferData(gl.ARRAY_BUFFER, road, gl.STATIC_DRAW);
    const hazeBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, hazeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: M / 4 }, (_, i) => (i & 1 ? S.Y : S.X)[(i >> 1) * 8]), gl.STATIC_DRAW);
    const idx = new Uint16Array(count * SEG * 6);
    for (let c = 0, o = 0; c < count; c++) for (let i = 0; i < SEG; i++) { const b = (c * (SEG + 1) + i) * 2; idx.set([b, b + 1, b + 2, b + 2, b + 1, b + 3], o); o += 6; }
    const idxBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const trailBuf = gl.createBuffer(), dotBuf = gl.createBuffer();
    const bind = (pr, stride, list) => {
      let off = 0;
      for (const [n, size] of list) { gl.enableVertexAttribArray(pr.a[n]); gl.vertexAttribPointer(pr.a[n], size, gl.FLOAT, false, stride * 4, off * 4); off += size; }
    };
    gl.enable(gl.BLEND);
    return {
      gl,
      draw(v, fr) {
        gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const use = (k) => {
          const x = prog[k]; gl.useProgram(x.p);
          for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
          gl.uniform4f(x.u.u_cam, v.cos, v.sin, v.cosP, v.sinP); gl.uniform4f(x.u.u_fit, v.s, v.tx, v.ty, 0); gl.uniform2f(x.u.u_res, v.w, v.h);
          return x;
        };
        // light on light uses "screen": many trails pile up towards white without burning out at once
        const screen = () => gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        screen();
        let x = use("haze");
        gl.bindBuffer(gl.ARRAY_BUFFER, hazeBuf); bind(x, 2, [["a_p", 2]]);
        gl.uniform3fv(x.u.u_line, fr.line); gl.uniform1f(x.u.u_px, v.road * 17 * canvas.width / v.w); gl.drawArrays(gl.POINTS, 0, M / 8);
        x = use("road"); gl.bindBuffer(gl.ARRAY_BUFFER, roadBuf); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        bind(x, 6, [["a_p", 2], ["a_n", 2], ["a_s", 2]]);
        gl.uniform3fv(x.u.u_line, fr.line); gl.uniform1f(x.u.u_wet, fr.wet); gl.uniform1f(x.u.u_px, v.road); gl.uniform1f(x.u.u_hw, v.road / v.s);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (M + 1) * 2);
        screen();
        x = use("trail");
        gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf); gl.bufferData(gl.ARRAY_BUFFER, fr.trails.subarray(0, fr.n * (SEG + 1) * 20), gl.DYNAMIC_DRAW);
        bind(x, 10, [["a_p", 2], ["a_t", 4], ["a_c", 4]]);
        gl.uniform1f(x.u.u_gama, fr.gama);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.drawElements(gl.TRIANGLES, fr.n * SEG * 6, gl.UNSIGNED_SHORT, 0);
        x = use("dot");
        gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, fr.dots, gl.DYNAMIC_DRAW);
        bind(x, 7, [["a_p", 2], ["a_c", 4], ["a_z", 1]]); gl.drawArrays(gl.POINTS, 0, fr.nd);
      },
      destroy() { const l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); },
    };
  }
  // No WebGL, or WebGL too slow (software rendering): same scene with 2D strokes.
  function flatRenderer(canvas, S) {
    const g = canvas.getContext("2d");
    return {
      draw(v, fr) {
        const k = canvas.width / v.w, css = (o, a) => `rgba(${fr.trails[o] * 255 | 0},${fr.trails[o + 1] * 255 | 0},${fr.trails[o + 2] * 255 | 0},${clamp(a, 0, 1)})`;
        g.setTransform(k, 0, 0, k, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, v.w, v.h);
        g.lineJoin = g.lineCap = "round"; g.beginPath();
        for (let i = 0; i < M; i += 4) { const p = v.to(S.X[i], S.Y[i]); g.lineTo(p[0], p[1]); }
        g.closePath();
        for (const [w, c] of [[v.road * 2, `rgb(${fr.line.map((x) => 40 + x * 200 | 0)})`], [v.road * 2 - 3, "#191816"]]) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
        g.globalCompositeOperation = "screen";
        for (let c = 0; c < fr.n; c++) for (let i = 0; i < SEG; i += 10) {
          const o = (c * (SEG + 1) + i) * 20, mid = (q) => v.to((fr.trails[q] + fr.trails[q + 10]) / 2, (fr.trails[q + 1] + fr.trails[q + 11]) / 2);
          g.beginPath(); for (let j = 0; j <= 10; j += 2) g.lineTo(...mid(o + j * 20));
          const a = ((i + 10) / SEG) ** fr.gama * fr.trails[o + 9];
          g.lineCap = "butt"; g.strokeStyle = css(o + 6, a * 0.14); g.lineWidth = 8; g.stroke(); g.setLineDash(fr.trails[o + 5] ? [13, 7] : []); g.strokeStyle = css(o + 6, a * 0.9); g.lineWidth = 1.7; g.stroke(); g.setLineDash([]);
        }
        for (let i = 0; i < fr.nd; i++) { const o = i * 7, p = v.to(fr.dots[o], fr.dots[o + 1]); 
          for (const [r, m, a] of [[9, 0, 0.16], [5, 0, 0.35], [2.4, 0.65, 1]]) { g.fillStyle = `rgba(${[2, 3, 4].map((q) => lerp(fr.dots[o + q], 1, m) * 255 | 0)},${clamp(fr.dots[o + 5] * a, 0, 1)})`; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
        }
      },
      destroy() {},
    };
  }

  /* ---------- styles ---------- */
  const CSS = `
  .rp { container: replay / inline-size; position: relative; }
  .rp:fullscreen { background: var(--asfalto); padding: var(--e4); overflow: auto; }
  .rp-grade { display: grid; gap: var(--e4) var(--e5); grid-template: "cena torre" auto "mesa torre" auto / minmax(0, 1fr) 18.5rem; align-items: start; }
  .rp-cena { grid-area: cena; position: relative; height: clamp(26rem, 68vh, 44rem); min-width: 0; overflow: hidden; touch-action: pan-y; cursor: grab; user-select: none; -webkit-user-select: none; }
  .rp:fullscreen .rp-cena { height: calc(100vh - 13rem); }
  .rp-cena[data-arrasta] { cursor: grabbing; } .rp-cena[data-alvo] { cursor: pointer; }
  .rp-cena:focus-visible { outline: 2px solid var(--t1); outline-offset: -2px; }
  .rp-cena canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .rp-cena canvas + canvas { pointer-events: none; }
  .rp-topo { position: absolute; z-index: 2; inset: 0 0 auto; display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: var(--e2) var(--e5); pointer-events: none; font-family: var(--f-titulo); font-variant-numeric: tabular-nums; }
  .rp-volta { font-size: 1.05rem; line-height: 1; color: var(--t2); }
  .rp-volta b { font-size: clamp(2.4rem, 1.4rem + 3.4cqi, 4.2rem); font-weight: 700; font-stretch: 118%; color: var(--t1); letter-spacing: -.02em; margin-left: .12em; }
  .rp-estado { display: flex; align-items: center; gap: .55em; margin-top: var(--e2); font: 600 1rem/1.2 var(--f-titulo); color: var(--t1); }
  .rp-estado i { width: 1.6em; height: 4px; background: var(--c, #6d737a); box-shadow: 0 0 10px var(--c, transparent); }
  .rp [data-e="sc"] { --c: var(--rp-sc); } .rp [data-e="vsc"] { --c: var(--rp-sc); } .rp [data-e="vermelha"] { --c: var(--rp-red); } .rp [data-e="chuva"] { --c: var(--pneu-wet); }
  .rp { --rp-sc: #ffb020; --rp-red: #ff4a3d; }
  .rp-roxo { text-align: right; font-size: .95rem; line-height: 1.25; color: var(--t2); }
  .rp-roxo b { display: block; font-size: 1.5rem; font-weight: 650; font-stretch: 108%; color: var(--melhor); }
  .rp-fala { grid-area: cena; align-self: end; z-index: 2; padding-bottom: var(--e3); display: grid; justify-items: center; text-align: center; pointer-events: none; }
  .rp-fala p { max-width: 74ch; font: 550 1.05rem/1.35 var(--f-titulo); color: var(--t1); background: #0b0a09d9; padding: .35em .8em; opacity: 0; translate: 0 6px; transition: opacity var(--d2), translate var(--d2) var(--curva); }
  .rp-fala p[data-on] { opacity: 1; translate: 0 0; }
  .rp-fala b { color: var(--t2); font-weight: 550; margin-right: .5em; }
  .rp-corte { position: absolute; z-index: 3; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center; background: radial-gradient(closest-side, #0b0a09f0 30%, #0b0a0999 70%, transparent); font-family: var(--f-titulo); opacity: 0; pointer-events: none; transition: opacity var(--d2); }
  .rp-corte[data-on] { opacity: 1; }
  .rp-corte b { font-size: clamp(1.7rem, 1rem + 3cqi, 3rem); font-weight: 700; font-stretch: 112%; line-height: 1.05; }
  .rp-corte b::before { content: ""; display: block; width: 5rem; height: 4px; margin: 0 auto .5em; background: var(--rp-red); box-shadow: 0 0 18px var(--rp-red); }
  .rp-corte span { color: var(--t2); margin-top: .4em; font-size: 1.1rem; }
  .rp-abrir { position: absolute; z-index: 3; left: 50%; top: 85%; translate: -50% -50%; display: inline-flex; align-items: center; gap: .8em; min-height: 60px; padding: 0 1.8rem 0 1.4rem; border: 0; background: var(--t1); color: #0b0a09; font: 700 1.2rem/1 var(--f-titulo); font-stretch: 108%; cursor: pointer; box-shadow: 0 0 0 8px #0b0a0999, 0 0 60px #f1f4f840; white-space: nowrap; }
  .rp-abrir::before { content: ""; border: solid transparent; border-width: .62em 0 .62em 1em; border-left-color: currentColor; }
  .rp-abrir:hover { background: #fff; } .rp-abrir[hidden] { display: none; }
  .rp-mesa { grid-area: mesa; display: grid; gap: var(--e3); min-width: 0; }
  .rp-linha { position: relative; height: 52px; }
  .rp-linha > div { position: absolute; left: 0; right: 0; pointer-events: none; }
  .rp-lider { top: 24px; height: 5px; background: var(--asfalto-4); }
  .rp-lider i { position: absolute; top: 0; bottom: 0; left: calc(var(--a) * 100%); width: calc(var(--b) * 100% + .5px); background: var(--team); opacity: .34; }
  .rp-lider i[data-traco] { background: repeating-linear-gradient(90deg, var(--team) 0 9px, transparent 9px 13px); }
  .rp-lider--feito { background: none; clip-path: inset(-8px calc(100% - var(--t) * 100%) -8px 0); } .rp-lider--feito i { opacity: 1; }
  .rp-faixas i { position: absolute; top: 9px; height: 9px; left: calc(var(--a) * 100%); width: max(3px, calc(var(--b) * 100%)); background: var(--c); }
  .rp-faixas i[data-e="vsc"] { background: repeating-linear-gradient(115deg, var(--c) 0 3px, #ffb02044 3px 6px); }
  .rp-faixas i[data-e="chuva"] { top: 35px; height: 4px; } .rp-faixas i[data-e="vermelha"] { top: 5px; height: 13px; z-index: 1; }
  .rp-marcas i { position: absolute; top: 33px; left: calc(var(--a) * 100%); width: 2px; height: 9px; margin-left: -1px; background: var(--t2); }
  .rp-marcas i[data-chave] { height: 15px; width: 4px; margin-left: -2px; background: var(--t1); }
  .rp-linha input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; appearance: none; -webkit-appearance: none; background: none; cursor: pointer; }
  .rp-linha input::-webkit-slider-runnable-track { height: 52px; background: none; }
  .rp-linha input::-webkit-slider-thumb { -webkit-appearance: none; width: 4px; height: 38px; margin-top: 6px; border: 0; border-radius: 0; background: #fff; box-shadow: 0 0 14px 2px var(--lider, #fff); }
  .rp-linha input::-moz-range-track { background: none; } .rp-linha input::-moz-range-thumb { width: 4px; height: 38px; border: 0; border-radius: 0; background: #fff; box-shadow: 0 0 14px 2px var(--lider, #fff); }
  .rp-linha input:focus-visible { outline: 2px solid var(--t1); outline-offset: 2px; }
  .rp-botoes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e2) var(--e3); }
  .rp-tocar { width: 52px; height: 52px; border: 0; background: var(--t1); color: #0b0a09; display: grid; place-items: center; cursor: pointer; }
  .rp-tocar::before { content: ""; border: solid transparent; border-width: 10px 0 10px 16px; border-left-color: currentColor; margin-left: 3px; }
  .rp-tocar[aria-pressed="true"]::before { border: 0; margin: 0; width: 16px; height: 18px; background: linear-gradient(90deg, currentColor 0 35%, transparent 35% 65%, currentColor 65%); }
  .rp-passo { width: 44px; height: 44px; border: 0; background: none; box-shadow: inset 0 0 0 1px var(--linha-forte); display: grid; place-items: center; cursor: pointer; }
  .rp-passo svg { width: 20px; height: 20px; } .rp-passo:hover { box-shadow: inset 0 0 0 1px var(--t1); }
  .rp-passo[disabled] { opacity: .35; cursor: default; }
  .rp-botoes .botao { padding: 0 1rem; gap: .28em; } .rp-cheia { margin-left: auto; }
  .rp .segmento label { padding: 0 .7rem; font-variant-numeric: tabular-nums; }
  .rp-leitura { display: flex; flex-wrap: wrap; gap: var(--e1) var(--e5); font-size: var(--tx-xs); line-height: 1.45; color: var(--t2); }
  .rp-leitura p { flex: 1 1 24rem; }
  .rp-chaves { display: flex; flex-wrap: wrap; gap: 0 var(--e4); padding: 0; list-style: none; }
  .rp-chaves li { display: flex; align-items: center; gap: .5em; } .rp-chaves i { width: 16px; height: 8px; background: var(--c); }
  .rp-chaves i[data-e="vsc"] { background: repeating-linear-gradient(115deg, var(--c) 0 3px, #ffb02044 3px 6px); }
  .rp-chaves i[data-e="chuva"] { height: 4px; } .rp-chaves i[data-e="momento"] { width: 2px; height: 11px; background: var(--t2); }
  .rp-torre { grid-area: torre; min-width: 0; }
  .rp-torre__cab { min-height: 44px; display: flex; align-items: center; margin-bottom: var(--e2); }
  .rp-torre .segmento { flex-wrap: nowrap; } .rp-torre .segmento legend { font-size: .95rem; padding-right: var(--e2); }
  .rp-filas { position: relative; list-style: none; padding: 0; --lh: 1.86rem; height: calc(var(--n) * var(--lh)); }
  .rp-filas li { position: absolute; inset: 0 0 auto; height: var(--lh); transform: translate(calc(var(--col, 0) * (100% + var(--vao, 1rem))), calc(var(--i) * var(--lh))); transition: transform .5s var(--curva), opacity .4s; }
  .rp-filas button { width: 100%; height: 100%; padding: 0; border: 0; border-top: 1px solid var(--linha); background: none; display: grid; align-items: center; gap: .5rem;
    grid-template-columns: 1.5rem 5px 2.5rem minmax(0, 1fr) 1.45rem 1.4rem; font: 550 1rem/1 var(--f-titulo); font-stretch: 92%; font-variant-numeric: tabular-nums; text-align: left; color: var(--t1); cursor: pointer; }
  .rp-filas button:hover { background: var(--asfalto-3); }
  .rp-filas button:focus-visible { outline-offset: -2px; }
  .rp-filas [aria-pressed="true"] { background: linear-gradient(90deg, color-mix(in oklab, var(--team) 38%, transparent), transparent); box-shadow: inset 0 -2px var(--team); }
  .rp-filas .eq { margin: 0; vertical-align: 0; } .rp-filas .p { text-align: right; color: var(--t2); } .rp-filas strong { font-weight: 700; font-stretch: 100%; }
  .rp-filas .g { text-align: right; white-space: nowrap; overflow: hidden; color: var(--t2); } .rp-filas .id { font-size: .85em; color: var(--t2); }
  .rp-filas .pneu { font-size: .8rem; }
  .rp-filas li[data-s="box"] .g { color: var(--t1); font-weight: 700; } .rp-filas li[data-s="fora"] { opacity: .68; } .rp-filas li[data-s="pun"] .g { color: var(--rp-sc); font-weight: 650; }
  .rp-filas li[data-roxo] strong { color: var(--melhor); }
  .rp-filas .mv { transition: color 1.4s; } 
  @container replay (max-width: 58rem) {
    .rp-grade { grid-template: "cena" auto "fala" auto "mesa" auto "torre" auto / minmax(0, 1fr); row-gap: var(--e3); }
    .rp-cena { height: clamp(19rem, 82cqi, 34rem); }
    .rp-filas { --lh: 2.75rem; --vao: .75rem; height: calc(var(--m) * var(--lh)); }
    .rp-filas li { right: calc(50% + .375rem); }
    .rp-abrir { min-height: 50px; padding: 0 1.2rem 0 1rem; font-size: 1.02rem; box-shadow: 0 0 0 5px #0b0a0999; }
    .rp-largo { display: none; } .rp-m::first-letter { text-transform: uppercase; } .rp-m { display: inline-block; }
    .rp-fala { grid-area: fala; padding: 0; min-height: 2.75rem; justify-items: start; text-align: left; align-self: start; } .rp-fala p { font-size: 1rem; padding: 0; background: none; }
  }
  @container replay (max-width: 30rem) {
    .rp-filas button { gap: .26rem; grid-template-columns: 1.1rem 4px 2rem minmax(0, 1fr) 1.15rem 1rem; font-size: .94rem; font-stretch: 80%; }
    .rp-filas .pneu { font-size: .72rem; } .rp-topo { flex-wrap: nowrap; } .rp-volta { white-space: nowrap; } .rp-roxo b { font-size: 1.2rem; } .rp-roxo { font-size: .8125rem; line-height: 1.2; } .rp-roxo span { display: block; max-width: 11ch; margin-left: auto; }
    .rp-botoes { gap: var(--e2); } .rp-tocar { width: 48px; height: 48px; } .rp-botoes .botao { padding: 0 .4rem; font-size: .95rem; font-stretch: 90%; flex: 1; white-space: nowrap; } .rp-botoes .segmento { order: 5; } .rp-cheia { order: 6; }
    .rp-filas[data-fim] :is(.t, .id) { display: none; } .rp-filas[data-fim] .g { grid-column: 4 / -1; }
  }
  @media (prefers-reduced-motion: reduce) { .rp-filas li, .rp-fala p, .rp-corte { transition: none; } }`;

  const ICON = {
    back: "M15 4 7 10l8 6M4.5 4v12", next: "m5 4 8 6-8 6M15.5 4v12", full: "M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5",
  };
  const icon = (k) => F1.raw(`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${ICON[k]}"/></svg>`);
  const rgb = (hex) => { const m = /^#?([\da-f]{6})/i.exec(hex) || [0, "d9dee4"], n = parseInt(m[1], 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  /* ---------- the player ---------- */
  F1.replay = (el, opts) => {
    const { sessao, circuito, gp, aoVolta, aoCarro } = opts || {};
    if (!sessao || !sessao.replay || !circuito || !circuito.pts || !Object.keys(sessao.replay.pilotos || {}).length) {
      F1.render(el, ui.vazio("Sem replay para esta sessão", "A cronometragem ou o traçado desta pista não está disponível."));
      const no = () => {}; return { irParaVolta: no, tocar: no, parar: no, destacar: no, destroy: no };
    }
    F1.css("replay", CSS);
    const m = model(sessao, circuito, gp), S = m.S, abort = new AbortController(), on = (t, ev, fn, o) => t.addEventListener(ev, fn, { ...o, signal: abort.signal });
    const absent = m.res.filter((r) => !m.byCode[r.cod]), nRows = m.cars.length + absent.length;
    const frac = (t) => (t / m.end).toFixed(5);
    const leadBar = m.leads.map((l) => h`<i data-team="${l.c.d.equipe}"${l.c.d.traco ? F1.raw(" data-traco") : ""} style="--a:${frac(l.a)};--b:${frac(l.b - l.a)}"></i>`);
    const present = Object.keys(FLAGS).filter((k) => m.states.some((s) => s.s === k));
    F1.render(el, h`<div class="rp"><div class="rp-grade">
      <div class="rp-cena" tabindex="0" role="group" aria-label="Mapa da pista com os carros. Espaço toca e pausa, setas mudam de volta, Escape solta o carro seguido.">
        <canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>
        <div class="rp-topo"><div><p class="rp-volta">Volta <b></b> <span></span></p><p class="rp-estado"><i></i><span></span></p></div><p class="rp-roxo"></p></div>
        <div class="rp-corte"><b></b><span></span></div>
        <button class="rp-abrir" type="button">Assistir à corrida</button></div>
      <div class="rp-fala"><p></p></div>
      <div class="rp-mesa">
        <div class="rp-linha"><div class="rp-lider">${leadBar}</div><div class="rp-lider rp-lider--feito">${leadBar}</div>
          <div class="rp-faixas">${m.states.map((s) => h`<i data-e="${s.s}" style="--a:${frac(s.a)};--b:${frac(s.b - s.a)}"></i>`)}</div>
          <div class="rp-marcas">${m.moments.map((x) => h`<i style="--a:${frac(x.t)}"></i>`)}${m.key && h`<i data-chave style="--a:${frac(m.key.t)}"></i>`}</div>
          <input type="range" min="0" max="${Math.ceil(m.end)}" step="any" value="0" aria-label="Tempo de corrida"></div>
        <div class="rp-botoes"><button class="rp-tocar" type="button" aria-label="Reproduzir" aria-pressed="false"></button>
          <button class="rp-passo" type="button" data-ir="-1" aria-label="Momento anterior" data-dica="Momento anterior">${icon("back")}</button>
          <button class="rp-passo" type="button" data-ir="1" aria-label="Próximo momento" data-dica="Próximo momento">${icon("next")}</button>
          ${F1.segmento("Velocidade", [[10, "10x"], [30, "30x"], [60, "60x"], [120, "120x"]], 30)}
          ${m.key && h`<button class="botao botao--leve" type="button" data-chave><span class="rp-largo">Ir ao</span> <span class="rp-m">momento decisivo</span></button>`}
          ${document.fullscreenEnabled && h`<button class="rp-passo rp-cheia" type="button" data-cheia aria-label="Tela cheia" data-dica="Tela cheia">${icon("full")}</button>`}</div>
        <div class="rp-leitura"><p>Posição no meio da volta é estimada pelos setores; na linha de chegada é exata. A cor da linha do tempo é a do líder. Arraste o mapa para girar.</p>
          <ul class="rp-chaves">${present.map((k) => h`<li><i data-e="${k}"></i>${FLAGS[k]}</li>`)}${m.moments.length > 0 && h`<li><i data-e="momento"></i>Momento da corrida</li>`}</ul></div>
      </div>
      <div class="rp-torre"><div class="rp-torre__cab"></div><ol class="rp-filas" style="--n:${nRows};--m:${Math.ceil(nRows / 2)}">
        ${m.cars.map((c) => h`<li data-cod="${c.cod}" data-team="${c.d.equipe}"><button type="button" aria-pressed="false"><span class="p"></span>${ui.eq(c.cod, c.d.equipe)}<strong>${c.d.sigla}</strong><span class="g"></span><span class="t"></span><span class="id"></span></button></li>`)}
        ${absent.map((r, i) => { const d = F1.driver(r.cod, r.equipe); return h`<li data-s="fora" data-team="${d.equipe}" data-ausente="${i}"><button type="button" disabled><span class="p">–</span>${ui.eq(r.cod, d.equipe)}<strong>${d.sigla}</strong><span class="g">não largou</span><span></span><span></span></button></li>`; })}
      </ol></div></div></div>`);
    const $ = (s) => el.querySelector(s), root = $(".rp"), stage = $(".rp-cena"), over = stage.querySelectorAll("canvas")[1], pen = over.getContext("2d");
    const ui2 = { lap: $(".rp-volta b"), of: $(".rp-volta span"), state: $(".rp-estado"), fast: $(".rp-roxo"), say: $(".rp-fala p"), cut: $(".rp-corte"), open: $(".rp-abrir"), play: $(".rp-tocar"), range: $(".rp-linha input"), bar: $(".rp-linha"), done: $(".rp-lider--feito"), head: $(".rp-torre__cab"), list: $(".rp-filas") };
    const steps = el.querySelectorAll("[data-ir]"), rows = {}, set = (node, txt) => { if (node.textContent !== txt) node.textContent = txt; };
    for (const li of el.querySelectorAll("li[data-cod]")) rows[li.dataset.cod] = { li, btn: li.firstElementChild, p: li.querySelector(".p"), g: li.querySelector(".g"), t: li.querySelector(".t"), id: li.querySelector(".id") };

    const reduced = F1.reduzido();
    let cv = stage.querySelector("canvas"), flat = false;
    let t = 0, playing = false, speed = 30, picked = null, hover = null, mode = "lider", official = false, atEnd = false;
    let raf = 0, last = 0, seen = true, dead = false, dirty = true, lap = 0, hold = 0, nextCut = 0, boardAt = -1, sayUntil = 0, sayLast = -1, turned = false, endTimer = 0;
    let poster = !reduced, renderer = null, slow = 0, quality = 1, w = 0, ht = 0;
    const exposure = F1.spring(poster ? 46 : 12, 5), zoom = F1.spring(1, 4), panX = F1.spring(0, 5), panY = F1.spring(0, 5), focus = F1.spring(0, 9);
    const line = [0.3, 0.3, 0.3];
    let wet = 0;
    const cam = { yaw: 0, pitch: 0.92 }, view = {};
    for (const c of m.cars) { c.rgb = rgb(c.d.cor); c.glow = 0.7; }

    /* camera: perspective tilt, then a 2D fit so any circuit fills the stage at any angle */
    function setView(yaw) {
      const cos = Math.cos(yaw), sin = Math.sin(yaw), cosP = Math.cos(cam.pitch), sinP = Math.sin(cam.pitch);
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < M; i += 6) {
        const y = S.X[i] * sin + S.Y[i] * cos, q = 1 - y * sinP * 0.3125, x = (S.X[i] * cos - S.Y[i] * sin) / q, z = y * cosP / q;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < y0) y0 = z; if (z > y1) y1 = z;
      }
      const small = w < 620, mx = small ? 20 : 48, top = small ? 88 : 112, bot = w < 760 ? 26 : 84;
      view.byHeight = (ht - top - bot) / (y1 - y0);
      const s = Math.min((w - 2 * mx) / (x1 - x0), view.byHeight);
      return Object.assign(view, { cos, sin, cosP, sinP, s, tx: w / 2 - (x0 + x1) / 2 * s, ty: top + (ht - top - bot) / 2 - (y0 + y1) / 2 * s, w, h: ht, road: clamp(w / 72, 6, 13) });
    }
    view.to = (X, Y) => { const y = X * view.sin + Y * view.cos, q = 1 - y * view.sinP * 0.3125; return [(X * view.cos - Y * view.sin) * view.s / q + view.tx, y * view.cosP * view.s / q + view.ty]; };
    function bestYaw() {
      let best = 0, top = 0;
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, s = setView(a).s; if (s > top * 1.01) { top = s; best = a; } }
      // Wide circuits: look from higher up so the picture still fills the height.
      for (cam.pitch = 0.96; cam.pitch > 0.5; cam.pitch -= 0.04) { setView(best); if (Math.abs(view.s / view.byHeight - 1) < 0.02) break; }
      return best;
    }

    // The invitation to play goes to the emptiest part of the picture.
    function placeOpen() {
      if (ui2.open.hidden) return;
      setView(cam.yaw + 0.09 * Math.sin(t / 420));
      const bw = ui2.open.offsetWidth / 2 + 14, bh = ui2.open.offsetHeight / 2 + 14, top = w < 620 ? 88 : 104;
      let best = -1e9, X = w / 2, Y = ht * 0.85;
      for (let y = top + bh; y <= ht - bh - 4; y += 12) for (let x = bw; x <= w - bw; x += 16) {
        let d = 1e9;
        for (let i = 0; i < M; i += 10) { const p = view.to(S.X[i], S.Y[i]); d = Math.min(d, Math.max(Math.abs(p[0] - x) - bw, Math.abs(p[1] - y) - bh)); }
        d = Math.min(d, 46) - Math.abs(x - w / 2) * 0.03;
        if (d > best) { best = d; X = x; Y = y; }
      }
      ui2.open.style.left = X + "px"; ui2.open.style.top = Y + "px";
    }

    /* one frame of light */
    const trails = new Float32Array(m.cars.length * (SEG + 1) * 20), dots = new Float32Array(m.cars.length * 7);
    const at = (P, side, out) => {
      const x = mod1(P) * M, i = Math.floor(x) % M, j = (i + 1) % M, k = x - Math.floor(x);
      const nx = lerp(S.NX[i], S.NX[j], k), ny = lerp(S.NY[i], S.NY[j], k);
      out[0] = lerp(S.X[i], S.X[j], k) + nx * side; out[1] = lerp(S.Y[i], S.Y[j], k) + ny * side; out[2] = nx; out[3] = ny;
    };
    const tmp = [0, 0, 0, 0];
    function light(dt, leader) {
      const px = 1 / view.s, half = 13 * px * clamp(view.road / 9, 0.75, 1), laneW = view.road * 0.72 * px, lens = exposure.v;
      const chosen = picked || hover;
      let n = 0, nd = 0;
      for (const c of m.cars) {
        const main = c === leader, want = chosen ? (c.cod === chosen ? 1.35 : 0.3) : main ? 1.35 : 0.88;
        c.glow += (want - c.glow) * (dt ? 1 - Math.exp(-dt * 8) : 1);
        let shine = visible(c, t);
        const P1 = S.pos(where(c, t)), pit = inPit(c, t);
        // The winner's last lap stays burnt into the picture once the race is over.
        const finished = c === m.winner && t > c.end, back = finished ? c.end - Math.min(c.end - (c.fim[c.fim.length - 2] || 0), lens + (t - c.end) * 6) : t - lens * (c.glow > 1 ? 1.5 : 1);
        if (finished) shine = 1;
        c.P = P1; c.shine = shine;
        if (shine <= 0.003) { c.sx = null; continue; }
        const tail = Math.max(0, back), P0 = Math.max(P1 - 1, S.pos(where(c, tail))), pit0 = inPit(c, tail);
        const side = (P, p) => lerp((c.lane * 0.8 + 0.2 * Math.sin(P * 37 + c.id)) * laneW, S.inside * view.road * 2.1 * px, p);
        let o = n++ * (SEG + 1) * 20, len = 0, lx = 0, ly = 0;
        const steps = SEG, bright = c.glow * shine * lerp(1, 0.5, pit) * lerp(1, 0.5, clamp((lens - 14) / 30, 0, 1));
        for (let i = 0; i <= steps; i++) {
          const q = i / steps, P = lerp(P0, P1, q);
          at(P, side(P, lerp(pit0, pit, q)), tmp);
          if (i) len += Math.hypot(tmp[0] - lx, tmp[1] - ly) * view.s;
          lx = tmp[0]; ly = tmp[1];
          for (const s of [-1, 1]) {
            trails[o] = tmp[0] + tmp[2] * half * s; trails[o + 1] = tmp[1] + tmp[3] * half * s;
            trails[o + 2] = s; trails[o + 3] = finished ? 0.6 + 0.4 * q : q; trails[o + 4] = len; trails[o + 5] = c.d.traco ? 1 : 0;
            trails[o + 6] = c.rgb[0]; trails[o + 7] = c.rgb[1]; trails[o + 8] = c.rgb[2]; trails[o + 9] = bright; o += 10;
          }
        }
        const k = view.to(lx, ly); c.sx = k[0]; c.sy = k[1];
        const d = nd++ * 7;
        dots[d] = lx; dots[d + 1] = ly; dots[d + 2] = c.rgb[0]; dots[d + 3] = c.rgb[1]; dots[d + 4] = c.rgb[2];
        dots[d + 5] = Math.min(1.2, c.glow * shine * 1.2) * (finished ? visible(c, t) : 1);
        dots[d + 6] = (c.glow > 1 ? 46 : 32) * clamp(view.road / 9, 0.7, 1) * scale();
      }
      return { trails, dots, n, nd };
    }
    const scale = () => cv.width / (w || 1);

    function labels(order) {
      const k = over.width / (w || 1);
      pen.setTransform(k, 0, 0, k, 0, 0); pen.clearRect(0, 0, w, ht);
      // start line
      const a = [0, 0, 0, 0], b = [0, 0, 0, 0], r = view.road * 1.5 / view.s;
      at(0, -r, a); at(0, r, b);
      const p = view.to(a[0], a[1]), q = view.to(b[0], b[1]);
      pen.lineWidth = 3; pen.strokeStyle = "#f1f4f8"; pen.beginPath(); pen.moveTo(p[0], p[1]); pen.lineTo(q[0], q[1]); pen.stroke();
      const chosen = picked || hover, still = !playing && !poster && !hold;
      const list = order.filter((x) => !x.out && x.c.sx != null && x.c.shine > 0.4 && ((still && (w > 620 || x.pos <= 8)) || (poster ? x.pos === 1 : x.pos <= 3) || x.c.cod === chosen));
      if (chosen) list.sort((x, y) => (y.c.cod === chosen) - (x.c.cod === chosen));
      const taken = w < 620 ? [[0, 0, 160, 62], [w - 122, 0, 122, 68]] : [[-40, 0, 230, 96], [w - 200, 0, 240, 74]];   // the readouts own their corners
      pen.font = `650 ${w < 620 ? 12 : 13}px Saira, "Arial Narrow", sans-serif`; pen.textBaseline = "middle";
      const wide = pen.measureText("WWW").width * 0.92 + 13, hh = 18;
      for (const x of list) {
        const c = x.c, strong = c.cod === chosen || (x.pos === 1 && !chosen);
        let spot = null;
        for (const [dx, dy] of [[0, -24], [30, -14], [-30, -14], [32, 12], [-32, 12], [0, 25], [46, -30], [-46, -30]]) {
          const bx = clamp(c.sx + dx - wide / 2, 2, w - wide - 2), by = c.sy + dy - hh / 2;
          if (by > 2 && by < ht - hh && !taken.some((z) => bx < z[0] + (z[2] || wide) + 2 && bx + wide + 2 > z[0] && by < z[1] + (z[3] || hh) + 1 && by + hh + 1 > z[1])) { spot = [bx, by]; break; }
        }
        if (!spot) { if (!strong) continue; spot = [c.sx - wide / 2, c.sy - 24 - hh / 2]; }
        taken.push(spot);
        pen.globalAlpha = chosen && !strong ? 0.5 : 1;
        pen.strokeStyle = c.d.cor; pen.lineWidth = 1; pen.beginPath(); pen.moveTo(c.sx, c.sy); pen.lineTo(spot[0] + wide / 2, spot[1] + hh / 2); pen.stroke();
        pen.fillStyle = strong ? c.d.cor : "#0b0a09e6"; pen.fillRect(spot[0], spot[1], wide, hh);
        pen.fillStyle = c.d.cor; pen.fillRect(spot[0], spot[1], 3, hh);
        pen.fillStyle = strong ? "#0b0a09" : "#f1f4f8"; pen.fillText(c.d.sigla, spot[0] + 8, spot[1] + hh / 2 + 1);
        pen.globalAlpha = 1;
      }
    }

    /* text around the picture */
    const flagNow = () => { let s = null; for (const x of m.states) if (x.s !== "chuva" && t >= x.a && t < x.b && (!s || x.s === "vermelha")) s = x.s; return s; };
    const rainNow = () => m.states.some((x) => x.s === "chuva" && t >= x.a && t < x.b);
    const lapNow = () => clamp(upTo(m.starts, t + 1e-6), 1, m.dataLap);
    let two = false;   // the tower breaks into two columns when narrow
    const lapsText = (n) => (two && w < 480 ? "+" + n + " v" : "+" + f.plural(n, "volta", "voltas"));
    const gapText = (g) => (!g ? "–" : g.laps ? lapsText(g.laps) : f.dif(g.s, 1));
    function tower(order, force) {
      if (!force && Math.abs(t - boardAt) < speed * 0.11) return;
      boardAt = t;
      const fast = m.fast[upTo(m.fastAt, t) - 1];
      let seq = order;
      if (official) {
        const rank = {}; m.res.forEach((r, i) => { rank[r.cod] = i; });
        seq = order.slice().sort((a, b) => (rank[a.c.cod] ?? 99) - (rank[b.c.cod] ?? 99));
      }
      const half = Math.ceil(nRows / 2);
      two = getComputedStyle(ui2.list).getPropertyValue("--lh").trim() === "2.75rem"; ui2.list.toggleAttribute("data-fim", official);
      const put = (li, i) => { li.style.setProperty("--i", two ? i % half : i); li.style.setProperty("--col", two ? Math.floor(i / half) : 0); };
      seq.forEach((x, i) => {
        const r = rows[x.c.cod], res = x.c.r, g = mode === "lider" ? x.toLead : x.toNext;
        let txt, s = "";
        if (official) {
          const quit = res.status === "abandonou" || res.classificado === false;
          s = quit ? "fora" : res.punicao ? "pun" : "";
          txt = res.status === "desclassificado" ? "desclassif." : quit ? "abandonou" : res.punicao ? "+" + f.num(res.punicao, 0) + (two && w < 480 ? " s pun." : " s de punição") : i === 0 ? "vencedor"
            : res.voltasAtras ? lapsText(res.voltasAtras) : num(res.atras) ? f.dif(res.atras, 1) : "–";
        } else { s = x.out ? "fora" : x.box ? "box" : ""; txt = x.out ? "fora" : x.box ? "box" : x.pos === 1 ? "líder" : gapText(g); }
        put(r.li, i);
        set(r.p, official ? (res.pos ? String(res.pos) : "–") : x.out ? "–" : String(x.pos)); set(r.g, txt);
        if (r.li.dataset.s !== s) r.li.dataset.s = s;
        r.li.toggleAttribute("data-roxo", !!fast && fast.c === x.c);
        const tk = x.tyre + "|" + x.used;
        if (r.tk !== tk) { r.tk = tk; F1.render(r.t, x.tyre ? ui.pneu(x.tyre, x.used) : ""); }
        set(r.id, x.age && !x.out ? String(Math.round(x.age)) : "");
        r.rank = i;
      });
      el.querySelectorAll("li[data-ausente]").forEach((li, i) => put(li, m.cars.length + i));
      if (!playing && !ui2.list.contains(document.activeElement)) ui2.list.prepend(...seq.map((x) => rows[x.c.cod].li));   // reading order follows the screen when still
      const key = fast ? fast.v + fast.c.cod : "";
      if (ui2.fast.dataset.k !== key) {
        ui2.fast.dataset.k = key;
        F1.render(ui2.fast, fast ? h`<span>Volta mais rápida até aqui</span><b>${f.volta(fast.s)}</b>${fast.c.d.sobrenome}, volta ${fast.v}` : "");
      }
    }
    function texts(force) {
      const v = lapNow(), flag = flagNow(), rain = rainNow();
      set(ui2.lap, String(v)); set(ui2.of, "de " + m.laps);
      const over_ = t >= m.starts[m.dataLap] && !m.partial;
      const st = flag || (rain ? "chuva" : "livre");
      if (ui2.state.dataset.k !== st + over_) { ui2.state.dataset.k = st + over_; ui2.state.dataset.e = st; set(ui2.state.lastElementChild, over_ ? "Bandeirada" : flag ? FLAGS[flag] + (rain ? ", pista molhada" : "") : rain ? FLAGS.chuva : "Pista livre"); }
      ui2.done.style.setProperty("--t", t / m.end);
      const lead = m.leads.find((l) => t < l.b) || m.leads[m.leads.length - 1];
      ui2.bar.style.setProperty("--lider", lead.c.d.cor);
      if (document.activeElement !== ui2.range || playing || force) ui2.range.value = t;
      if (v !== lap || force) ui2.range.setAttribute("aria-valuetext", "Volta " + v + " de " + m.laps + ", " + ui2.state.textContent.trim().toLowerCase());
      steps[0].disabled = !m.moments.some((k) => k.t < t - 0.5); steps[1].disabled = !m.moments.some((k) => k.t > t + 0.5);
      return v;
    }
    const say = (x, secs) => { F1.render(ui2.say, h`${x.volta && h`<b>Volta ${x.volta}</b>`}${x.texto}`); ui2.say.dataset.on = ""; sayUntil = secs ? performance.now() + secs * 1000 : Infinity; };
    const hush = () => { delete ui2.say.dataset.on; sayUntil = 0; };
    const endHead = () => {
      const pun = m.res.some((r) => r.punicao) || m.partial;
      F1.render(ui2.head, atEnd ? F1.segmento("Ordem", [["pista", "Na pista"], ["oficial", pun && !m.partial ? "Com punições" : "Oficial"]], official ? "oficial" : "pista", true)
        : F1.segmento("Diferença", [["lider", "Para o líder"], ["frente", "Da frente"]], mode));
    };
    function finish(byPlay) {
      if (atEnd) return;
      atEnd = true; official = false; endHead();
      const pun = m.res.filter((r) => r.punicao);
      const show = () => {
        official = true; endHead(); tower(board(m, t), true); dirty = true;
        const win = m.byCode[(m.res.find((r) => r.pos === 1) || {}).cod];
        say({ texto: m.partial ? `A cronometragem disponível termina na volta ${m.dataLap} de ${m.laps}. A torre mostra o resultado oficial.`
          : pun.length ? `Punições aplicadas: ${pun.map((r) => F1.driver(r.cod, r.equipe).sobrenome + " +" + f.num(r.punicao, 0) + " s").join(", ")}.`
            : `${win ? win.d.completo : ""} vence. A ordem na pista é o resultado oficial.` });
        F1.anunciar(ui2.say.textContent);
      };
      if (byPlay && !F1.reduzido()) { say({ texto: m.partial ? `Fim da cronometragem disponível, volta ${m.dataLap} de ${m.laps}.` : "Ordem na linha de chegada." }); endTimer = setTimeout(show, 1900); } else show();
    }
    function leaveEnd() { clearTimeout(endTimer); if (atEnd) { atEnd = official = false; endHead(); hush(); } }

    /* clock */
    function frame(now) {
      raf = 0;
      if (dead || !w || !ht) return;
      const real = last ? now - last : 0, dt = Math.min(0.06, real / 1000); last = now;
      if (playing && real && real < 250) {   // weak machine: fewer pixels before fewer frames
        slow = slow * 0.95 + real * 0.05;
        if (slow > 27 && quality > 0.7) { if (quality > 0.8) quality = 0.75; else if (!flat) { quality = 1; useFlat(); } else quality = 0.7; slow = 12; fit(); }
      }
      if (hold > 0) { hold -= dt; if (hold <= 0) { delete ui2.cut.dataset.on; t += 0.02; nextCut++; } }
      else if (playing) {
        let to = t + dt * speed;
        const cut = m.cuts[nextCut];
        if (cut && t <= cut.t && to >= cut.t) {
          to = cut.t; hold = 2.2;
          F1.render(ui2.cut, h`<b>Corrida interrompida</b><span>${f.plural(cut.min, "minuto", "minutos")} parada, com os carros nos boxes</span>`); ui2.cut.dataset.on = "";
        }
        for (let i = 0; i < m.moments.length; i++) { const x = m.moments[i]; if (x.t > t - 1e-6 && x.t <= to && sayLast !== i) { sayLast = i; say(x, 3.6); } }
        t = to;
        if (t >= m.end) { t = m.end; stop(); finish(true); }
      }
      if (sayUntil && now > sayUntil) hush();
      const order = board(m, t), leader = order[0] && order[0].c;
      exposure.to = poster ? 46 : atEnd ? 14 : clamp(speed * 0.32, 5, 24);
      const car = picked && m.byCode[picked], close = car && !F1.reduzido() && !poster && car.sx != null;
      zoom.to = close ? (speed <= 10 || !playing ? 1.7 : 1.3) : 1;
      let moving = exposure.step(dt) | zoom.step(dt) | focus.step(dt);
      setView(cam.yaw + (turned || F1.reduzido() ? 0 : 0.09 * Math.sin(t / 420)));
      const z = zoom.v;
      if (car && (z > 1.001 || close) && car.P != null) { at(S.pos(where(car, t)), 0, tmp); const p = view.to(tmp[0], tmp[1]); panX.to = p[0]; panY.to = p[1]; } else { panX.to = w / 2; panY.to = ht / 2; }
      if (!close && z < 1.002) { panX.v = panX.to; panY.v = panY.to; }
      moving |= panX.step(dt) | panY.step(dt);
      if (z > 1.0005) { view.tx = (view.tx - panX.v) * z + lerp(panX.v, w / 2, Math.min(1, (z - 1) / 0.7) * 0.8); view.ty = (view.ty - panY.v) * z + lerp(panY.v, ht / 2, Math.min(1, (z - 1) / 0.7) * 0.8); view.s *= z; view.road *= Math.sqrt(z); }
      const flag = flagNow(), goal = flag === "vermelha" ? [1, 0.2, 0.16] : flag ? [0.95, 0.62, 0.08] : [0.27, 0.27, 0.28], k = dt ? 1 - Math.exp(-dt * 6) : 1;
      for (let i = 0; i < 3; i++) line[i] += (goal[i] - line[i]) * k;
      wet += ((rainNow() ? 1 : 0) - wet) * k;
      const fr = light(dt, leader);
      fr.line = line; fr.wet = wet; fr.gama = lerp(1.5, 0.75, clamp((exposure.v - 24) / 20, 0, 1));
      if (renderer) renderer.draw(view, fr);
      labels(order); tower(order, dirty);
      const v = texts(dirty);
      if (v !== lap) { const old = lap; lap = v; if (old && aoVolta && !frame.quiet) aoVolta(v); }
      frame.quiet = false; dirty = false;
      if ((playing || hold > 0 || moving || sayUntil && sayUntil < Infinity || frame.settle-- > 0) && seen) raf = requestAnimationFrame(frame); else last = 0;
    }
    const kick = (all) => { if (all) { dirty = true; frame.settle = F1.reduzido() ? 2 : 40; } if (!raf && seen && !dead) raf = requestAnimationFrame(frame); };
    function fit() {
      w = stage.clientWidth; ht = stage.clientHeight;
      if (!w || !ht) return;
      const dpr = Math.min(2, devicePixelRatio || 1), q = Math.max(0.5, dpr * quality);
      const size = (c, r) => { const a = Math.round(w * r), b = Math.round(ht * r); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } };
      size(cv, q); size(over, dpr);
      if (!turned) cam.yaw = bestYaw();
      placeOpen();
      kick(true);
    }

    function seek(x, quiet) {
      clearTimeout(endTimer); poster = false; ui2.open.hidden = true; hold = 0; delete ui2.cut.dataset.on;
      if (x < m.end) leaveEnd();
      t = clamp(x, 0, m.end); nextCut = m.cuts.filter((c) => c.t < t).length; sayLast = -1; boardAt = -1; frame.quiet = !!quiet;
      if (sayUntil < Infinity) hush();
      if (t >= m.end) { stop(); finish(false); }
      kick(true);
    }
    function play() {
      if (playing) return;
      if (poster || t >= m.end) seek(0);
      playing = true; slow = 16; last = 0; ui2.play.setAttribute("aria-pressed", "true"); ui2.play.setAttribute("aria-label", "Pausar"); ui2.open.hidden = true;
      if (sayUntil === Infinity) sayUntil = performance.now() + 2500;
      kick(true);
    }
    function stop() { playing = false; ui2.play.setAttribute("aria-pressed", "false"); ui2.play.setAttribute("aria-label", "Reproduzir"); kick(true); }
    const toggle = () => (playing ? stop() : play());
    const byLap = (d) => { const v = lapNow(); seek(d < 0 && t - m.starts[v - 1] > speed * 0.8 ? m.starts[v - 1] + 0.01 : v + d > m.dataLap ? m.end : m.lapStart(v + d) + 0.01); };
    function pick(cod, quiet) {
      const c = cod && String(cod).toLowerCase(), was = picked;
      picked = c && m.byCode[c] ? c : null;
      for (const k in rows) rows[k].btn.setAttribute("aria-pressed", String(k === picked));
      if (!was) { panX.v = w / 2; panY.v = ht / 2; }
      if (!quiet && aoCarro && was !== picked) aoCarro(picked);
      kick(true);
    }
    const moment = (x) => { seek(x.t + 0.02); say(x); if (playing) sayUntil = performance.now() + 4500; F1.anunciar("Volta " + x.volta + ". " + (x.texto || "")); };

    /* input */
    on(ui2.open, "click", () => { play(); ui2.play.focus({ preventScroll: true }); });
    on(ui2.play, "click", toggle);
    on(ui2.range, "input", () => seek(+ui2.range.value));
    on(ui2.head, "change", (e) => { const v = e.target.value; if (v === "pista" || v === "oficial") { clearTimeout(endTimer); official = v === "oficial"; } else mode = v; kick(true); });
    on(root, "change", (e) => { if (e.target.closest(".rp-botoes")) { speed = +e.target.value; kick(true); } });
    on(root, "click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.ir) { const d = +b.dataset.ir, x = d > 0 ? m.moments.find((k) => k.t > t + 0.5) : m.moments.filter((k) => k.t < t - (playing ? speed * 1.2 : 0.5)).pop(); if (x) moment(x); }
      else if ("chave" in b.dataset) moment(m.key);
      else if ("cheia" in b.dataset) document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {});
      else { const li = b.closest("li[data-cod]"); if (li) pick(li.dataset.cod === picked ? null : li.dataset.cod); }
    });
    on(root, "keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const own = e.target === stage || e.target === ui2.range, k = e.key;
      if (k === "Escape" && picked && !document.fullscreenElement) pick(null);
      else if (k === " " && (own || !e.target.closest("button, input"))) toggle();
      else if (own && (k === "ArrowRight" || k === "ArrowLeft")) byLap(k === "ArrowRight" ? 1 : -1);
      else if (own && k === "Home") seek(0); else if (own && k === "End") seek(m.end); else return;
      e.preventDefault();
    });
    F1.tip.bind(ui2.bar, (e) => {
      const b = ui2.bar.getBoundingClientRect(), x = clamp((e.clientX - b.left) / b.width, 0, 1) * m.end, near = m.moments.concat(m.key || []).filter((k) => k.texto && Math.abs(k.t - x) / m.end * b.width < 9).sort((p, q) => Math.abs(p.t - x) - Math.abs(q.t - x))[0];
      const l = m.leads.find((k) => x <= k.b) || m.leads[m.leads.length - 1], st = m.states.filter((s) => x >= s.a && x < s.b).map((s) => FLAGS[s.s]);
      return h`<b>Volta ${clamp(upTo(m.starts, x), 1, m.dataLap)}</b><br>${near ? near.texto : h`${l.c.d.sobrenome} na liderança${st.length > 0 && ". " + st.join(", ")}`}`;
    });
    let drag = null;
    const nearest = (e) => {
      const b = stage.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d = e.pointerType === "mouse" ? 20 : 30;
      for (const c of m.cars) if (c.sx != null && c.shine > 0.4) { const q = Math.hypot(c.sx - x, c.sy - y); if (q < d) { d = q; best = c.cod; } }
      return best;
    };
    on(stage, "pointerdown", (e) => { if (e.button || e.target.closest("button")) return; drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, far: false, id: e.pointerId }; });
    on(stage, "pointermove", (e) => {
      if (!drag) {
        const c = e.pointerType === "mouse" && !playing && !poster ? nearest(e) : null;
        if (c !== hover) { hover = c; stage.toggleAttribute("data-alvo", !!c); kick(true); }
        return;
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.far && Math.hypot(dx, dy) > 5) {
        if (!turned) drag.yaw = cam.yaw += F1.reduzido() ? 0 : 0.09 * Math.sin(t / 420);
        drag.far = turned = true; stage.dataset.arrasta = ""; try { stage.setPointerCapture(drag.id); } catch (err) { /* pointer already gone */ }
      }
      if (drag.far) { cam.yaw = drag.yaw - dx * 0.006; if (e.pointerType !== "touch") cam.pitch = clamp(drag.pitch - dy * 0.004, 0.15, 1.2); kick(); }
    });
    const drop = (e) => { if (drag && !drag.far && e.type === "pointerup") { const c = nearest(e); if (c || picked) pick(c === picked ? null : c); } drag = null; delete stage.dataset.arrasta; };
    on(stage, "pointerup", drop); on(stage, "pointercancel", drop);
    on(stage, "pointerleave", () => { if (hover) { hover = null; stage.removeAttribute("data-alvo"); kick(true); } });

    /* life cycle */
    function useFlat() {   // a canvas that had WebGL cannot turn 2D: put a new one in its place
      if (renderer) renderer.destroy();
      flat = true; const c = cv.cloneNode(); cv.replaceWith(c); cv = c; renderer = flatRenderer(c, S);
    }
    const start = () => { renderer = glRenderer(cv, S, m.cars.length); };
    start();
    if (!renderer) useFlat();
    on(cv, "webglcontextlost", (e) => { e.preventDefault(); if (!flat) renderer = null; });
    on(cv, "webglcontextrestored", () => { if (!dead && !flat) { start(); kick(true); } });
    m.winner = m.byCode[(m.res.find((r) => r.pos === 1) || {}).cod] || null;
    if (m.winner && m.winner.fim.length < m.dataLap || m.partial) m.winner = null;
    endHead();
    // First picture: field spread out, before anything dramatic; with reduced motion, the decisive moment.
    if (reduced) { t = m.key ? m.key.t : m.lapStart(Math.ceil(m.dataLap / 2)); nextCut = m.cuts.filter((c) => c.t < t).length; ui2.open.hidden = true; if (m.key) say(m.key); }
    else {
      const calm = (x) => !m.states.some((s) => x > s.a - 60 && x < s.b + 60);
      let v = clamp(Math.round(m.dataLap * 0.3), 2, m.dataLap - 1);
      for (let i = 0; i < m.dataLap && !calm(m.lapStart(v) + 50); i++) v = v % (m.dataLap - 1) + 1;
      t = m.lapStart(v) + 50;
    }
    const ro = new ResizeObserver(fit); ro.observe(stage);
    const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; last = 0; if (seen) kick(); }, { rootMargin: "40px" }); io.observe(stage);
    if (document.fonts) document.fonts.ready.then(() => kick(true));
    const destroy = () => {
      if (dead) return;
      dead = true; playing = false; cancelAnimationFrame(raf); clearTimeout(endTimer); ro.disconnect(); io.disconnect(); abort.abort();
      if (renderer) renderer.destroy();
    };
    F1.aoSair(destroy);
    return { irParaVolta: (v) => { if (num(+v)) seek(m.lapStart(+v) + 0.01, true); }, tocar: play, parar: stop, destacar: (cod) => pick(cod, true), destroy };
  };

  /* ---------- circuit as a line of light ---------- */
  F1.pista = (el, circ, { cor, espessura = 2, giro, luz = 1, largada = true } = {}) => {
    const none = { destroy() {} };
    if (!el || !circ || !circ.pts) return none;
    const S = shape(circ), N = 300, cell = M / N;
    const layout = (w, hh, pad) => {
      const turn = (a) => {
        const c = Math.cos(a), s = Math.sin(a); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        for (let i = 0; i < M; i += 8) { const x = S.X[i] * c - S.Y[i] * s, y = S.X[i] * s + S.Y[i] * c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const k = Math.min((w - 2 * pad) / (x1 - x0), (hh - 2 * pad) / (y1 - y0));
        return { k, c, s, tx: w / 2 - k * (x0 + x1) / 2, ty: hh / 2 - k * (y0 + y1) / 2 };
      };
      let best = turn(giro === false ? 0 : (giro || 0) * Math.PI / 180);
      if (giro == null) for (let i = 1; i < 24; i++) { const q = turn(i / 24 * Math.PI * 2); if (q.k > best.k * 1.02) best = q; }
      const at = (i, off = 0) => { i = ((i % M) + M) % M; const X = S.X[i] + S.NX[i] * off / best.k, Y = S.Y[i] + S.NY[i] * off / best.k; return [best.tx + best.k * (X * best.c - Y * best.s), best.ty + best.k * (X * best.s + Y * best.c)]; };
      return at;
    };
    const power = (q) => 0.22 + 0.78 * mod1(q - luz + 1e-9) ** 1.7;
    const TILES = 24;
    if (el.namespaceURI === "http://www.w3.org/2000/svg") {
      const vb = el.viewBox && el.viewBox.baseVal, has = vb && vb.width, w = has ? vb.width : el.clientWidth || 160, hh = has ? vb.height : el.clientHeight || 100;
      if (!has) el.setAttribute("viewBox", `0 0 ${w} ${hh}`);
      const at = layout(w, hh, espessura * 2.6), path = (a, b) => { let d = ""; for (let i = a; i <= b; i++) { const p = at(i * cell + (i === b && b < N ? 1 : 0)); d += (i === a ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1); } return d; };
      const c = cor ? F1.esc(cor) : "var(--team, #d9dee4)", full = path(0, N - 1) + "Z";
      let out = `<g fill="none" stroke-linejoin="round" style="stroke:${c}"><path d="${full}" stroke-width="${espessura * 4.5}" stroke-opacity=".10"/><path d="${full}" stroke-width="${espessura * 2.4}" stroke-opacity=".14"/>`;
      for (let i = 0; i < TILES; i++) { const a = i * N / TILES, b = (i + 1) * N / TILES; out += `<path d="${path(a, b)}" stroke-width="${espessura}" stroke-opacity="${power((i + 0.5) / TILES).toFixed(2)}"/>`; }
      out += "</g>";
      if (largada) { const a = at(0, -espessura * 2.6), b = at(0, espessura * 2.6); out += `<path d="M${a.map((x) => x.toFixed(1))}L${b.map((x) => x.toFixed(1))}" stroke="#f1f4f8" stroke-width="${Math.max(1.5, espessura * 0.8)}"/>`; }
      el.innerHTML = out;
      return { destroy() { el.textContent = ""; } };
    }
    return F1.canvas(el, (g, w, hh) => {
      const at = layout(w, hh, espessura * 6), c = cor || getComputedStyle(el).getPropertyValue("--team").trim() || "#d9dee4";
      g.lineJoin = "round"; g.strokeStyle = c; g.globalCompositeOperation = "lighter";
      const run = (a, b) => { g.beginPath(); for (let i = a; i <= b; i++) g.lineTo(...at(i * cell)); };
      run(0, N); for (const [k, a] of [[9, 0.05], [5, 0.08], [2.6, 0.12]]) { g.lineWidth = espessura * k; g.globalAlpha = a; g.stroke(); }
      for (let i = 0; i < 60; i++) {
        const p = power((i + 0.5) / 60); run(i * N / 60, (i + 1) * N / 60);
        g.strokeStyle = c; g.lineWidth = espessura; g.globalAlpha = p; g.stroke();
        g.strokeStyle = "#fff"; g.lineWidth = espessura * 0.5; g.globalAlpha = p ** 3 * 0.8; g.stroke();
      }
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      if (largada) { g.strokeStyle = "#f1f4f8"; g.lineWidth = Math.max(1.5, espessura * 0.9); g.beginPath(); g.moveTo(...at(0, -espessura * 3)); g.lineTo(...at(0, espessura * 3)); g.stroke(); }
    });
  };
})();

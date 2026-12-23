// Visor de avatares de partículas. Sin librerías.
(function () {
  const TINT = [[.36, .74, 1], [.22, 1, .72], [1, .58, .18], [.62, .90, 1]];
  const KIND = { skin: 0, eye: 1, teeth: 2, hair: 3, brow: 4, lash: 4 };
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let seedN = 1; const rnd = () => (seedN = seedN * 16807 % 2147483647) / 2147483647;
  const st = v => Math.max(0, Math.min(1, v)), sm = v => (v = st(v), v * v * (3 - 2 * v));

  async function pixels(b64) {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    return { im, w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data };
  }
  function unpack(q) { // 2 bytes por valor: pos3 nor3 ao uv2 gestos 4x3
    const r = bytes(q.v), s = new Int16Array(r.buffer), n = q.n, f = new Float32Array(n * 21), k = [4000, 4000, 4000, 32000, 32000, 32000, 32000, 32000, 32000];
    for (let i = 0; i < n; i++) for (let j = 0; j < 21; j++) f[i * 21 + j] = s[i * 21 + j] / (j < 9 ? k[j] : 30000);
    return { v: f, i: new Uint16Array(bytes(q.i).buffer), n };
  }
  // Cuántas partículas merece cada zona: más en ojos, labios y centro de la cara; menos en hombros.
  function weight(kind, x, y, z) {
    if (kind === 1) return 9; if (kind === 2) return 2.2; if (kind === 4) return 2; if (kind === 3) return 1.9;
    const ax = Math.abs(x), face = sm((y - 5.75) / .35) * sm((z - .25) / .5), lips = Math.exp(-((x * x) / .09 + (y - 6.16) ** 2 / .02)), eyes = Math.exp(-((ax - .27) ** 2 / .03 + (y - 6.82) ** 2 / .012));
    return .80 + 1.3 * face + 2.2 * lips + 1.8 * eyes;
  }
  const B = 32; // bytes por partícula: posición y azar (4 x int16), normal y luz (4 x int8), brillo/tipo/tamaño (4 x uint8), 4 gestos (4 x int8 cada uno)
  const SCALE = .6;
  class Dots {
    constructor(max) { const b = this.data = new ArrayBuffer(max * B); this.s = new Int16Array(b); this.i = new Int8Array(b); this.u = new Uint8Array(b); this.w = new Uint32Array(b); this.n = 0; }
    add(x, y, z, nx, ny, nz, ao, lum, kind, size) { const n = this.n++, s = n * 16, o = n * B; this.s[s] = x * 4095.8; this.s[s + 1] = y * 4095.8; this.s[s + 2] = z * 4095.8; this.s[s + 3] = rnd() * 32767; this.i[o + 8] = nx * 127; this.i[o + 9] = ny * 127; this.i[o + 10] = nz * 127; this.i[o + 11] = ao * 127; this.u[o + 12] = Math.max(0, Math.min(255, lum * 200)); this.u[o + 13] = kind; this.u[o + 14] = size * 200; return o + 16; }
    set(o, j, v) { this.i[o + j] = Math.max(-127, Math.min(127, Math.round(v * 127))); }
    shuffle() { const w = this.w, K = B / 4; for (let i = this.n - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; for (let k = 0; k < K; k++) { const x = w[i * K + k]; w[i * K + k] = w[j * K + k]; w[j * K + k] = x; } } return this; }
  }
  function sprinkle(parts, male, total) {
    const out = new Dots(total), tris = [], cum = []; let sum = 0;
    for (const p of parts) for (let t = 0; t < p.m.i.length; t += 3) {
      const a = p.m.i[t] * 21, b = p.m.i[t + 1] * 21, c = p.m.i[t + 2] * 21, v = p.m.v;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      const area = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2, y = (v[a + 1] + v[b + 1] + v[c + 1]) / 3;
      if (y < 4.7) continue;
      const zz = (v[a + 5] + v[b + 5] + v[c + 5]) / 3; // lo que mira hacia atrás apenas se ve
      sum += area * weight(p.kind, (v[a] + v[b] + v[c]) / 3, y, (v[a + 2] + v[b + 2] + v[c + 2]) / 3) * (p.kind === 3 ? 1 : .12 + .88 * sm((zz + .45) / .5));
      tris.push(p, a, b, c); cum.push(sum);
    }
    let t = 0;
    for (let i = 0; i < total; i++) {
      const r = (i + rnd()) / total * sum; while (t < cum.length - 1 && cum[t] < r) t++;
      const p = tris[4 * t], a = tris[4 * t + 1], b = tris[4 * t + 2], c = tris[4 * t + 3], v = p.m.v;
      let u = (i * .7548776662 + .11 * rnd()) % 1, w = (i * .5698402910 + .11 * rnd()) % 1; if (u + w > 1) { u = 1 - u; w = 1 - w; } const q = 1 - u - w, g = j => v[a + j] * q + v[b + j] * u + v[c + j] * w;
      const T = p.tex, px = Math.min(T.w - 1, Math.max(0, g(7) * T.w | 0)), py = Math.min(T.h - 1, Math.max(0, (1 - g(8)) * T.h | 0)), k = (py * T.w + px) * 4;
      if (p.kind && T.d[k + 3] < 90 + rnd() * 80) continue;
      let lum = T.d[k] / 255, kind = p.kind, size = [1, .62, .8, .92, .7][kind];
      const x = g(0), y = g(1), z = g(2), fuzz = kind === 3 ? (rnd() ** 3) * .045 : kind === 0 ? (rnd() - .5) * .004 : 0;
      if (!kind) {
        const ax = Math.abs(x), beard = !male ? 0 : sm((6.44 - y) / .12) * sm((y - 5.62) / .12) * sm((z - .55) / .3) * (1 - .75 * Math.exp(-((x * x) / .035 + (y - 6.14) ** 2 / .0045))) * (1 - .6 * Math.exp(-((ax - .34) ** 2 / .02 + (y - 6.34) ** 2 / .02)));
        if (rnd() < beard * .62) { lum *= .25; size *= .8; } // barba de pocos días
        const collar = y - (male ? 5.10 + .50 * sm(ax / .78) : 4.98 + .46 * sm(ax / .95) ** 2); // camiseta
        if (collar < 0) { kind = 5; lum = collar > -.05 ? 1.1 : .62 + .10 * Math.sin(y * 150); }
      }
      const o = out.add(x + g(3) * fuzz, y + g(4) * fuzz, z + g(5) * fuzz, g(3), g(4), g(5), g(6), lum, kind, size);
      for (let m = 0; m < 4; m++) for (let j = 0; j < 3; j++) out.set(o, m * 4 + j, g(9 + m * 3 + j) / SCALE);
    }
    return out.shuffle();
  }
  // Núcleo: esfera, anillos de arcos, icosaedro y corazón, también de partículas.
  function core(total) {
    const out = new Dots(total);
    const put = (x, y, z, lum, size, ax, sp, wave) => { const o = out.add(x, y, z, 0, 0, 1, 1, lum, 9, size); for (let j = 0; j < 3; j++) out.set(o, j, ax[j] / 1.6); out.set(o, 4, sp / 1.6); out.set(o, 5, wave / 1.6); };
    const nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const rings = [[1.22, [0, .12, 1], .25, 4, .10, .030], [1.12, [0, .12, 1], -.35, 26, .5, .012], [1.05, [.75, .55, .35], .8, 2, .08, .018], [1.00, [-.75, .55, .35], -.7, 3, .14, .018], [.95, [.1, .95, .3], 1.0, 2, .2, .016], [.52, [0, .12, 1], -.9, 3, .2, .016], [.43, [0, .12, 1], 1.3, 12, .4, .012]];
    const tau = Math.PI * 2, R = total * .36 | 0, S = total * .34 | 0, I = total * .16 | 0;
    const len = rings.reduce((s, r) => s + r[0] * (1 - r[4]), 0);
    for (const [r, a, sp, arcs, gap, th] of rings) { const ax = nrm(a), u = nrm(Math.abs(ax[2]) < .9 ? [ax[1], -ax[0], 0] : [1, 0, -ax[0] / ax[2]]), w = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]], m = R * r * (1 - gap) / len | 0;
      for (let i = 0; i < m && out.n < total; i++) { const g = ((i % arcs) + rnd() * (1 - gap)) / arcs * tau, q = r + gauss() * th, h = gauss() * th * .5; put((u[0] * Math.cos(g) + w[0] * Math.sin(g)) * q + ax[0] * h, (u[1] * Math.cos(g) + w[1] * Math.sin(g)) * q + ax[1] * h, (u[2] * Math.cos(g) + w[2] * Math.sin(g)) * q + ax[2] * h, .85 + .3 * rnd(), .9, ax, sp, r < .6 ? 1 : .35); } }
    for (let i = 0; i < S; i++) { const y = 1 - 2 * (i + .5) / S, k = Math.sqrt(1 - y * y), a = i * 2.39996, q = .76 + .05 * gauss() * rnd(); put(k * Math.cos(a) * q, y * q, k * Math.sin(a) * q, .16 + .5 * rnd() ** 4, .75, [.1, .98, .15], .3, 1.2); }
    const P = 1.618, V = [[0, 1, P], [0, -1, P], [0, 1, -P], [0, -1, -P], [1, P, 0], [-1, P, 0], [1, -P, 0], [-1, -P, 0], [P, 0, 1], [-P, 0, 1], [P, 0, -1], [-P, 0, -1]], E = [];
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if ((V[i][0] - V[j][0]) ** 2 + (V[i][1] - V[j][1]) ** 2 + (V[i][2] - V[j][2]) ** 2 < 4.1) E.push([V[i], V[j]]);
    for (let i = 0; i < I; i++) { const [a, b] = E[i % E.length], f = rnd(); put(...[0, 1, 2].map(k => (a[k] * f + b[k] * (1 - f)) * .135 + gauss() * .006), 1.1, .9, nrm([.4, .8, .3]), .9, .5); }
    while (out.n < total) { const q = .16 * rnd() ** .6, a = rnd() * tau, c = rnd() * 2 - 1, k = Math.sqrt(1 - c * c); put(q * k * Math.cos(a), q * c, q * k * Math.sin(a), 1.2 * (1 - q * 4), .9, [0, 1, 0], 1.5, 1); }
    return out.shuffle();
  }

  function rot(y, x, z) { const a = Math.cos(y), b = Math.sin(y), c = Math.cos(x), d = Math.sin(x), e = Math.cos(z), f = Math.sin(z); return [e * a - f * d * b, f * a + e * d * b, -c * b, -f * c, e * c, d, e * b + f * d * a, f * b - e * d * a, c * a]; }

  window.Avatar = class {
    constructor(canvas, src, heads, total) { this.cv = canvas; this.src = src; this.heads = heads; this.total = total; this.shown = total; this.sets = {}; this.style = 'f'; this.mode = 0; this.t = 0; this.turn = 0; this.form = 0; this.voice = 0; this.open = 0; this.tint = TINT[0].slice(); this.mix = [1, 0, 0, 0]; this.dragX = this.dragY = 0; this.held = false; this.ready = false; }
    async start() {
      const gl = this.gl = this.cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: !!window.KEEP, powerPreference: 'high-performance' });
      if (!gl) throw new Error('sin WebGL');
      this.P = {}; for (const [k, v, f] of [['stage', 'quad.vert', 'stage.frag'], ['points', 'points.vert', 'points.frag'], ['solid', 'solid.vert', 'solid.frag']]) this.P[k] = this.prog(this.src[v], this.src[f]);
      this.quad = this.buf(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      await this.load(this.style); this.ready = true;
    }
    prog(v, f) { const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}, a = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } for (let i = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i--;) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); } return { p, u, a }; }
    buf(t, d) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }
    async load(s) {
      if (this.sets[s]) return; const gl = this.gl, set = { solid: [] }; let pts;
      if (s === 'c') pts = core(this.total * .6 | 0);
      else {
        const parts = [];
        for (const q of this.heads[s]) {
          const m = unpack(q), tex = await pixels(q.tex), kind = KIND[q.kind]; parts.push({ m, tex, kind });
          const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, tex.im); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          set.solid.push({ kind: q.kind, v: this.buf(gl.ARRAY_BUFFER, m.v), i: this.buf(gl.ELEMENT_ARRAY_BUFFER, m.i), n: m.i.length, t });
        }
        pts = sprinkle(parts, s === 'm', this.total);
      }
      set.pts = this.buf(gl.ARRAY_BUFFER, pts.n * B < pts.data.byteLength ? pts.u.subarray(0, pts.n * B) : pts.data); set.n = pts.n; this.sets[s] = set;
    }
    async setStyle(s) {
      const old = this.style; await this.load(s); this.style = s; this.form = 0;
      if (old !== s && !window.KEEP) { const gl = this.gl, q = this.sets[old]; delete this.sets[old]; if (q) { gl.deleteBuffer(q.pts); for (const o of q.solid) { gl.deleteBuffer(o.v); gl.deleteBuffer(o.i); gl.deleteTexture(o.t); } } }
    }
    bind(p, list, stride) { const gl = this.gl; for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); for (const [n, size, off] of list) { const l = p.a[n]; if (l === undefined) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); } }
    step(dt, level) {
      dt = Math.min(dt, .05); this.t += dt; const e = 1 - Math.exp(-dt * 5), m = this.mode;
      for (let i = 0; i < 3; i++) this.tint[i] += (TINT[m][i] - this.tint[i]) * e; for (let i = 0; i < 4; i++) this.mix[i] += ((i === m) - this.mix[i]) * e;
      this.voice += (level - this.voice) * (1 - Math.exp(-dt * (level > this.voice ? 26 : 12))); this.open += ((m === 3 ? Math.min(.62, level * .72) : 0) - this.open) * (1 - Math.exp(-dt * 20));
      this.turn += dt * (.5 + 1.6 * this.mix[2] + .5 * this.mix[1] + 1.2 * this.voice); this.form = Math.min(1, this.form + dt / 1.7);
      if (!this.held) { const k = Math.exp(-dt * 1.6); this.dragX *= k; this.dragY *= k; }
    }
    draw() {
      const gl = this.gl, W = this.cv.width, H = this.cv.height, t = this.t, set = this.sets[this.style]; if (!set) return; const [, hear, think, talk] = this.mix, head = this.style !== 'c', T = this.tint;
      gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.stage(0);
      const s = (k, p = 0) => Math.sin(t * k + p); let yaw = s(.45) * .15 + s(.19) * .09 + think * s(.8) * .1, pitch = s(.37) * .03 - think * .07 + hear * .03 + talk * (s(2.1) * .025 + this.voice * .04), roll = s(.29) * .02 + hear * .06; if (!head) { pitch = .1 + s(.3) * .12; roll = 0; }
      yaw += this.dragX; pitch += this.dragY; if (this.pose) ({ yaw, pitch, roll } = this.pose);
      const b = v => v < 0 || v > .26 ? 0 : sm(1 - Math.abs(v - .11) / .13), blink = this.pose ? 0 : Math.max(b(t % 4.3 - 2), b((t + 1.9) % 11.7 - 5)), morph = [this.open, blink, .28 * (1 - talk) + .10 * talk + .08 * s(.5), .34 + .25 * think + .30 * talk * this.voice + .12 * hear];
      const R = rot(yaw, pitch, roll), D = 13, py = 6.35, as = W / H, f = D / (1.86 * Math.max(1, .98 / as)), n = 8, fa = 20, mv = [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, -R[3] * py, py - 6.40 - R[4] * py, -D - R[5] * py, 1], pr = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0], M = [];
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let v = 0; for (let k = 0; k < 4; k++) v += pr[k * 4 + r] * mv[c * 4 + k]; M[c * 4 + r] = v; }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      if (head) {
        const p = this.P.solid, u = p.u; gl.useProgram(p.p); gl.uniformMatrix4fv(u.uMvp, false, M); gl.uniform4fv(u.uMorph, morph); gl.uniform3fv(u.uTint, T); gl.uniform1f(u.uTop, 4.8 + Math.max(0, (this.form * 2.1 - 1.35) / .225)); gl.uniform1i(u.uTex, 0);
        for (const k of ['skin', 'eye', 'teeth', 'brow', 'lash', 'hair']) for (const q of set.solid) if (q.kind === k) { gl.bindBuffer(gl.ARRAY_BUFFER, q.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.i); this.bind(p, [['aPos', 3, 0], ['aNor', 3, 3], ['aUv', 2, 7], ['aOpen', 3, 9], ['aBlink', 3, 12], ['aSmile', 3, 15], ['aBrow', 3, 18]], 21); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.uniform1f(u.uAlpha, k === 'skin' || k === 'teeth' ? 0 : 1); gl.uniform1f(u.uLift, k === 'brow' ? .014 : k === 'lash' ? .006 : 0); gl.uniform1f(u.uGlow, k === 'skin' ? .05 : 0); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_SHORT, 0); }
      }
      gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); const p = this.P.points, u = p.u, px = Math.max(.8, H / 900) * Math.sqrt((head ? 300000 : 180000) / Math.min(this.shown, set.n)); gl.useProgram(p.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, set.pts); for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
      for (const [k, size, type, norm, off] of [['aPosQ', 4, gl.SHORT, true, 0], ['aNor', 4, gl.BYTE, true, 8], ['aInfoQ', 4, gl.UNSIGNED_BYTE, false, 12], ['aOpenQ', 3, gl.BYTE, true, 16], ['aBlinkQ', 3, gl.BYTE, true, 20], ['aSmileQ', 3, gl.BYTE, true, 24], ['aBrowQ', 3, gl.BYTE, true, 28]]) { gl.enableVertexAttribArray(p.a[k]); gl.vertexAttribPointer(p.a[k], size, type, norm, B, off); }
      gl.uniform1f(u.uScale, head ? SCALE : 1.6);
      gl.uniformMatrix4fv(u.uMvp, false, M); gl.uniformMatrix3fv(u.uRot, false, R); gl.uniform4fv(u.uMorph, morph); gl.uniform3fv(u.uTint, T); gl.uniform1f(u.uTime, t % 1000); gl.uniform1f(u.uForm, this.form); gl.uniform1f(u.uVoice, this.voice); gl.uniform1f(u.uPx, px * 1.12); gl.uniform1f(u.uTurn, this.turn % 6283); gl.uniform1f(u.uSoft, px > 1.8 ? 1 : 0);
      gl.drawArrays(gl.POINTS, 0, Math.min(this.shown, set.n)); gl.depthMask(true); this.stage(1);
    }
    stage(front) { const gl = this.gl, p = this.P.stage, u = p.u; gl.useProgram(p.p); gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); this.bind(p, [['aPos', 2, 0]], 2); gl.uniform2f(u.uSize, this.cv.width, this.cv.height); gl.uniform3fv(u.uTint, this.tint); gl.uniform3f(u.uBack, 11 / 255, 17 / 255, 32 / 255); gl.uniform1f(u.uTime, this.t % 1000); gl.uniform1f(u.uFront, front); gl.uniform1f(u.uPower, this.voice); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  };
})();

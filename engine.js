// Chord recognition and jazz harmony rules. No DOM in here, so it can be tested in Node.
(function (g) {
  const mod = (a, n = 12) => ((a % n) + n) % n;
  // quality: label, family, {interval: weight}
  const Q = {
    maj: ['', 'maj', { 0: 1, 4: 1, 7: .6 }],
    maj7: ['maj7', 'maj', { 0: 1, 4: 1, 7: .4, 11: 1 }],
    maj9: ['maj9', 'maj', { 0: 1, 4: 1, 7: .4, 11: 1, 2: .8 }],
    maj7s11: ['maj7♯11', 'maj', { 0: 1, 4: 1, 7: .3, 11: 1, 6: .8 }],
    six: ['6', 'maj', { 0: 1, 4: 1, 7: .4, 9: .9 }],
    six9: ['6/9', 'maj', { 0: 1, 4: 1, 7: .3, 9: .9, 2: .8 }],
    m: ['m', 'min', { 0: 1, 3: 1, 7: .6 }],
    m7: ['m7', 'min', { 0: 1, 3: 1, 7: .4, 10: 1 }],
    m9: ['m9', 'min', { 0: 1, 3: 1, 7: .4, 10: 1, 2: .8 }],
    m11: ['m11', 'min', { 0: 1, 3: 1, 7: .3, 10: 1, 5: .8, 2: .3 }],
    m6: ['m6', 'min', { 0: 1, 3: 1, 7: .4, 9: .9 }],
    mmaj7: ['m(maj7)', 'min', { 0: 1, 3: 1, 7: .4, 11: 1 }],
    d7: ['7', 'dom', { 0: 1, 4: 1, 7: .4, 10: 1 }],
    d9: ['9', 'dom', { 0: 1, 4: 1, 7: .4, 10: 1, 2: .8 }],
    d13: ['13', 'dom', { 0: 1, 4: 1, 7: .3, 10: 1, 9: .8, 2: .4 }],
    d7b9: ['7♭9', 'dom', { 0: 1, 4: 1, 7: .4, 10: 1, 1: .8 }],
    d7s9: ['7♯9', 'dom', { 0: 1, 4: 1, 7: .3, 10: 1, 3: .8 }],
    d7s11: ['7♯11', 'dom', { 0: 1, 4: 1, 7: .3, 10: 1, 6: .8 }],
    d7s5: ['7♯5', 'dom', { 0: 1, 4: 1, 10: 1, 8: .8 }],
    alt: ['7alt', 'dom', { 0: 1, 4: 1, 10: 1, 3: .8, 8: .8 }],
    d7sus: ['7sus4', 'sus', { 0: 1, 5: 1, 7: .4, 10: 1 }],
    d9sus: ['9sus4', 'sus', { 0: 1, 5: 1, 7: .4, 10: 1, 2: .8 }],
    sus: ['sus4', 'sus', { 0: 1, 5: 1, 7: .6 }],
    hdim: ['m7♭5', 'hdim', { 0: 1, 3: 1, 6: .9, 10: 1 }],
    dim7: ['dim7', 'dim', { 0: 1, 3: 1, 6: .9, 9: 1 }],
    dim: ['dim', 'dim', { 0: 1, 3: 1, 6: .9 }],
    aug: ['+', 'dom', { 0: 1, 4: 1, 8: .9 }]
  };
  const QK = Object.keys(Q);
  const TPL = [];
  for (let r = 0; r < 12; r++) for (const q of QK) {
    const w = new Float32Array(12); for (const i in Q[q][2]) w[(r + +i) % 12] = Q[q][2][i];
    TPL.push({ root: r, q, w, n: Object.keys(Q[q][2]).length });
  }
  const fam = c => Q[c.q][1];
  const pcs = c => Object.keys(Q[c.q][2]).map(i => mod(c.root + +i));

  // chroma: 12 values 0..1. bass: pitch class or -1
  function scoreAll(chroma, bass, rootless) {
    const out = new Float32Array(TPL.length);
    for (let k = 0; k < TPL.length; k++) {
      const t = TPL[k]; let s = -.03 * t.n;
      for (let i = 0; i < 12; i++) {
        const c = chroma[i], w = t.w[i];
        if (!w) s -= c;
        else if (rootless && i === t.root) s += 1 - c * .6;
        else s += w * c - w * (1 - c);
      }
      if (!rootless && bass === t.root) s += .5;
      out[k] = s;
    }
    return out;
  }
  function identify(chroma, bass, rootless) {
    const s = scoreAll(chroma, bass, rootless);
    const idx = [...s.keys()].sort((a, b) => s[b] - s[a]);
    const seen = new Set(), res = [];
    for (const k of idx) {
      const t = TPL[k]; if (seen.has(t.root)) continue; seen.add(t.root);
      res.push({ root: t.root, q: t.q, bass, score: s[k] });
      if (res.length === 4) break;
    }
    return res;
  }
  function fromNotes(midis, rootless) {
    const c = new Float32Array(12); midis.forEach(m => c[m % 12] = 1);
    return identify(c, Math.min(...midis) % 12, rootless);
  }

  /* ---------- audio ---------- */
  const N = 16384; let hann, cosT, sinT, rev;
  function init() {
    hann = new Float32Array(N); cosT = new Float32Array(N / 2); sinT = new Float32Array(N / 2); rev = new Uint32Array(N);
    const bits = Math.log2(N);
    for (let i = 0; i < N; i++) {
      hann[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
      let x = i, y = 0; for (let b = 0; b < bits; b++) { y = y << 1 | x & 1; x >>= 1; } rev[i] = y;
    }
    for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = Math.sin(2 * Math.PI * i / N); }
  }
  function spectrum(buf, off) {
    if (!hann) init();
    const re = new Float32Array(N), im = new Float32Array(N);
    for (let i = 0; i < N; i++) re[rev[i]] = (buf[off + i] || 0) * hann[i];
    for (let s = 2; s <= N; s <<= 1) {
      const h = s >> 1, st = N / s;
      for (let i = 0; i < N; i += s) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cosT[k] + im[b] * sinT[k], ti = im[b] * cosT[k] - re[b] * sinT[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    const m = new Float32Array(N / 2); for (let i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]) / N * 4;
    return m;
  }
  const LO = 38, HI = 88; // drop D up to the 24th fret
  // tuned on a real guitar recorded with a phone, together with simulated ones
  const P = { pow: .5, dec: .75, l1: .2, th: .15, gain: 1.3, cp: 1, bass: .3 };
  // What calibration learns: hw, how strong each overtone is; eq, how the mic and guitar colour each register.
  const HN = 14, KN = 15, TOP = HI + 46;
  let model = null, D0 = null;
  const flat = () => ({ hw: Array.from({ length: HN }, (_, h) => P.dec ** h), eq: Array(KN).fill(1), th: P.th, l1: P.l1, gain: P.gain, bass: P.bass });
  const ok = m => m && [m.hw, m.eq].every(a => Array.isArray(a) && a.every(x => x >= 0 && x < 20)) && m.hw.length === HN && m.eq.length === KN && ['th', 'l1', 'gain', 'bass'].every(k => m[k] >= 0 && m[k] < 9);
  function setModel(m) { model = ok(m) ? m : null; D0 = null; return !!model; }
  const eqAt = (eq, k) => { const p = Math.min(KN - 1.001, (k - LO) / (TOP - LO) * (KN - 1)), i = Math.floor(p); return eq[i] * (1 - p + i) + eq[i + 1] * (p - i); };
  const OFF = Array.from({ length: HN }, (_, h) => Math.round(12 * Math.log2(h + 1)));
  function dictOf(M) {
    const D = []; for (let m = LO; m <= HI; m++) { const i = [], v = []; let q = 0; for (let h = 0; h < HN; h++) { const k = m + OFF[h]; if (i.includes(k)) continue; const w = M.hw[h] * eqAt(M.eq, k); i.push(k); v.push(w); q += w * w; } D.push({ i, v, n: q }); }
    return D;
  }
  const squash = A => { let mx = 1e-12; for (const v of A) if (v > mx) mx = v; return Float32Array.from(A, v => (v / mx) ** P.pow); };
  // Explain the whole spectrum at once as a mix of strings, each a fundamental with fading
  // overtones (non-negative least squares). Overtones are then not mistaken for extra notes.
  function decode(A, M, D) {
    const n = HI - LO + 1, x = new Float32Array(n), R = squash(A);
    for (let it = 0; it < 40; it++) for (let j = 0; j < n; j++) {
      const d = D[j]; let g = 0; for (let h = 0; h < d.i.length; h++) g += d.v[h] * (R[d.i[h]] || 0);
      const nx = Math.max(0, x[j] + (g - M.l1) / d.n), df = nx - x[j]; if (!df) continue;
      x[j] = nx; for (let h = 0; h < d.i.length; h++) if (d.i[h] < TOP) R[d.i[h]] -= df * d.v[h];
    }
    let xm = 1e-9; for (const v of x) if (v > xm) xm = v;
    const found = []; for (let j = 0; j < n; j++) if (x[j] > xm * M.th && A[LO + j]) found.push({ midi: LO + j, s: x[j] / xm });
    return found;
  }
  // How far the instrument sits from A=440, in semitones (-.5 to .5), from the strongest partials.
  function tuningVector(mag, sr) {
    let x = 0, y = 0, mx = 0; const a = Math.floor(150 * N / sr), b = Math.min(mag.length - 2, Math.ceil(1200 * N / sr));
    for (let i = a; i < b; i++) if (mag[i] > mx) mx = mag[i];
    for (let i = a; i < b; i++) if (mag[i] > mx * .1 && mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) {
      const l = Math.log(mag[i - 1] + 1e-9), c = Math.log(mag[i] + 1e-9), h = Math.log(mag[i + 1] + 1e-9), d = .5 * (l - h) / (l - 2 * c + h || 1);
      const m = 69 + 12 * Math.log2((i + d) * sr / N / 440), ph = 2 * Math.PI * (m - Math.round(m)); x += mag[i] * Math.cos(ph); y += mag[i] * Math.sin(ph);
    }
    return [x, y];
  }
  const tuneOf = (x, y) => x || y ? Math.atan2(y, x) / (2 * Math.PI) : 0;
  function tuning(buf, sr) {
    let x = 0, y = 0; const n = 24;
    for (let i = 0; i < n; i++) { const v = tuningVector(spectrum(buf, Math.floor(Math.max(0, buf.length - N) * i / n)), sr); x += v[0]; y += v[1]; }
    return tuneOf(x, y);
  }
  function notes(buf, off, sr, tune = 0) {
    let e = 0; const end = Math.min(buf.length, off + N);
    for (let i = off; i < end; i++) e += buf[i] * buf[i];
    const rms = Math.sqrt(e / N); if (rms < .00012) return { rms, notes: [] };
    const mag = spectrum(buf, off), top = TOP, A = new Float32Array(top);
    for (let m = LO; m < top; m++) {
      const f = 440 * 2 ** ((m - 69 + tune) / 12) * N / sr; if (f * 1.03 > mag.length - 2) break;
      const a = Math.max(1, Math.round(f * .9805)), b = Math.max(a, Math.round(f * 1.0198)); let v = 0;
      // only real spectral peaks count, so a neighbour's skirt is not read as a note
      for (let i = a; i <= b; i++) if (mag[i] >= mag[i - 1] && mag[i] >= mag[i + 1] && mag[i] > v) v = mag[i];
      A[m] = v;
    }
    // Silence is judged by whether tones stand out from the background, not by loudness,
    // because phone microphones record very quietly.
    const lo = Math.round(70 * N / sr), band = mag.slice(lo, Math.round(2500 * N / sr)).sort(), mid = band[band.length >> 1];
    let pk = 0; for (const v of A) if (v > pk) pk = v;
    if (pk < mid * 9) return { rms, notes: [], mag };
    const M = model || flat(); if (!D0) D0 = dictOf(M);
    const found = decode(A, M, D0);
    return { rms, notes: found, mag, A };
  }
  function toChroma(ns, M = model || P) {
    const c = new Float32Array(12); let bass = -1, lo = 999;
    for (const n of ns) { c[n.midi % 12] = Math.max(c[n.midi % 12], Math.min(1, n.s ** P.cp * M.gain)); if (n.s > M.bass && n.midi < lo) { lo = n.midi; bass = n.midi % 12; } }
    return { chroma: c, bass };
  }
  // Whole recording: score every frame, then take the best path that does not change chord for noise.
  async function transcribe(buf, sr, rootless, onProgress) {
    const hop = Math.round(sr * .2), T = Math.max(1, Math.ceil((buf.length - N / 2) / hop)), S = TPL.length;
    const tune = tuning(buf, sr); let prev = new Float32Array(S + 1); const back = [], raw = [], PEN = 3.2;
    for (let t = 0; t < T; t++) {
      const r = notes(buf, t * hop, sr, tune), c = toChroma(r.notes); raw.push(c.bass);
      const em = new Float32Array(S + 1); em.set(scoreAll(c.chroma, c.bass, rootless));
      em[S] = r.notes.length < 2 ? 3 : .3;
      let bi = 0; for (let i = 1; i <= S; i++) if (prev[i] > prev[bi]) bi = i;
      const cur = new Float32Array(S + 1), bk = new Int16Array(S + 1), jump = prev[bi] - PEN;
      for (let i = 0; i <= S; i++) { if (prev[i] >= jump) { cur[i] = prev[i] + em[i]; bk[i] = i; } else { cur[i] = jump + em[i]; bk[i] = bi; } }
      back.push(bk); prev = cur;
      if (t % 12 === 0) { onProgress && onProgress(t / T); await new Promise(r => setTimeout(r)); }
    }
    let k = 0; for (let i = 1; i <= S; i++) if (prev[i] > prev[k]) k = i;
    const path = Array(T); for (let t = T - 1; t >= 0; t--) { path[t] = k; k = back[t][k]; }
    const out = [];
    for (let t = 0; t < T; t++) {
      if (path[t] === S || (t && path[t] === path[t - 1])) continue;
      let e = t; while (e + 1 < T && path[e + 1] === path[t]) e++;
      if (e - t < 1) continue;
      const cnt = {}; for (let i = t; i <= e; i++) cnt[raw[i]] = (cnt[raw[i]] || 0) + 1;
      const bass = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], tp = TPL[path[t]];
      const last = out[out.length - 1];
      if (last && last.root === tp.root && last.q === tp.q) continue;
      // a frame starts sounding about half a window in
      out.push({ root: tp.root, q: tp.q, bass, t: t ? t * hop / sr + N / sr * .5 : 0 });
    }
    return out;
  }

  // Live listening. Feed it one frame at a time; it answers with the notes heard now and, once
  // a chord has settled, what to do: 'new' chord, or 'fix' the reading of the one still ringing.
  function Live() {
    let acc = null, frames = 0, last = '', run = 0, out = null, prev = 0, quiet = 0, tx = 0, ty = 0;
    return (buf, sr, rootless) => {
      const f = notes(buf, 0, sr, tuneOf(tx, ty)), res = { rms: f.rms, heard: [] };
      if (!f.notes.length) { if (++quiet > 3) { acc = null; frames = run = 0; last = ''; out = null; prev = 0; } return res; }
      quiet = 0; const v = tuningVector(f.mag, sr), nm = Math.hypot(v[0], v[1]) || 1; tx = tx * .95 + v[0] / nm; ty = ty * .95 + v[1] / nm;
      const c = toChroma(f.notes); res.heard = f.notes.map(n => n.midi);
      // a clear rise in level is a new strum
      if (prev && f.rms > prev * 1.35) { acc = null; frames = run = 0; last = ''; if (out) out.old = true; }
      prev = prev && f.rms < prev ? prev * .8 + f.rms * .2 : f.rms;
      const s = scoreAll(c.chroma, c.bass, rootless);
      if (!acc) acc = s; else for (let i = 0; i < s.length; i++) acc[i] = acc[i] * .75 + s[i];
      frames++; if (c.chroma.filter(x => x > .3).length < 3) { run = 0; return res; }
      let b = 0; for (let i = 1; i < acc.length; i++) if (acc[i] > acc[b]) b = i;
      const id = TPL[b].root + TPL[b].q; run = id === last ? run + 1 : 1; last = id;
      const w = (1 - .75 ** Math.min(frames, 30)) / .25; if (acc[b] / w < .9) return res;
      const same = out && out.root === TPL[b].root;
      if (out && out.id === id) { if (run >= 3) out.old = false; return res; }
      if (run < (out && !out.old ? 6 : 4)) return res;
      const seen = new Set(), list = [];
      for (const k of [...acc.keys()].sort((x, y) => acc[y] - acc[x])) { const t = TPL[k]; if (seen.has(t.root)) continue; seen.add(t.root); list.push({ root: t.root, q: t.q, bass: c.bass }); if (list.length === 4) break; }
      res.type = same && !out.old ? 'fix' : 'new'; res.list = list; out = { id, root: TPL[b].root, old: false }; return res;
    };
  }

  /* ---------- calibration ---------- */
  // The player strums grips we name, so the true notes are known and the mapping can be learned backwards.
  const LESSONS = [['Em', [0, 2, 2, 0, 0, 0]], ['C', [-1, 3, 2, 0, 1, 0]], ['G', [3, 2, 0, 0, 0, 3]], ['Am', [-1, 0, 2, 2, 1, 0]], ['D', [-1, -1, 0, 2, 3, 2]], ['Am7', [5, -1, 5, 5, 5, -1]], ['D7', [-1, 5, 4, 5, 3, -1]], ['G7', [3, -1, 3, 4, 3, -1]], ['Cmaj7', [-1, 3, 5, 4, 5, -1]], ['Dm7', [-1, 5, 7, 5, 6, 5]], ['Bm7♭5', [-1, 2, 3, 2, 3, -1]], ['F♯dim7', [2, -1, 1, 2, 1, -1]], ['C9', [-1, 3, 2, 3, 3, -1]], ['G13', [3, -1, 3, 4, 5, -1]], ['Dm9', [-1, 5, 3, 5, 5, -1]], ['Fmaj7', [-1, 8, 10, 9, 10, 8]]];
  // Compare what was played with the grip we asked for, also moved up or down the neck.
  function placed(frames, midis) {
    const fit = sh => { const v = new Float32Array(TOP); for (const m of midis) for (let h = 0; h < 8; h++) { const k = m + sh + OFF[h]; if (k >= LO && k < TOP) v[k] = Math.max(v[k], .75 ** h); }
      let t = 0; for (const A of frames) { const y = squash(A); let a = 0, b = 0, c = 0; for (let i = LO; i < TOP; i++) { a += y[i] * v[i]; b += y[i] * y[i]; c += v[i] * v[i]; } t += a / Math.sqrt(b * c); } return t / frames.length; };
    let best = 0, bv = fit(0); const zero = bv; for (let sh = -7; sh <= 5; sh++) { const f = fit(sh); if (f > bv) { bv = f; best = sh; } }
    return { shift: bv - zero > .08 ? best : 0, fit: bv };
  }
  // How much sound lies between the notes: near 0 for a ringing guitar, high for noise or talking.
  const clutter = A => { const v = squash(A).slice(40, 100).sort(); return v[30] ** (1 / P.pow); };
  // samples: [{ midis, frames: [A, ...] }]
  const C = { it: 40, lh: 1, le: .1, sm: .3, ph: 1, first: 12 };
  function learn(samples) {
    const M = flat(), w0 = M.hw.slice(), obs = [];
    for (const s of samples) for (const A of s.frames) obs.push({ Y: squash(A), m: s.midis, x: s.midis.map(() => .5) });
    for (let it = 0; it < C.it; it++) {
      const hn = w0.map(() => 0), hd = w0.map(() => 0), en = Array(KN).fill(0), ed = Array(KN).fill(0), g = Float32Array.from({ length: TOP }, (_, k) => k < LO ? 1 : eqAt(M.eq, k));
      for (const o of obs) {
        const pr = new Float32Array(TOP), each = (j, f) => { for (let h = 0; h < HN; h++) { const k = o.m[j] + OFF[h]; if (k < TOP) f(h, k, M.hw[h] * g[k]); } };
        o.m.forEach((_, j) => each(j, (h, k, w) => pr[k] += o.x[j] * w));
        for (let q = 0; q < 6; q++) o.m.forEach((_, j) => { let a = 0, b = 1e-6; each(j, (h, k, w) => { a += w * (o.Y[k] - pr[k]); b += w * w; }); const nx = Math.max(.02, o.x[j] + a / b), d = nx - o.x[j]; o.x[j] = nx; each(j, (h, k, w) => pr[k] += d * w); });
        o.m.forEach((_, j) => each(j, (h, k, w) => { const c = o.x[j] * g[k]; hn[h] += c * (o.Y[k] - pr[k] + c * M.hw[h]); hd[h] += c * c; }));
        for (let k = LO; k < TOP; k++) if (pr[k] > .01) { const p = Math.min(KN - 1.001, (k - LO) / (TOP - LO) * (KN - 1)), i = Math.floor(p), b = pr[k] / g[k]; for (const [q, u] of [[i, 1 - p + i], [i + 1, p - i]]) { en[q] += u * b * o.Y[k]; ed[q] += u * b * b; } }
      }
      const L = obs.length * C.lh, Le = obs.length * C.le, Ls = obs.length * C.sm;
      if (it >= C.first) for (let h = 0; h < HN; h++) M.hw[h] = Math.min(3, Math.max(.01, (hn[h] + L * w0[h]) / (hd[h] + L)));
      const f = M.hw[0]; M.hw = M.hw.map(v => v / f);
      // each register is pulled towards its neighbours, so one odd string cannot bend the curve
      for (let z = 0; z < 4; z++) for (let q = 0; q < KN; q++) { const nb = [M.eq[q - 1], M.eq[q + 1]].filter(v => v !== undefined); M.eq[q] = Math.min(6, Math.max(.05, (en[q] + Le + Ls * nb.reduce((a, b) => a + b)) / (ed[q] + Le + Ls * nb.length))); }
      const mean = M.eq.reduce((a, b) => a + b) / KN; M.eq = M.eq.map(v => v / mean);
    }
    return M;
  }
  function judge(frames, M, D, ref) {
    const acc = new Float32Array(TPL.length);
    for (const A of frames) { const c = toChroma(decode(A, M, D), M), s = scoreAll(c.chroma, c.bass, false); for (let i = 0; i < s.length; i++) acc[i] += s[i] / frames.length; }
    let b = 0, right = -9, other = -9; for (let i = 0; i < acc.length; i++) { if (acc[i] > acc[b]) b = i; if (TPL[i].root === ref.root && TPL[i].q === ref.q) right = acc[i]; else if (acc[i] > other) other = acc[i]; }
    return { hit: TPL[b].root === ref.root && TPL[b].q === ref.q, got: TPL[b], margin: Math.max(-1.5, Math.min(1, right - other)) };
  }
  // Every chord is judged by a model that never heard that chord, so the score is honest.
  function calibrate(samples) {
    const refs = samples.map(s => fromNotes(s.midis)[0]), base = flat(), D = dictOf(base);
    const before = samples.map((s, i) => judge(s.frames, base, D, refs[i]));
    const folds = samples.map((_, i) => learn(samples.filter((_, j) => j !== i))), fd = folds.map(dictOf);
    const val = (js, pen) => js.reduce((a, j) => a + (j.hit ? 1 : 0) + .5 * j.margin, 0) - pen;
    let best = null;
    for (const th of [.1, .15, .22, .3]) for (const l1 of [.05, .2, .4]) for (const gain of [1, 1.3, 1.7]) {
      const o = { th, l1, gain }, js = samples.map((s, i) => judge(s.frames, { ...folds[i], ...o }, fd[i], refs[i]));
      const v = val(js, C.ph * (Math.abs(Math.log2(th / P.th)) * 2 + (l1 !== P.l1) + Math.abs(gain - P.gain) * 2)); if (!best || v > best.v) best = { v, o, js };
    }
    const hits = a => a.filter(j => j.hit).length, better = best.v > val(before, 0) + .1;
    return { model: better ? { ...learn(samples), ...best.o } : null, before: hits(before), after: better ? hits(best.js) : hits(before), n: samples.length, rows: samples.map((s, i) => ({ ref: refs[i], before: before[i].got, after: (better ? best.js : before)[i].got })) };
  }

  /* ---------- names ---------- */
  const FL = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'], SH = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const sharpKey = k => k && [7, 2, 9, 4, 11].includes(k.minor ? mod(k.root + 3) : k.root);
  const pc = (p, k, q) => (q === 'dim7' || (sharpKey(k) && q !== 'd7s11') ? SH : FL)[p];
  const name = (c, k, slash) => pc(c.root, k, c.q) + Q[c.q][0] + (slash && c.bass >= 0 && c.bass !== c.root && pcs(c).includes(c.bass) ? '/' + pc(c.bass, k) : '');
  const keyName = k => pc(k.root, k) + (k.minor ? ' minor' : ' major');
  const DEG = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
  function roman(c, k) {
    let d = DEG[mod(c.root - k.root)]; const f = fam(c);
    if (c.q === 'dim7') d = { '♭II': '♯I', '♭III': '♯II', '♭VI': '♯V' }[d] || d;
    if (k.minor) d = ({ '♭III': 'III', '♭VI': 'VI', '♭VII': 'VII' })[d] || d;
    if (f === 'min' || f === 'hdim' || f === 'dim') d = d.replace(/[IV]+/, x => x.toLowerCase());
    return d + ({ hdim: 'ø7', dim7: '°7', dim: '°', m: '', m7: '7', m9: '9', m11: '11' }[c.q] ?? Q[c.q][0]);
  }
  function parse(txt) {
    const m = txt.trim().replace(/♭/g, 'b').replace(/♯/g, '#').match(/^([A-Ga-g])([#b]?)([^/]*)(?:\/(9|[A-Ga-g][#b]?))?$/); if (!m) return null;
    const L = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, p = (a, b) => mod(L[a.toUpperCase()] + (b === '#' ? 1 : b === 'b' ? -1 : 0));
    let s = m[3].replace(/[()\s,]/g, ''); if (m[4] === '9') s += '/9';
    s = s.replace(/^(Δ7?|M7|Maj7|ma7|j7)/, 'maj7').replace(/^(M9|ma9)/, 'maj9').replace(/^(-|min|mi(?!n))/, 'm').replace(/^(ø7?|m7-5|m7b5)$/, 'hdim').replace(/^(°7|o7)$/, 'dim7').replace(/^(°|o)$/, 'dim');
    const map = { '': 'maj', maj: 'maj', M: 'maj', maj7: 'maj7', maj9: 'maj9', 'maj7#11': 'maj7s11', '6': 'six', '6/9': 'six9', '69': 'six9', m: 'm', m7: 'm7', m9: 'm9', m11: 'm11', m6: 'm6', mmaj7: 'mmaj7', mM7: 'mmaj7', '7': 'd7', '9': 'd9', '13': 'd13', '7b9': 'd7b9', '7#9': 'd7s9', '7#11': 'd7s11', '7#5': 'd7s5', '7+': 'd7s5', '+7': 'd7s5', '7alt': 'alt', alt: 'alt', '7sus4': 'd7sus', '7sus': 'd7sus', '9sus4': 'd9sus', '9sus': 'd9sus', sus4: 'sus', sus: 'sus', hdim: 'hdim', dim7: 'dim7', dim: 'dim', '+': 'aug', aug: 'aug' };
    const q = map[s]; if (!q) return null; const root = p(m[1], m[2]);
    return { root, q, bass: m[4] && m[4] !== '9' ? p(m[4][0], m[4][1]) : root };
  }

  /* ---------- key ---------- */
  function findKey(prog) {
    if (!prog.length) return { root: 0, minor: false };
    const cs = prog.slice(-10); let best = null;
    for (let r = 0; r < 12; r++) for (const minor of [false, true]) {
      const sc = new Set((minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11]).map(i => (r + i) % 12)); let s = 0;
      cs.forEach((c, i) => {
        const w = .5 + .5 * (i + 1) / cs.length, d = mod(c.root - r), f = fam(c), p = pcs(c);
        s += w * p.filter(x => sc.has(x)).length / p.length;
        if (d === 0 && f === (minor ? 'min' : 'maj')) s += w * .55 + (i === 0 ? .25 : 0);
        if (d === 7 && (f === 'dom' || f === 'sus')) s += w * .4;
        if (d === 2 && f === (minor ? 'hdim' : 'min')) s += w * .3;
        // blues: I7 and IV7 are both home territory
        if (!minor && d === 0 && f === 'dom' && cs.some(x => mod(x.root - r) === 5 && fam(x) === 'dom') && fam(cs[0]) === 'dom' && cs[0].root === r) s += w * 1.3;
        const n = cs[i + 1]; if (!n) return;
        const nd = mod(n.root - r), nf = fam(n);
        if (d === 7 && f === 'dom' && nd === 0 && nf === (minor ? 'min' : 'maj')) s += w * 1.1;
        if (d === 2 && nd === 7 && nf === 'dom' && f === (minor ? 'hdim' : 'min')) s += w * .7;
      });
      if (!best || s > best.s + 1e-6) best = { root: r, minor, s };
    }
    return { root: best.root, minor: best.minor };
  }

  /* ---------- what next ---------- */
  // tag: home (resolves), move (functional), color (reharmonisation), out (leaves the key)
  function suggest(prog, key, n = 6) {
    const k = key.root, out = [], add = (root, q, w, tag, why) => out.push({ root: mod(root), q, w, tag, why });
    const tonicQ = key.minor ? 'm6' : 'maj9';
    if (!prog.length) {
      add(k, tonicQ, 5, 'home', 'Start at home.');
      add(k + 2, key.minor ? 'hdim' : 'm9', 4, 'move', 'Start on the ii and let the ii–V pull you in.');
      add(k + 7, 'd9sus', 3, 'color', 'Open on a floating dominant.'); return out;
    }
    const c = prog[prog.length - 1], pv = prog[prog.length - 2], r = c.root, d = mod(r - k), f = fam(c);
    // the quality a chord on this root would normally have in the key
    const dia = x => { const i = mod(x - k); return key.minor ? { 0: 'm6', 2: 'hdim', 3: 'maj7', 5: 'm7', 7: 'd7b9', 8: 'maj7', 10: 'd7', 11: 'dim7' }[i] : { 0: 'maj9', 2: 'm9', 4: 'm7', 5: 'maj7', 7: 'd13', 9: 'm7', 11: 'hdim' }[i]; };
    const nm = (x, q) => name({ root: mod(x), q }, key);
    if (f === 'dom') {
      const t = r + 5, tq = dia(t) || 'maj7';
      const altered = ['d7b9', 'd7s9', 'd7s5', 'alt', 'aug'].includes(c.q);
      if (d === 10 && !key.minor) add(k, 'maj9', 9.5, 'home', 'Backdoor resolution: ♭VII7 slides up a whole step to I.');
      if (d === 1) add(k, tonicQ, 9.5, 'home', 'The tritone sub falls a half step home.');
      if (!key.minor && d === 0) { add(k + 5, 'd9', 10.5, 'move', 'To the IV7, the first big move of a blues.'); add(k + 7, 'd13', 7, 'move', 'Jump to the V and turn it around.'); }
      if (!key.minor && d === 5) { add(k, 'd13', 10.5, 'home', 'Back to the I7, as in bar 7 of a blues.'); add(k + 6, 'dim7', 9, 'color', '♯IV°7: bass climbs a half step on its way back to I.'); }
      add(t, tq, mod(t - k) === 0 ? 10 : 8.5, mod(t - k) === 0 ? 'home' : 'move', mod(t - k) === 0 ? 'V resolves to I. The 7th falls by step onto the new 3rd.' : 'Resolve down a fifth, the strongest pull in jazz.');
      if (Q[tq][1] !== 'dom') add(t, 'd13', 6, 'move', 'Keep the dominants falling in fifths, like a rhythm changes bridge.');
      if (d === 7) {
        add(k + (key.minor ? 8 : 9), key.minor ? 'maj7' : 'm9', 6.5, 'move', 'Deceptive: the ear expects I and gets its shadow.');
        if (!key.minor) add(k + 4, 'm7', 5.5, 'move', 'Land on iii instead of I. Same feel, and it keeps moving.');
        add(k, key.minor ? 'maj7' : 'm9', 4, 'out', key.minor ? 'Picardy lift: resolve to the bright tonic.' : 'Resolve to the minor tonic for a sudden shade.');
      }
      if (d !== 1) add(r + 6, 'd7s11', 5.8, 'color', 'Tritone sub: same 3rd and 7th, new bass note a half step above the target.');
      if (!altered) add(r, 'alt', 5, 'color', 'Stay, but tighten it with altered tensions before you resolve.');
      add(r + 1, 'dim7', 3.4, 'color', 'Bass climbs a half step, deceptive and bluesy.');
    } else if (f === 'sus') {
      add(r, 'd13', 9, 'move', 'Let the 4th fall to the 3rd: the sus becomes a dominant.');
      add(r + 5, dia(r + 5) || 'maj9', 8, mod(r + 5 - k) ? 'move' : 'home', 'Skip the third and resolve straight away.');
      add(r, 'd7b9', 6.5, 'color', 'Release the sus into a darker dominant.');
      add(r + 3, 'd9sus', 5, 'out', 'Move the sus up a minor third, modal style.');
      add(r - 2, 'd9sus', 4.5, 'out', 'Parallel sus a whole step down.');
    } else if (f === 'hdim') {
      add(r + 5, 'd7b9', 10, 'move', 'Minor ii–V: only a couple of notes have to move.');
      add(r + 5, 'alt', 8, 'color', 'The same V with every tension bent.');
      add(r - 1, 'd7s11', 6.5, 'color', 'Tritone sub for the V: chromatic bass down.');
      if (d === 6) add(k + 5, 'm6', 7, 'color', 'Bass walks down from ♯IV to the minor iv.');
      add(r, 'dim7', 4, 'color', 'Lower the 7th: now it can resolve four ways.');
      add(r - 2, 'm6', 4.2, 'out', 'Step down to the minor chord it was preparing.');
    } else if (f === 'dim') {
      add(r + 1, dia(r + 1) || 'm7', 10, mod(r + 1 - k) ? 'move' : 'home', 'Leading tone chord: the bass resolves up a half step.');
      add(r - 1, dia(r - 1) || 'm7', 7, mod(r - 1 - k) ? 'move' : 'home', 'Use it as a passing chord downwards.');
      add(r - 4, 'd7b9', 6.5, 'color', 'It was a rootless 7♭9 all along: put the root under it.');
      add(r, dia(r) || 'maj7', 5, 'color', 'Common-tone resolution: the bass stays still.');
      add(r + 3, 'dim7', 4, 'color', 'Same notes, up a minor third. Good for a run.');
    } else if (f === 'min') {
      const isI = key.minor && d === 0;
      if (isI) {
        add(k + 5, 'm7', 7.6, 'move', 'To the iv, the minor blues move.');
        add(k + 2, 'hdim', 8, 'move', 'Set up a minor ii–V back home.');
        add(k + 8, 'd7s11', 6.8, 'color', '♭VI7 leans on the V from a half step above.');
        add(k + 3, 'maj7', 6, 'move', 'Brighten into the relative major.');
        if (c.q !== 'mmaj7') add(k, 'mmaj7', 5.5, 'color', 'Line cliché: hold the chord and let one voice crawl down from the root.');
        add(k + 10, 'd7', 5, 'move', 'Begin the walk down: i, VII, VI, V.');
      } else {
        const v = r + 5, isV = mod(v - k) === 7;
        if (!key.minor && d === 5) { add(k + 10, 'd9', 9.5, 'color', 'Minor iv to ♭VII7: the backdoor ii–V.'); add(k, 'maj9', 8, 'home', 'Minor plagal cadence. Soft landing.'); add(k + 4, 'm7', 5.5, 'move', 'Bass slips down a half step to iii.'); }
        if (!key.minor && d === 4) { add(k + 9, 'd7b9', 9.5, 'move', 'iii–VI7: the turnaround back to ii.'); add(k + 3, 'dim7', 8, 'color', 'Passing diminished on the way down to ii.'); add(k + 9, 'm7', 7.5, 'move', 'Diatonic: iii to vi.'); add(k + 3, 'd7s11', 5, 'color', 'Tritone sub of VI7: chromatic bass into ii.'); }
        if (!key.minor && d === 9) { add(k + 2, 'm9', 9.5, 'move', 'vi to ii: the next step of the turnaround.'); add(k + 2, 'd9', 7, 'move', 'II7, a brighter setup for the V.'); }
        if (key.minor && d === 5) { add(k + 2, 'hdim', 8.5, 'move', 'Drop into the minor ii–V.'); add(k, 'm6', 7.5, 'home', 'Minor plagal: straight back home.'); }
        add(v, key.minor && isV ? 'd7b9' : 'd13', isV ? 10 : 6.6, isV ? 'move' : 'out', isV ? 'ii–V. The 7th drops a half step and becomes the 3rd.' : 'Hear it as a ii and give it its V.');
        add(r - 1, 'd7s11', isV ? 7.5 : 4.6, 'color', 'Tritone sub for its V: bass falls by half step.');
        if (isV) { add(v, 'd9sus', 7, 'color', 'Hold the ii over the V bass: open and modern.'); if (!key.minor) { add(k + 1, 'maj7', 4.4, 'out', '♭IImaj7: a glowing half step above home.'); add(k + 4, 'm7', 5.6, 'move', 'Walk up in steps: ii to iii.'); } }
        add(r + 1, 'm7', 3.2, 'out', 'Side-slip a half step up, then slide back.');
      }
    } else {
      if (d === 0) {
        add(k + 9, key.minor ? 'hdim' : 'd7b9', 8.5, 'move', 'Start the turnaround: this chord pulls into ii.');
        add(k + 9, 'm7', 8, 'move', 'I to vi: mostly shared notes, gentle motion.');
        add(k + 2, 'm9', 8.2, 'move', 'Straight into a ii–V.');
        add(k + 1, 'dim7', 7.4, 'color', 'Passing diminished: bass climbs chromatically to ii.');
        add(k + 5, 'maj7', 7, 'move', 'Open up to IV.');
        add(k, 'm7', 5.4, 'out', 'Turn I minor and it becomes the ii of a new key a whole step down.');
        add(k + 3, 'd13', 5, 'out', 'Coltrane move: up a minor third, then down a fifth to a new centre.');
        add(k + 5, 'm6', 5.2, 'color', 'Borrow the minor iv for a wistful turn.');
      } else {
        if (!key.minor && d === 5) { add(k + 5, 'm6', 8.6, 'color', 'IV turns minor: its 3rd falls a half step, and the mood goes with it.'); add(k + 6, 'dim7', 8, 'color', '♯IV°7, the blues and gospel climb back to I.'); add(k + 4, 'm7', 8.2, 'move', 'Step down to iii and begin iii–VI–ii–V.'); add(k + 10, 'd9', 7, 'color', 'Backdoor dominant, on its way home.'); }
        if (key.minor) { add(k + 2, 'hdim', 8.5, 'move', 'Back towards the minor ii–V.'); add(r + 5, dia(r + 5) || 'maj7', 7.5, 'move', 'Keep falling through the cycle of fifths.'); }
        add(k + 2, key.minor ? 'hdim' : 'm9', 7.2, 'move', 'Find the ii and head home.');
        add(k + 7, key.minor ? 'd7b9' : 'd9sus', 6.8, 'move', 'Go to the V and build expectation.');
        add(k, tonicQ, 6.4, 'home', 'Back to the tonic.');
        add(r, 'maj7s11', 4.5, 'color', 'Stay and add the ♯11 for a Lydian glow.');
        add(r + 5, 'maj7', 4, 'out', 'Another major seventh a fourth up, floating.');
      }
    }
    const seen = new Set([c.root + c.q]), res = [];
    out.sort((a, b) => b.w - a.w).forEach(s => {
      if (seen.has(s.root + s.q)) return; seen.add(s.root + s.q);
      if (pv && pv.root === s.root && fam(pv) === fam(s) && s.tag !== 'home') s.w -= 2;
      s.shared = pcs(s).filter(x => pcs(c).includes(x)); res.push(s);
    });
    res.sort((a, b) => b.w - a.w); const pick = res.slice(0, n);
    // always leave at least one adventurous option on the table
    if (!pick.some(s => s.tag === 'out')) { const o = res.slice(n).find(s => s.tag === 'out'); if (o) pick[pick.length - 1] = o; }
    return pick;
  }

  // Left hand root, right hand guide tones and colour, as close as possible to the last voicing.
  function voice(c, prev) {
    const iv = Object.keys(Q[c.q][2]).map(Number).filter(i => i), w = Q[c.q][2];
    if (iv.length > 4) iv.splice(iv.indexOf(iv.slice().sort((a, b) => w[a] - w[b])[0]), 1);
    const P = iv.map(i => mod(c.root + i)), bass = 48 + c.root - (c.root > 7 ? 12 : 0);
    const target = prev && prev.length > 1 ? prev.slice(1).reduce((a, b) => a + b) / (prev.length - 1) : 64;
    let best, bc = 1e9;
    for (let s = 0; s < P.length; s++) for (const base of [48, 60]) {
      const o = [...P].sort((a, b) => a - b), rot = o.slice(s).concat(o.slice(0, s).map(x => x + 12)).map(x => x + base);
      if (rot[0] <= bass || rot[0] < 52 || rot[rot.length - 1] > 79) continue;
      let cost = Math.abs(rot.reduce((a, b) => a + b) / rot.length - target);
      if (rot[1] - rot[0] === 1) cost += .5; if (rot[rot.length - 1] - rot[rot.length - 2] === 1) cost += 2;
      if (cost < bc) { bc = cost; best = rot; }
    }
    return [bass, ...(best || P.map(p => p + 60).sort((a, b) => a - b))];
  }
  /* ---------- guitar ---------- */
  const OPEN = [40, 45, 50, 55, 59, 64];
  const SETS = [[0, 2, 3], [0, 2, 3, 4], [0, 1, 2, 3], [1, 2, 3, 4], [1, 2, 3], [1, 3, 4, 5], [1, 2, 3, 4, 5], [2, 3, 4, 5]];
  const cache = {};
  function grips(c) {
    const id = c.root + c.q; if (cache[id]) return cache[id];
    const w = Q[c.q][2], res = []; let need = Object.keys(w).map(Number).filter(i => w[i] >= .6);
    const run = () => {
      for (const set of SETS) for (let f = 0; f <= 12; f++) {
        if (mod(OPEN[set[0]] + f) !== c.root) continue;
        const rec = (k, g) => {
          if (k === set.length) {
            const iv = new Set(set.map(s => mod(OPEN[s] + g[s] - c.root))); if (!need.every(i => iv.has(i))) return;
            const fr = set.map(s => g[s]), pos = fr.filter(Boolean), lo = pos.length ? Math.min(...pos) : 0, hi = pos.length ? Math.max(...pos) : 0;
            if (hi - lo > (lo >= 5 ? 4 : 3) || (fr.includes(0) && hi > 4)) return;
            const barre = pos.filter(x => x === lo).length;
            // a barre cannot cover an open string
            const fingers = barre > 1 && !fr.includes(0) ? 1 + pos.length - barre : pos.length; if (fingers > 4) return;
            const skip = set[1] - set[0] - 1, dbl = set.length - iv.size;
            res.push({ frets: g.slice(), pos: lo, top: OPEN[set[set.length - 1]] + fr[fr.length - 1], cost: (hi - lo) * .5 + fingers * .25 + skip * .2 + dbl * .5 + (hi > 12 ? 3 : 0) });
            return;
          }
          const s = set[k];
          for (let x = Math.max(0, f - 4); x <= f + 4; x++) if (w[mod(OPEN[s] + x - c.root)]) { g[s] = x; rec(k + 1, g); g[s] = -1; }
        };
        const g = [-1, -1, -1, -1, -1, -1]; g[set[0]] = f; rec(1, g);
      }
    };
    run();
    while (!res.length && need.length > 2) { need = need.slice().sort((a, b) => w[b] - w[a]).slice(0, -1); run(); }
    return cache[id] = res;
  }
  const midi = g => g.map((f, s) => f < 0 ? -1 : OPEN[s] + f).filter(m => m >= 0);
  // The easiest grip near the last one, with the top voice moving as little as possible.
  function grip(c, prev) {
    let best, bc = 1e9, pp = 5, pt = 0; if (prev) { const f = prev.filter(x => x > 0); pp = f.length ? Math.min(...f) : 1; pt = Math.max(...midi(prev)); }
    for (const g of grips(c)) { const v = g.cost + Math.abs(g.pos - pp) * (prev ? .55 : .3) + (pt ? Math.abs(g.top - pt) * .22 : 0); if (v < bc) { bc = v; best = g; } }
    return best ? best.frets.slice() : [-1, -1, -1, -1, -1, -1];
  }
  const E = { placed, clutter, C, LESSONS, calibrate, setModel, spectrum, Live, P, OPEN, grips, grip, midi, tuningVector, tuneOf, tuning, Q, N, fam, pcs, pc, name, keyName, roman, parse, findKey, suggest, voice, identify, fromNotes, notes, toChroma, transcribe };
  g.Jazz = E; if (typeof module !== 'undefined') module.exports = E;
})(typeof self !== 'undefined' ? self : globalThis);

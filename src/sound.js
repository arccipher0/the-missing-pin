/* The Missing Pin | An instrument made of 31 damped steel tongues.
   The synthesis has no transport. Every call to pluck() is one physical release.
   Buffers hold isolated resonances, never a bar, a chord or a recorded sound. */
(() => {
  "use strict";
  const pitches = [
    55, 57, 62, 64, 65, 67, 68, 69, 71, 72, 74, 76, 77, 79, 80, 81, 83, 84, 86,
    87, 88, 89, 90, 91, 92, 93, 95, 96, 98, 100, 101,
  ];
  const names = [
    "C",
    "C♯",
    "D",
    "D♯",
    "E",
    "F",
    "F♯",
    "G",
    "G♯",
    "A",
    "A♯",
    "B",
  ];
  const TAU = 2 * Math.PI;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const pitch = (lane) => pitches[clamp(Math.round(lane), -15, 15) + 15];
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const seed = (n) => () =>
    (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  // Closed-form start followed by a two-pole modal recurrence. Q falls as
  // the tongue gets shorter. Nothing here advances with display frames.
  function mode(a, sr, freq, amplitude, tau, phase = 0, offset = 0) {
    if (freq >= 0.466 * sr || amplitude === 0) return;
    const w = (TAU * freq) / sr,
      d = Math.exp(-1 / (sr * tau)),
      a1 = 2 * d * Math.cos(w),
      a2 = d * d;
    const start = Math.floor(sr * offset),
      end = Math.min(a.length, start + Math.ceil(8.3 * tau * sr));
    let y = amplitude * Math.sin(phase),
      prev = (amplitude * Math.sin(phase - w)) / d;
    for (let i = start; i < end; i++) {
      a[i] += y;
      const ny = a1 * y - a2 * prev;
      prev = y;
      y = ny;
    }
  }
  function scrape(a, sr, rng, level, tau, delay = 0, cut = 0.54) {
    let body = 0,
      edge = 0,
      power = level;
    const end = Math.min(a.length, Math.floor((tau * 8 + delay) * sr));
    const d = Math.exp(-1 / (tau * sr));
    for (let i = Math.floor(sr * delay); i < end; i++) {
      const n = rng();
      body += 0.06 * (n - body);
      edge += cut * (n - edge);
      a[i] += (edge - body) * power;
      power *= d;
    }
  }
  function taper(a, sr, attack) {
    const rise = Math.round(sr * attack),
      fall = Math.round(sr * 0.013);
    for (let i = 0; i < rise; i++)
      a[i] *= 0.5 - 0.5 * Math.cos((i * Math.PI) / rise);
    for (let i = 0; i < fall; i++) a[a.length - 1 - i] *= i / fall;
  }
  // Enclosure modes couple a pluck to a faint, low knock. Pitch-independent
  // because the screws and sounding board are common to the whole instrument.
  function body(a, sr, k, at = 0) {
    mode(a, sr, 263, k * 0.42, 0.035, 0.2, at);
    mode(a, sr, 423, k * 0.74, 0.03, 0.7, at);
    mode(a, sr, 761, k * 0.5, 0.015, 0.03, at);
    mode(a, sr, 1331, k * 0.27, 0.016, 1.5, at);
    mode(a, sr, 2306, k * 0.17, 0.006, 0.52, at);
  }
  function tongue(ctx, lane) {
    const sr = ctx.sampleRate,
      midi = pitch(lane),
      rng = seed(131119 + 4577 * (15 + lane));
    const nominal = hz(midi),
      f = nominal * 2 ** ((4.35 * rng() + lane * 0.076) / 1200);
    const tau = clamp(
      0.419 * (880 / f) ** 0.32 * (1 + 0.074 * rng()),
      0.185,
      0.63,
    );
    const b = ctx.createBuffer(1, Math.ceil(sr * (8.3 * tau + 0.03)), sr),
      a = b.getChannelData(0);
    const gain =
      0.226 * clamp((880 / f) ** 0.14, 0.745, 1.2) * (1 + 0.026 * rng());
    const phase = 0.55 + 0.28 * rng(),
      split = 1.65 + 0.48 * rng() + f * 0.0014;
    mode(a, sr, f, gain, tau, phase);
    mode(a, sr, f + split, gain * 0.231, tau * 0.81, phase + 0.56);
    mode(a, sr, f * 0.995, gain * 0.068, tau * 1.14, 0.83);
    // Slightly sharpened attack relaxing into the first bending mode.
    mode(a, sr, f * 1.016, gain * 0.19, 0.015, phase + 0.19);
    const foot = f < 440 ? 4.12 + 0.13 * rng() : 6.19 + 0.11 * rng();
    mode(a, sr, f * 2.006, gain * 0.163, 0.093 + tau * 0.12, 0.84);
    mode(a, sr, f * 3.09, gain * 0.093, 0.049, 1.82);
    mode(
      a,
      sr,
      f * foot,
      gain * 0.36 * clamp((675 / f) ** 0.68, 0.29, 1),
      0.023 + tau * 0.09,
      0.29,
    );
    mode(a, sr, f * 17.39, gain * 0.135, 0.016, 0.71);
    mode(a, sr, 3120 + 125 * rng(), 0.048, 0.012, 1.33);
    mode(a, sr, 5860 + 475 * rng(), 0.037, 0.007, 0.39);
    mode(a, sr, 1571 + 95 * rng(), 0.032, 0.009, 2.01);
    // Sympathetic pitches must actually exist on this particular comb.
    for (const n of [-12, 12, 19]) {
      if (pitches.includes(midi + n)) {
        mode(
          a,
          sr,
          hz(midi + n) + 0.37,
          gain * (n === 12 ? 0.059 : 0.039),
          tau * 0.72,
          0,
          0.0032,
        );
      }
    }
    body(a, sr, 0.092);
    const strain = 0.6 + 0.36 * rng();
    const slip = 0.0013 + 0.00065 * rng();
    mode(a, sr, 884 + 60 * rng(), 0.037 * strain, 0.019, 1, slip);
    mode(a, sr, 3770 + 770 * rng(), 0.071 * strain, 0.004, 0.4, slip);
    scrape(a, sr, rng, 0.209 * strain, 0.0015, slip);
    scrape(a, sr, rng, 0.061, 0.013, 0.002, 0.22);
    scrape(a, sr, rng, 0.23, 0.0031);
    scrape(a, sr, rng, 0.032, 0.014, 0.0012, 0.28);
    taper(a, sr, 0.00017);
    return b;
  }
  function mechanism(ctx, kind, variant) {
    const sr = ctx.sampleRate,
      b = ctx.createBuffer(1, Math.ceil(sr * 0.47), sr),
      a = b.getChannelData(0);
    const rng = seed(302377 + 43 * variant + kind.charCodeAt(0));
    function tap(t, k, base, res) {
      body(a, sr, k * 0.54, t);
      scrape(a, sr, rng, k * 0.88, 0.003, t);
      mode(a, sr, base, k * 0.39, res, 0.15, t);
      mode(a, sr, base * 2.618, k * 0.275, res * 0.56, 0.6, t);
      mode(a, sr, base * 4.53, k * 0.21, res * 0.26, 1.1, t);
    }
    if (kind === "tick") {
      tap(0, 0.034, 1470 + variant * 67, 0.009);
    } else if (kind === "seat") {
      tap(0, 0.193, 1129, 0.039);
      tap(0.008, 0.112, 2734, 0.021);
      tap(0.039, 0.055, 1830, 0.024);
      mode(a, sr, 4197, 0.019, 0.079, 1.3);
    } else if (kind === "lift") {
      scrape(a, sr, rng, 0.061, 0.035, 0, 0.23);
      tap(0.022, 0.084, 1900, 0.026);
      tap(0.064, 0.047, 2622, 0.019);
    } else if (kind === "start") {
      tap(0, 0.089, 934, 0.018);
      scrape(a, sr, rng, 0.062, 0.045, 0.008, 0.14);
      tap(0.047, 0.044, 1553, 0.011);
    } else if (kind === "brake") {
      scrape(a, sr, rng, 0.062, 0.019, 0, 0.23);
      tap(0.013, 0.106, 813, 0.027);
      tap(0.028, 0.036, 1516, 0.009);
    }
    taper(a, sr, 0.0002);
    return b;
  }
  // Two independently scattered impulse responses. The short bright taps
  // are the sound reflected by the lid. The quiet tail is the room.
  function chamber(ctx) {
    const sr = ctx.sampleRate,
      ir = ctx.createBuffer(2, Math.ceil(0.79 * sr), sr);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch),
        rng = seed(147409 + ch * 9149);
      for (const [t, u, g] of [
        [1.29, 1.62, 0.109],
        [3.54, 3.17, -0.071],
        [5.92, 6.46, 0.061],
        [11.71, 10.14, 0.063],
        [17.02, 17.59, -0.036],
        [26.28, 28.08, 0.033],
      ]) {
        a[Math.floor((ch ? u : t) * 0.001 * sr)] += g * 1.4;
      }
      const d = Math.exp(-1 / (sr * 0.151)),
        level = 0.0102 * Math.sqrt(48000 / sr);
      let s = 0,
        g = level;
      for (let i = Math.floor(sr * 0.012); i < a.length; i++) {
        s += 0.52 * (rng() - s);
        a[i] += g * s;
        g *= d;
      }
      taper(a, sr, 0.0001);
    }
    return ir;
  }
  class MusicBox {
    constructor(ctx, destination = ctx.destination) {
      this.ctx = ctx;
      this.out = ctx.createGain();
      this.out.connect(destination);
      this.cache = new Map();
      this.spin = 0;
      this.room = ctx.createConvolver();
      this.room.normalize = false;
      this.room.buffer = chamber(ctx);
      this.out.connect(this.room);
      this.room.connect(destination);
      this.lanes = new Map();
      this.live = new Set();
    }
    label(lane) {
      const m = pitch(lane);
      return names[m % 12] + (Math.floor(m / 12) - 1);
    }
    _trigger(key, build, lane, time, velocity) {
      if (!(velocity > 0)) return null;
      const c = this.ctx,
        t = Math.max(
          c.currentTime,
          Number.isFinite(time) ? time : c.currentTime,
        );
      if (!this.cache.has(key)) this.cache.set(key, build());
      const src = c.createBufferSource(),
        level = c.createGain();
      src.buffer = this.cache.get(key);
      level.gain.value = clamp(velocity, 0, 1.25) ** 1.18;
      src.connect(level);
      if (!this.lanes.has(lane)) {
        if (c.createStereoPanner) {
          const pan = c.createStereoPanner();
          pan.pan.value = 0.025 * lane;
          pan.connect(this.out);
          this.lanes.set(lane, pan);
        } else this.lanes.set(lane, this.out);
      }
      level.connect(this.lanes.get(lane));
      if (typeof key === "number") src.damper = level.gain;
      this.live.add(src);
      src.onended = () => {
        src.disconnect();
        level.disconnect();
        this.live.delete(src);
      };
      src.start(t);
      return src;
    }
    damp() {
      for (const note of this.live)
        if (note.damper) {
          note.damper.setTargetAtTime(0, this.ctx.currentTime, 0.008);
        }
    }
    pluck(lane, time = this.ctx.currentTime, velocity = 1) {
      lane = clamp(Math.round(lane), -15, 15);
      return this._trigger(
        lane,
        () => tongue(this.ctx, lane),
        lane,
        time,
        velocity,
      );
    }
    fx(kind, time = this.ctx.currentTime, velocity = 1) {
      if (!["seat", "lift", "start", "brake", "tick"].includes(kind))
        return null;
      const k = kind === "tick" ? this.spin++ % 5 : 0;
      return this._trigger(
        kind + k,
        () => mechanism(this.ctx, kind, k),
        kind === "tick" ? 9 : 0,
        time,
        velocity,
      );
    }
  }
  window.MusicBox = MusicBox;
})();

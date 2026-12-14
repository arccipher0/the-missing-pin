// The master is a set of short, independently seekable AVC groups.
// Only active video surfaces are held, so winding does not grow GPU usage.
class ReelDeck {
  constructor() {
    this.pending = new Map();
    this.retryAt = new Map();
    this.reels = new Map();
    this.groups = new Map();
    this.serial = 0;
    this.poster = new Image();
    this.poster.src = "Opening.jpg";
    this.fallback = !window.VideoDecoder;
    this.keys = {};
    this.clock = 0;
    for (let [key, [r, i]] of Object.entries(DATA))
      (this.keys[r] ??= [])[i] = key;
    window.reel = ([id, cfg, index, b64]) => {
      const bytes = Uint8Array.fromBase64
        ? Uint8Array.fromBase64(b64)
        : Uint8Array.from(atob(b64), (s) => s.charCodeAt(0));
      this.reels.set(id, { id, cfg, index, bytes, used: this.clock });
      if (this.reels.size > 7) {
        const old = [...this.reels.values()]
          .filter(Boolean)
          .sort((a, b) => a.used - b.used)[0];
        if (old.url) URL.revokeObjectURL(old.url);
        if (old.video) {
          old.video.removeAttribute("src");
          old.video.load();
        }
        this.reels.delete(old.id);
      }
    };
  }
  request(id) {
    const reel = this.reels.get(id);
    if (reel) {
      reel.used = this.clock;
      return reel;
    }
    if (performance.now() < (this.retryAt.get(id) || 0)) return;
    if (!this.reels.has(id)) {
      this.reels.set(id, null);
      const script = document.createElement("script");
      script.src = "reels/" + id + ".js";
      script.onload = () => script.remove();
      script.onerror = () => {
        script.remove();
        this.reels.delete(id);
        this.retryAt.set(id, performance.now() + 4000);
      };
      document.head.append(script);
    }
  }
  open(cfg) {
    const codec =
      "avc1." +
      cfg
        .slice(1, 4)
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
    const decoder = (this.decoder = new VideoDecoder({
      output: (frame) => {
        const p = this.pending.get(frame.timestamp);
        this.pending.delete(frame.timestamp);
        if (p && this.groups.get(p.g.id) === p.g) p.g.frames[p.i] = frame;
        else frame.close();
      },
      error: () => {
        this.fallback = true;
        this.pending.clear();
      },
    }));
    decoder.configure({
      codec,
      description: new Uint8Array(cfg),
      optimizeForLatency: true,
    });
  }
  retire(g) {
    for (let f of g.frames) f?.close();
    this.groups.delete(g.id);
  }
  group(r, k) {
    const id = r.id + "_" + k,
      hit = this.groups.get(id);
    if (hit) {
      hit.used = this.clock;
      return hit;
    }
    if (this.pending.size > 12) return;
    if (this.groups.size >= 3) {
      const victim = [...this.groups.values()].sort(
        (a, b) => a.used - b.used,
      )[0];
      if (victim.used === this.clock) return;
      this.retire(victim);
    }
    const g = { id, used: this.clock, frames: [] };
    this.groups.set(id, g);
    try {
      if (!this.decoder) this.open(r.cfg);
      for (let i = k; i < k + 6 && i < this.keys[r.id].length; i++) {
        const [a, n] = r.index[i],
          timestamp = ++this.serial * 41667;
        this.pending.set(timestamp, { g, i });
        this.decoder.decode(
          new EncodedVideoChunk({
            type: i === k ? "key" : "delta",
            timestamp,
            duration: 41667,
            data: r.bytes.subarray(a, a + n),
          }),
        );
      }
    } catch (e) {
      this.fallback = true;
    }
    return g;
  }
  seek(r, i, display) {
    if (!r.video) {
      if (
        !display &&
        [...this.reels.values()].filter((x) => x?.video).length > 3
      )
        return;
      const v = (r.video = document.createElement("video"));
      v.playsInline = true;
      v.muted = true;
      v.preload = "auto";
      r.indexToSeek = i;
      r.got = -1;
      const commit = () => {
        r.seeking = true;
        v.currentTime = (r.indexToSeek + 0.15) / 24;
      };
      v.onloadedmetadata = () => {
        r.loaded = true;
        commit();
      };
      v.onseeked = () => {
        r.got = Math.floor(v.currentTime * 24);
        r.seeking = false;
      };
      r.url = URL.createObjectURL(new Blob([r.bytes], { type: "video/mp4" }));
      v.src = r.url;
      return;
    }
    if (!display) return;
    if (!r.loaded) {
      r.indexToSeek = i;
      return;
    }
    if (r.seeking || r.video.readyState < 2) return;
    if (r.got === i) return r.video;
    // Deliver the last completed seek before requesting another.
    // A changing requested frame must never starve the display.
    if (r.got !== r.shown && Math.abs(r.got - i) < 5) {
      r.shown = r.got;
      this.approximate = true;
      return r.video;
    }
    r.seeking = true;
    r.indexToSeek = i;
    r.video.currentTime = (i + 0.15) / 24;
  }
  get(key, display = false) {
    if (display) this.approximate = false;
    if (key === "fit000")
      return this.poster.naturalWidth && this.poster.complete
        ? this.poster
        : null;
    const [id, i] = DATA[key],
      r = this.request(id);
    if (!r) return;
    if (this.fallback) return this.seek(r, i, display);
    const g = this.group(r, i - (i % 6));
    return g?.frames[i];
  }
}

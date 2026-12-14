(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    stage = $("stage"),
    film = $("scene"),
    light = $("light"),
    scale = $("scale"),
    run = $("run"),
    pin = $("pin"),
    roll = $("roll");
  const ctx = film.getContext("2d", { alpha: false }),
    fx = light.getContext("2d"),
    ink = scale.getContext("2d");
  const clamp = (a, l = 0, h = 1) => Math.max(l, Math.min(h, a)),
    mod = (v, n = 1) => ((v % n) + n) % n,
    tau = Math.PI * 2;
  const { N, positions, pins } = MCH,
    reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rates = [1, 1.25, 1.5, 0.5, 0.75];
  let speed = 0,
    turn = 0,
    installed = false,
    tool = true,
    running = false,
    chain = [],
    active = null,
    drag = null,
    was = false;
  let audio,
    bell,
    level,
    muted = false,
    wh = 0,
    ww = 0,
    iw = 0,
    ih = 0,
    ix = 0,
    iy = 0,
    f = 0,
    sceneId = "",
    painted = "",
    frameStart = 0;
  let brief = false,
    gapHeld = false,
    glass = false,
    cursor = null,
    aiming = false,
    finger = null,
    compareAt = -4,
    intact = false;
  const lens = $("lens"),
    optic = lens.getContext("2d", { alpha: true });
  let lastNote = -10,
    hover = null,
    bursts = [],
    hintUntil = 0,
    stamp = performance.now() * 0.001;
  const deck = new ReelDeck();
  function unlock() {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)({
        latencyHint: "interactive",
      });
      level = audio.createGain();
      level.gain.value = muted ? 0 : 1;
      level.connect(audio.destination);
      bell = new MusicBox(audio, level);
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
  }
  const effect = (kind, v = 1, dt = 0) => {
    if (bell && !muted) bell.fx(kind, audio.currentTime + dt, v);
  };
  function vibe(lane, velocity = 1, dt = 0, manual = false) {
    const now = performance.now() / 1000;
    if (bell && !muted) bell.pluck(lane, audio.currentTime + dt, velocity);
    bursts.push({ n: lane, t: now + dt, v: velocity, manual });
    $("note").value = bell ? bell.label(lane) : "";
    lastNote = now;
  }
  function spin(delta, seconds, hand = false) {
    const begin = turn,
      end = turn + delta;
    if (delta > 0) {
      let from = Math.floor(begin),
        to = Math.floor(end);
      for (let i = from; i <= to; i++) {
        for (let j = 0; j < pins.length; j++) {
          const [ang, lane, vel] = pins[j],
            hit = i + ang;
          if (hit > begin + 1e-10 && hit <= end + 1e-10) {
            if (!j && !installed) {
              compareAt = performance.now() / 1000;
              intact = false;
              say("The middle tooth stays still.", 1.8);
              $("note").value = "—";
              bursts.push({
                n: 0,
                t: performance.now() / 1000,
                v: 0.8,
                missing: true,
              });
              continue;
            }
            const delay = (Math.min(0.025, seconds) * (hit - begin)) / delta;
            vibe(lane, vel * (hand ? 0.9 : 1), delay);
            if (!j) {
              compareAt = performance.now() / 1000;
              intact = true;
              say("The ruby plays A5.", 1.6);
            }
          }
        }
      }
      if (Math.floor((begin + 0.002) * 32) !== Math.floor((end + 0.002) * 32))
        effect("tick", 0.46);
    }
    turn = end;
  }
  function label(s) {
    if ($("hint").textContent !== s) $("hint").textContent = s;
  }
  function say(s, d = 1.5) {
    label(s);
    hintUntil = performance.now() / 1000 + d;
  }
  function hint(t) {
    if (active || aiming || t < hintUntil) return;
    if (drag) {
      label(
        drag.type === "key" || drag.type === "pin"
          ? ""
          : "Wind forward to play. Back to rewind.",
      );
      return;
    }
    if (running) {
      label("");
      return;
    }
    if (tool) {
      label(
        was
          ? "Drag the ruby into the socket."
          : "Listen once. Then drag the ruby into place.",
      );
      return;
    }
    label(
      installed
        ? "Drag the brass to wind, or pluck a silver tooth."
        : "The socket is empty. Fit the pin to hear the difference.",
    );
  }
  function controls() {
    const busy = !!active || aiming;
    pin.disabled = busy;
    run.disabled = busy;
    run.querySelector("span").style.opacity = busy ? 0.72 : 1;
    $("glyph").setAttribute(
      "d",
      running ? "M4 3h4.5v14H4zM12 3h4.5v14H12z" : "M5 2L18 10 5 18Z",
    );
    run.querySelector("span").textContent = running
      ? "Pause"
      : tool
        ? was
          ? "Replay gap"
          : "Hear the gap"
        : "Play";
    pin.querySelector("span").textContent = installed
      ? "Lift the pin"
      : "Fit the pin";
    run.setAttribute("aria-pressed", String(running));
    pin.setAttribute("aria-pressed", String(installed));
  }
  function name(prefix, i) {
    return prefix + String(i).padStart(3, "0");
  }
  function angleFrame(i = turn * N) {
    let n = mod(Math.round(i), N);
    if (!n) return installed ? "fit060" : "lift024";
    if (!installed && (n <= 81 || n >= 204)) return name("gap", n);
    return name("full", n);
  }
  function get(k) {
    return deck.get(k);
  }
  function frame(k) {
    deck.clock++;
    sceneId = k;
    if (painted === k) return;
    const im = deck.get(k, true);
    if (im) {
      // Preserve the native bench still and switch to web-sized motion.
      const width = im.displayWidth || im.videoWidth || im.naturalWidth;
      if (film.width !== width) {
        film.width = width;
        film.height = Math.round(width / 1.6);
      }
      ctx.drawImage(im, 0, 0);
      painted = deck.approximate ? k + deck.clock : k;
    }
  }
  function keyAt(u) {
    if (aiming && drag) return name("fit", drag.pose || 0);
    if (active) {
      const a = active;
      if (a.type === "hold") return angleFrame();
      if (a.type === "park")
        return angleFrame((a.a + (a.b - a.a) * (u * u * (3 - 2 * u))) * N);
      const v = Math.round(a.a + (a.b - a.a) * u);
      return v ? name(a.type, v) : "fit000";
    }
    return tool ? "fit000" : angleFrame();
  }
  function draw(t) {
    frameStart++;
    let u = active ? clamp((t - active.t) / active.duration) : 0;
    f = mod(Math.round(turn * N), N);
    const target = keyAt(u);
    frame(target);
    if (aiming && drag) {
      for (let n = 1; n <= 7; n++)
        get(name("fit", clamp((drag.pose || 0) + drag.dir * n, 0, 36)));
    } else if (active) {
      for (let n = 1; n <= 8; n++)
        get(keyAt(clamp(u + n / (24 * active.duration))));
      if (active.type === "fit" && active.b === 60) {
        deck.request("fit037");
        deck.request("fit055");
        deck.request("full001");
      }
      if (active.type === "lift" && active.a === 0) {
        deck.request("lift019");
        deck.request("gap001");
      }
      if (active.type === "fit" && active.b === 60 && u > 0.76) {
        get("full001");
        deck.request("full019");
      }
      if (active.type === "lift" && active.b === 24 && u > 0.4) {
        get("gap001");
        deck.request("gap019");
      }
      if (active.type === "park" && u > 0.69)
        get(installed ? "fit059" : "lift024");
      if (active.type === "hold") deck.request("lift019");
    } else if (running || drag) {
      let dir = drag && drag.dir < 0 ? -1 : 1;
      for (let k = 1; k <= 9; k++) get(angleFrame(f + k * dir));
      for (let k of [13, 25]) deck.request(DATA[angleFrame(f + k * dir)][0]);
    } else if (tool) {
      get("fit001");
      get("lift001");
      deck.request("fit019");
    }
  }
  function sequence(...items) {
    brief = false;
    if (active) return;
    running = false;
    drag = null;
    chain = items;
    next();
  }
  function next() {
    active = null;
    if (!chain.length) {
      controls();
      return;
    }
    const a = chain.shift();
    if (typeof a === "function") {
      a();
      next();
      return;
    }
    active = a;
    a.t = performance.now() / 1000;
    if (a.type === "lift" && a.a === 0) effect("lift", 0.68);
    if (a.type === "park") effect("brake", 0.69);
    label(a.hint || "");
    hintUntil = 0;
    controls();
  }
  function motion(type, a, b, hint = "", duration = Math.abs(b - a) / 24) {
    return { type, a, b, duration, hint };
  }
  function step(t) {
    const a = active,
      u = clamp((t - a.t) / a.duration);
    if (a.type === "park") {
      turn = a.a + (a.b - a.a) * u * u * (3 - 2 * u);
    } else if (
      a.type === "fit" &&
      !a.contact &&
      ((a.b === 60 && a.a + (a.b - a.a) * u >= 36) || (a.a === 60 && u >= 0.4))
    ) {
      a.contact = true;
      effect(a.b === 60 ? "seat" : "lift");
    }
    if (u >= 1) {
      if (a.type === "park") turn = 0;
      if (a.type === "fit") {
        installed = a.b === 60;
        tool = !installed;
      }
      if (a.type === "lift") {
        installed = false;
        tool = a.b === 0;
      }
      next();
    }
  }
  function park() {
    let d = mod(turn);
    if (d > 0.5) d -= 1;
    return Math.abs(d) < 0.0001
      ? [() => (turn = 0)]
      : [
          motion(
            "park",
            turn,
            Math.round(turn),
            "Returning to the workbench",
            0.32 + Math.abs(d) * 4.5,
          ),
        ];
  }
  function start() {
    running = !document.hidden && $("dialog").hidden;
    stamp = performance.now() / 1000;
    hintUntil = 0;
    label("");
    effect("start", 0.9);
    controls();
  }
  function brake() {
    running = false;
    effect("brake", 0.7);
    controls();
  }
  function listen(all = false) {
    unlock();
    if (active || aiming) return;
    if (running) {
      brake();
      return;
    }
    if (tool)
      sequence(motion("lift", 0, 24, "", 0.8), () => {
        brief = all !== true;
        start();
      });
    else start();
  }
  function fit() {
    unlock();
    if (active || aiming) return;
    if (installed)
      sequence(...park(), motion("fit", 60, 0), () => {
        was = true;
      });
    else
      sequence(
        ...park(),
        ...(!tool ? [motion("lift", 24, 0)] : []),
        motion("fit", 0, 60),
        start,
      );
  }
  function reset() {
    aiming = false;
    brief = false;
    compareAt = -4;
    stage.classList.remove("grabbing");
    if (running) brake();
    if (active) {
      // A reset cancels queued actions even midway through seating.
      active = null;
      chain = [];
      turn = 0;
      installed = false;
      tool = true;
    }
    was = false;
    drag = null;
    hintUntil = 0;
    speed = 0;
    $("speed").textContent = "1×";
    bursts = [];
    $("note").value = "—";
    sequence(
      ...park(),
      ...(!tool
        ? [installed ? motion("fit", 60, 0) : motion("lift", 24, 0)]
        : []),
    );
    if (!active) {
      frame("fit000");
      f = 0;
      dial();
      hint(performance.now() * 0.001);
    }
  }
  // Preserve the hand's full displacement during the first lift, including
  // a fast swipe that ends before the jaws have cleared the drum.
  function freeDrum(d, goal = 0) {
    d.waiting = true;
    d.pending = 0;
    sequence(motion("lift", 0, 24, "", 0.56), () => {
      d.waiting = false;
      turn = goal;
      spin(d.pending, 0.03, true);
    });
    drag = d;
  }
  function move(delta) {
    if (!delta) return;
    if (drag && drag.waiting) {
      drag.pending += delta;
      return;
    }
    if (active || aiming) return;
    brief = false;
    if (running) brake();
    if (tool) {
      if (drag) {
        freeDrum(drag);
        drag.pending += delta;
      } else
        sequence(motion("lift", 0, 24, "", 0.53), () =>
          spin(delta, 0.03, true),
        );
      return;
    }
    spin(delta, 0.025, true);
    controls();
  }
  let waitingSince = null;
  // A slow fetch must not let the score run ahead of the brass.
  // Hand winding remains direct even when the next pose is in flight.
  function hasMotion(t, dt) {
    if (!active && !running) return true;
    const key = active
      ? keyAt(clamp((t - active.t) / active.duration))
      : angleFrame((turn + dt * rates[speed] / 12) * N);
    if (key === "fit000") return true;
    return !!deck.request(DATA[key][0]);
  }
  function advance(t) {
    const dt = clamp(t - stamp, 0, 0.125);
    stamp = t;
    if (!hasMotion(t, dt)) {
      if (active) active.t += dt;
      waitingSince ??= t;
      if (t - waitingSince > 0.25)
        label(t - waitingSince > 4 ? "Waiting for the connection…" : "Loading the next turn…");
      requestAnimationFrame(tick);
      return;
    }
    if (waitingSince !== null) {
      waitingSince = null;
      label(active?.hint || "");
    }
    if (active) step(t);
    else if (running) {
      let d = (dt * rates[speed]) / 12;
      if (brief && turn + d >= 1 / 6) {
        spin(1 / 6 - turn, dt);
        was = true;
        running = false;
        sequence(
          motion("hold", 0, 1, "The middle tooth stays still.", 0.71),
          motion("park", turn, 0, "", 0.68),
          motion("lift", 24, 0, "", 0.68),
        );
      } else if (!installed && turn + d >= Math.floor(turn) + 1 - 1e-8) {
        spin(Math.floor(turn) + 1 - turn, dt);
        turn = 0;
        was = true;
        brake();
        sequence(motion("lift", 24, 0));
      } else spin(d, dt);
    }
    draw(t);
    hint(t);
    lights(t);
    dial(t);
    magnify(t);
    if (t - lastNote > 1.45 && $("note").value !== "—") $("note").value = "—";
    requestAnimationFrame(tick);
  }
  function tick(ms) {
    advance(ms * 0.001);
  }
  function resize() {
    const rect = stage.getBoundingClientRect();
    ww = rect.width;
    wh = rect.height;
    const aspect = ww / wh;
    // Preserve the central contact point across narrow & ultrawide viewports.
    iw = Math.max(ww, wh * 1.6);
    ih = iw / 1.6;
    if (aspect < 1) {
      iw = Math.min(iw, ww * 1.96);
      ih = iw / 1.6;
    }
    ix = (ww - iw) * (aspect < 1 ? 0.42 : 0.5);
    iy = (wh - ih) * 0.5;
    Object.assign(film.style, {
      width: iw + "px",
      height: ih + "px",
      left: ix + "px",
      top: iy + "px",
    });
    const dpr = Math.min(devicePixelRatio, 2);
    const diam = clamp(Math.min(ww, wh) * 0.36, 145, 420);
    lens.style.width = lens.style.height = diam + "px";
    lens.width = lens.height = Math.round(diam * dpr);
    cursor = null;
    for (let [el, c] of [
      [light, fx],
      [scale, ink],
    ]) {
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  function project(n, row = 0) {
    // Fractional-linear interpolation in projected space. Endpoints and
    // centre are exact samples of each frame's animated Blender camera.
    const [a, b, c] = positions[f].slice(row * 3, row * 3 + 3),
      j = n / 15;
    const p = Math.hypot(b[0] - a[0], b[1] - a[1]),
      q = Math.hypot(c[0] - b[0], c[1] - b[1]),
      v = (p - q) / (p + q);
    const k = (j * (1 + v)) / (1 + j * v);
    return [
      ix + iw * (b[0] + (c[0] - b[0]) * k),
      iy + ih * (b[1] + (c[1] - b[1]) * k),
    ];
  }
  function pick(x, y) {
    let nearest = 1e9,
      choice = null;
    for (let n = -15; n <= 15; n++) {
      const [a, b] = project(n),
        [c, d] = project(n, 1),
        u = c - a,
        v = d - b;
      const k = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v));
      const r = Math.hypot(x - a - k * u, y - b - k * v);
      if (r < nearest && r < Math.max(10, iw * 0.026)) {
        choice = n;
        nearest = r;
      }
    }
    return choice;
  }
  function magnify(t) {
    if (!glass || !painted) return;
    const d = lens.clientWidth,
      r = d / 2;
    const focus =
      cursor ||
      (tool && !active ? [ix + iw * 0.456, iy + ih * 0.508] : project(0));
    const x = clamp(focus[0], ix + r / 2.25, ix + iw - r / 2.25),
      y = clamp(focus[1], iy + r / 2.25, iy + ih - r / 2.25);
    const u = clamp(x, r + 9, ww - r - 9),
      v = clamp(y - (finger === "touch" ? r * 1.3 : 0), r + 9, wh - r - 9);
    const rect = [painted, x, y, u, v, lens.width].join();
    if (lens.dataset.last === rect) return;
    lens.dataset.last = rect;
    lens.style.transform = "translate3d(" + (u - r) + "px," + (v - r) + "px,0)";
    const scale = film.width / iw,
      w = (d * scale) / 2.25;
    optic.drawImage(
      film,
      (x - ix) * scale - w / 2,
      (y - iy) * scale - w / 2,
      w,
      w,
      0,
      0,
      lens.width,
      lens.height,
    );
  }
  function zoom() {
    glass = !glass;
    cursor = null;
    lens.hidden = !glass;
    $("inspect").setAttribute("aria-pressed", String(glass));
    if (glass) say("Move the lens to inspect the brass.", 1.55);
    else hintUntil = 0;
  }
  function mark(t) {
    let age = t - compareAt;
    if (age < 0 || age > 1.3 || drag) return;
    const [x, y] = project(0),
      a = Math.min(1, age * 12, (1.3 - age) * 3);
    const d = clamp(ww * 0.05, 38, 76),
      l = clamp(ww * 0.025, 18, 30);
    if (y < 0 || y >= wh) return;
    fx.save();
    fx.translate(x, y);
    fx.globalAlpha = a;
    fx.lineWidth = 1.2;
    fx.strokeStyle = "#ffe0a6";
    fx.fillStyle = intact ? "#bf1933" : "#20140c";
    fx.shadowColor = "#0f0906";
    fx.shadowBlur = 5;
    fx.beginPath();
    fx.moveTo(6, -6);
    fx.lineTo(d * 0.66, -d * 0.78);
    fx.lineTo(d, -d * 0.78);
    fx.stroke();
    fx.rotate(0.785398);
    fx.fillRect(-4, -4, 8, 8);
    fx.strokeRect(-4, -4, 8, 8);
    fx.rotate(-0.785398);
    fx.fillStyle = "#fff2d1";
    fx.font = "italic " + l + "px Georgia,serif";
    fx.fillText(intact ? "A5" : "—", d + 6, -d * 0.78 + 6);
    fx.restore();
  }
  const motes = Array.from({ length: 42 }, (_, i) => [
    mod(16.63 * i ** 1.2),
    mod(i * 11.819),
    0.14 + 0.86 * mod(i * 0.618),
  ]);
  function glow(x, y, r, color, opacity) {
    const m = fx.createRadialGradient(x, y, 0, x, y, r);
    m.addColorStop(0, "rgba(" + color + "," + opacity + ")");
    m.addColorStop(1, "rgba(" + color + ",0)");
    fx.fillStyle = m;
    fx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function shine(n, intensity, isHole) {
    const a = project(n),
      b = project(n, 1),
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    const r = Math.hypot(dx, dy),
      w = clamp(iw * 0.022, 5, 42);
    fx.save();
    fx.translate(...a);
    fx.rotate(Math.atan2(dy, dx));
    if (isHole) {
      fx.strokeStyle = "rgba(255,211,150," + intensity + ")";
      fx.beginPath();
      fx.arc(0, 0, 6 + w * (1 - intensity), 0, tau);
      fx.stroke();
    } else {
      const c = n === 0 ? "255,134,61" : "255,208,135";
      glow(0, 0, w, c, 0.8 * intensity);
      fx.scale(1, (w * 0.69) / r);
      glow(0.45 * r, 0, 0.54 * r, c, 0.74 * intensity);
    }
    fx.restore();
  }
  function lights(t) {
    fx.clearRect(0, 0, ww, wh);
    if (!reduced) {
      for (let [x, y, z] of motes) {
        const u =
            ww * mod(x + 0.003 * t * z + 0.015 * Math.sin(t * 0.22 + z * 43)),
          v = wh * mod(y - 0.006 * t * z + 0.016 * Math.cos(t * 0.23 + x * 22));
        const a = Math.max(0, Math.cos(7 * x + 3 * y + t * 0.6)) ** 3 * 0.3;
        if (a > 0.005) glow(u, v, 0.9 + z ** 4 * 3.2, "255,223,175", a);
      }
      if (tool && !active) {
        const c = Math.max(0, Math.cos(t * 1.42)) ** 10;
        glow(
          ix + iw * 0.508,
          iy + ih * 0.191,
          iw * 0.021,
          "255,115,63",
          0.4 * c,
        );
        glow(
          ix + iw * 0.453,
          iy + ih * 0.53,
          iw * 0.05,
          "255,188,77",
          0.17 * c,
        );
      }
    }
    mark(t);
    if (hover !== null && !active && !glass) shine(hover, 0.36);
    bursts = bursts.filter((b) => t - b.t < 0.8);
    for (const b of bursts)
      if (t >= b.t)
        shine(
          b.n,
          Math.exp(-(t - b.t) * (b.missing ? 3.5 : 6)) * b.v,
          b.missing,
        );
  }
  function dial(t) {
    const w = scale.clientWidth,
      h = scale.clientHeight,
      m = h * 0.5,
      z = mod(turn);
    ink.clearRect(0, 0, w, h);
    ink.lineWidth = 1;
    for (let i = 0; i <= 128; i++) {
      let x = 2 + ((w - 4) * i) / 128,
        len = i % 16 === 0 ? 7 : i % 4 === 0 ? 4 : 2;
      ink.fillStyle = i / 128 <= z ? "#eecf95" : "#e9d9bc66";
      ink.fillRect(x - 0.5, m - len / 2, 1, len);
    }
    for (let j = 0; j < pins.length; j++) {
      const [a, n, v] = pins[j];
      const x = 2 + (w - 4) * a;
      if (!j) {
        ink.save();
        ink.translate(x, m);
        ink.rotate(Math.PI / 4);
        ink.strokeStyle = "#ffcb98";
        ink.fillStyle = installed ? "#e74542" : "#1a130e";
        ink.fillRect(-3, -3, 6, 6);
        ink.strokeRect(-3, -3, 6, 6);
        ink.restore();
      } else {
        ink.fillStyle = a < z ? "#f6d9a8" : "#efdbb49a";
        ink.fillRect(
          x - 0.8,
          m + Math.sign(-n || -1) * 5,
          1.6,
          -n * 0.67 - v * Math.sign(n) * 3,
        );
      }
    }
    ink.fillStyle = "#ffebc9";
    ink.fillRect((w - 4) * z + 1, m - 17, 2, 34);
    roll.setAttribute("aria-valuenow", Math.round(z * 360));
  }
  function local(e) {
    let b = stage.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  }
  function near(x, y) {
    return (
      tool &&
      Math.abs((x - ix) / iw - 0.474) < 0.092 &&
      (y - iy) / ih > 0.11 &&
      (y - iy) / ih < 0.62
    );
  }
  function touchKey(n) {
    if (n === null || !drag || drag.key === n) return;
    vibe(n, 0.74, 0, true);
    drag.key = n;
    hover = n;
  }
  function begin(e) {
    if (e.button !== 0 || drag || active) return;
    unlock();
    const [x, y] = local(e),
      bar = e.currentTarget === roll;
    finger = e.pointerType;
    if (!bar) {
      cursor = [x, y];
      if (glass && finger === "touch") {
        drag = { id: e.pointerId, type: "inspect" };
        stage.setPointerCapture(e.pointerId);
        return;
      }
    }
    let k = pick(x, y);
    let type = bar ? "roll" : near(x, y) ? "pin" : k === null ? "turn" : "key";
    const wasRunning = running;
    if (type !== "key") {
      brief = false;
      if (running) brake();
    }
    drag = {
      id: e.pointerId,
      x,
      y,
      startX: x,
      startY: y,
      dir: 1,
      type,
      dist: 0,
      wasRunning,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (type === "key") touchKey(k);
    if (bar) {
      const rect = roll.getBoundingClientRect(),
        goal = clamp((e.clientX - rect.left) / rect.width, 0.00001, 0.99999);
      if (tool) {
        freeDrum(drag, goal);
        return;
      }
      if (Math.abs(goal - mod(turn)) > 0.035) turn = Math.floor(turn) + goal;
    } else stage.classList.add("grabbing");
  }
  function travel(e) {
    const [x, y] = local(e);
    if (e.currentTarget === stage) {
      cursor = [x, y];
      finger = e.pointerType;
    }
    if (!drag) {
      if (e.currentTarget === stage && e.pointerType !== "touch") {
        hover = pick(x, y);
        stage.style.cursor = active
          ? "default"
          : near(x, y) || hover !== null
            ? "pointer"
            : "grab";
      }
      return;
    }
    if (drag.id !== e.pointerId) return;
    const d = drag;
    if (d.type === "inspect") return;
    d.dist = Math.max(d.dist, Math.hypot(x - d.startX, y - d.startY));
    if (d.type === "key") {
      touchKey(pick(x, y));
      return;
    }
    if (d.type === "pin") {
      if (y < d.startY - 35 && !aiming) d.type = "turn";
      else {
        if (d.dist > 5 || aiming) {
          aiming = true;
          controls();
          const amount = clamp(
            (y - d.startY - 0.16 * (x - d.startX)) / (ih * 0.25),
          );
          const pose = Math.round(amount * 36);
          d.dir = pose >= (d.pose || 0) ? 1 : -1;
          d.pose = pose;
          label(
            amount > 0.69
              ? "Release to seat the pin."
              : "Lower the ruby into the socket.",
          );
        }
        return;
      }
    }
    let delta =
      d.type === "roll"
        ? (x - d.x) / roll.clientWidth
        : (y - d.y - 0.55 * (x - d.x)) / (ih * 2.35);
    if ((d.type === "roll" || d.dist >= 4) && Math.abs(delta) > 0) {
      d.dir = Math.sign(delta);
      move(clamp(delta, -0.33, 0.33));
    }
    d.x = x;
    d.y = y;
  }
  function end(e) {
    stage.classList.remove("grabbing");
    hover = null;
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.type === "pin" && aiming) {
      aiming = false;
      const pos = d.pose || 0;
      if (e.type !== "pointercancel" && pos >= 25)
        sequence(motion("fit", pos, 60), start);
      else if (pos) sequence(motion("fit", pos, 0, "", 0.12 + pos / 65));
      else controls();
      return;
    }
    if (e.type === "pointercancel") return;
    if (d.type === "pin" && d.dist < 14) fit();
    if (d.type === "turn" && d.dist < 4 && !active && !d.wasRunning) listen();
  }
  for (let el of [stage, roll]) {
    el.addEventListener("pointerdown", begin);
    el.addEventListener("pointermove", travel);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", () => (hover = null));
  }
  function mute() {
    muted = !muted;
    if (audio)
      level.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.015);
    $("waves").toggleAttribute("hidden", muted);
    $("muted").toggleAttribute("hidden", !muted);
    $("volume").setAttribute("aria-label", muted ? "Unmute" : "Mute");
  }
  function help(show) {
    if (show && running) brake();
    $("dialog").hidden = !show;
    (show ? $("close") : $("info")).focus();
  }
  function full() {
    if (document.fullscreenElement || document.webkitFullscreenElement)
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(
        document,
      );
    else
      (
        document.documentElement.requestFullscreen ||
        document.documentElement.webkitRequestFullscreen
      )?.call(document.documentElement);
  }
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled)
    $("expand").hidden = true;
  $("inspect").onclick = zoom;
  run.onclick = (e) => listen(e.shiftKey);
  pin.onclick = fit;
  $("reset").onclick = reset;
  $("info").onclick = () => help(true);
  $("volume").onclick = mute;
  $("close").onclick = () => help(false);
  $("expand").onclick = full;
  $("dialog").onclick = (e) => {
    if (e.target === $("dialog")) help(false);
  };
  $("speed").onclick = () => {
    speed = (speed + 1) % rates.length;
    $("speed").textContent = rates[speed] + "×";
  };
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$("dialog").hidden) {
      if (e.key === "Escape") help(false);
      if (e.key === "Tab") e.preventDefault();
      return;
    }
    if (e.code === "Space" || e.key.startsWith("Arrow")) e.preventDefault();
    if (e.repeat && !e.key.startsWith("Arrow")) return;
    const key = e.key.toLowerCase(),
      k = "asdfghjkl".indexOf(key);
    if (k >= 0 && key.length === 1) {
      unlock();
      vibe([-6, -4, -3, -2, 0, 1, 2, 3, 5][k], 0.79, 0, true);
      return;
    }
    if (e.code === "Space") listen(e.shiftKey);
    else if (key === "z") zoom();
    else if (key === "b") {
      if (bell) {
        bell.damp();
        bursts = [];
        say("Felt on the steel.", 0.7);
      }
    } else if (key === "p") fit();
    else if (key === "m") mute();
    else if (key === "r") reset();
    else if (key === "?") help(true);
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      unlock();
      move(((e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 6 : 1)) / N);
    }
  });
  document.addEventListener("visibilitychange", () => {
    stamp = performance.now() * 0.001;
    if (document.hidden && running) brake();
  });
  addEventListener("resize", resize);
  resize();
  controls();
  requestAnimationFrame(tick);
})();

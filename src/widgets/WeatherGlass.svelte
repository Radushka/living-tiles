<script lang="ts">
  // Weather on the glass: the whole tablet is a window, not a card with a picture of a window.
  // Rain: drops land and a breath of mist forms on the lower glass. Now and then a drop grows heavy
  // and runs down, picking up the small drops and wiping a clear line through the mist, which
  // slowly fogs over again. When the rain stops, the drops stay and dry over a few minutes.
  // Snow: crystal flakes drift past, a few land on the glass and melt, and frost grows in from the corners.
  // Fog: the fog is outside, behind the cards, and creeps in from the edges and the bottom of the window.
  // The middle stays clear, and the cards are never covered, so they stay easy to read.
  // A finger leaves a clear mark that fogs over again.
  // A freezing clear morning: only the frost.
  // Nothing ever catches a touch: the layer listens to fingers, but never takes them from the dashboard.
  // contained: drawn inside its box (the rain on the Sky card), not over the whole screen. The drops are the same
  // size as on the wall's glass, and there are as many per square inch, so a small box gets fewer of them.
  // ferns: the ice ferns that grow in from the edges with snow. Off inside a card's snow stretch, where the stretch's
  // own edges are not a window frame; a frost bed asks for them by itself.
  let { condition, celsius, contained = false, ferns = true }: { condition: string; celsius?: number; contained?: boolean; ferns?: boolean } = $props();

  type Kind = "rain" | "pour" | "storm" | "snow" | "sleet" | "fog" | "frost" | null;
  const kind = $derived.by((): Kind => {
    switch (condition) {
      case "rainy": return "rain";
      case "pouring": return "pour";
      case "lightning-rainy": return "storm";
      case "snowy": return "snow";
      case "snowy-rainy": return "sleet";
      case "hail": return "sleet";
      case "fog": return "fog";
      case "frost": return "frost";
    }
    // Frost on a clear, freezing morning or night: the window looks like the cold outside.
    const h = new Date().getHours();
    if (celsius !== undefined && celsius <= -3 && (h < 11 || h >= 18) && condition !== "lightning" && condition !== "exceptional") return "frost";
    return null;
  });
  const isWet = (k: Kind) => k === "rain" || k === "pour" || k === "storm" || k === "sleet";

  // After the rain, the glass stays wet for a while and dries slowly.
  const DRY_MS = 8 * 60_000;
  let drying = $state(false);
  let wasWet = false;
  let dryTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const w = isWet(kind);
    if (w) { drying = false; clearTimeout(dryTimer); }
    else if (wasWet) { drying = true; clearTimeout(dryTimer); dryTimer = setTimeout(() => (drying = false), DRY_MS); }
    wasWet = w;
  });
  $effect(() => () => clearTimeout(dryTimer));

  const active = $derived(!!kind || drying);
  const frostLevel = $derived(!ferns && kind !== "frost" ? 0 : kind === "snow" ? 1 : kind === "frost" ? 0.85 : kind === "sleet" ? 0.45 : 0);

  // What the weather asks for now. The drawing loop reads it every frame, so a change from rain to a
  // downpour, or from rain to dry, flows on from the drops already on the glass instead of starting over.
  type Cfg = { wet: boolean; heavy: boolean; sleet: boolean; snow: boolean; storm: boolean; film: number; dry: boolean };
  const cfg: Cfg = { wet: false, heavy: false, sleet: false, snow: false, storm: false, film: 0, dry: false };
  $effect(() => {
    const k = kind;
    cfg.wet = isWet(k);
    cfg.heavy = k === "pour" || k === "storm";
    cfg.sleet = k === "sleet";
    cfg.snow = k === "snow" || k === "sleet";
    cfg.storm = k === "storm";
    cfg.dry = !cfg.wet && drying;
    // How misted the glass is: a light breath in rain, more in a downpour, a full veil in fog.
    // Inside a card there is no mist: its edges made bands, and the lines the runners wiped through it read as falling
    // streaks, which Radu dropped (2026-11-29). Only the drops stay.
    cfg.film = contained ? 0 : k === "fog" ? 1 : cfg.heavy ? 0.75 : k === "rain" || k === "sleet" ? 0.55 : 0;
  });

  // The drawing loop sleeps while nothing on the glass moves (fog or frost alone, once it has formed), so an idle
  // screen does no work 60 times a second. A change of weather, a finger or a new size wakes it.
  let wakeGlass = () => {};
  $effect(() => {
    void kind; void drying; void frostLevel;
    wakeGlass();
  });

  let film: HTMLCanvasElement | undefined = $state();
  let frost: HTMLCanvasElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let flash = $state(false);

  // One sprite for a drop, drawn once: a drop is a small lens, so it shows the room upside down,
  // dark at the top and bright at the bottom, with a sharp shine. Three shapes, because real drops are never round.
  function dropSprite(squash: number, tilt: number) {
    const s = 64, c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.translate(s / 2, s / 2);
    g.rotate(tilt);
    g.scale(1, squash);
    const r = s * 0.4;
    // A soft shadow below the drop, where it lifts off the glass.
    const sh = g.createRadialGradient(1, 3, r * 0.6, 1, 3, r * 1.15);
    sh.addColorStop(0, "rgba(0,0,0,0.30)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sh;
    g.beginPath(); g.arc(1, 3, r * 1.15, 0, Math.PI * 2); g.fill();
    // The body: a clear middle that lifts the light behind it.
    const body = g.createRadialGradient(0, r * 0.35, r * 0.1, 0, 0, r);
    body.addColorStop(0, "rgba(255,255,255,0.26)");
    body.addColorStop(0.7, "rgba(255,255,255,0.08)");
    body.addColorStop(1, "rgba(255,255,255,0.2)");
    g.fillStyle = body;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.lineCap = "round";
    g.strokeStyle = "rgba(0,0,0,0.5)";
    g.lineWidth = s * 0.07;
    g.beginPath(); g.arc(0, 0, r * 0.88, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    // The bright window behind the viewer, caught upside down in the bottom of the drop.
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = s * 0.08;
    g.beginPath(); g.arc(0, 0, r * 0.8, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.97)";
    g.beginPath(); g.ellipse(-r * 0.32, -r * 0.4, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2); g.fill();
    return c;
  }
  // A snow crystal: six arms with small side branches. Far flakes stay soft dots; near ones show their shape.
  function crystalSprite(seed: number) {
    const s = 48, c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.translate(s / 2, s / 2);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.3);
    glow.addColorStop(0, "rgba(255,255,255,0.55)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(-s / 2, -s / 2, s, s);
    g.strokeStyle = "rgba(255,255,255,0.95)";
    g.lineCap = "round";
    const arm = s * 0.42, b1 = 0.35 + (seed % 3) * 0.1, b2 = 0.62 + (seed % 2) * 0.08, bl = 0.22 + (seed % 4) * 0.04;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i * Math.PI) / 3);
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -arm); g.stroke();
      g.lineWidth = 1.1;
      for (const at of [b1, b2]) {
        const len = arm * bl * (at === b1 ? 1.2 : 0.8);
        g.beginPath();
        g.moveTo(0, -arm * at); g.lineTo(-len * 0.8, -arm * at - len * 0.6);
        g.moveTo(0, -arm * at); g.lineTo(len * 0.8, -arm * at - len * 0.6);
        g.stroke();
      }
      g.restore();
    }
    return c;
  }
  function softSprite() {
    const s = 32, c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,0.95)");
    r.addColorStop(0.45, "rgba(255,255,255,0.55)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
    return c;
  }

  // The mist on the glass, drawn once: a breath of fog that is thicker low on the window, where the
  // glass is coldest, and full of tiny droplets that catch the light.
  function mistBase(W: number, H: number, dpr: number, lite: boolean) {
    const c = document.createElement("canvas");
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    const v = g.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, "rgba(210,222,236,0.07)");
    v.addColorStop(0.55, "rgba(210,222,236,0.11)");
    v.addColorStop(1, "rgba(210,222,236,0.26)");
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    // Clouds in the mist, so it is never a flat sheet.
    for (let i = 0; i < 9; i++) {
      const x = Math.random() * W, y = H * (0.3 + Math.random() * 0.7), r = (0.15 + Math.random() * 0.25) * Math.max(W, H);
      const b = g.createRadialGradient(x, y, 0, x, y, r);
      b.addColorStop(0, "rgba(220,230,242,0.06)");
      b.addColorStop(1, "rgba(220,230,242,0)");
      g.fillStyle = b;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Tiny droplets: a dark top and a light bottom each, like the large drops, too small to see one by one.
    const n = Math.round((W * H) / (lite ? 1100 : 650));
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W, y = Math.pow(Math.random(), 0.7) * H, r = 0.5 + Math.random() * Math.random() * 1.6;
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.beginPath(); g.arc(x, y - r * 0.3, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.beginPath(); g.arc(x, y + r * 0.2, r * 0.8, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  // Frost, grown once: ice ferns start on the edges, thickest in the corners, and branch inward.
  // Each stroke is kept with its distance from the edge, so the frost can grow in over a few seconds.
  type Seg = { x1: number; y1: number; x2: number; y2: number; w: number; a: number; d: number };
  function growFrost(W: number, H: number, lite: boolean): Seg[] {
    const segs: Seg[] = [];
    const reach = Math.min(W, H) * 0.36;
    // One ice feather: a stem that bends a little, with short barbs on both sides at sixty degrees,
    // longest near the base. Long barbs grow small barbs of their own.
    const feather = (x: number, y: number, ang: number, len: number, depth: number, d: number, out: Seg[]) => {
      const step = depth === 0 ? 5 : 3.5;
      const steps = Math.max(2, Math.round(len / step));
      let px = x, py = y, pd = d;
      for (let i = 0; i < steps; i++) {
        ang += (Math.random() - 0.5) * (depth === 0 ? 0.22 : 0.12);
        const nx = px + Math.cos(ang) * step, ny = py + Math.sin(ang) * step;
        pd += step;
        out.push({ x1: px, y1: py, x2: nx, y2: ny, w: depth === 0 ? 1.3 : depth === 1 ? 0.8 : 0.55, a: depth === 0 ? 0.5 : depth === 1 ? 0.36 : 0.26, d: pd });
        const left = 1 - i / steps;
        if (depth < 2 && i % 2 === 0) {
          const bl = len * (depth === 0 ? 0.32 : 0.4) * left * (0.6 + Math.random() * 0.6);
          if (bl > 3) {
            feather(nx, ny, ang - Math.PI / 3, bl, depth + 1, pd, out);
            feather(nx, ny, ang + Math.PI / 3, bl * (0.7 + Math.random() * 0.5), depth + 1, pd, out);
          }
        }
        px = nx; py = ny;
      }
    };
    // How deep frost reaches from the edge: far in the corners, little in the middle of a side.
    const depthAt = (t: number) => reach * (0.12 + 0.88 * Math.pow(Math.abs(t - 0.5) * 2, 2.4));
    const edges: [number, number, (t: number) => [number, number]][] = [
      [W, Math.PI / 2, (t) => [t * W, 0]],
      [W, -Math.PI / 2, (t) => [t * W, H]],
      [H, 0, (t) => [0, t * H]],
      [H, Math.PI, (t) => [W, t * H]],
    ];
    // Each edge gets its own share, so all four edges freeze.
    const budget = (lite ? 12000 : 30000) / 4;
    for (const [len, inward, at] of edges) {
      const mine: Seg[] = [];
      const n = Math.round(len / (lite ? 12 : 7));
      for (let i = 0; i < n && mine.length < budget; i++) {
        // Feathers crowd into the corners.
        const u = Math.random();
        const t = u < 0.5 ? 0.5 * Math.pow(u * 2, 1.8) : 1 - 0.5 * Math.pow((1 - u) * 2, 1.8);
        const [x, y] = at(t);
        const toCorner = t < 0.5 ? -1 : 1;
        feather(x, y, inward + toCorner * -0.35 + (Math.random() - 0.5) * 0.9, depthAt(t) * (0.3 + Math.random() * 0.5), 0, 0, mine);
        // Small crystals start on the ferns too, so the corners fill in like real frost.
        if (Math.random() < 0.5) {
          const k = Math.random() * depthAt(t) * 0.5;
          const ang = inward + (Math.random() - 0.5) * 2;
          feather(x + Math.cos(inward) * k, y + Math.sin(inward) * k, ang, 10 + Math.random() * 24, 1, k, mine);
        }
      }
      segs.push(...mine.slice(0, budget));
    }
    return segs.sort((a, b) => a.d - b.d);
  }

  // A real bolt: a jagged line from the top of the sky with a few forks, drawn new for every strike.
  type Bolt = { pts: [number, number][]; forks: [number, number][][] };
  function makeBolt(W: number, H: number): Bolt {
    const pts: [number, number][] = [];
    let x = W * (0.15 + Math.random() * 0.7), y = -10;
    const end = H * (0.35 + Math.random() * 0.25);
    while (y < end) { pts.push([x, y]); x += (Math.random() - 0.5) * 46; y += 14 + Math.random() * 22; }
    pts.push([x, y]);
    const forks: [number, number][][] = [];
    for (let f = 0; f < 3; f++) {
      const i = 2 + Math.floor(Math.random() * (pts.length - 3));
      let [fx, fy] = pts[i];
      const dir = Math.random() < 0.5 ? -1 : 1;
      const fp: [number, number][] = [[fx, fy]];
      for (let k = 0; k < 4 + Math.random() * 4; k++) { fx += dir * (8 + Math.random() * 22); fy += 10 + Math.random() * 18; fp.push([fx, fy]); }
      forks.push(fp);
    }
    return { pts, forks };
  }

  $effect(() => {
    if (!active || !canvas || !film || !frost) return;
    const cv = canvas, fv = film, rv = frost;
    const ctx = cv.getContext("2d")!;
    const fctx = fv.getContext("2d")!;
    const rctx = rv.getContext("2d")!;
    const lite = document.documentElement.classList.contains("glass-lite");
    // Slow tablets draw fewer drops, less often, at their own pixel size.
    const fps = lite ? 15 : 30;
    const dpr = lite ? 1 : Math.min(2, devicePixelRatio || 1);
    // The mist is soft, so slow tablets keep it at half size and redraw it less often.
    const fdpr = lite ? 0.5 : dpr;
    const filmFps = lite ? 8 : 15;
    const drops = [dropSprite(1, 0), dropSprite(0.9, 0.5), dropSprite(0.82, -0.4)];
    const crystals = [crystalSprite(1), crystalSprite(2), crystalSprite(3)];
    const soft = softSprite();
    // Wiped glass is kept at a quarter of the size: a wiped line has soft edges anyway.
    const wipe = document.createElement("canvas");
    const wctx = wipe.getContext("2d")!;
    const WS = 0.25;
    let W = 0, H = 0;
    let mist: HTMLCanvasElement | null = null;
    let frostSegs: Seg[] = [];
    let frostDrawn = 0;
    let frostStart = 0;
    const size = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (w === W && h === H) return;
      W = w; H = h;
      for (const c of [cv, rv]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      fv.width = Math.round(W * fdpr); fv.height = Math.round(H * fdpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fctx.setTransform(fdpr, 0, 0, fdpr, 0, 0);
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wipe.width = Math.ceil(W * WS); wipe.height = Math.ceil(H * WS);
      wctx.setTransform(WS, 0, 0, WS, 0, 0);
      mist = null;
      frostSegs = []; frostDrawn = 0;
      filmDirty = true;
    };
    let filmDirty = true;
    // Wiped glass fogs over again; once it has, there is nothing left to redraw.
    let lastWipe = cfg.wet ? performance.now() : -Infinity;
    size();
    const ro = new ResizeObserver(() => { size(); wake(); });
    ro.observe(cv);

    type Bead = { x: number; y: number; r: number; a: number; s: number; born: number };
    type Runner = { x: number; y: number; r: number; v: number; wob: number; trail: number; lx: number; ly: number; s: number };
    type Flake = { x: number; y: number; r: number; v: number; ph: number; sway: number; spin: number; rot: number; s: number };
    type Stuck = { x: number; y: number; r: number; a: number; rot: number; s: number };
    let beads: Bead[] = [];
    let runners: Runner[] = [];
    let flakes: Flake[] = [];
    let stuck: Stuck[] = [];
    let bolt: Bolt | null = null;
    let boltAt = 0;
    // Most drops are small, a few are large, as on a real window.
    const bead = () => 1.6 + Math.pow(Math.random(), 1.8) * (cfg.heavy ? 9.5 : 8);
    const areaK = () => (contained ? Math.max(0.04, Math.min(1, (W * H) / (1280 * 800))) : 1);
    const maxBeads = () => (cfg.heavy ? 520 : cfg.sleet ? 140 : 360) * (lite ? 0.4 : 1) * areaK();
    // In a card the snow is thinner (fewer flakes for the smaller window) and has no big blurred flakes at the glass.
    const nFlakes = () => (cfg.snow ? (cfg.sleet ? 28 : 80) : 0) * (lite ? 0.5 : 1) * (contained ? Math.max(0.45, Math.min(1, areaK() * 3)) : 1);
    // A few flakes pass close to the glass: large, sharp and quicker, so the snow has depth.
    const newFlake = (y = Math.random() * H): Flake => {
      const u = Math.random();
      const s = Math.floor(Math.random() * 3);
      // Three depths: soft dots far away, sharp crystals in the middle, and big blurred flakes right at the glass.
      return u < 0.07 && !contained
        ? { x: Math.random() * W, y, r: 13 + Math.random() * 9, v: 110 + Math.random() * 50, ph: Math.random() * 6.28, sway: 30 + Math.random() * 20, spin: 0, rot: 0, s: -1 }
        : u < 0.3
          ? { x: Math.random() * W, y, r: 3.6 + Math.random() * 2.4, v: 45 + Math.random() * 30, ph: Math.random() * 6.28, sway: 14 + Math.random() * 16, spin: (Math.random() - 0.5) * 1.2, rot: Math.random() * 6.28, s }
          : { x: Math.random() * W, y, r: 1.1 + Math.random() * 2.2, v: 16 + Math.random() * 26, ph: Math.random() * 6.28, sway: 8 + Math.random() * 18, spin: 0, rot: 0, s };
    };
    for (let i = 0; i < nFlakes(); i++) flakes.push(newFlake());
    // The glass is already wet when the screen starts, not dry and filling up.
    if (cfg.wet) for (let i = 0; i < maxBeads() * 0.7; i++) beads.push({ x: Math.random() * W, y: Math.random() * H, r: bead(), a: 0.7 + Math.random() * 0.3, s: i % 3, born: 0 });
    // The mist is already there too, with the clear lines of a few drops that ran down earlier and are fogging over.
    let filmLevel = cfg.film;
    if (cfg.wet) {
      wctx.strokeStyle = "rgba(0,0,0,1)";
      wctx.lineCap = "round";
      for (let i = 0; i < (cfg.heavy ? 6 : 4); i++) {
        let x = Math.random() * W, y = Math.random() * H * 0.4;
        wctx.globalAlpha = 0.35 + Math.random() * 0.5;
        wctx.lineWidth = 9 + Math.random() * 6;
        wctx.beginPath(); wctx.moveTo(x, y);
        while (y < H + 10) { y += 18; x += (Math.random() - 0.5) * 3; wctx.lineTo(x, y); }
        wctx.stroke();
      }
      wctx.globalAlpha = 1;
    }

    // A finger on misted glass leaves a clear mark. Passive: the dashboard still gets every touch.
    let down = false;
    const touch = (e: PointerEvent) => {
      if (filmLevel < 0.05) return;
      if (e.type === "pointerdown") down = true;
      else if (!down) return;
      wctx.globalCompositeOperation = "source-over";
      const g = wctx.createRadialGradient(e.clientX, e.clientY, 0, e.clientX, e.clientY, 34);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.6, "rgba(0,0,0,0.9)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      wctx.fillStyle = g;
      wctx.beginPath(); wctx.arc(e.clientX, e.clientY, 34, 0, Math.PI * 2); wctx.fill();
      filmDirty = true;
      lastWipe = performance.now();
      wake();
    };
    const up = () => (down = false);
    // In a box a finger reads the sky under it instead (the Sky card), so it does not wipe the glass there.
    if (!contained) {
      addEventListener("pointerdown", touch, { passive: true });
      addEventListener("pointermove", touch, { passive: true });
      addEventListener("pointerup", up, { passive: true });
      addEventListener("pointercancel", up, { passive: true });
    }

    let last = performance.now();
    let acc = 0;
    let raf = 0;
    let fogAcc = 0;
    let filmAcc = 1;
    // When nothing moves on the glass (frost or fog alone), the drawing layer is left alone.
    let mainEmpty = true;
    let nextFlash = performance.now() + 6000 + Math.random() * 10000;
    // While drying, the drops fade over the dry time, the small ones first.
    const dryRate = 1 / (DRY_MS / 1000);

    function drawFilm() {
      if (!W || !H) return;
      fctx.clearRect(0, 0, W, H);
      if (filmLevel < 0.01) return;
      if (!mist) mist = mistBase(W, H, fdpr, lite);
      fctx.globalAlpha = filmLevel;
      fctx.drawImage(mist, 0, 0, W, H);
      fctx.globalAlpha = 1;
      fctx.globalCompositeOperation = "destination-out";
      fctx.drawImage(wipe, 0, 0, W, H);
      fctx.globalCompositeOperation = "source-over";
    }

    function drawFrost(now: number) {
      if (frostLevel === 0 && frostDrawn === 0) return;
      if (!frostSegs.length && frostDrawn === 0) { frostSegs = growFrost(W, H, lite); frostStart = now; }
      if (frostDrawn >= frostSegs.length) return;
      // Frost grows in from the edges over eight seconds. Slow tablets draw it all at once.
      const want = lite ? frostSegs.length : Math.min(frostSegs.length, Math.ceil(frostSegs.length * Math.min(1, (now - frostStart) / 8000) ** 0.8));
      // One path for each of the three line weights keeps this quick, even with thousands of strokes.
      rctx.lineCap = "round";
      for (const w of [1.3, 0.8, 0.55]) {
        rctx.beginPath();
        let a = 0;
        for (let i = frostDrawn; i < want; i++) {
          const s = frostSegs[i];
          if (s.w !== w) continue;
          a = s.a;
          rctx.moveTo(s.x1, s.y1); rctx.lineTo(s.x2, s.y2);
        }
        rctx.strokeStyle = `rgba(236,244,255,${a})`;
        rctx.lineWidth = w;
        rctx.stroke();
      }
      frostDrawn = want;
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      // A card with no size yet (hidden, folded away, or still being laid out) has nothing to draw on, and drawing
      // its empty mist layer throws on every frame.
      if (document.hidden || !W || !H) { last = now; return; }
      acc += now - last;
      last = now;
      if (acc < 1000 / fps) return;
      const dt = Math.min(0.1, acc / 1000);
      acc = 0;
      const busy = beads.length || runners.length || flakes.length || stuck.length || bolt || cfg.wet || cfg.snow;
      if (busy || !mainEmpty) ctx.clearRect(0, 0, W, H);
      mainEmpty = !busy;
      filmAcc += dt;

      // The mist eases toward what the weather asks for, and wiped glass fogs over again in about twenty seconds.
      const target = cfg.dry ? 0 : cfg.film;
      if (Math.abs(filmLevel - target) > 0.002) { filmLevel += (target - filmLevel) * Math.min(1, dt * (cfg.dry ? 0.02 : 0.4)); filmDirty = true; }
      fogAcc += dt;
      if (fogAcc > 0.5 && now - lastWipe < 30_000) {
        fogAcc = 0;
        wctx.globalCompositeOperation = "destination-out";
        wctx.fillStyle = "rgba(0,0,0,0.07)";
        wctx.fillRect(0, 0, W, H);
        filmDirty = true;
      }

      if (cfg.wet) {
        // New drops land, and a big new drop swallows the small ones it touches.
        let n = (cfg.heavy ? 40 : cfg.sleet ? 6 : 16) * (lite ? 0.6 : 1) * areaK() * dt;
        while (n > 0) {
          if (Math.random() < n && beads.length < maxBeads()) {
            const nb: Bead = { x: Math.random() * W, y: Math.random() * H, r: bead(), a: 1, s: Math.floor(Math.random() * 3), born: now };
            if (nb.r > 5) beads = beads.filter((b) => (b.x - nb.x) ** 2 + (b.y - nb.y) ** 2 > (nb.r + b.r) ** 2 || ((nb.r = Math.min(11, nb.r + b.r * 0.15)), false));
            beads.push(nb);
          }
          n -= 1;
        }
        // Now and then a drop gets heavy and runs.
        if (Math.random() < (cfg.heavy ? 0.9 : 0.35) * Math.max(contained ? 0.5 : 0.25, areaK()) * dt) {
          const r = 5 + Math.random() * 3.5, x = Math.random() * W, y = Math.random() * H * 0.5;
          runners.push({ x, y, r, v: 20 + Math.random() * 40, wob: Math.random() * 6.28, trail: 0, lx: x, ly: y, s: Math.floor(Math.random() * 3) });
        }
      } else if (cfg.dry && runners.length < 1 && Math.random() < 0.02 * dt * (beads.length / 100)) {
        // While the glass dries, a last heavy drop runs down now and then.
        const big = beads.find((b) => b.r > 6);
        if (big) { big.a = 0; runners.push({ x: big.x, y: big.y, r: big.r, v: 10, wob: 0, trail: 0, lx: big.x, ly: big.y, s: big.s }); }
      }

      for (const b of beads) {
        // A drop that just landed spreads out for a moment.
        const age = b.born ? (now - b.born) / 160 : 1;
        const k = age < 1 ? 1 + 0.35 * (1 - age) : 1;
        ctx.globalAlpha = b.a * (age < 1 ? 0.5 + age * 0.5 : 1);
        ctx.drawImage(drops[b.s], b.x - b.r * k, b.y - b.r * k, b.r * 2 * k, b.r * 2.1 * k);
      }
      ctx.globalAlpha = 1;

      if (runners.length) {
        const keep: Runner[] = [];
        wctx.globalCompositeOperation = "source-over";
        wctx.strokeStyle = "rgba(0,0,0,1)";
        wctx.lineCap = "round";
        for (const d of runners) {
          d.v = Math.min(420, d.v + 260 * dt);
          const dy = d.v * dt;
          d.y += dy;
          d.wob += dt * 3;
          d.x += Math.sin(d.wob) * 0.45;
          // It picks up the small drops on its way, and grows a little.
          beads = beads.filter((b) => {
            if (Math.abs(b.x - d.x) < d.r + b.r && Math.abs(b.y - d.y) < d.r + b.r) { d.r = Math.min(11, d.r + b.r * 0.1); return false; }
            return true;
          });
          // It wipes a clear line through the mist.
          wctx.lineWidth = d.r * 1.5;
          wctx.beginPath(); wctx.moveTo(d.lx, d.ly); wctx.lineTo(d.x, d.y); wctx.stroke();
          d.lx = d.x; d.ly = d.y;
          filmDirty = true;
          lastWipe = now;
          // It leaves a line of tiny drops behind.
          d.trail += dy;
          if (d.trail > 9 && beads.length < maxBeads() * 1.2) {
            d.trail = 0;
            beads.push({ x: d.x + (Math.random() - 0.5) * 2, y: d.y - d.r * 1.6, r: 1 + Math.random() * 1.4, a: 0.9, s: Math.floor(Math.random() * 3), born: 0 });
          }
          // The running drop is longer than it is wide, with a faint wet streak above it. Cards keep it too: Radu loves
          // the drops that run down and make way (30 Nov). "Rain streaks", the dropped look, are falling lines in the air.
          {
          const streak = ctx.createLinearGradient(0, d.y - d.r * 9, 0, d.y);
          streak.addColorStop(0, "rgba(255,255,255,0)");
          streak.addColorStop(1, "rgba(255,255,255,0.16)");
          ctx.fillStyle = streak;
          ctx.beginPath();
          ctx.moveTo(d.x - d.r * 0.15, d.y - d.r * 9);
          ctx.lineTo(d.x + d.r * 0.15, d.y - d.r * 9);
          ctx.lineTo(d.x + d.r * 0.55, d.y - d.r * 0.5);
          ctx.lineTo(d.x - d.r * 0.55, d.y - d.r * 0.5);
          ctx.fill();
          }
          ctx.drawImage(drops[d.s], d.x - d.r, d.y - d.r * 1.25, d.r * 2, d.r * 2.5);
          if (d.y < H + 20) keep.push(d);
        }
        runners = keep;
      }
      // Small drops dry slowly, so the glass never fills up. After the rain, all of them dry.
      if (cfg.dry) for (const b of beads) b.a -= dt * dryRate * (b.r < 3 ? 2.2 : 1.1);
      else for (const b of beads) if (b.r < 2.2) b.a -= dt * 0.04;
      beads = beads.filter((b) => b.a > 0.05);

      if (flakes.length || cfg.snow) {
        const want = nFlakes();
        for (const f of flakes) {
          f.y += f.v * dt;
          f.ph += dt * 0.8;
          f.rot += f.spin * dt;
          const x = f.x + Math.sin(f.ph) * f.sway;
          if (f.y > H + 12) {
            if (flakes.length <= want) Object.assign(f, newFlake(-12));
            else f.r = -1;
            continue;
          }
          // Now and then a near flake lands on the glass and melts there.
          if (f.s >= 0 && f.r > 3.5 && Math.random() < 0.06 * dt && stuck.length < 16) {
            stuck.push({ x, y: f.y, r: f.r * 1.5, a: 1, rot: f.rot, s: f.s });
            Object.assign(f, newFlake(-12));
            continue;
          }
          if (f.s < 0) {
            ctx.globalAlpha = 0.22;
            ctx.drawImage(soft, x - f.r, f.y - f.r, f.r * 2, f.r * 2);
          } else if (f.r > 3.5) {
            ctx.globalAlpha = 0.85;
            ctx.save();
            ctx.translate(x, f.y);
            ctx.rotate(f.rot);
            ctx.drawImage(crystals[f.s], -f.r * 1.6, -f.r * 1.6, f.r * 3.2, f.r * 3.2);
            ctx.restore();
          } else {
            ctx.globalAlpha = 0.85;
            ctx.drawImage(soft, x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4);
          }
        }
        flakes = flakes.filter((f) => f.r > 0);
        while (flakes.length < want) flakes.push(newFlake(-12));
        for (const s of stuck) {
          // A flake on the glass slowly turns into a small drop.
          s.a -= dt * 0.12;
          ctx.globalAlpha = Math.max(0, s.a) * 0.9;
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.drawImage(crystals[s.s], -s.r * 1.4, -s.r * 1.4, s.r * 2.8, s.r * 2.8);
          ctx.restore();
          if (s.a < 0.35) {
            ctx.globalAlpha = (0.35 - s.a) * 2.4;
            const r = s.r * 0.35;
            ctx.drawImage(drops[s.s], s.x - r, s.y - r, r * 2, r * 2.1);
          }
        }
        stuck = stuck.filter((s) => s.a > -0.1);
        ctx.globalAlpha = 1;
      }

      if (cfg.storm && now > nextFlash) {
        nextFlash = now + 9000 + Math.random() * 18000;
        bolt = makeBolt(W, H);
        boltAt = now;
        flash = true;
        setTimeout(() => (flash = false), 650);
      }
      if (bolt) {
        // The bolt follows the flash: bright, a short dark, bright again, then gone.
        const t = (now - boltAt) / 650;
        const a = t < 0.08 ? t / 0.08 : t < 0.2 ? 1 - (t - 0.08) * 6 : t < 0.3 ? 0.3 + (t - 0.2) * 6 : Math.max(0, 0.9 - (t - 0.3) * 1.3);
        if (t > 1) bolt = null;
        else {
          const line = (p: [number, number][]) => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (const q of p) ctx.lineTo(q[0], q[1]); ctx.stroke(); };
          ctx.lineCap = ctx.lineJoin = "round";
          ctx.strokeStyle = `rgba(170,190,255,${0.25 * a})`;
          ctx.lineWidth = 9;
          line(bolt.pts);
          ctx.strokeStyle = `rgba(245,248,255,${0.9 * a})`;
          ctx.lineWidth = 2.2;
          line(bolt.pts);
          ctx.lineWidth = 1.1;
          for (const f of bolt.forks) line(f);
        }
      }

      if (filmDirty && filmAcc >= 1 / filmFps) { filmDirty = false; filmAcc = 0; drawFilm(); }
      drawFrost(now);

      // Nothing moves and nothing is left to draw: sleep until something changes (see wakeGlass).
      const still = !busy && !bolt && !cfg.storm && !filmDirty && Math.abs(filmLevel - target) <= 0.002
        && now - lastWipe >= 30_000 && frostDrawn >= frostSegs.length;
      if (still) { cancelAnimationFrame(raf); raf = 0; }
    }
    function wake() {
      if (raf) return;
      last = performance.now();
      acc = 0;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    wakeGlass = wake;
    return () => {
      wakeGlass = () => {};
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener("pointerdown", touch);
      removeEventListener("pointermove", touch);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  });
</script>

{#if active}
  <div class="weather-glass {kind ?? 'drying'}" class:contained aria-hidden="true">
    {#if kind === "fog"}
      <div class="mist m1"></div>
      <div class="mist m2"></div>
    {/if}
    {#if isWet(kind)}<div class="damp"></div>{/if}
    <canvas class="film" bind:this={film}></canvas>
    <canvas class="frost" bind:this={frost} style:opacity={frostLevel}></canvas>
    {#if frostLevel}<div class="rime" style:opacity={frostLevel}></div>{/if}
    <canvas bind:this={canvas}></canvas>
    {#if flash}<div class="flash"></div>{/if}
  </div>
{/if}

<style>
  .weather-glass { position: fixed; inset: 0; z-index: 30; pointer-events: none; overflow: hidden; }
  .weather-glass.contained { position: absolute; z-index: auto; }
  /* Inside a card only the drops show: no damp tint, rime or mist, which made bands over the rain hours. */
  .weather-glass.contained .damp, .weather-glass.contained .rime, .weather-glass.contained .mist { display: none; }
  /* Edge fog: behind the cards, just above the wallpaper, so every card stays clear. It is thick at the edges,
     the corners and the bottom, and fades away toward the middle. Glass cards soften it a little through their blur. */
  .weather-glass.fog {
    z-index: -1;
    -webkit-mask-image: radial-gradient(72% 68% at 50% 45%, transparent 38%, rgba(0, 0, 0, 0.6) 72%, #000 100%);
    mask-image: radial-gradient(72% 68% at 50% 45%, transparent 38%, rgba(0, 0, 0, 0.6) 72%, #000 100%);
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  /* A wet window is a little cooler and softer. */
  .damp { position: absolute; inset: 0; background: linear-gradient(rgba(120, 150, 190, 0.08), rgba(60, 80, 110, 0.05)); animation: fade 3s ease-out; }
  /* Frost fades out when the weather turns; it grows in by itself. */
  .frost { transition: opacity 6s ease; }
  /* Under the ice ferns, a white rime in the corners, where the glass is coldest. */
  .rime {
    position: absolute; inset: 0; transition: opacity 6s ease; animation: fade 8s ease-out;
    background:
      radial-gradient(30% 28% at 0% 0%, rgba(230, 242, 255, 0.34), transparent 75%),
      radial-gradient(26% 24% at 100% 0%, rgba(230, 242, 255, 0.28), transparent 75%),
      radial-gradient(34% 32% at 100% 100%, rgba(230, 242, 255, 0.38), transparent 75%),
      radial-gradient(32% 30% at 0% 100%, rgba(230, 242, 255, 0.34), transparent 75%);
  }
  @keyframes fade { from { opacity: 0; } }
  /* Fog: two wide banks of mist that drift past each other, very slowly, outside the misted glass. */
  .fog { background: linear-gradient(rgba(200, 206, 216, 0.06), rgba(200, 206, 216, 0.14)); }
  .mist { position: absolute; top: -20%; bottom: -20%; width: 160%; left: -30%; opacity: 0.9; }
  .m1 { background: radial-gradient(35% 30% at 30% 40%, rgba(220, 226, 235, 0.36), transparent 70%), radial-gradient(30% 25% at 75% 70%, rgba(220, 226, 235, 0.3), transparent 70%); animation: drift 70s ease-in-out infinite alternate; }
  .m2 { background: radial-gradient(40% 30% at 60% 25%, rgba(230, 234, 240, 0.28), transparent 70%), radial-gradient(35% 30% at 20% 80%, rgba(230, 234, 240, 0.34), transparent 70%); animation: drift 95s ease-in-out infinite alternate-reverse; }
  @keyframes drift { from { transform: translateX(-12%); } to { transform: translateX(12%); } }
  /* Lightning: the whole window lights up for a moment, twice, like a real flash. */
  .flash { position: absolute; inset: 0; background: radial-gradient(120% 90% at 50% 0%, rgba(225, 232, 255, 0.55), rgba(200, 212, 255, 0.25)); animation: flash 0.65s ease-out forwards; }
  @keyframes flash { 0% { opacity: 0; } 8% { opacity: 1; } 20% { opacity: 0.1; } 30% { opacity: 0.8; } 100% { opacity: 0; } }

  /* Slow tablets: the fog stands still, and nothing fades in. */
  :global(html.glass-lite) .mist { animation: none; }
  :global(html.glass-lite) .rime, :global(html.glass-lite) .damp { animation: none; }
</style>

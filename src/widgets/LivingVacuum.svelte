<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { vacuumLook } from "../lib/livingTiles";
  import { t } from "../lib/i18n.svelte";

  // A living Robot vacuum tile (20 Dec 2026): the tile is the floor. While the robot cleans, it crosses the floor in
  // lanes and the floor behind it turns a little lighter, the way a clean floor looks. When it is home, it rests at
  // its dock, and the floor it cleaned today stays clean. Home Assistant gives no map, so the floor is drawn, not the
  // real rooms. Tap starts or pauses it. Press and hold sends it home (or opens the details when it is home).
  // Only transforms and opacity move, so the floor costs the tablet almost nothing while the robot works.
  let {
    entity, name, h24, now, battery, charging, binFull, prev, lastClean, call, more, tapAs, holdAs, own,
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    battery?: number;
    charging?: boolean;
    binFull?: boolean;
    prev?: string;
    lastClean?: number;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
  } = $props();

  const look = $derived(vacuumLook(entity, now, h24, battery, lastClean, { prev, charging, binFull }));
  let w = $state(0), h = $state(0);
  let hint = $state("");
  let holdTimer = 0, hintTimer = 0, done = false, startX = 0, startY = 0;

  const low = $derived(h > 0 && h <= 90);
  const big = $derived(h >= 170 && w >= 260);
  // The floor: on the right of the tile, as wide as the words allow.
  const pad = $derived(low ? 9 : big ? 22 : 16);
  // A narrow tile (half a section on Radu's real dashboard cut "Living room" to "Living ro…") puts the floor as a
  // band over the words, the whole width of the tile, so the name keeps its room.
  const band = $derived(!low && w > 0 && w < 300 && h >= 104);
  const fh = $derived(Math.max(0, band ? h - pad - 60 : h - pad * 2 - (low ? 0 : 4)));
  const fw = $derived(Math.max(0, band ? w - pad * 2 : Math.min(w * (low ? 0.4 : 0.46), fh * 2.2)));
  const lanes = $derived(fh >= 64 ? 4 : 2);
  const r = $derived(Math.max(14, Math.min(36, (fh / lanes) * 1.12)));
  // The robot is a little wider than a lane, as a real one overlaps its passes; it stays inside the floor.
  const laneY = (i: number) => Math.min(Math.max(0, (i + 0.5) * (fh / lanes) - r / 2), Math.max(0, fh - r));
  const vars = $derived(
    `--fw: ${fw}px; --fh: ${fh}px; --r: ${r}px; --xe: ${Math.max(0, fw - r)}px; --xd: ${Math.max(0, fw - r - 6)}px; --yd: ${Math.max(0, fh - r)}px; --pad: ${pad}px;` +
      Array.from({ length: lanes }, (_, i) => ` --y${i}: ${laneY(i)}px;`).join(""),
  );

  const outside = $derived(look.mode === "cleaning" || look.mode === "paused" || look.mode === "idle" || look.mode === "error");
  function say(words: string) {
    hint = words;
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (hint = ""), 2200);
  }
  function sendHome() {
    if (!entity) return;
    navigator.vibrate?.(15);
    say(t("Sending it home"));
    void call("vacuum", "return_to_base", { entity_id: entity.entity_id });
  }
  function act() {
    if (!entity || !look.ok) return;
    if (look.mode === "cleaning") {
      if (look.canPause) { say(t("Pausing…")); void call("vacuum", "pause", { entity_id: entity.entity_id }); }
      else more?.();
    } else if (look.mode === "returning") more?.();
    else if (look.canStart) { say(t("Starting…")); void call("vacuum", "start", { entity_id: entity.entity_id }); }
    else more?.();
  }
  function down(e: PointerEvent) {
    if (!look.ok) return;
    done = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      done = true;
      if (holdAs) holdAs();
      else if (outside && look.canHome) sendHome();
      else more?.();
    }, 550);
  }
  function cancel() { clearTimeout(holdTimer); }
  function moved(e: PointerEvent) {
    // A finger that scrolls the page is not a press.
    if (Math.abs(e.clientX - startX) > 12 || Math.abs(e.clientY - startY) > 12) { cancel(); done = true; }
  }
  function up() {
    cancel();
    if (done || !look.ok) return;
    if (tapAs) return tapAs();
    act();
  }
  function key(e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    act();
  }
</script>

<div
  class="living vacuum mode-{look.mode} level-{look.level} lanes-{lanes}"
  class:charging={look.charging}
  class:cleaned={look.cleaned}
  class:gone={!look.ok}
  class:low
  class:big
  class:over={band}
  bind:clientWidth={w}
  bind:clientHeight={h}
  style={vars}
  onpointerdown={down}
  onpointermove={moved}
  onpointerup={up}
  onpointercancel={cancel}
  onpointerleave={cancel}
  oncontextmenu={(e) => e.preventDefault()}
  onkeydown={key}
  role="button"
  tabindex="0"
  aria-label="{name}: {look.words}"
>
  {#if fw > 0 && fh > 0}
    <div class="floor" aria-hidden="true">
      <div class="trail">
        {#each Array.from({ length: lanes }, (_, i) => i) as i (i)}
          <span class="lane" style="top: {(i * fh) / lanes}px; height: {fh / lanes}px"><i class="l{i}"></i></span>
        {/each}
      </div>
      <span class="dock"><b></b></span>
      <span class="robot"><span class="body"><span class="turret"><i></i></span><span class="led"></span></span></span>
    </div>
  {/if}
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{hint || (own ?? look.words)}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; outline: none;
    transition: transform 0.25s var(--ease), box-shadow 0.4s;
    --sweep: 36s;
    --clean: 255, 255, 255;
    --charge: 125, 220, 150;
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }
  .level-1 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 179, 92, 0.75), var(--shadow); }
  /* Stuck: a red edge that breathes. Only the opacity of a layer moves. */
  .level-2 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 107, 87, 0.35), var(--shadow); }
  .level-2::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1.5px rgba(255, 107, 87, 0.9); animation: alert 2.6s ease-in-out infinite; }
  @keyframes alert { 50% { opacity: 0.25; } }

  /* The floor: a quiet rug of lanes on the right of the tile. */
  .floor {
    position: absolute; right: var(--pad); top: var(--pad); width: var(--fw); height: var(--fh);
    border-radius: calc(var(--r) / 2 + 4px);
    background: rgba(var(--ink), 0.025);
    box-shadow: inset 0 0 0 1px rgba(var(--ink), 0.08);
  }
  .trail { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; opacity: 0; }
  .lane { position: absolute; left: 0; right: 0; overflow: hidden; }
  /* The clean part of a lane: a little lighter, with soft long edges, the way a vacuumed carpet shows its stripes. */
  .lane i {
    position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(var(--clean), 0.04), rgba(var(--clean), 0.11) 50%, rgba(var(--clean), 0.04));
    transform: scaleX(0); transform-origin: 0 50%;
  }
  /* Lanes cleaned in the other direction lie a shade darker, the stripes of a freshly vacuumed rug. */
  .lane i.l1, .lane i.l3 { background: linear-gradient(180deg, rgba(var(--clean), 0.025), rgba(var(--clean), 0.07) 50%, rgba(var(--clean), 0.025)); }
  .lane i.l1, .lane i.l3 { transform-origin: 100% 50%; }

  /* The dock: a small station at the bottom right of the floor. Its light breathes while the robot charges. */
  .dock { position: absolute; right: 0; bottom: 0; width: 5px; height: calc(var(--r) + 6px); border-radius: 3px 0 calc(var(--r) / 2 + 4px) 3px; background: rgba(var(--ink), 0.22); }
  .dock b { position: absolute; left: 1px; top: 4px; width: 3px; height: 3px; border-radius: 50%; background: rgba(var(--ink), 0.5); }
  .charging .dock b { background: rgb(var(--charge)); box-shadow: 0 0 5px rgba(var(--charge), 0.9); animation: breathe 3.2s ease-in-out infinite; }
  @keyframes breathe { 50% { opacity: 0.3; } }

  /* The robot: a round body, the lidar turret on top, a small light. */
  .robot { position: absolute; left: 0; top: 0; width: var(--r); height: var(--r); transform: translate(var(--xd), var(--yd)); will-change: transform; }
  .body {
    position: absolute; inset: 0; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, rgba(var(--ink), 0.92), rgba(var(--ink), 0.62) 70%, rgba(var(--ink), 0.5));
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35), inset 0 -2px 0 rgba(0, 0, 0, 0.12);
  }
  .turret { position: absolute; left: 31%; top: 31%; width: 38%; height: 38%; border-radius: 50%; background: rgba(0, 0, 0, 0.28); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.18); }
  .turret i { position: absolute; left: 45%; top: 8%; width: 10%; height: 34%; border-radius: 2px; background: rgba(var(--ink), 0.85); transform-origin: 50% 124%; }
  .led { position: absolute; left: 46%; bottom: 12%; width: 8%; height: 8%; min-width: 2px; min-height: 2px; border-radius: 50%; background: rgba(0, 0, 0, 0.3); }

  /* Cleaning: the robot sweeps the floor lane by lane; each lane turns clean behind it. At the end it drives back to
     the first lane, and the trail fades so the next pass can begin. */
  .mode-cleaning .robot { animation: sweep4 var(--sweep) linear infinite; }
  .mode-cleaning .trail, .mode-paused .trail, .mode-error .trail { opacity: 1; }
  .mode-cleaning .trail { animation: trail var(--sweep) linear infinite; }
  .mode-cleaning .l0 { animation: c0 var(--sweep) linear infinite; }
  .mode-cleaning .l1 { animation: c1 var(--sweep) linear infinite; }
  .mode-cleaning .l2 { animation: c2 var(--sweep) linear infinite; }
  .mode-cleaning .l3 { animation: c3 var(--sweep) linear infinite; }
  .mode-cleaning .turret i { animation: spin 1.8s linear infinite; }
  .mode-cleaning .led { background: var(--accent); box-shadow: 0 0 4px var(--accent); }
  .lanes-2.mode-cleaning .robot { animation-name: sweep2; }
  .lanes-2.mode-cleaning .l0 { animation-name: d0; }
  .lanes-2.mode-cleaning .l1 { animation-name: d1; }
  /* Paused, waiting or stuck: the robot stands where it is, part of the floor already clean. */
  .mode-paused .robot, .mode-idle .robot, .mode-error .robot { animation: sweep4 var(--sweep) linear calc(var(--sweep) * -0.52) paused; }
  .mode-paused .l0, .mode-error .l0 { animation: c0 var(--sweep) linear calc(var(--sweep) * -0.52) paused; }
  .mode-paused .l1, .mode-error .l1 { animation: c1 var(--sweep) linear calc(var(--sweep) * -0.52) paused; }
  .mode-paused .l2, .mode-error .l2 { animation: c2 var(--sweep) linear calc(var(--sweep) * -0.52) paused; }
  .lanes-2.mode-paused .robot, .lanes-2.mode-idle .robot, .lanes-2.mode-error .robot { animation-name: sweep2; }
  .lanes-2.mode-paused .l0, .lanes-2.mode-error .l0 { animation-name: d0; }
  .lanes-2.mode-paused .l1, .lanes-2.mode-error .l1 { animation-name: d1; }
  .mode-paused .led { background: rgba(var(--ink), 0.6); }
  /* Stuck: the robot rocks a little, the way it does when a sock holds it. */
  .mode-error .body { animation: stuck 1.6s ease-in-out infinite; }
  .mode-error .led { background: rgb(255, 107, 87); box-shadow: 0 0 4px rgb(255, 107, 87); }
  @keyframes stuck { 25% { transform: rotate(-7deg); } 75% { transform: rotate(7deg); } }
  /* Heading home: it drives from the middle of the floor to its dock. */
  .mode-returning .robot { animation: home 5s var(--ease) forwards; }
  .mode-returning .led { background: var(--accent); }
  .mode-returning .turret i { animation: spin 1.8s linear infinite; }
  /* Home after cleaning today: the floor it cleaned stays clean, a little softer. */
  .cleaned .trail { opacity: 0.75; }
  .cleaned .lane i { transform: scaleX(1); }

  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes home { from { transform: translate(calc(var(--xe) * 0.45), var(--y1)); } to { transform: translate(var(--xd), var(--yd)); } }
  @keyframes trail { 0%, 86% { opacity: 1; } 97%, 100% { opacity: 0; } }
  @keyframes sweep4 {
    0% { transform: translate(0, var(--y0)); }
    19% { transform: translate(var(--xe), var(--y0)); }
    22% { transform: translate(var(--xe), var(--y1)); }
    41% { transform: translate(0, var(--y1)); }
    44% { transform: translate(0, var(--y2)); }
    63% { transform: translate(var(--xe), var(--y2)); }
    66% { transform: translate(var(--xe), var(--y3)); }
    85% { transform: translate(0, var(--y3)); }
    100% { transform: translate(0, var(--y0)); }
  }
  @keyframes c0 { 0% { transform: scaleX(0); } 19%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
  @keyframes c1 { 0%, 22% { transform: scaleX(0); } 41%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
  @keyframes c2 { 0%, 44% { transform: scaleX(0); } 63%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
  @keyframes c3 { 0%, 66% { transform: scaleX(0); } 85%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
  @keyframes sweep2 {
    0% { transform: translate(0, var(--y0)); }
    40% { transform: translate(var(--xe), var(--y0)); }
    46% { transform: translate(var(--xe), var(--y1)); }
    86% { transform: translate(0, var(--y1)); }
    100% { transform: translate(0, var(--y0)); }
  }
  @keyframes d0 { 0% { transform: scaleX(0); } 40%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }
  @keyframes d1 { 0%, 46% { transform: scaleX(0); } 86%, 99.9% { transform: scaleX(1); } 100% { transform: scaleX(0); } }

  .text { position: absolute; left: 18px; right: calc(var(--fw) + var(--pad) + 16px); bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .mode-cleaning .words, .mode-error .words, .mode-returning .words { color: rgba(var(--ink), 0.88); }
  .gone { opacity: 0.55; cursor: default; }
  /* "over", not "band": the Paper look of the Sky card already styles a .band (Paper tiles grew on a real dashboard). */
  .over .text { right: 18px; }
  .over .words { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .low .text { left: 16px; bottom: auto; top: 50%; transform: translateY(-50%); }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; display: block; white-space: nowrap; text-overflow: ellipsis; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Paper: ink lines. The clean lanes are lined (lines along the lane, so they stay even while a lane grows), the robot is an ink ring. */
  :global(.look-paper) .floor { box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); background: none; }
  :global(.look-paper) .lane i, :global(.look-paper) .lane i.l1, :global(.look-paper) .lane i.l3 { background: repeating-linear-gradient(180deg, rgba(var(--ink), 0.34) 0 1px, transparent 1px 4px); }
  :global(.look-paper) .body { background: var(--surface); box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); }
  :global(.look-paper) .turret { background: none; box-shadow: inset 0 0 0 1.2px rgb(var(--ink)); }
  :global(.look-paper) .turret i, :global(.look-paper) .dock { background: rgb(var(--ink)); }
  :global(.look-paper) .level-1, :global(.look-paper) .level-2 { box-shadow: var(--edge), inset 0 0 0 3px rgb(var(--ink)); }
  :global(.look-paper) .level-2::after { display: none; }
  /* My theme: the stripes are drawn in the theme's own text color, so they show on a light theme as on a dark one. */
  :global(.look-theme) .living { --clean: var(--ink); }
  :global(.look-monochrome) .living { --charge: 255, 255, 255; }
  :global(.look-monochrome) .mode-cleaning .led { background: #fff; box-shadow: 0 0 4px #fff; }
  @media (prefers-reduced-motion: reduce) {
    .mode-cleaning .robot, .mode-cleaning .lane i, .mode-cleaning .trail, .turret i, .body, .dock b, .mode-returning .robot { animation: none !important; }
    .mode-cleaning .robot { transform: translate(calc(var(--xe) * 0.5), var(--y1)); }
    .mode-cleaning .trail { opacity: 1; }
    .mode-cleaning .l0 { transform: scaleX(1); }
    .level-2::after { animation: none; }
  }
</style>

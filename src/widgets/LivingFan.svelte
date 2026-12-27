<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { onMount } from "svelte";
  import { fanLook, fanSpeedWord, snapFan } from "../lib/livingTiles";
  import { t } from "../lib/i18n.svelte";

  // A living Fan tile (27 Dec 2026, the weekly tile): the tile is the fan. Its blades turn as fast as the real fan
  // turns. Like a real fan they speed up for a moment when it starts and coast to a stop when it is turned off; at
  // high speed they blur into a disc. A standing fan's head sways when it oscillates; a ceiling fan turns the other
  // way when it is reversed. The whole tile is the slider: slide sideways to set the speed, in the fan's own steps
  // (a three-speed fan clicks into Low, Medium and High). The blades follow the finger at once; the fan gets one
  // command when the finger lets go, so a slow fan is never flooded. A tap turns it on or off.
  // The blades turn by the browser's own animation (only a transform), so a spinning fan costs a tablet almost nothing.
  let {
    entity, name, h24, now, call, more, tapAs, holdAs, own, slide = true, kind = "auto",
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
    slide?: boolean;
    /** "ceiling" or "standing"; "auto" tells by the fan's name and features. */
    kind?: "auto" | "ceiling" | "standing";
  } = $props();

  const look = $derived(fanLook(entity, now, h24, kind));
  let dragValue = $state<number | null>(null);
  const level = $derived(dragValue ?? look.level);
  const spinning = $derived(dragValue !== null ? dragValue > 0 : look.on);
  const words = $derived(dragValue !== null ? (dragValue === 0 ? t("Off") : fanSpeedWord(dragValue, look.steps)) : own ?? look.words);

  let el: HTMLElement;
  let rotor = $state<HTMLElement>();
  let w = $state(0), h = $state(0);
  const low = $derived(h > 0 && h <= 90);
  const big = $derived(h >= 170 && w >= 260);
  const pad = $derived(low ? 9 : big ? 20 : 14);
  // A narrow tile puts a smaller fan in the top corner, so the name keeps the whole width.
  const narrow = $derived(!low && w > 0 && w < 300);
  const size = $derived(Math.max(0, narrow ? Math.min(h - pad - 58, w * 0.42) : Math.min(h - pad * 2, w * (low ? 0.3 : 0.44))));

  // ---- The blades ----
  // Turns a second at full speed; a ceiling fan's long blades turn slower, as they do.
  const target = $derived(spinning ? (0.3 + 1.6 * (level / 100)) * (look.ceiling ? 0.7 : 1) : 0);
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let anim: Animation | undefined;
  let rate = 0, raf = 0, last = 0, built = "";
  function blur(r: number) {
    // At speed the blades fade into a soft disc, the way a fan looks to the eye.
    const b = Math.min(1, Math.max(0, (r - 0.7) / 1.1));
    el?.style.setProperty("--blur", b.toFixed(3));
  }
  function build(reverse: boolean) {
    if (!rotor || still) return;
    const key = reverse ? "r" : "f";
    if (anim && built === key) return;
    anim?.cancel();
    built = key;
    anim = rotor.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${reverse ? -360 : 360}deg)` }], { duration: 1000, iterations: Infinity });
    anim.playbackRate = rate;
  }
  function step(t0: number) {
    const dt = Math.min(0.1, (t0 - last) / 1000);
    last = t0;
    const goal = target;
    // Up to speed in about a second, down to a stop in a few, and right with the finger while it slides.
    const tau = dragValue !== null ? 0.18 : goal > rate ? 0.55 : 1.3;
    rate += (goal - rate) * (1 - Math.exp(-dt / tau));
    if (Math.abs(goal - rate) < 0.005) rate = goal;
    if (anim) anim.playbackRate = rate;
    blur(rate);
    raf = rate === goal ? 0 : requestAnimationFrame(step);
  }
  function follow() {
    if (still) return blur(target);
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  }
  onMount(() => {
    // A dashboard that opens shows the fan as it is: no spin-up on every page load.
    rate = still ? 0 : target;
    build(look.reverse);
    blur(still ? target : rate);
    return () => { cancelAnimationFrame(raf); anim?.cancel(); };
  });
  $effect(() => { void target; follow(); });
  $effect(() => { build(look.reverse); });

  // ---- Touch ----
  let startX = 0, startY = 0, startValue = 0, dragging = false, holdTimer = 0, held = false, lastStep = -1, holdUntil = 0, holdCheck = 0;
  const canSlide = $derived(look.ok && look.canSet && slide);
  function send(v: number) {
    const id = entity!.entity_id;
    return v === 0 ? call("fan", "turn_off", { entity_id: id }) : call("fan", "set_percentage", { entity_id: id, percentage: v });
  }
  // The finger's speed stays on the tile until the fan reports it (or a few seconds pass), so the blades do not
  // jump back through the old speed while the fan catches up.
  function keep(v: number) {
    holdUntil = Date.now() + 5000;
    clearInterval(holdCheck);
    holdCheck = window.setInterval(() => {
      const e = entity;
      const tol = look.steps ? 100 / look.steps / 2 : 3;
      const landed = !!e && (v === 0 ? e.state === "off" : e.state === "on" && Math.abs(Number(e.attributes.percentage) - v) <= tol);
      if (landed || Date.now() > holdUntil) { clearInterval(holdCheck); dragValue = null; }
    }, 200);
  }
  function down(e: PointerEvent) {
    if (!entity || !look.ok) return;
    startX = e.clientX;
    startY = e.clientY;
    startValue = look.on ? look.level : 0;
    dragging = false;
    held = false;
    lastStep = -1;
    clearInterval(holdCheck);
    el.setPointerCapture(e.pointerId);
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      if (!dragging) { held = true; (holdAs ?? more)?.(); }
    }, 550);
  }
  function move(e: PointerEvent) {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(e.clientY - startY) > 12 && Math.abs(dx) < 12) { el.releasePointerCapture(e.pointerId); clearTimeout(holdTimer); return; }
      if (!canSlide || Math.abs(dx) < 8) return;
      dragging = true;
      clearTimeout(holdTimer);
    }
    // One full slide across the tile covers every speed, so a big tile is as easy as a slider.
    const v = snapFan(startValue + (dx / el.clientWidth) * 100, look.steps);
    // Each of the fan's own speeds clicks under the finger.
    const s = look.steps ? Math.round((v / 100) * look.steps) : -1;
    if (look.steps && s !== lastStep && lastStep !== -1) navigator.vibrate?.(8);
    lastStep = s;
    dragValue = v;
  }
  function up(e: PointerEvent) {
    clearTimeout(holdTimer);
    if (!el.hasPointerCapture(e.pointerId)) return;
    el.releasePointerCapture(e.pointerId);
    if (held) return;
    if (dragging && dragValue !== null) {
      void send(dragValue);
      keep(dragValue);
    } else if (tapAs) {
      tapAs();
    } else if (entity && look.ok) {
      void call("fan", look.on ? "turn_off" : "turn_on", { entity_id: entity.entity_id });
    }
  }
  function key(e: KeyboardEvent) {
    if (!entity || !look.ok) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void call("fan", look.on ? "turn_off" : "turn_on", { entity_id: entity.entity_id }); }
    else if (canSlide && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      const by = look.steps ? 100 / look.steps : 10;
      void send(snapFan((look.on ? look.level : 0) + (e.key === "ArrowRight" ? by : -by), look.steps));
    }
  }
  const STANDING = [0, 120, 240];
  const CEILING = [0, 72, 144, 216, 288];
</script>

<div
  class="living fan"
  class:low
  class:big
  class:narrow
  class:on={spinning}
  class:off={!spinning}
  class:gone={!look.ok}
  class:ceiling={look.ceiling}
  class:sway={look.swaying && !look.ceiling && dragValue === null}
  class:sliding={dragValue !== null}
  style="--s: {level / 100}; --d: {size}px; --pad: {pad}px; --steps: {look.steps || 1}"
  bind:this={el}
  bind:clientWidth={w}
  bind:clientHeight={h}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={() => { clearTimeout(holdTimer); dragValue = null; }}
  oncontextmenu={(e) => e.preventDefault()}
  onkeydown={key}
  role="slider"
  aria-label={name}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={level}
  aria-valuetext={words}
  tabindex="0"
>
  <div class="level"><i></i>{#if look.steps}<span class="ticks"></span>{/if}</div>
  {#if size > 0}
    <div class="head" aria-hidden="true">
      <div class="disc"></div>
      <div class="rotor" bind:this={rotor}>
        <svg viewBox="-50 -50 100 100">
          {#if look.ceiling}
            {#each CEILING as a (a)}
              <!-- A long blade that widens to a round tip, held by its iron near the hub. -->
              <g transform="rotate({a})">
                <path class="blade" d="M -2.6 -15 C -4.5 -24 -7.5 -36 -7 -43 C -6.6 -48.5 6.6 -48.5 7 -43 C 7.5 -36 4.5 -24 2.6 -15 Z" />
                <path class="iron" d="M -1.6 -9 L -2.2 -19 L 2.2 -19 L 1.6 -9 Z" />
              </g>
            {/each}
          {:else}
            {#each STANDING as a (a)}
              <path class="blade" transform="rotate({a})" d="M -2 -8 C -16 -16 -22 -36 -8 -43 C 2 -47 14 -40 13 -28 C 12 -18 6 -11 2 -8 Z" />
            {/each}
          {/if}
        </svg>
      </div>
      <svg class="frame" viewBox="-50 -50 100 100">
        {#if !look.ceiling}
          <circle class="grille" r="47.5" />
          <circle class="grille fine" r="33" />
          <circle class="grille fine" r="19" />
          {#each Array.from({ length: 12 }, (_, i) => i * 30) as a (a)}
            <line class="grille fine" transform="rotate({a})" x1="0" y1="-12" x2="0" y2="-47" />
          {/each}
          <circle class="hub" r="9" />
        {:else}
          <circle class="hub" r="11" />
          <circle class="hub inner" r="5.5" />
        {/if}
        <circle class="led" r="2.2" />
      </svg>
    </div>
  {/if}
  <span class="text">
    <span class="name">{name}</span>
    <!-- Where the full words would be cut, the shorter ones stand in ("Medium"). -->
    <span class="words">{#if dragValue === null && !own && look.brief}<span class="full">{words}</span><span class="short">{look.brief}</span>{:else}{words}{/if}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden; container-type: size;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent; outline: none;
    transition: transform 0.25s var(--ease);
    --blur: 0;
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }
  .gone { opacity: 0.55; cursor: default; }

  /* The fan: on the right of the tile, as big as the tile allows. */
  .head { position: absolute; right: var(--pad); top: 50%; width: var(--d); height: var(--d); margin-top: calc(var(--d) / -2); pointer-events: none; }
  .narrow .head { top: var(--pad); margin-top: 0; }
  .rotor, .frame, .disc { position: absolute; inset: 0; }
  .rotor { will-change: transform; }
  .rotor svg, .frame { width: 100%; height: 100%; overflow: visible; }
  .blade {
    fill: rgba(var(--ink), 0.5); stroke: rgba(var(--ink), 0.16); stroke-width: 0.8;
    transition: fill 0.6s;
  }
  .on .blade { fill: rgba(var(--ink), 0.86); }
  /* At speed the blades blur into a soft disc; the blades themselves grow fainter as they do. */
  .rotor { opacity: calc(1 - var(--blur) * 0.5); }
  .disc { border-radius: 50%; opacity: calc(var(--blur) * 0.9);
    background: radial-gradient(circle, transparent 15%, rgba(var(--ink), 0.14) 26%, rgba(var(--ink), 0.1) 70%, rgba(var(--ink), 0.04) 86%, transparent 88%); }
  .ceiling .disc { background: radial-gradient(circle, transparent 20%, rgba(var(--ink), 0.12) 30%, rgba(var(--ink), 0.08) 80%, rgba(var(--ink), 0.03) 90%, transparent 92%); }
  .grille { fill: none; stroke: rgba(var(--ink), 0.3); stroke-width: 1.4; }
  .grille.fine { stroke: rgba(var(--ink), 0.14); stroke-width: 0.8; }
  .iron { fill: rgba(var(--ink), 0.55); }
  .hub { fill: rgba(var(--ink), 0.62); stroke: rgba(0, 0, 0, 0.18); stroke-width: 0.8; }
  .hub.inner { fill: rgba(var(--ink), 0.82); }
  .led { fill: rgba(0, 0, 0, 0.28); transition: fill 0.4s; }
  .on .led { fill: var(--accent); }
  .ceiling .led { display: none; }

  /* Oscillating: the head turns slowly from side to side. */
  .sway .head { animation: sway 7s ease-in-out infinite alternate; }
  @keyframes sway { from { transform: perspective(300px) rotateY(-30deg); } to { transform: perspective(300px) rotateY(30deg); } }

  /* How fast, as a band with a fine edge, only while sliding. A fan with a few speeds shows them as marks. */
  .level { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 0.3s; }
  .sliding .level { opacity: 1; }
  .level i {
    position: absolute; inset: 0; transform: translateX(calc((var(--s) - 1) * 100%));
    background: linear-gradient(90deg, rgba(var(--ink), 0), rgba(var(--ink), 0.1)); box-shadow: inset -1.5px 0 0 rgba(var(--ink), 0.7);
    transition: transform 0.18s var(--ease);
  }
  .ticks { position: absolute; left: 0; right: 0; top: 0; height: 7px;
    background: repeating-linear-gradient(90deg, transparent 0 calc(100% / var(--steps) - 1.5px), rgba(var(--ink), 0.45) calc(100% / var(--steps) - 1.5px) calc(100% / var(--steps))); }

  .text { position: absolute; left: 18px; right: calc(var(--d) + var(--pad) + 14px); bottom: 15px; display: flex; flex-direction: column; min-width: 0; }
  .narrow .text { right: 16px; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .on .words { color: rgba(var(--ink), 0.82); }
  .short { display: none; }
  @container (max-width: 250px) { .full { display: none; } .short { display: inline; } }

  .low .text { left: 16px; bottom: auto; top: 50%; transform: translateY(-50%); }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Paper: an ink drawing. The blades are paper with an ink line; at speed the disc is fine ink hatching. */
  :global(.look-paper) .blade { fill: var(--surface); stroke: rgb(var(--ink)); stroke-width: 1.4; }
  :global(.look-paper) .on .blade { fill: rgba(var(--ink), 0.12); }
  :global(.look-paper) .rotor { opacity: 1; }
  :global(.look-paper) .disc { background: repeating-radial-gradient(circle, transparent 0 3px, rgba(var(--ink), 0.22) 3px 4px); -webkit-mask: radial-gradient(circle, transparent 18%, #000 20%, #000 86%, transparent 88%); mask: radial-gradient(circle, transparent 18%, #000 20%, #000 86%, transparent 88%); }
  :global(.look-paper) .grille { stroke: rgb(var(--ink)); }
  :global(.look-paper) .grille.fine { stroke: rgba(var(--ink), 0.45); }
  :global(.look-paper) .iron { fill: rgb(var(--ink)); }
  :global(.look-paper) .hub { fill: var(--surface); stroke: rgb(var(--ink)); stroke-width: 1.4; }
  :global(.look-paper) .hub.inner { fill: rgb(var(--ink)); }
  :global(.look-paper) .on .led { fill: rgb(var(--ink)); }
  :global(.look-paper) .level i { background: repeating-linear-gradient(135deg, rgba(var(--ink), 0.2) 0 1px, transparent 1px 7px); box-shadow: inset -1.5px 0 0 rgb(var(--ink)); }
  :global(.look-paper) .name, :global(.look-paper) .words { background: var(--surface); align-self: flex-start; padding: 1px 4px; margin-left: -4px; max-width: calc(100% + 4px); }
  :global(.look-monochrome) .on .led { fill: #fff; }

  @media (prefers-reduced-motion: reduce) { .sway .head { animation: none; } .level i, .living { transition: none; } }
</style>

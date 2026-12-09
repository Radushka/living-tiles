<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { shadeLook } from "../lib/livingTiles";
  import { createLiveSender } from "../lib/liveDim";
  import WindowSky from "./WindowSky.svelte";

  // A living shade tile: the window, with the real sky over home behind it (sun, moon, stars, clouds), and the cloth
  // drawn as far as the shade really is. Pull the cloth's bottom bar down or up to move it, like a real shade.
  // A tap opens or closes it (or stops it while it moves). Curtains part from the middle instead.
  let {
    entity, name, h24, now, sun, cond = "", sky = true, call, more, tapAs, holdAs, own,
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    sun?: HassEntity;
    cond?: string;
    sky?: boolean;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    /** My style: the person's own tap and hold actions, and their own words for a state. */
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
  } = $props();

  const look = $derived(shadeLook(entity, sun, now, h24));
  let dragValue = $state<number | null>(null);
  const open = $derived(dragValue ?? look.open);
  // The cloth's share of the window: 1 closed, 0 open.
  const cloth = $derived(1 - open / 100);

  let el: HTMLElement;
  // Size classes from the tile's real size (container queries missed a tile whose height came late).
  let w = $state(0), h = $state(0);
  let holdTimer = 0, held = false, startY = 0, startX = 0, startOpen = 0, pulling = false;
  let sender: ReturnType<typeof createLiveSender> | null = null;

  const id = () => entity!.entity_id;
  function toggle() {
    if (!entity || !look.ok) return;
    if (look.moving) call("cover", "stop_cover", { entity_id: id() });
    else call("cover", look.open > 3 ? "close_cover" : "open_cover", { entity_id: id() });
  }

  // A tap anywhere toggles; a long press opens Home Assistant's own window.
  function down(e: PointerEvent) {
    if (!entity || !look.ok) return;
    held = false;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => { held = true; (holdAs ?? more)?.(); }, 550);
  }
  function up() {
    clearTimeout(holdTimer);
    if (!held && !pulling) (tapAs ?? toggle)();
  }

  // The bar at the cloth's edge is a handle: it takes the finger, so the page does not scroll under it.
  function grab(e: PointerEvent) {
    if (!entity || !look.ok || !look.canSet) return;
    e.stopPropagation();
    clearTimeout(holdTimer);
    startY = e.clientY;
    startX = e.clientX;
    startOpen = look.open;
    pulling = false;
    sender = createLiveSender((v) => call("cover", "set_cover_position", { entity_id: id(), position: v }));
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function pull(e: PointerEvent) {
    if (!sender || !(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
    const d = look.curtain ? (e.clientX - startX) / (el.clientWidth / 2) : (e.clientY - startY) / el.clientHeight;
    if (!pulling && Math.abs(d) < 0.04) return;
    pulling = true;
    // Down (or out from the middle, for curtains) closes; the cloth follows the finger, and the shade follows in steps.
    const v = Math.round(Math.min(100, Math.max(0, startOpen - (look.curtain ? -d : d) * 100)));
    dragValue = look.curtain ? Math.round(Math.min(100, Math.max(0, startOpen + d * 100))) : v;
  }
  function release(e: PointerEvent) {
    const t = e.currentTarget as HTMLElement;
    if (!t.hasPointerCapture(e.pointerId)) return;
    t.releasePointerCapture(e.pointerId);
    e.stopPropagation();
    if (pulling && dragValue !== null) {
      sender?.set(dragValue);
      setTimeout(() => { dragValue = null; pulling = false; }, 1500);
    } else {
      pulling = false;
      toggle();
    }
    sender = null;
  }
  function key(e: KeyboardEvent) {
    if (!entity || !look.ok) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    else if (look.canSet && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      call("cover", "set_cover_position", { entity_id: id(), position: Math.min(100, Math.max(0, look.open + (e.key === "ArrowUp" ? 10 : -10))) });
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="living shade"
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  class:curtain={look.curtain}
  class:covered={cloth > 0.62}
  class:gone={!look.ok}
  class:pulling={dragValue !== null}
  class:moving={!!look.moving}
  style="--k: {cloth}"
  bind:this={el}
  onpointerdown={down}
  onpointerup={up}
  onpointercancel={() => clearTimeout(holdTimer)}
  oncontextmenu={(e) => e.preventDefault()}
  onkeydown={key}
  role="slider"
  aria-label={name}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={open}
  aria-valuetext={look.words}
  tabindex="0"
>
  <div class="view">
    {#if sky}<WindowSky now={new Date(now)} {cond} />{:else}<span class="plain"></span>{/if}
  </div>
  {#if look.curtain}
    <div class="panel left"><span class="bar" onpointerdown={grab} onpointermove={pull} onpointerup={release} role="presentation"></span></div>
    <div class="panel right"><span class="bar" onpointerdown={grab} onpointermove={pull} onpointerup={release} role="presentation"></span></div>
  {:else}
    <div class="cloth"><span class="bar" onpointerdown={grab} onpointermove={pull} onpointerup={release} role="presentation"><i></i></span></div>
  {/if}
  <span class="frame"></span>
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{dragValue !== null ? `${dragValue}%` : own ?? look.words}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden; container-type: size;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: #fff; cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent; outline: none; isolation: isolate;
    /* The fabric, and the light that comes through it. */
    --fab: 46, 50, 64; --fab-hi: 70, 75, 92; --rail: 128, 132, 150;
  }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }
  .view { position: absolute; inset: 0; }
  .plain { position: absolute; inset: 0; background: var(--surface); }

  /* A roller shade: fine horizontal weave, soft light along the folds, a bar at the bottom edge. It moves by
     transform only, so it stays smooth on slow tablets. */
  .cloth {
    position: absolute; left: 0; right: 0; top: 0; height: 100%; z-index: 1;
    transform: translateY(calc((var(--k) - 1) * 100%)); transition: transform 0.9s var(--ease); will-change: transform;
    background:
      repeating-linear-gradient(180deg, rgba(var(--fab-hi), 0.55) 0 1px, transparent 1px 7px),
      linear-gradient(180deg, rgba(var(--fab), 0.97), rgba(var(--fab), 0.93));
    box-shadow: 0 6px 14px -6px rgba(0, 0, 0, 0.5);
  }
  .moving .cloth { transition-duration: 4s; transition-timing-function: linear; }
  .pulling .cloth, .pulling .panel { transition: none; }
  .bar { position: absolute; left: 0; right: 0; bottom: -14px; height: 30px; touch-action: none; cursor: ns-resize; display: block; }
  .bar::before { content: ""; position: absolute; left: 0; right: 0; top: 11px; height: 4px; background: rgba(var(--rail), 0.95); box-shadow: 0 1px 0 rgba(255, 255, 255, 0.15) inset; }
  .bar i { position: absolute; left: 50%; top: 15px; width: 26px; height: 4px; margin-left: -13px; border-radius: 0 0 3px 3px; background: rgba(var(--rail), 0.95); }
  /* At the top, when the shade is all the way up, only its rail shows. */
  .frame { position: absolute; left: 0; right: 0; top: 0; height: 5px; z-index: 2; background: rgba(var(--rail), 0.8); }

  /* Curtains: two panels that part from the middle, with soft vertical folds. */
  .panel {
    position: absolute; top: 0; bottom: 0; width: 50%; z-index: 1; transition: transform 0.9s var(--ease);
    background:
      repeating-linear-gradient(90deg, rgba(var(--fab-hi), 0.0) 0 6px, rgba(var(--fab-hi), 0.45) 9px, rgba(var(--fab-hi), 0) 12px 18px),
      rgba(var(--fab), 0.95);
  }
  .panel.left { left: 0; transform: translateX(calc((var(--k) - 1) * 92%)); }
  .panel.right { right: 0; transform: translateX(calc((1 - var(--k)) * 92%)); }
  .panel .bar { top: 0; bottom: 0; width: 28px; height: auto; left: auto; right: -14px; cursor: ew-resize; }
  .panel.right .bar { right: auto; left: -14px; }
  .panel .bar::before { display: none; }

  .text { position: absolute; z-index: 3; left: 18px; right: 16px; bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; pointer-events: none;
    text-shadow: 0 1px 10px rgba(0, 0, 0, 0.55), 0 0 2px rgba(0, 0, 0, 0.35); }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: rgba(255, 255, 255, 0.82); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  .gone { opacity: 0.55; cursor: default; }

  .low .text { bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .low .bar { bottom: -12px; height: 24px; }
  .low .bar::before { top: 11px; height: 2px; }
  .low .bar i { display: none; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Monochrome: the sky in greys, the cloth in black. */
  :global(.look-monochrome) .view { filter: grayscale(1); }
  :global(.look-monochrome) .living { --fab: 18, 18, 20; --fab-hi: 48, 48, 52; --rail: 150, 150, 150; }
  /* Paper: a window drawn in ink. The cloth is paper with ink lines, the sky is plain paper with one line of hills. */
  :global(.look-paper) .living { color: rgb(var(--ink)); --rail: var(--ink); }
  :global(.look-paper) .plain { background: var(--surface); }
  :global(.look-paper) .plain::after { content: ""; position: absolute; left: 0; right: 0; bottom: 42%; border-top: 1.5px solid rgb(var(--ink)); }
  :global(.look-paper) .cloth { background: repeating-linear-gradient(180deg, rgba(var(--ink), 0.5) 0 1px, transparent 1px 8px), var(--surface); box-shadow: none; }
  :global(.look-paper) .panel { background: repeating-linear-gradient(90deg, rgba(var(--ink), 0.45) 0 1px, transparent 1px 8px), var(--surface); }
  :global(.look-paper) .text { text-shadow: none; }
  :global(.look-paper) .name, :global(.look-paper) .words { color: rgb(var(--ink)); background: var(--surface); align-self: flex-start; padding: 1px 4px; margin-left: -4px; }
  :global(.look-paper) .text { gap: 0; }
  /* My theme: the cloth takes the theme's card color. Over the cloth the words are the theme's; over the sky they are white. */
  :global(.look-theme) .living { --rail: var(--ink); }
  :global(.look-theme) .cloth { background: repeating-linear-gradient(180deg, rgba(var(--ink), 0.07) 0 1px, transparent 1px 7px), var(--surface-solid); }
  :global(.look-theme) .panel { background: repeating-linear-gradient(90deg, rgba(var(--ink), 0) 0 6px, rgba(var(--ink), 0.08) 9px, rgba(var(--ink), 0) 12px 18px), var(--surface-solid); }
  /* The words sit on a small piece of the card, so they read the same over the sky and over the cloth. */
  :global(.look-theme) .text { text-shadow: none; gap: 0; }
  :global(.look-theme) .name, :global(.look-theme) .words { align-self: flex-start; max-width: 100%; padding: 1px 6px; margin-left: -6px; background: var(--surface-solid); }
  :global(.look-theme) .name { color: var(--text); border-radius: 6px 6px 6px 0; }
  :global(.look-theme) .words { color: var(--text-dim); border-radius: 0 6px 6px 6px; }

  @media (prefers-reduced-motion: reduce) { .cloth, .panel { transition: none; } }
</style>

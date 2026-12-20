<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import type { Action } from "svelte/action";
  import { climateLook } from "../lib/livingTiles";
  import { t } from "../lib/i18n.svelte";

  // A living climate tile: while the room heats, warmth rises in the tile from below; while it cools, cool air falls
  // from above. It says when the room will be comfortable ("Cozy by 10 PM"), from how fast the room has really been
  // changing. Slide sideways to set the target; the tile shows the new target while the finger moves.
  let {
    entity, name, h24, now, rate, call, more, tapAs, holdAs, own, slide = true, icon,
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    rate?: number;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
    slide?: boolean;
    icon?: Action<HTMLElement, HassEntity | undefined>;
  } = $props();

  const look = $derived(climateLook(entity, now, h24, rate));
  let dragValue = $state<number | null>(null);
  let el: HTMLElement;
  let w = $state(0), h = $state(0);
  let startX = 0, startY = 0, startValue = 0, dragging = false, holdTimer = 0, held = false;
  const canSet = $derived(slide && look.ok && !look.off && look.target !== undefined && !!entity?.attributes.temperature);
  const half = (v: number) => `${Math.round(v * 2) / 2}°`.replace(".5°", "½°");
  // The warmth reaches higher the nearer the room is to its target.
  const reach = $derived(look.mode ? 0.35 + look.fill * 0.55 : !look.off && look.fill >= 1 ? 0.3 : 0);

  function set(v: number) {
    if (!entity) return;
    void call("climate", "set_temperature", { entity_id: entity.entity_id, temperature: v });
  }
  function down(e: PointerEvent) {
    if (!entity || !look.ok) return;
    startX = e.clientX;
    startY = e.clientY;
    startValue = look.target ?? 20;
    dragging = false;
    held = false;
    el.setPointerCapture(e.pointerId);
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => { if (!dragging) { held = true; (holdAs ?? more)?.(); } }, 550);
  }
  function move(e: PointerEvent) {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(e.clientY - startY) > 12 && Math.abs(dx) < 12) { el.releasePointerCapture(e.pointerId); clearTimeout(holdTimer); return; }
      if (!canSet || Math.abs(dx) < 8) return;
      dragging = true;
      clearTimeout(holdTimer);
    }
    // One full slide across the tile moves the target six degrees (twelve in Fahrenheit steps).
    const span = look.step >= 1 ? 12 : 6;
    const v = startValue + (dx / el.clientWidth) * span;
    dragValue = Math.min(look.max, Math.max(look.min, Math.round(v / look.step) * look.step));
  }
  function up(e: PointerEvent) {
    clearTimeout(holdTimer);
    if (!el.hasPointerCapture(e.pointerId)) return;
    el.releasePointerCapture(e.pointerId);
    if (held) return;
    if (dragging && dragValue !== null) {
      // A thermostat is sent the target once, when the finger lets go (many thermostats are slow to take changes).
      if (dragValue !== look.target) set(dragValue);
      setTimeout(() => (dragValue = null), 1500);
    } else (tapAs ?? more)?.();
  }
  function key(e: KeyboardEvent) {
    if (!entity || !look.ok) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (tapAs ?? more)?.(); }
    else if (canSet && (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const up = e.key === "ArrowRight" || e.key === "ArrowUp";
      set(Math.min(look.max, Math.max(look.min, (look.target ?? 20) + (up ? look.step : -look.step))));
    }
  }
</script>

<div
  class="living climate mode-{look.mode || 'rest'}"
  class:off={look.off}
  class:gone={!look.ok}
  class:sliding={dragValue !== null}
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  style="--reach: {reach}"
  bind:this={el}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={() => { clearTimeout(holdTimer); dragValue = null; }}
  oncontextmenu={(e) => e.preventDefault()}
  onkeydown={key}
  role="slider"
  aria-label={name}
  aria-valuemin={look.min}
  aria-valuemax={look.max}
  aria-valuenow={dragValue ?? look.target ?? 0}
  aria-valuetext={look.words}
  tabindex="0"
>
  <div class="air"><i></i></div>
  {#if look.mode === "heat" || look.mode === "cool"}<div class="haze" aria-hidden="true"><b></b><b></b><b></b></div>{/if}
  {#if look.mode === "frost"}<div class="frost" aria-hidden="true"></div>{/if}
  {#if icon}
    <span class="icon own" aria-hidden="true" use:icon={entity}></span>
  {:else}
    <span class="icon" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0z" /><path class="mercury" d="M12 10v6" /></svg>
    </span>
  {/if}
  {#if look.now !== undefined}<span class="inside">{half(look.now)}</span>{/if}
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{dragValue !== null ? t("To {temp}", { temp: half(dragValue) }) : own ?? look.words}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent; outline: none; transition: transform 0.25s var(--ease);
    --warm: 255, 138, 61; --cold: 92, 172, 255; --ice: 214, 238, 255;
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }

  /* The air of the room. Warmth rises from the floor; cool air falls from above. Only transform and opacity move. */
  .air { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s var(--ease); }
  .air i {
    position: absolute; left: -10%; right: -10%; bottom: 0; height: 100%; will-change: transform;
    transform: translateY(calc((1 - var(--reach)) * 100%)); transition: transform 1.2s var(--ease);
    background: linear-gradient(0deg, rgba(var(--warm), 0.75), rgba(var(--warm), 0.32) 45%, rgba(var(--warm), 0) 100%);
  }
  .mode-heat .air, .mode-cool .air { opacity: calc(var(--glow, 1)); }
  .mode-rest:not(.off) .air { opacity: calc(0.45 * var(--glow, 1)); }
  .mode-cool .air i {
    top: 0; bottom: auto; transform: translateY(calc((var(--reach) - 1) * 100%));
    background: linear-gradient(180deg, rgba(var(--cold), 0.7), rgba(var(--cold), 0.28) 45%, rgba(var(--cold), 0) 100%);
  }
  /* Air you can see: while the heat runs, soft warm haze rises from the floor and fades where the warmth reaches, so
     the haze stops at the set point; it climbs higher as the room nears its target. While cooling, cool haze settles
     from above. When the room rests, nothing moves. Each wisp is a soft patch on a layer taller than the tile (so no edge ever shows); only transform
     and opacity move, so it costs almost nothing on a wall tablet. */
  .haze { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .haze b {
    position: absolute; left: 0; right: 0; top: 0; height: 150%; opacity: 0; will-change: transform, opacity;
    background: radial-gradient(34% 15% at var(--x, 30%) 66.7%, rgba(var(--warm), 0.5), rgba(var(--warm), 0) 100%);
    animation: wisp 11s cubic-bezier(0.3, 0, 0.6, 1) infinite;
  }
  .haze b:nth-child(2) { --x: 68%; animation-delay: -3.7s; animation-duration: 12.5s; }
  .haze b:nth-child(3) { --x: 46%; animation-delay: -7.4s; animation-duration: 10s; }
  @keyframes wisp {
    0% { opacity: 0; transform: translateY(5%) scaleX(0.8); }
    25% { opacity: 1; }
    80% { opacity: 0.35; }
    100% { opacity: 0; transform: translateY(calc((var(--reach) * -100% + 14%) / 1.5)) scaleX(1.3); }
  }
  .mode-cool .haze b { top: -50%; background: radial-gradient(34% 15% at var(--x, 30%) 33.3%, rgba(var(--cold), 0.5), rgba(var(--cold), 0) 100%); animation-name: settle; }
  @keyframes settle {
    0% { opacity: 0; transform: translateY(-5%) scaleX(0.8); }
    25% { opacity: 1; }
    80% { opacity: 0.35; }
    100% { opacity: 0; transform: translateY(calc((var(--reach) * 100% - 14%) / 1.5)) scaleX(1.3); }
  }

  /* Defrosting: a soft frost edge creeps in from both sides and breathes, like ice on a window. It goes as soon as
     the heat pump heats again. Only opacity moves. */
  .frost {
    position: absolute; inset: 0; pointer-events: none; animation: frost 6s ease-in-out infinite;
    background:
      radial-gradient(120% 70% at 0% 100%, rgba(var(--ice), 0.5), rgba(var(--ice), 0) 55%),
      radial-gradient(120% 70% at 100% 0%, rgba(var(--ice), 0.34), rgba(var(--ice), 0) 55%);
    box-shadow: inset 0 0 22px rgba(var(--ice), 0.35);
  }
  /* Frost needles grow up from the bottom corners, like ice on a window pane, and leave the words clear. The drawing is a mask, so each look colors it. */
  .frost::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 26px; background: rgba(var(--ice), 0.85);
    -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 34'%3E%3Cpath d='M2.0,34 L-0.7,18.4 M0.8,27.0 L-1.8,24.7 M0.8,27.0 L2.4,23.9 M0.1,23.1 L-2.5,20.8 M0.1,23.1 L1.8,20.0 M8.6,34 L8.8,23.5 M8.7,29.3 L7.3,27.4 M8.7,29.3 L10.1,27.5 M8.7,26.6 L7.3,24.8 M8.7,26.6 L10.2,24.8 M14.1,34 L14.1,23.8 M14.1,29.4 L12.7,27.6 M14.1,29.4 L15.5,27.6 M14.1,26.8 L12.7,25.1 M14.1,26.8 L15.5,25.1 M18.2,34 L14.4,16.3 M16.5,26.0 L13.5,23.5 M16.5,26.0 L18.3,22.4 M15.6,21.6 L12.5,19.0 M15.6,21.6 L17.3,18.0 M22.6,34 L25.4,16.3 M23.9,26.0 L22.0,22.6 M23.9,26.0 L26.8,23.4 M24.6,21.6 L22.7,18.2 M24.6,21.6 L27.5,18.9 M27.1,34 L27.9,20.3 M27.5,27.9 L25.8,25.4 M27.5,27.9 L29.5,25.6 M27.7,24.4 L26.0,22.0 M27.7,24.4 L29.7,22.2 M34.9,34 L33.8,12.9 M34.4,24.5 L31.3,21.0 M34.4,24.5 L37.1,20.7 M34.1,19.2 L31.1,15.7 M34.1,19.2 L36.8,15.4 M42.8,34 L44.5,24.2 M43.6,29.6 L42.5,27.6 M43.6,29.6 L45.2,28.1 M44.0,27.1 L43.0,25.2 M44.0,27.1 L45.6,25.7 M47.9,34 L45.7,22.2 M46.9,28.7 L44.9,26.9 M46.9,28.7 L48.1,26.3 M46.4,25.7 L44.4,24.0 M46.4,25.7 L47.6,23.4 M53.2,34 L49.1,8.2 M51.3,22.4 L47.1,18.5 M51.3,22.4 L54.1,17.4 M50.3,15.9 L46.1,12.0 M50.3,15.9 L53.1,10.9 M59.5,34 L58.1,11.6 M58.9,23.9 L55.6,20.2 M58.9,23.9 L61.6,19.9 M58.5,18.3 L55.2,14.6 M58.5,18.3 L61.3,14.3' fill='none' stroke='black' stroke-width='0.7' stroke-linecap='round'/%3E%3C/svg%3E") repeat-x left bottom / 46px 26px, linear-gradient(90deg, #000 0 16%, transparent 34%, transparent 70%, #000 90%); -webkit-mask-composite: source-in;
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 34'%3E%3Cpath d='M2.0,34 L-0.7,18.4 M0.8,27.0 L-1.8,24.7 M0.8,27.0 L2.4,23.9 M0.1,23.1 L-2.5,20.8 M0.1,23.1 L1.8,20.0 M8.6,34 L8.8,23.5 M8.7,29.3 L7.3,27.4 M8.7,29.3 L10.1,27.5 M8.7,26.6 L7.3,24.8 M8.7,26.6 L10.2,24.8 M14.1,34 L14.1,23.8 M14.1,29.4 L12.7,27.6 M14.1,29.4 L15.5,27.6 M14.1,26.8 L12.7,25.1 M14.1,26.8 L15.5,25.1 M18.2,34 L14.4,16.3 M16.5,26.0 L13.5,23.5 M16.5,26.0 L18.3,22.4 M15.6,21.6 L12.5,19.0 M15.6,21.6 L17.3,18.0 M22.6,34 L25.4,16.3 M23.9,26.0 L22.0,22.6 M23.9,26.0 L26.8,23.4 M24.6,21.6 L22.7,18.2 M24.6,21.6 L27.5,18.9 M27.1,34 L27.9,20.3 M27.5,27.9 L25.8,25.4 M27.5,27.9 L29.5,25.6 M27.7,24.4 L26.0,22.0 M27.7,24.4 L29.7,22.2 M34.9,34 L33.8,12.9 M34.4,24.5 L31.3,21.0 M34.4,24.5 L37.1,20.7 M34.1,19.2 L31.1,15.7 M34.1,19.2 L36.8,15.4 M42.8,34 L44.5,24.2 M43.6,29.6 L42.5,27.6 M43.6,29.6 L45.2,28.1 M44.0,27.1 L43.0,25.2 M44.0,27.1 L45.6,25.7 M47.9,34 L45.7,22.2 M46.9,28.7 L44.9,26.9 M46.9,28.7 L48.1,26.3 M46.4,25.7 L44.4,24.0 M46.4,25.7 L47.6,23.4 M53.2,34 L49.1,8.2 M51.3,22.4 L47.1,18.5 M51.3,22.4 L54.1,17.4 M50.3,15.9 L46.1,12.0 M50.3,15.9 L53.1,10.9 M59.5,34 L58.1,11.6 M58.9,23.9 L55.6,20.2 M58.9,23.9 L61.6,19.9 M58.5,18.3 L55.2,14.6 M58.5,18.3 L61.3,14.3' fill='none' stroke='black' stroke-width='0.7' stroke-linecap='round'/%3E%3C/svg%3E") repeat-x left bottom / 46px 26px, linear-gradient(90deg, #000 0 16%, transparent 34%, transparent 70%, #000 90%); mask-composite: intersect; }
  @keyframes frost { 50% { opacity: 0.6; } }
  .mode-frost .icon { color: rgb(var(--ice)); }
  :global(.look-paper) .mode-frost .icon { color: rgb(var(--ink)); }
  :global(.look-paper) .frost::after { background: rgba(var(--ink), 0.6); }
  /* Fan or drying: the air drifts slowly sideways, no warmth and no cold. */
  .mode-air .air { opacity: calc(0.5 * var(--glow, 1)); }
  .mode-air .air i {
    top: 0; left: -40%; right: -40%; height: 100%; transform: translateX(-12%);
    background: linear-gradient(90deg, rgba(var(--ink), 0) 0%, rgba(var(--ink), 0.1) 30%, rgba(var(--ink), 0) 50%, rgba(var(--ink), 0.08) 75%, rgba(var(--ink), 0) 100%);
    animation: drift 9s ease-in-out infinite;
  }
  @keyframes drift { 50% { transform: translateX(12%); } }
  .icon { position: absolute; left: 18px; top: 16px; width: 30px; height: 30px; color: var(--text-dim); transition: color 0.3s; }
  .icon svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .icon .mercury { stroke-width: 2.4; opacity: 0; }
  .mode-heat .icon { color: rgb(var(--warm)); }
  .mode-cool .icon { color: rgb(var(--cold)); }
  .mode-heat .icon .mercury, .mode-cool .icon .mercury { opacity: 1; }
  .icon.own { display: flex; --mdc-icon-size: 100%; }
  .icon.own :global(svg) { width: 100%; height: 100%; }
  /* The one number: how warm it is inside, quiet, at the top right. */
  .inside { position: absolute; right: 18px; top: 14px; font-size: 26px; font-weight: 300; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--text); opacity: 0.9; }
  .off .inside { color: var(--text-dim); }

  .text { position: absolute; left: 18px; right: 16px; bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mode-heat .words, .mode-cool .words, .mode-frost .words, .sliding .words { color: rgba(var(--ink), 0.88); }
  .gone { opacity: 0.55; cursor: default; }

  .low .icon { top: 50%; left: 14px; width: 26px; height: 26px; transform: translateY(-50%); }
  .low .text { left: 54px; right: 88px; bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .low .inside { top: 50%; transform: translateY(-50%); font-size: 22px; }
  .big .icon { left: 22px; top: 20px; width: 36px; height: 36px; }
  .big .inside { right: 22px; top: 16px; font-size: 40px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Paper: no glow on paper. Warmth is ink hatching that rises from the floor; cool air is fine dots from above. */
  :global(.look-paper) .air i { background: repeating-linear-gradient(135deg, rgba(var(--ink), 0.2) 0 1px, transparent 1px 7px); box-shadow: inset 0 1.5px 0 rgb(var(--ink)); }
  :global(.look-paper) .mode-cool .air i { background: radial-gradient(rgba(var(--ink), 0.3) 1px, transparent 1.4px) 0 0 / 7px 7px; box-shadow: inset 0 -1.5px 0 rgb(var(--ink)); }
  :global(.look-paper) .mode-heat .icon, :global(.look-paper) .mode-cool .icon { color: rgb(var(--ink)); }
  :global(.look-paper) .name, :global(.look-paper) .words { background: var(--surface); align-self: flex-start; padding: 1px 4px; margin-left: -4px; max-width: calc(100% + 4px); }
  :global(.look-paper) .air i { animation: none; }
  /* Paper keeps its hatching still: no haze on paper. */
  :global(.look-paper) .haze { display: none; }
  :global(.look-paper) .frost { background: radial-gradient(rgba(var(--ink), 0.28) 1px, transparent 1.4px) 0 0 / 5px 5px; box-shadow: none; -webkit-mask: linear-gradient(90deg, #000, transparent 30%, transparent 70%, #000); mask: linear-gradient(90deg, #000, transparent 30%, transparent 70%, #000); animation: none; }
  :global(.look-paper) .mode-rest .air { display: none; }
  :global(.look-paper) .low .air i { box-shadow: none; }
  :global(.look-paper) .inside { background: var(--surface); padding: 0 4px; }
  /* Monochrome: the air is white light, never colored. */
  :global(.look-monochrome) .living { --warm: 255, 255, 255; --cold: 255, 255, 255; }
  :global(.look-monochrome) .mode-heat .air, :global(.look-monochrome) .mode-cool .air { opacity: 0.4; }
  :global(.look-monochrome) .haze { opacity: 0.45; }
  /* Daylight is already sky blue: cool air shows as white frost from above. */
  :global(.look-daylight) .living { --cold: 255, 255, 255; }
  /* Light looks: the words sit over pale air, so they keep the ink color. */
  :global(.look-theme) .mode-heat .icon, :global(.look-daylight) .mode-heat .icon { color: rgb(var(--ink)); }

  @media (prefers-reduced-motion: reduce) { .air i, .frost { animation: none !important; transition: none; } .haze { display: none; } }
</style>

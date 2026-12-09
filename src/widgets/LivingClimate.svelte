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
    --warm: 255, 138, 61; --cold: 92, 172, 255;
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
  /* While it works, the warmth breathes upward very slowly, like warm air over a radiator. */
  .mode-heat .air i { animation: rise 7s ease-in-out infinite; }
  .mode-cool .air i { animation: fall 7s ease-in-out infinite; }
  @keyframes rise { 50% { transform: translateY(calc((1 - var(--reach)) * 100% - 6%)); } }
  @keyframes fall { 50% { transform: translateY(calc((var(--reach) - 1) * 100% + 6%)); } }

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
  .mode-heat .words, .mode-cool .words, .sliding .words { color: rgba(var(--ink), 0.88); }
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
  :global(.look-paper) .mode-rest .air { display: none; }
  :global(.look-paper) .low .air i { box-shadow: none; }
  :global(.look-paper) .inside { background: var(--surface); padding: 0 4px; }
  /* Monochrome: the air is white light, never colored. */
  :global(.look-monochrome) .living { --warm: 255, 255, 255; --cold: 255, 255, 255; }
  :global(.look-monochrome) .mode-heat .air, :global(.look-monochrome) .mode-cool .air { opacity: 0.4; }
  /* Daylight is already sky blue: cool air shows as white frost from above. */
  :global(.look-daylight) .living { --cold: 255, 255, 255; }
  /* Light looks: the words sit over pale air, so they keep the ink color. */
  :global(.look-theme) .mode-heat .icon, :global(.look-daylight) .mode-heat .icon { color: rgb(var(--ink)); }

  @media (prefers-reduced-motion: reduce) { .air i { animation: none !important; transition: none; } }
</style>

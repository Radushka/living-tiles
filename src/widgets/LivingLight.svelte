<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import type { Action } from "svelte/action";
  import { lightLook } from "../lib/livingTiles";
  import { createLiveSender } from "../lib/liveDim";

  // A living light tile: the lamp's own light falls into the tile, in its real color, as strong as the lamp
  // is bright. Plain words instead of numbers ("Warm, soft", "Off since 6:10 PM"). The whole tile is the
  // slider: slide sideways to dim, and the light follows the finger. A tap turns it on or off.
  let {
    entity, name, h24, now, call, more, tapAs, holdAs, own, slide = true, icon,
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    /** My style: the person's own tap and hold actions, their own words for a state, no slide, their own icon. */
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
    slide?: boolean;
    icon?: Action<HTMLElement, HassEntity | undefined>;
  } = $props();

  const look = $derived(lightLook(entity, now, h24));
  let dragValue = $state<number | null>(null);
  const level = $derived(dragValue ?? look.level);
  const lit = $derived(dragValue !== null ? dragValue > 0 : look.on);
  const rgb = $derived(look.rgb.join(","));

  let el: HTMLElement;
  // Size classes from the tile's real size (container queries missed a tile whose height came late).
  let w = $state(0), h = $state(0);
  let startX = 0, startY = 0, startValue = 0, dragging = false, holdTimer = 0, held = false;
  let sender: ReturnType<typeof createLiveSender> | null = null;

  function send(v: number) {
    const id = entity!.entity_id;
    return v === 0 ? call("light", "turn_off", { entity_id: id }) : call("light", "turn_on", { entity_id: id, brightness_pct: v, transition: 0.2 });
  }

  function down(e: PointerEvent) {
    if (!entity || !look.ok) return;
    startX = e.clientX;
    startY = e.clientY;
    startValue = look.level;
    dragging = false;
    held = false;
    sender = look.dimmable && slide ? createLiveSender(send) : null;
    el.setPointerCapture(e.pointerId);
    // A long press opens Home Assistant's own window for the light (colors, effects, history).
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
      if (!sender || Math.abs(dx) < 8) return;
      dragging = true;
      clearTimeout(holdTimer);
    }
    // One full slide across the tile covers the whole range, so a big tile is as easy as a slider.
    dragValue = Math.round(Math.min(100, Math.max(0, startValue + (dx / el.clientWidth) * 100)));
    sender!.set(dragValue);
  }
  async function up(e: PointerEvent) {
    clearTimeout(holdTimer);
    if (!el.hasPointerCapture(e.pointerId)) return;
    el.releasePointerCapture(e.pointerId);
    if (held) return;
    if (dragging && dragValue !== null) {
      sender?.set(dragValue);
      // The finger's value stays a moment, so the light does not jump back while Home Assistant catches up.
      setTimeout(() => (dragValue = null), 900);
    } else if (tapAs) {
      tapAs();
    } else if (entity) {
      call("light", look.on ? "turn_off" : "turn_on", { entity_id: entity.entity_id });
    }
  }
  function key(e: KeyboardEvent) {
    if (!entity || !look.ok) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); call("light", look.on ? "turn_off" : "turn_on", { entity_id: entity.entity_id }); }
    else if (look.dimmable && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      void send(Math.min(100, Math.max(0, look.level + (e.key === "ArrowRight" ? 10 : -10))));
    }
  }
</script>

<div
  class="living light"
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  class:on={lit}
  class:off={!lit}
  class:gone={!look.ok}
  class:sliding={dragValue !== null}
  style="--c: {rgb}; --s: {level / 100}"
  bind:this={el}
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
  aria-valuetext={look.words}
  tabindex="0"
>
  <div class="pool"></div>
  <div class="level"><i></i></div>
  {#if icon}
  <span class="icon own" aria-hidden="true" use:icon={entity}></span>
  {:else}
  <span class="icon" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" /></svg>
  </span>
  {/if}
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{dragValue !== null ? `${dragValue}%` : own ?? look.words}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden; container-type: size;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent; outline: none;
    transition: transform 0.25s var(--ease);
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }

  /* The lamp's light, falling into the tile from above. Only opacity and transform move, so it stays smooth
     on slow tablets. */
  .pool {
    position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.5s var(--ease);
    background:
      radial-gradient(110% 130% at 22% -28%, rgba(var(--c), 0.95), rgba(var(--c), 0.42) 42%, rgba(var(--c), 0) 78%),
      radial-gradient(90% 60% at 50% 120%, rgba(var(--c), 0.12), transparent 70%);
  }
  .on .pool { opacity: calc((0.32 + var(--s) * 0.68) * var(--glow, 1)); filter: saturate(var(--glow-color, 1)); }
  .icon.own { display: flex; --mdc-icon-size: 100%; }
  .icon.own :global(svg) { width: 100%; height: 100%; }
  .sliding .pool { transition: opacity 0.12s linear; }

  /* How bright, as a band of light with a fine edge. It is faint at rest and clear while sliding. */
  .level { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 0.4s; }
  .on .level { opacity: 0.6; }
  .sliding .level { opacity: 1; }
  .level i {
    position: absolute; inset: 0; transform: translateX(calc((var(--s) - 1) * 100%)); will-change: transform;
    background: linear-gradient(90deg, rgba(var(--c), 0.0), rgba(var(--c), 0.16));
    box-shadow: inset -1.5px 0 0 rgba(var(--c), 0);
    transition: transform 0.3s var(--ease), box-shadow 0.3s;
  }
  .sliding .level i { transition: box-shadow 0.2s; box-shadow: inset -1.5px 0 0 rgba(var(--c), 0.8); }

  .icon { position: absolute; left: 18px; top: 16px; width: 30px; height: 30px; color: var(--text-dim); transition: color 0.3s, filter 0.3s; }
  .icon svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .on .icon { color: rgb(var(--c)); filter: drop-shadow(0 0 6px rgba(var(--c), 0.8)) brightness(1.25); }

  .text { position: absolute; left: 18px; right: 16px; bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  .on .words { color: rgba(var(--ink), 0.82); }
  .gone { opacity: 0.55; cursor: default; }

  /* A low tile (one row on a sections dashboard): icon on the left, words beside it. */
  .low .icon { top: 50%; left: 14px; width: 26px; height: 26px; transform: translateY(-50%); }
  .low .text { left: 54px; bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .low .pool { background: radial-gradient(70% 160% at 0% 50%, rgba(var(--c), 0.9), rgba(var(--c), 0.35) 45%, rgba(var(--c), 0) 80%); }
  /* A big tile gets bigger words. */
  .big .icon { left: 22px; top: 20px; width: 36px; height: 36px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Paper: no glow on paper. The light is ink hatching, as far as the lamp is bright, with a firm ink edge. */
  :global(.look-paper) .pool { display: none; }
  :global(.look-paper) .level { opacity: 0; }
  :global(.look-paper) .on .level, :global(.look-paper) .sliding .level { opacity: 1; }
  :global(.look-paper) .level i { background: repeating-linear-gradient(135deg, rgba(var(--ink), 0.22) 0 1px, transparent 1px 7px); box-shadow: inset -1.5px 0 0 rgb(var(--ink)); }
  :global(.look-paper) .on .icon { color: rgb(var(--ink)); filter: none; }
  :global(.look-paper) .on .icon svg { fill: rgba(var(--ink), 0.12); }
  :global(.look-paper) .text { gap: 0; }
  :global(.look-paper) .name, :global(.look-paper) .words { background: var(--surface); align-self: flex-start; padding: 1px 4px; margin-left: -4px; max-width: calc(100% + 4px); }
  /* My theme and Daylight can be light: a pale light would vanish, so the bulb keeps an ink line and fills with the light. */
  :global(.look-theme) .on .icon, :global(.look-daylight) .on .icon { color: rgb(var(--ink)); filter: none; }
  :global(.look-theme) .on .icon svg, :global(.look-daylight) .on .icon svg { fill: rgba(var(--c), 0.95); }
  /* Monochrome: the light is white light, never colored. */
  :global(.look-monochrome) .living { --c: 255, 255, 255 !important; }
  :global(.look-monochrome) .on .pool { opacity: calc(0.18 + var(--s) * 0.4); }

  @media (prefers-reduced-motion: reduce) { .pool, .level i, .living { transition: none; } }
</style>

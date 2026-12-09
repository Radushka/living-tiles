<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import type { Action } from "svelte/action";
  import { glowRgb, mediaLook } from "../lib/livingTiles";
  import { coverColors } from "../lib/coverColors";
  import { createLiveSender } from "../lib/liveDim";
  import { t } from "../lib/i18n.svelte";
  import Marquee from "./Marquee.svelte";

  // A living Now playing tile (Radu, 30 Nov 2026): the cover's own colors fill the tile, the way a lamp's light fills
  // the Light tile. The music is the light of the tile. While it plays, the two colors drift very slowly; when it
  // pauses, they rest and fade. Plain words in time ("Bohemian Rhapsody, 3 min left"). Slide across for the volume,
  // tap to play or pause, hold for Home Assistant's own window.
  let {
    entity, name, h24, now, call, more, tapAs, holdAs, own, slide = true, icon,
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
    icon?: Action<HTMLElement, HassEntity | undefined>;
  } = $props();

  const look = $derived(mediaLook(entity, now, h24));
  // The cover's two colors. Without a cover (or one we may not read), a soft violet, the color of music in our looks.
  const FALLBACK: [[number, number, number], [number, number, number]] = [[150, 120, 255], [255, 120, 170]];
  let colors = $state<[[number, number, number], [number, number, number]]>(FALLBACK);
  // The picture's address as plain text: the tile's words change every minute, and the cover must not reload with them.
  const picture = $derived(look.picture);
  // The cover shows once its picture has loaded. Kept by address, so a new song never shows the old cover.
  let loaded = $state("");
  const coverOk = $derived(!!picture && loaded === picture);
  $effect(() => {
    const src = picture;
    if (!src) { colors = FALLBACK; return; }
    let live = true;
    coverColors(src).then((c) => {
      if (!live) return;
      const a = glowRgb(c?.[0]), b = glowRgb(c?.[1]);
      colors = a && b ? [a, b] : FALLBACK;
    });
    return () => { live = false; };
  });

  let dragValue = $state<number | null>(null);
  const volume = $derived(dragValue ?? look.volume ?? 0);
  const canSlide = $derived(slide && look.canVolume && look.volume !== undefined);
  let el: HTMLElement;
  let w = $state(0), h = $state(0), th = $state(42);
  let startX = 0, startY = 0, startValue = 0, dragging = false, holdTimer = 0, held = false;
  let sender: ReturnType<typeof createLiveSender> | null = null;

  const send = (v: number) => call("media_player", "volume_set", { entity_id: entity!.entity_id, volume_level: Math.round(v) / 100 });
  function playPause() {
    if (!entity) return;
    if (entity.state === "off" && look.canTurnOn) void call("media_player", "turn_on", { entity_id: entity.entity_id });
    else if (look.canPlay) void call("media_player", look.playing ? "media_pause" : "media_play", { entity_id: entity.entity_id });
    else more?.();
  }
  function down(e: PointerEvent) {
    if (!entity || !look.ok) return;
    startX = e.clientX;
    startY = e.clientY;
    startValue = look.volume ?? 0;
    dragging = false;
    held = false;
    sender = canSlide ? createLiveSender(send) : null;
    el.setPointerCapture(e.pointerId);
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => { if (!dragging) { held = true; (holdAs ?? more)?.(); } }, 550);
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
    // One full slide across the tile is the whole range, like the Light tile.
    dragValue = Math.round(Math.min(100, Math.max(0, startValue + (dx / el.clientWidth) * 100)));
    sender!.set(dragValue);
  }
  function up(e: PointerEvent) {
    clearTimeout(holdTimer);
    if (!el.hasPointerCapture(e.pointerId)) return;
    el.releasePointerCapture(e.pointerId);
    if (held) return;
    if (dragging && dragValue !== null) {
      sender?.set(dragValue);
      setTimeout(() => (dragValue = null), 900);
    } else if (tapAs) tapAs();
    else playPause();
  }
  function key(e: KeyboardEvent) {
    if (!entity || !look.ok) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playPause(); }
    else if (canSlide && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      void send(Math.min(100, Math.max(0, (look.volume ?? 0) + (e.key === "ArrowRight" ? 5 : -5))));
    }
  }
  const words = $derived(dragValue !== null ? t("Volume {n}%", { n: dragValue }) : own ?? look.words);
</script>

<div
  class="living media"
  class:playing={look.playing}
  class:paused={look.paused}
  class:quiet={look.quiet}
  class:gone={!look.ok}
  class:sliding={dragValue !== null}
  class:has-cover={coverOk}
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  style="--c1: {colors[0].join(',')}; --c2: {colors[1].join(',')}; --v: {volume / 100}; --cs: {Math.round(Math.max(28, Math.min(56, h - th - 40)))}px"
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
  aria-valuenow={volume}
  aria-valuetext={words}
  tabindex="0"
>
  <div class="glow" aria-hidden="true"><i class="a"></i><i class="b"></i></div>
  <div class="level" aria-hidden="true"><i></i></div>
  {#if picture && !icon}
    <span class="cover" aria-hidden="true">
      <img src={picture} alt="" draggable="false" onload={(e) => (loaded = (e.currentTarget as HTMLImageElement).getAttribute("src") ?? "")} />
      <svg class="note" viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></svg>
    </span>
  {:else if icon}
    <span class="icon own" aria-hidden="true" use:icon={entity}></span>
  {:else}
    <span class="cover empty" aria-hidden="true">
      <svg class="note" viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></svg>
    </span>
  {/if}
  <span class="state" aria-hidden="true">
    {#if look.playing}<i></i><i></i><i></i>{:else if look.paused}<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12" /></svg>{/if}
  </span>
  <span class="text" bind:clientHeight={th}>
    <span class="name">{name}</span>
    <span class="words">{#if look.playing && dragValue === null && !own}<Marquee text={words} when={look.title ?? ""} />{:else}{words}{/if}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent; outline: none; transition: transform 0.25s var(--ease);
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }

  /* The cover's colors, filling the tile. Two soft lights that drift slowly while the music plays.
     Only transform and opacity move, so it stays smooth on slow tablets. */
  .glow { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s var(--ease); }
  .glow i { position: absolute; width: 130%; height: 150%; will-change: transform; }
  .glow .a { left: -45%; top: -70%; background: radial-gradient(closest-side, rgba(var(--c1), 0.95), rgba(var(--c1), 0.35) 55%, rgba(var(--c1), 0)); }
  .glow .b { right: -55%; bottom: -80%; background: radial-gradient(closest-side, rgba(var(--c2), 0.85), rgba(var(--c2), 0.3) 55%, rgba(var(--c2), 0)); }
  .playing .glow { opacity: calc(0.85 * var(--glow, 1)); filter: saturate(var(--glow-color, 1)); }
  .paused .glow { opacity: calc(0.38 * var(--glow, 1)); }
  .playing .glow .a { animation: drift-a 18s ease-in-out infinite; }
  .playing .glow .b { animation: drift-b 23s ease-in-out infinite; }
  @keyframes drift-a { 50% { transform: translate(14%, 10%) scale(1.08); } }
  @keyframes drift-b { 50% { transform: translate(-12%, -8%) scale(1.1); } }

  /* The volume, as a band with a fine edge, only while sliding. */
  .level { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 0.3s; }
  .sliding .level { opacity: 1; }
  .level i {
    position: absolute; inset: 0; transform: translateX(calc((var(--v) - 1) * 100%));
    background: linear-gradient(90deg, rgba(var(--ink), 0), rgba(var(--ink), 0.14)); box-shadow: inset -1.5px 0 0 rgba(var(--ink), 0.8);
  }

  /* The cover, small and sharp, like a sleeve on a shelf. */
  .cover { position: absolute; left: 16px; top: 12px; width: var(--cs, 46px); height: var(--cs, 46px); border-radius: 8px; overflow: hidden;
    background: rgba(var(--ink), 0.08); box-shadow: 0 4px 14px -4px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(var(--ink), 0.12); transition: opacity 0.4s, filter 0.4s; }
  .cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.4s; }
  .has-cover .cover img { opacity: 1; }
  .note { position: absolute; left: 50%; top: 50%; width: 55%; height: 55%; transform: translate(-50%, -50%); fill: none; stroke: var(--text-dim); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .has-cover .note { display: none; }
  .quiet .cover, .paused .cover { filter: saturate(0.4); opacity: 0.75; }
  .icon { position: absolute; left: 18px; top: 16px; width: 30px; height: 30px; color: var(--text-dim); }
  .icon.own { display: flex; --mdc-icon-size: 100%; }
  .playing .icon { color: rgb(var(--c1)); }

  /* Playing: three small bars that breathe; paused: two quiet lines. Top right, out of the way. */
  .state { position: absolute; right: 16px; top: 18px; height: 14px; display: flex; align-items: flex-end; gap: 2.5px; color: rgba(var(--ink), 0.85); }
  .state i { width: 3px; height: 100%; border-radius: 2px; background: currentColor; transform-origin: bottom; animation: beat 1.1s ease-in-out infinite; }
  .state i:nth-child(2) { animation-delay: -0.35s; animation-duration: 0.9s; }
  .state i:nth-child(3) { animation-delay: -0.7s; animation-duration: 1.3s; }
  @keyframes beat { 0%, 100% { transform: scaleY(0.35); } 50% { transform: scaleY(1); } }
  .state svg { width: 16px; height: 16px; fill: none; stroke: var(--text-dim); stroke-width: 2.4; stroke-linecap: round; }

  .text { position: absolute; left: 18px; right: 16px; bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .playing .words, .sliding .words { color: rgba(var(--ink), 0.88); }
  .gone { opacity: 0.55; cursor: default; }

  /* A low tile: the cover on the left, the words beside it. */
  .low .cover { top: 50%; left: 12px; width: 40px; height: 40px; transform: translateY(-50%); border-radius: 6px; }
  .low .icon { top: 50%; left: 14px; width: 26px; height: 26px; transform: translateY(-50%); }
  .low .text { left: 64px; right: 40px; bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; }
  .low .state { top: 50%; transform: translateY(-50%); }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .low .glow .a { left: -60%; top: -150%; }
  /* A big tile: a bigger cover, bigger words. */
  .big .cover { left: 20px; top: 18px; width: 72px; height: 72px; border-radius: 10px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }
  .big .state { right: 22px; top: 24px; }

  /* Paper: no glow on paper. The cover is printed in ink, and the volume is ink hatching. */
  :global(.look-paper) .glow { display: none; }
  :global(.look-paper) .cover { filter: grayscale(1) contrast(1.3); box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); opacity: 1; }
  :global(.look-paper) .cover img { mix-blend-mode: multiply; }
  :global(.look-paper) .level i { background: repeating-linear-gradient(135deg, rgba(var(--ink), 0.22) 0 1px, transparent 1px 7px); box-shadow: inset -1.5px 0 0 rgb(var(--ink)); }
  :global(.look-paper) .name, :global(.look-paper) .words { background: var(--surface); align-self: flex-start; padding: 1px 4px; margin-left: -4px; max-width: calc(100% + 4px); }
  /* Monochrome: the cover in black and white, the light white. */
  :global(.look-monochrome) .living { --c1: 255, 255, 255 !important; --c2: 255, 255, 255 !important; }
  :global(.look-monochrome) .cover { filter: grayscale(1); }
  :global(.look-monochrome) .playing .glow { opacity: 0.22; }
  /* My theme can be light: the cover's colors tint the page more softly, so the words stay clear. */
  :global(.look-theme) .playing .glow { opacity: calc(0.55 * var(--glow, 1)); }

  @media (prefers-reduced-motion: reduce) { .glow i, .state i { animation: none !important; } .glow { transition: none; } }
</style>

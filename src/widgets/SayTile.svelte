<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import type { Action } from "svelte/action";
  import { sayWords } from "../lib/livingTiles";

  // The Say tile: any device, in one sentence ("Open 12 min", "Air is getting stale", "Dryer done 10 min ago").
  // The sentence is the hero; the name is small above it. Something that needs you gets a warm edge.
  // A tap toggles a switch-like device, or opens its details; a long press always opens the details.
  let {
    entity, name, h24, now, words, icon, call, more, tapAs, holdAs,
  }: {
    entity: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    words?: Record<string, string>;
    icon?: Action<HTMLElement, HassEntity | undefined>;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    /** My style: the person's own tap and hold actions. */
    tapAs?: () => void;
    holdAs?: () => void;
  } = $props();

  const said = $derived(sayWords(entity, now, h24, words));
  const on = $derived(!!entity && ["on", "open", "unlocked", "playing", "home", "cleaning"].includes(entity.state));
  let w = $state(0), h = $state(0);
  let holdTimer = 0, held = false;

  function down() {
    held = false;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => { held = true; (holdAs ?? more)?.(); }, 550);
  }
  function up() {
    clearTimeout(holdTimer);
    if (held || !entity) return;
    if (tapAs) return tapAs();
    if (said.toggles) call("homeassistant", "toggle", { entity_id: entity.entity_id });
    else more?.();
  }
  const noop: Action<HTMLElement, HassEntity | undefined> = () => {};
  const iconAction = $derived(icon ?? noop);
</script>

<div
  class="living say level-{said.level}"
  class:on
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  onpointerdown={down}
  onpointerup={up}
  onpointercancel={() => clearTimeout(holdTimer)}
  oncontextmenu={(e) => e.preventDefault()}
  onkeydown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); up(); } }}
  role="button"
  tabindex="0"
  aria-label="{name}: {said.text}"
>
  <span class="icon" use:iconAction={entity}></span>
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{said.text}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; outline: none;
    transition: transform 0.25s var(--ease), box-shadow 0.4s;
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }
  /* Needs a look: a warm edge. Danger: a red edge that breathes slowly. */
  .level-1 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 179, 92, 0.75), var(--shadow); }
  /* Only the opacity of a layer breathes: an animated shadow would repaint the tile sixty times a second, all day. */
  .level-2 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 107, 87, 0.35), var(--shadow); }
  .level-2::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1.5px rgba(255, 107, 87, 0.9); animation: alert 2.6s ease-in-out infinite; }
  @keyframes alert { 50% { opacity: 0.25; } }

  .icon { position: absolute; left: 18px; top: 16px; width: 28px; height: 28px; color: var(--text-dim); --mdc-icon-size: 28px; display: flex; }
  .icon :global(svg) { width: 100%; height: 100%; }
  .on .icon { color: var(--accent); }
  .level-1 .icon { color: #ffb35c; }
  .level-2 .icon { color: #ff6b57; }
  .text { position: absolute; left: 18px; right: 16px; bottom: 14px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-s); line-height: 1.2; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* The sentence is the hero: larger, and up to two lines. */
  .words { font-size: 19px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.18; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }

  .low .icon { top: 50%; left: 14px; width: 24px; height: 24px; transform: translateY(-50%); --mdc-icon-size: 24px; }
  .low .text { left: 52px; bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; }
  .low .name { font-size: 12px; }
  .low .words { font-size: 15px; -webkit-line-clamp: 1; line-clamp: 1; white-space: nowrap; display: block; text-overflow: ellipsis; }
  .big .icon { left: 22px; top: 20px; width: 34px; height: 34px; --mdc-icon-size: 34px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 15px; }
  .big .words { font-size: 26px; }

  :global(.look-paper) .level-1 { box-shadow: var(--edge), inset 0 0 0 3px rgb(var(--ink)); }
  :global(.look-paper) .level-2 { box-shadow: var(--edge), inset 0 0 0 3px rgb(var(--ink)); }
  :global(.look-paper) .level-2::after { display: none; }
  :global(.look-paper) .on .icon, :global(.look-paper) .level-1 .icon, :global(.look-paper) .level-2 .icon { color: rgb(var(--ink)); }
  :global(.look-monochrome) .on .icon { color: #fff; }
  @media (prefers-reduced-motion: reduce) { .level-2::after { animation: none; } }
</style>

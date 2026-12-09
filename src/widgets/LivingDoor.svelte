<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { doorLook, isGarage } from "../lib/livingTiles";
  import { t } from "../lib/i18n.svelte";

  // A living door tile: the tile is the door. The leaf stands ajar while the door is open, with the light of the other
  // side in the gap; the bolt slides into the frame when it is locked. A tap locks. Unlocking takes a press and hold,
  // while a ring fills around the handle, so a lock never opens by accident (a pocket, a child, a cat).
  let {
    lock, door, name, h24, now, call, more, tapAs, holdAs, own,
  }: {
    lock: HassEntity | undefined;
    door: HassEntity | undefined;
    name: string;
    h24?: boolean;
    now: number;
    call: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
    more?: () => void;
    tapAs?: () => void;
    holdAs?: () => void;
    own?: string;
  } = $props();

  const UNLOCK_HOLD = 800;
  const look = $derived(doorLook(lock, door, now, h24));
  // A garage door is drawn as a garage door: wide, in panels, and it rolls up when it opens.
  const garage = $derived(isGarage(lock, door));
  // A garage door opener (a cover) with no lock: opening it takes a press and hold, like unlocking; a tap closes it.
  const opener = $derived(!lock && !!door && door.entity_id.startsWith("cover."));
  let w = $state(0), h = $state(0);
  let holding = $state(false);
  let hint = $state(false);
  let holdTimer = 0, hintTimer = 0, done = false, startX = 0, startY = 0;

  // The words use all the room the door leaves them.
  const doorW = $derived(garage ? Math.min(w * 0.3, Math.max(0, h - (h <= 90 ? 18 : 38)) * 1.15) : Math.min(w * 0.34, Math.max(0, h - (h <= 90 ? 18 : 38)) * 0.5));
  const guarded = $derived(((!!lock && look.locked === true && !look.jammed) || (opener && !look.open && !look.moving)) && !holdAs);
  function down(e: PointerEvent) {
    if (!look.ok) return;
    done = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTimeout(holdTimer);
    if (guarded) {
      holding = true;
      hint = false;
      holdTimer = window.setTimeout(() => {
        done = true;
        holding = false;
        navigator.vibrate?.(15);
        if (lock) void call("lock", "unlock", { entity_id: lock.entity_id });
        else void call("cover", "open_cover", { entity_id: door!.entity_id });
      }, UNLOCK_HOLD);
    } else {
      holdTimer = window.setTimeout(() => { done = true; (holdAs ?? more)?.(); }, 550);
    }
  }
  function cancel() {
    clearTimeout(holdTimer);
    holding = false;
  }
  function moved(e: PointerEvent) {
    // A finger that scrolls the page is not a press.
    if (Math.abs(e.clientX - startX) > 12 || Math.abs(e.clientY - startY) > 12) cancel();
  }
  function up() {
    const wasHolding = holding;
    cancel();
    if (done || !look.ok) return;
    if (tapAs) return tapAs();
    if (wasHolding) {
      // Let go too soon: the tile says how to unlock, and stays locked.
      hint = true;
      clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => (hint = false), 1800);
      return;
    }
    if (lock && look.locked === false && !look.open) void call("lock", "lock", { entity_id: lock.entity_id });
    else if (opener && look.open && !look.moving) void call("cover", "close_cover", { entity_id: door!.entity_id });
    else more?.();
  }
  function key(e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (lock && look.locked === false && !look.open) void call("lock", "lock", { entity_id: lock.entity_id });
    else if (opener && look.open && !look.moving) void call("cover", "close_cover", { entity_id: door!.entity_id });
    else more?.();
  }
</script>

<div
  class="living door level-{look.level}"
  class:open={look.open}
  class:locked={look.locked === true}
  class:unlocked={look.locked === false}
  class:moving={look.moving}
  class:holding
  class:garage
  class:gone={!look.ok}
  class:low={h > 0 && h <= 90}
  class:big={h >= 170 && w >= 260}
  bind:clientWidth={w}
  bind:clientHeight={h}
  style="--hold: {UNLOCK_HOLD}ms; --dw: {doorW}px"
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
  <div class="frame" aria-hidden="true">
    <div class="beyond"></div>
    {#if garage}
      <div class="roll"><i></i><i></i><i></i><i></i><span class="handle"></span></div>
    {:else}
      <div class="leaf">
        <span class="handle"></span>
      </div>
    {/if}
    {#if lock}<span class="bolt"></span>{/if}
    <svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" pathLength="100" /></svg>
  </div>
  <span class="text">
    <span class="name">{name}</span>
    <span class="words">{hint ? (lock ? t("Hold to unlock") : t("Hold to open")) : own ?? look.words}</span>
  </span>
</div>

<style>
  .living {
    position: relative; flex: 1; min-height: 0; overflow: hidden;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; outline: none;
    transition: transform 0.25s var(--ease), box-shadow 0.4s;
    --gap: 255, 196, 120;
  }
  .living:active { transform: scale(0.985); }
  .living:focus-visible { box-shadow: var(--edge), 0 0 0 2px var(--accent); }
  .level-1 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 179, 92, 0.75), var(--shadow); }
  /* A door open too long: a red edge that breathes. Only the opacity of a layer moves (an animated shadow would
     make the browser repaint the tile sixty times a second, all day). */
  .level-2 { box-shadow: var(--edge), inset 0 0 0 1.5px rgba(255, 107, 87, 0.35), var(--shadow); }
  .level-2::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1.5px rgba(255, 107, 87, 0.9); animation: alert 2.6s ease-in-out infinite; }
  @keyframes alert { 50% { opacity: 0.25; } }

  /* The door: a frame on the right of the tile, as tall as the tile allows. */
  .frame {
    position: absolute; right: 22px; top: 16px; bottom: 22px; aspect-ratio: 0.5; max-width: 34%;
    border-radius: 3px 3px 0 0; box-shadow: inset 0 0 0 1.5px rgba(var(--ink), 0.28);
    perspective: 220px;
  }
  /* The other side, seen through the gap: warm light. */
  .beyond { position: absolute; inset: 1.5px; border-radius: 2px 2px 0 0; background: linear-gradient(180deg, rgba(var(--gap), 0.55), rgba(var(--gap), 0.9)); opacity: 0; transition: opacity 0.6s var(--ease); }
  .open .beyond { opacity: 1; }
  .leaf {
    position: absolute; inset: 1.5px; border-radius: 2px 2px 0 0; transform-origin: 0 50%;
    background: linear-gradient(180deg, rgba(var(--ink), 0.12), rgba(var(--ink), 0.07)); box-shadow: inset 0 0 0 1px rgba(var(--ink), 0.12);
    transition: transform 0.9s var(--ease);
  }
  .open .leaf { transform: rotateY(-48deg); box-shadow: inset 0 0 0 1px rgba(var(--ink), 0.2), 4px 0 10px rgba(0, 0, 0, 0.25); }
  .handle { position: absolute; right: 18%; top: 52%; width: 3px; height: 9%; min-height: 6px; border-radius: 2px; background: rgba(var(--ink), 0.55); }
  /* The bolt: in the frame when locked, back in the door when not. */
  .bolt {
    position: absolute; right: -1px; top: calc(52% + 1px); width: 9px; height: 3px; border-radius: 2px;
    background: rgba(var(--ink), 0.7); transform: translateX(0); transition: transform 0.4s var(--ease), background 0.3s;
  }
  .unlocked .bolt { transform: translateX(-7px); background: #ffb35c; }
  .open .bolt { opacity: 0; }
  .moving .bolt { animation: nudge 0.8s ease-in-out infinite; }
  @keyframes nudge { 50% { transform: translateX(-3px); } }
  /* Press and hold: a ring fills around the handle; let go and it empties. */
  .ring { position: absolute; right: calc(18% - 10px); top: calc(52% - 9px); width: 24px; height: 24px; overflow: visible; pointer-events: none; transform: rotate(-90deg); }
  .ring circle { fill: none; stroke: var(--accent); stroke-width: 2.2; stroke-linecap: round; stroke-dasharray: 100; stroke-dashoffset: 100; opacity: 0; transition: stroke-dashoffset 0.2s, opacity 0.2s; }
  .holding .ring circle { opacity: 1; stroke-dashoffset: 0; transition: stroke-dashoffset var(--hold) linear, opacity 0.1s; }

  .text { position: absolute; left: 18px; right: calc(var(--dw) + 34px); bottom: 15px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
  .name { font-size: var(--fs-m); line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* A narrow tile puts the time on a second line rather than cut it. */
  .words { font-size: var(--fs-s); line-height: 1.25; color: var(--text-dim); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .low .words { display: block; white-space: nowrap; text-overflow: ellipsis; }
  .open .words, .unlocked .words { color: rgba(var(--ink), 0.88); }
  .gone { opacity: 0.55; cursor: default; }

  /* A garage door: wide, in four panels, and it rolls up into the frame when it opens. The light of the garage
     shows below it. The bolt is a latch at the side, low down. */
  .garage .frame { aspect-ratio: 1.15; max-width: 30%; border-radius: 4px 4px 0 0; perspective: none; overflow: hidden; }
  .roll { position: absolute; inset: 1.5px; display: flex; flex-direction: column; gap: 1.5px; transform: translateY(0); transition: transform 1.4s var(--ease); }
  .roll i { flex: 1; border-radius: 1px; background: linear-gradient(180deg, rgba(var(--ink), 0.13), rgba(var(--ink), 0.07)); box-shadow: inset 0 0 0 1px rgba(var(--ink), 0.12); }
  .roll .handle { right: auto; left: 50%; top: auto; bottom: 9%; width: 16%; height: 3px; min-height: 0; margin-left: -8%; }
  .garage.open .roll { transform: translateY(-74%); }
  .garage.moving .roll { transition-duration: 6s; }
  .garage .bolt { top: auto; bottom: 18%; }
  .garage .ring { right: calc(50% - 12px); top: auto; bottom: calc(9% - 10px); }
  .low .frame { top: 9px; bottom: 9px; right: 16px; }
  .low .text { left: 16px; bottom: auto; top: 50%; transform: translateY(-50%); gap: 0; right: calc(var(--dw) + 26px); }
  .low .name { font-size: 15px; }
  .low .words { font-size: 13px; }
  .big .frame { right: 28px; top: 22px; bottom: 28px; }
  .big .text { left: 22px; bottom: 20px; }
  .big .name { font-size: 22px; }
  .big .words { font-size: 16px; }

  /* Paper: ink lines. The open gap is hatched, the bolt is solid ink. */
  :global(.look-paper) .frame { box-shadow: inset 0 0 0 2px rgb(var(--ink)); }
  :global(.look-paper) .roll i { background: var(--surface); box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); }
  :global(.look-paper) .leaf { background: var(--surface); box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); }
  :global(.look-paper) .beyond { background: repeating-linear-gradient(135deg, rgba(var(--ink), 0.3) 0 1px, transparent 1px 5px); }
  :global(.look-paper) .unlocked .bolt, :global(.look-paper) .bolt { background: rgb(var(--ink)); }
  :global(.look-paper) .level-1, :global(.look-paper) .level-2 { box-shadow: var(--edge), inset 0 0 0 3px rgb(var(--ink)); animation: none; }
  :global(.look-paper) .level-2::after { display: none; }
  /* Monochrome: white light in the gap. */
  :global(.look-monochrome) .living { --gap: 255, 255, 255; }
  :global(.look-monochrome) .unlocked .bolt { background: #fff; }
  @media (prefers-reduced-motion: reduce) { .leaf, .roll, .bolt { transition: none; animation: none; } .level-2::after { animation: none; } }
</style>

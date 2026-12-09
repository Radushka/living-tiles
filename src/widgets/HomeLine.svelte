<script lang="ts">
  import type { LineItem } from "../lib/livingTiles";
  import { t, tn } from "../lib/i18n.svelte";
  import StudioMark from "./StudioMark.svelte";

  // The Home line: one quiet line that shows only what needs you ("Back door open 12 min"), most urgent first.
  // Everything calm stays out of it. When the whole home is calm, the line says so and almost disappears.
  // (Mushroom's chips show every chip all the time; this line is empty on a good day, and that is the point.)
  let { items, max = 3, open, credit }: { items: LineItem[]; max?: number; open?: (id: string) => void; credit?: string } = $props();

  // A narrow line shows fewer things, each in full, and counts the rest.
  let width = $state(1000);
  const fits = $derived(width < 560 ? 1 : width < 900 ? 2 : 6);
  const shown = $derived(items.slice(0, Math.max(1, Math.min(max, fits))));
  const more = $derived(items.length - shown.length);
</script>

<div class="home-line" bind:clientWidth={width} class:calm={items.length === 0} role="status" aria-live="polite">
  {#if items.length === 0}
    <span class="still">{t("Everything is calm")}</span>
  {:else}
    <span class="items">
      {#each shown as item (item.id + item.text)}
        <button class="item level-{item.level}" type="button" disabled={!item.id || !open} onclick={() => item.id && open?.(item.id)}>
          <span class="dot"></span><span class="say">{item.text}</span>
        </button>
      {/each}
      {#if more > 0}<span class="more">{tn(more, "and 1 more", "and {n} more", { n: more })}</span>{/if}
    </span>
    <span class="rest">{t("Everything else is calm")}</span>
  {/if}
  {#if credit}<a class="mark" href={credit} target="_blank" rel="noopener" title="Dashboard Studio" aria-label="Dashboard Studio"><StudioMark dim={0.3} /></a>{/if}
</div>

<style>
  .home-line {
    position: relative; flex: 1; min-height: 0; container-type: inline-size;
    display: flex; align-items: center; gap: 18px; padding: 0 20px;
    border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
    color: var(--text); font-size: var(--fs-m); overflow: hidden;
    transition: opacity 0.6s var(--ease);
  }
  .items { display: flex; align-items: center; gap: 22px; min-width: 0; flex: 1; overflow: hidden; }
  .item {
    all: unset; display: inline-flex; align-items: center; gap: 10px; min-width: 0; flex: 0 1 auto; cursor: pointer;
    white-space: nowrap; font: inherit; color: inherit;
  }
  .item:disabled { cursor: default; }
  .item:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; border-radius: 4px; }
  .say { overflow: hidden; text-overflow: ellipsis; }
  .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 10px var(--accent); }
  .level-2 .dot { background: #ff6b57; box-shadow: 0 0 12px #ff6b57; animation: breathe 2.6s ease-in-out infinite; }
  .level-0 .dot { background: rgba(var(--ink), 0.5); box-shadow: none; }
  .level-0 { color: var(--text-dim); }
  .more { color: var(--text-dim); white-space: nowrap; flex: none; }
  .rest { margin-left: auto; color: var(--text-dim); font-size: var(--fs-s); white-space: nowrap; flex: none; opacity: 0.8; }
  .mark { flex: none; margin-left: auto; line-height: 0; color: rgb(var(--ink)); opacity: 0.8; }
  .rest + .mark { margin-left: 0; }
  .still { color: var(--text-dim); font-size: var(--fs-s); letter-spacing: 0.01em; }
  .still::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 10px; vertical-align: 2px; background: rgba(var(--ink), 0.35); }
  @keyframes breathe { 50% { opacity: 0.45; transform: scale(0.8); } }
  /* A narrow line keeps the things that need you and drops the calm words. */
  @container (max-width: 560px) { .rest { display: none; } .items { gap: 16px; } }

  :global(.look-paper) .dot, :global(.look-paper) .level-2 .dot { background: rgb(var(--ink)); box-shadow: none; }
  :global(.look-paper) .level-2 .dot { width: 9px; height: 9px; border-radius: 1px; transform: rotate(45deg); animation: none; }
  :global(.look-paper) .level-0 .dot { background: none; box-shadow: inset 0 0 0 1.5px rgba(var(--ink), 0.6); }
  :global(.look-monochrome) .dot { background: #fff; box-shadow: 0 0 8px rgba(255, 255, 255, 0.6); }
  :global(.look-monochrome) .level-2 .dot { background: #fff; }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none !important; } }
</style>

<script lang="ts">
  import type { DaySpan } from "../lib/livingTiles";

  // The Day ribbon: one thin line along the bottom of a tile, lit where the thing was on today. Midnight is at the
  // left, the next midnight at the right; the part of the day still to come is left almost bare.
  let { spans, now, rgb = "255, 184, 107" }: { spans: DaySpan[]; now: number; rgb?: string } = $props();
  const d = $derived(new Date(now));
  const past = $derived((d.getHours() * 60 + d.getMinutes()) / 1440);
</script>

<div class="ribbon" style="--c: {rgb}" aria-hidden="true">
  <span class="past" style="width: {past * 100}%"></span>
  {#each spans as s (s.from)}
    <span class="span {s.kind}" style="left: {s.from * 100}%; width: {(s.to - s.from) * 100}%"></span>
  {/each}
</div>

<style>
  .ribbon { position: absolute; left: 18px; right: 18px; bottom: 7px; height: 3px; border-radius: 2px; pointer-events: none; z-index: 1; background: rgba(var(--ink), 0.05); overflow: hidden; }
  .past { position: absolute; left: 0; top: 0; bottom: 0; background: rgba(var(--ink), 0.12); }
  .span { position: absolute; top: 0; bottom: 0; border-radius: 2px; background: rgb(var(--c)); box-shadow: 0 0 6px rgba(var(--c), 0.7); }
  .span.heat { background: rgb(255, 138, 61); box-shadow: 0 0 6px rgba(255, 138, 61, 0.7); }
  .span.cool { background: rgb(92, 172, 255); box-shadow: 0 0 6px rgba(92, 172, 255, 0.7); }
  :global(.look-paper) .span, :global(.look-paper) .span.heat, :global(.look-paper) .span.cool { background: rgb(var(--ink)); box-shadow: none; }
  :global(.look-monochrome) .span { background: #fff; box-shadow: 0 0 5px rgba(255, 255, 255, 0.5); }
</style>

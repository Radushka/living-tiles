<script lang="ts">
  import { hass } from "../lib/ha.svelte";
  import { isNight } from "../lib/daylight";

  // "at": the time the condition is for ("now", or a forecast hour's time). At night the sun becomes the moon:
  // weather services say "sunny" or "partly cloudy" for a clear night too (Radu, 2026-11-09: a sun at a rainy night).
  let { condition = "", size = 28, at }: { condition?: string; size?: number; at?: number | "now" } = $props();

  const night = $derived(at !== undefined && isNight(hass.entities["sun.sun"], at === "now" ? Date.now() : at));
  // HA weather conditions grouped into a few simple icons.
  const kind = $derived.by(() => {
    if (condition === "sunny") return night ? "moon" : "sun";
    if (condition === "clear-night") return "moon";
    if (condition === "partlycloudy") return night ? "partly-night" : "partly";
    if (["rainy", "pouring"].includes(condition)) return "rain";
    if (["snowy", "snowy-rainy", "hail"].includes(condition)) return "snow";
    if (["lightning", "lightning-rainy"].includes(condition)) return "storm";
    if (condition === "fog") return "fog";
    return "cloud";
  });
</script>

<svg viewBox="0 0 32 32" width={size} height={size} aria-label={condition}>
  {#if kind === "sun" || kind === "partly"}
    <g fill="#ffd60a" transform={kind === "partly" ? "translate(-4 -4) scale(.8)" : ""}>
      <circle cx="16" cy="16" r="6" />
      {#each [0, 45, 90, 135, 180, 225, 270, 315] as a}
        <rect x="15" y="3" width="2" height="5" rx="1" transform="rotate({a} 16 16)" />
      {/each}
    </g>
  {/if}
  {#if kind === "moon"}
    <path class="pale" fill="#e5e5ea" d="M20 5a11 11 0 1 0 7 19A10 10 0 0 1 20 5Z" />
  {/if}
  {#if kind === "partly-night"}
    <path class="pale" fill="#e5e5ea" d="M14 2a7.5 7.5 0 1 0 5 13A6.8 6.8 0 0 1 14 2Z" transform="translate(-2 -1) scale(.85)" />
  {/if}
  {#if kind !== "sun" && kind !== "moon"}
    <path
      class="pale"
      fill={kind === "storm" ? "#8e8e93" : "#f2f2f7"}
      d="M9 24a6 6 0 0 1-.6-12A8 8 0 0 1 24 13.5 5.3 5.3 0 0 1 23.5 24Z"
      transform={kind === "partly" || kind === "partly-night" ? "translate(3 2) scale(.85)" : ""}
    />
  {/if}
  {#if kind === "rain"}
    <g stroke="#64d2ff" stroke-width="2" stroke-linecap="round">
      <path d="M11 27l-1 3M16 27l-1 3M21 27l-1 3" />
    </g>
  {/if}
  {#if kind === "snow"}
    <g fill="#fff"><circle cx="11" cy="28" r="1.4" /><circle cx="16" cy="29" r="1.4" /><circle cx="21" cy="28" r="1.4" /></g>
  {/if}
  {#if kind === "storm"}
    <path fill="#ffd60a" d="M17 22l-4 6h3l-1 4 5-7h-3l1-3Z" />
  {/if}
  {#if kind === "fog"}
    <g stroke="#c7c7cc" stroke-width="2" stroke-linecap="round"><path d="M7 27h18M10 30h12" /></g>
  {/if}
</svg>

<style>
  /* A white cloud or moon on a light page (Paper, Panel, Pearl) needs an outline to show. */
  :global(html.look-light) .pale { stroke: rgba(var(--ink), 0.35); stroke-width: 1.2; }
</style>

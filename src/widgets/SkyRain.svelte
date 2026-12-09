<script lang="ts">
  import WeatherGlass from "./WeatherGlass.svelte";
  // Rain (or snow) over a stretch of painted sky, shared by the sky ribbon and the next hour chart.
  // Calm rain (Radu, 2026-11-09 and 2026-11-11): drops that settle on the glass, stay a while and dry, like Weather
  // on the glass (the drops he loves). Three levels, from the amount expected (Radu, 2026-11-11 "rain levels"):
  //   light  - six slow drops;
  //   steady - more drops, and now and then one grows heavy and runs down the glass;
  //   heavy  - the glass mists a little and drops run often. Never falling streaks: Radu dropped them twice.
  // Snow keeps its falling flakes. Only transform and opacity move.
  // glass: the rain is the real drops of Weather on the glass, drawn inside this stretch (Radu, 2026-11-29: "the
  // animation for drops needs to be like ours"). The free Sky card uses it; the tile keeps its light CSS drops.
  let { x1, x2, snow = false, sleet = false, hail = false, storm = false, wind = 0, strength = 1, label = "", edge = false, glass = false }: {
    x1: number; x2: number; snow?: boolean;
    /** Rain and snow together: glass drops with a few flakes among them. */
    sleet?: boolean;
    /** Small balls of ice that fall fast, with the drops they leave on the glass. */
    hail?: boolean;
    /** Thunder: our forked lightning on the glass, with the flash. */
    storm?: boolean;
    /** How hard the wind blows (0 calm, 1 a gale): the flakes and the hail fall at a slant. */
    wind?: number;
    strength?: number; label?: string; edge?: boolean; glass?: boolean;
  } = $props();
  // The slant is one or two whole tiles, so the loop stays seamless.
  const slant = $derived(wind >= 0.6 ? 160 : wind > 0 ? 80 : 0);
  const level = $derived(strength >= 0.8 ? "heavy" : strength >= 0.4 ? "steady" : "light");

  // Fixed places on the glass for the settling drops (fractions of the rain stretch), so they never jump.
  const BEADS = [
    { x: 14, y: 28, s: 11, d: 0 }, { x: 36, y: 61, s: 8, d: 2.5 }, { x: 52, y: 24, s: 13, d: 5 },
    { x: 71, y: 52, s: 9, d: 1.2 }, { x: 86, y: 33, s: 10, d: 3.8 }, { x: 24, y: 76, s: 7, d: 6.3 },
    { x: 62, y: 78, s: 8, d: 8.1 }, { x: 44, y: 44, s: 6, d: 4.6 }, { x: 80, y: 70, s: 7, d: 7.2 }, { x: 8, y: 55, s: 6, d: 3.1 },
    { x: 30, y: 15, s: 9, d: 9.4 }, { x: 93, y: 60, s: 6, d: 1.9 },
  ];
  const beads = $derived(level === "heavy" ? BEADS : level === "steady" ? BEADS.slice(0, 9) : BEADS.slice(0, 6));
  // Drops that run down the glass: where, and when on their clock.
  const RUNS = [{ x: 22, d: 0 }, { x: 67, d: 3.1 }, { x: 45, d: 5.6 }, { x: 88, d: 1.7 }];
  const runs = $derived(level === "heavy" ? RUNS : level === "steady" ? RUNS.slice(0, 2) : []);
</script>

<span class="fall {level}" class:snow class:sleet class:hail class:storm class:edge class:glass style="--x1: {x1}; --x2: {x2}; --s: {0.35 + strength * 0.65}; --wx: {slant}px">
  {#if glass}
    <!-- Our own weather on the glass: drops, and snow as single crystal flakes at three depths, each on its own path
         (Radu, 30 Nov: the tiled snow looked like a repeating pattern). -->
    <WeatherGlass condition={snow ? "snowy" : sleet || hail ? "snowy-rainy" : storm ? "lightning-rainy" : level === "heavy" ? "pouring" : "rainy"} contained ferns={false} />
  {:else}
    {#if snow}<span class="drops far"></span><span class="drops near"></span>{/if}
    {#if sleet && !snow}<span class="drops flakes"></span>{/if}
    {#if hail && !snow}<span class="drops ice"></span>{/if}
  {/if}
  {#if !glass && !snow}
    {#if level === "heavy"}<span class="mist"></span>{/if}
    {#each beads as b, i (i)}<span class="bead" style="--bx: {b.x}; --by: {b.y}; --bs: {b.s}; --bd: {b.d}"></span>{/each}
    {#each runs as r, i (i)}<span class="run" style="--rx: {r.x}; --rd: {r.d}"></span>{/each}
  {/if}
  {#if label}<span class="fl">{label}</span>{/if}
</span>

<style>
  .fall { position: absolute; top: 0; bottom: 0; left: calc(var(--x1) * 1%); width: calc((var(--x2) - var(--x1)) * 1%); overflow: hidden; opacity: var(--s); pointer-events: none;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent); mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent); }
  /* Each layer moves exactly one tile, so the loop is seamless. */
  .drops { position: absolute; left: 0; right: 0; top: -160px; bottom: 0; will-change: transform; animation: fall linear infinite; background-repeat: repeat; }
  @keyframes fall { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(var(--wx, 0px), 160px, 0); } }
  /* With wind the layer starts further left, so the slant never shows an empty edge. */
  .drops { left: calc(var(--wx, 0px) * -1); }
  /* The flakes take --flake from the look: white on a sky, ink on Paper. */
  .fall.snow .drops, .fall.sleet .drops.flakes { animation-duration: 10s; background-image: radial-gradient(2px 2px at 20% 30%, var(--flake, #fff), transparent), radial-gradient(1.6px 1.6px at 60% 70%, var(--flake, #fff), transparent), radial-gradient(2.2px 2.2px at 85% 20%, var(--flake, #fff), transparent); background-size: 80px 160px; }
  .fall.sleet .drops.flakes { animation-duration: 6s; opacity: 0.8; }
  /* Hail: small round balls of ice, lit on top, that fall fast. */
  .fall.hail .drops.ice { animation-duration: 1.3s; background-size: 80px 160px;
    background-image: radial-gradient(circle at 20% 30%, var(--ice, #fff) 0 1.8px, var(--ice-edge, rgba(190, 210, 235, 0.8)) 2.4px, transparent 3px), radial-gradient(circle at 62% 74%, var(--ice, #fff) 0 1.4px, var(--ice-edge, rgba(190, 210, 235, 0.8)) 2px, transparent 2.6px), radial-gradient(circle at 86% 12%, var(--ice, #fff) 0 2.1px, var(--ice-edge, rgba(190, 210, 235, 0.8)) 2.7px, transparent 3.3px); }
  .fall.snow .drops.far { animation-duration: 16s; opacity: 0.55; }
  /* Heavy rain mists the lower glass a little. */
  .mist { position: absolute; inset: 0; background: linear-gradient(to top, rgba(225, 236, 250, 0.26), rgba(225, 236, 250, 0.08) 55%, transparent); }
  /* A drop on the glass: a small lens, bright at the bottom, with a soft shine; it settles, stays, and dries. */
  .bead { position: absolute; left: calc(var(--bx) * 1%); top: calc(var(--by) * 1%); width: calc(var(--bs) * 1px); height: calc(var(--bs) * 1.08px); border-radius: 50%; opacity: 0;
    background: radial-gradient(circle at 42% 30%, rgba(255, 255, 255, 0.9) 0 9%, transparent 16%), radial-gradient(circle at 50% 62%, transparent 0 38%, rgba(235, 245, 255, 0.45) 58%, transparent 72%), rgba(200, 225, 255, 0.08);
    box-shadow: 0 1px 1.5px rgba(0, 10, 30, 0.25); will-change: opacity; animation: settle 10s ease-in-out infinite; animation-delay: calc(var(--bd) * 1s); }
  .fall.heavy .bead { animation-duration: 7s; }
  @keyframes settle { 0% { opacity: 0; transform: scale(0.6); } 8% { opacity: 0.9; transform: scale(1); } 70% { opacity: 0.8; transform: scale(1); } 100% { opacity: 0; transform: scale(0.9); } }
  /* A heavy drop that runs down: a small bright head with a thin wet tail, on its own clock, then a long wait. */
  .run { position: absolute; left: calc(var(--rx) * 1%); top: 0; width: 2px; height: 16%; opacity: 0; border-radius: 1px; will-change: transform, opacity;
    background: linear-gradient(to bottom, transparent, rgba(235, 245, 255, 0.35) 70%, rgba(255, 255, 255, 0.9));
    animation: run 9s cubic-bezier(0.5, 0, 0.9, 0.6) infinite; animation-delay: calc(var(--rd) * 1s); }
  .run::after { content: ""; position: absolute; left: -2px; bottom: -3px; width: 6px; height: 7px; border-radius: 50%; background: radial-gradient(circle at 40% 30%, #fff 0 20%, rgba(220, 235, 255, 0.6) 60%, transparent 75%); }
  .fall.heavy .run { animation-duration: 6s; }
  @keyframes run { 0% { transform: translateY(-100%); opacity: 0; } 4% { opacity: 0.9; } 34% { transform: translateY(640%); opacity: 0.8; } 36% { opacity: 0; } 100% { transform: translateY(640%); opacity: 0; } }
  /* With the real glass drops the stretch has no band of its own: no tint and no soft edges, only the drops
     (Radu, 2026-11-29: the overlays spoiled the cards). */
  .fall.glass { background: none !important; -webkit-mask-image: none; mask-image: none; }
  .fall:not(.snow) { background: linear-gradient(to bottom, rgba(150, 190, 235, 0.22), rgba(150, 190, 235, 0.06)); }
  .fall.edge .fl { left: auto; right: 10px; transform: none; }
  .fl { position: absolute; top: 26%; left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: max(var(--fs-xs), 1.3cqw); font-weight: 700; letter-spacing: 0.03em; color: #e6f3ff; text-shadow: 0 1px 10px rgba(0, 20, 60, 0.6); }
  @media (prefers-reduced-motion: reduce) { .drops, .run { animation: none; } .bead { animation: none; opacity: 0.7; } }
</style>

<script lang="ts">
  import { hass } from "../lib/ha.svelte";
  import { skyPlace } from "../lib/eclipse";
  import { moonPhase } from "../lib/moon";
  import { type Rgb, cover, css, mix } from "../lib/skyPaint";
  import Moon from "./Moon.svelte";

  // The Window clock's sky (Radu, 30 Nov: "it's not wow, we need something better"): the whole card is a window onto
  // the sky over home right now. The sun and the moon stand where they really are, seen facing south (north in the
  // southern half of the world): they rise on the left, climb, and set on the right, minute by minute. The light
  // follows the sun's real height: deep night, blue hour, a warm glow on the side where it rises or sets, full day.
  // Clouds grey it. A soft line of far hills makes it a view, not a color. Nothing is fetched; it is computed here.
  let { now, cond = "" }: { now: Date; cond?: string } = $props();

  const home = $derived(hass.entities["zone.home"]?.attributes as { latitude?: number; longitude?: number } | undefined);
  const sunEnt = $derived(hass.entities["sun.sun"]?.attributes as { elevation?: number; azimuth?: number } | undefined);

  // From the sky's angles to a place in the window: azimuth 60° (east-northeast) to 300° (west-northwest) spans the
  // open sky right of the time, so the sun and the moon never hide behind the digits. The horizon sits low.
  const south = $derived((home?.latitude ?? 45) >= 0);
  const place = (alt: number, az: number) => {
    const a = south ? az : (az + 180) % 360;
    let f = (a - 60) / 240;
    if (!south) f = 1 - f;
    return { x: 44 + f * 52, y: 80 - (Math.max(-20, alt) / 60) * 66 };
  };

  const sky = $derived.by(() => {
    const at = now.getTime();
    const lat = home?.latitude, lon = home?.longitude;
    const has = typeof lat === "number" && typeof lon === "number";
    const sun = has ? skyPlace(at, lat, lon, "sun") : { alt: sunEnt?.elevation ?? -30, az: sunEnt?.azimuth ?? 180 };
    const moon = has ? skyPlace(at, lat, lon, "moon") : null;
    const veil = cover(cond);
    // How lit the sky is, from the sun's real height: night under -12°, twilight to the horizon, day above 8°.
    const day = Math.max(0, Math.min(1, (sun.alt + 6) / 14));
    const twilight = Math.max(0, 1 - Math.abs(sun.alt + 2) / 9);
    const NIGHT: Rgb = [10, 16, 42], DUSK: Rgb = [42, 52, 104], DAY_TOP: Rgb = [52, 118, 206], DAY_LOW: Rgb = [150, 196, 238];
    const GREY_TOP: Rgb = [88, 98, 118], GREY_LOW: Rgb = [150, 158, 172], NIGHT_GREY: Rgb = [30, 34, 48];
    let top = mix(mix(NIGHT, DUSK, Math.min(1, (sun.alt + 18) / 14)), DAY_TOP, day);
    let low = mix(mix(NIGHT, [58, 66, 120] as Rgb, Math.min(1, (sun.alt + 18) / 14)), DAY_LOW, day);
    top = mix(top, mix(NIGHT_GREY, GREY_TOP, day), veil * 0.8);
    low = mix(low, mix(NIGHT_GREY, GREY_LOW, day), veil * 0.8);
    const sp = place(sun.alt, sun.az);
    const glow = twilight * (1 - veil * 0.7);
    const mp = moon ? place(moon.alt, moon.az) : null;
    return {
      top: css(top), low: css(low),
      glow: `radial-gradient(70% 60% at ${Math.max(-10, Math.min(110, sp.x))}% 86%, rgba(255, 150, 90, ${0.75 * glow}), rgba(255, 120, 90, ${0.25 * glow}) 45%, transparent 75%)`,
      sun: sun.alt > -1.5 ? { ...sp, veil } : null,
      moon: moon && moon.alt > -1 && mp ? { ...mp, veil, faint: day } : null,
      stars: (1 - day) * (1 - veil) * (sun.alt < -6 ? 1 : 0.3),
      day,
      clouds: veil >= 0.25 ? veil : 0,
      hills: css(mix(mix([6, 10, 26] as Rgb, [30, 52, 60] as Rgb, day), [40, 44, 56] as Rgb, veil * 0.5)),
    };
  });
  const phase = $derived(moonPhase(now.getTime()));
</script>

<div class="window" style="--top: {sky.top}; --low: {sky.low}; --hills: {sky.hills}; --stars: {sky.stars}">
  <span class="glow" style="background: {sky.glow}"></span>
  {#if sky.stars > 0.02}<span class="stars"><i></i></span>{/if}
  {#if sky.moon}<span class="moon" style="left: {sky.moon.x}%; top: {sky.moon.y}%; opacity: {(1 - sky.moon.veil * 0.75) * (1 - sky.moon.faint * 0.45)}"><Moon {phase} at={now.getTime()} /></span>{/if}
  {#if sky.sun}<span class="sun" style="left: {sky.sun.x}%; top: {sky.sun.y}%; opacity: {1 - sky.sun.veil * 0.75}"></span>{/if}
  {#if sky.clouds}<span class="clouds" style="--a: {0.35 + sky.clouds * 0.5}; --tone: {sky.day > 0.4 ? '255, 255, 255' : '150, 160, 185'}"><i style="--x: 52; --y: 26; --s: 1"></i><i style="--x: 74; --y: 44; --s: 1.3"></i><i style="--x: 92; --y: 22; --s: 0.9"></i></span>{/if}
  <svg class="hills" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0,12 C12,8 22,13 34,10 S58,6 70,10 S90,12 100,8 L100,20 L0,20 Z" /></svg>
</div>

<style>
  .window { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; background: linear-gradient(180deg, var(--top), var(--low)); transition: background 60s linear; }
  .glow { position: absolute; inset: 0; }
  /* The stars twinkle by their opacity only (an animated filter repainted the window sixty times a second, even by day).
     By day there are no stars, so nothing moves. */
  .stars { position: absolute; inset: 0 0 22% 0; opacity: var(--stars); }
  .stars i { position: absolute; inset: 0;
    background-image: radial-gradient(1.6px 1.6px at 12% 30%, #fff, transparent), radial-gradient(1.2px 1.2px at 37% 62%, rgba(255, 255, 255, 0.9), transparent), radial-gradient(1.8px 1.8px at 58% 22%, #fff, transparent), radial-gradient(1.2px 1.2px at 79% 48%, #fff, transparent), radial-gradient(1.5px 1.5px at 91% 15%, #fff, transparent), radial-gradient(1px 1px at 25% 80%, rgba(255, 255, 255, 0.8), transparent), radial-gradient(1.2px 1.2px at 68% 85%, #fff, transparent),
      radial-gradient(1px 1px at 5% 70%, rgba(255, 255, 255, 0.7), transparent), radial-gradient(1.4px 1.4px at 46% 8%, #fff, transparent), radial-gradient(1px 1px at 84% 74%, rgba(255, 255, 255, 0.75), transparent);
    background-size: 230px 140px; animation: twinkle 6s ease-in-out infinite alternate; }
  @keyframes twinkle { from { opacity: 0.65; } to { opacity: 1; } }
  .sun { position: absolute; width: clamp(110px, 34cqw, 240px); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%;
    background: radial-gradient(circle, #fffbea 0 11%, rgba(255, 232, 160, 0.95) 12.5%, rgba(255, 214, 130, 0.42) 17%, rgba(255, 205, 120, 0.16) 34%, rgba(255, 205, 120, 0.05) 52%, transparent 70%); }
  /* Screen blending: by day the moon's dark side disappears into the blue, as it does in a real day sky. */
  .moon { position: absolute; width: clamp(30px, 8cqw, 56px); aspect-ratio: 1; transform: translate(-50%, -50%); mix-blend-mode: screen; }
  /* Soft clouds drift across the window as slowly as real ones, thicker the more the sky is covered. */
  .clouds { position: absolute; inset: 0; opacity: var(--a); animation: drift 90s linear infinite alternate; }
  .clouds i { position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1%); width: calc(var(--s) * 34cqw); aspect-ratio: 3; transform: translate(-50%, -50%);
    border-radius: 50%; background: radial-gradient(closest-side, rgba(var(--tone), 0.9), rgba(var(--tone), 0.35) 60%, transparent); filter: blur(6px); }
  @keyframes drift { from { transform: translateX(-4%); } to { transform: translateX(4%); } }
  .hills { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 22%; }
  .hills path { fill: var(--hills); }
  @media (prefers-reduced-motion: reduce) { .stars i, .clouds { animation: none; } }
</style>

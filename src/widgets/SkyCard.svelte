<script module lang="ts">
  export type SkyOptions = {
    hourLabels?: "auto" | number;
    temperature?: "feels" | "actual";
    showNumber?: boolean;
    showSentence?: boolean;
    showIcon?: boolean;
    turnMarks?: boolean;
    fallLabels?: boolean;
    tint?: boolean;
    nightSky?: boolean;
    moment?: { time: string; name?: string };
  };
</script>

<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { onDestroy } from "svelte";
  import { t, weatherWord } from "../lib/i18n.svelte";
  import { getBackend, hass, type ForecastItem } from "../lib/ha.svelte";
  import { weatherLine } from "../lib/saverWeather";
  import { wallPlan } from "../lib/wallPlan.svelte";
  import SkyRibbon from "./SkyRibbon.svelte";
  import StudioMark from "./StudioMark.svelte";
  import WeatherIcon from "./WeatherIcon.svelte";

  // The Sky card (Radu, 2026-11-29: "make those cards really shine"): the coming hours painted as real sky, with
  // one plain sentence above it about what comes next. The same card is a Studio card and the free Home Assistant
  // card (renderer/cards). On the Studio wall a finger on the sky lights the whole room with that hour; the free
  // card keeps the light inside the card, so the whole-room moment stays a reason to use the wall.
  let {
    entity,
    name,
    hours = 12,
    washScreen = true,
    material,
    credit,
    free = false,
    options = {},
  }: {
    entity: HassEntity;
    name?: string;
    hours?: number;
    washScreen?: boolean;
    /** What the sky is made of. Unset: from the Studio look (Paper prints it, Clay fires it). */
    material?: "sky" | "print" | "clay" | "theme";
    /** The free card's small "Dashboard Studio" name, as a link; the hour marks leave its corner free. */
    credit?: string;
    /** The free Home Assistant card: no Pro moments, ever (Radu, 2026-11-29: pooling stays Pro). */
    free?: boolean;
    /** The free card's settings (Radu, 29 Nov: "let's make it as customizable as possible"). Unset parts keep the
     *  card as it is; each one only hides or picks, it never changes how the sky is painted. */
    options?: SkyOptions;
  } = $props();

  // The Studio's look sits on the page as a class; follow it when it changes.
  const lookOf = () => {
    const c = typeof document === "undefined" ? undefined : document.documentElement.classList;
    return c?.contains("look-paper") ? "print" : c?.contains("look-clay") ? "clay" : "sky";
  };
  let pageLook = $state<"sky" | "print" | "clay">(lookOf());
  $effect(() => {
    const mo = new MutationObserver(() => (pageLook = lookOf()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  });
  const made = $derived(material ?? pageLook);

  // My theme: read the card's own colors from the Home Assistant theme, so the sky is painted in them.
  let root = $state<HTMLElement>();
  let themeTones = $state<[[number, number, number], [number, number, number]]>();
  const rgbOf = (el: HTMLElement, v: string): [number, number, number] | undefined => {
    const probe = document.createElement("span");
    probe.style.color = v;
    el.appendChild(probe);
    const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g);
    probe.remove();
    return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : undefined;
  };
  $effect(() => {
    if (made !== "theme" || !root) return;
    const night = rgbOf(root, "var(--surface-solid, var(--card-background-color, #1c1c1c))");
    const day = rgbOf(root, "var(--accent, #03a9f4)");
    if (night && day) themeTones = [night, day];
  });

  let hourly = $state<ForecastItem[]>([]);
  let failed = $state(false);
  let stop: (() => void) | undefined;
  // Only a new weather entity starts a new forecast, not each new reading of the same one.
  const weatherId = $derived(entity.entity_id);
  $effect(() => {
    const id = weatherId;
    stop?.();
    stop = undefined;
    failed = false;
    let gone = false;
    getBackend()
      .subscribeForecast(id, (f, k) => k === "hourly" && (hourly = f), ["hourly"])
      .then(
        (u) => (gone ? u() : (stop = u)),
        () => (failed = true),
      );
    return () => {
      gone = true;
      stop?.();
      stop = undefined;
    };
  });
  onDestroy(() => stop?.());

  // The sky moves on with the clock: read the time every minute.
  let now = $state(new Date());
  const tick = setInterval(() => (now = new Date()), 60_000);
  onDestroy(() => clearInterval(tick));

  const span = $derived(Math.max(6, Math.min(24, Math.round(hours))));
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined);
  const actual = $derived(num(entity.attributes.temperature));
  // "Actual" reads the thermometer: then there is no "feels like" anywhere on the card.
  const feels = $derived(options.temperature === "actual" ? undefined : num(entity.attributes.apparent_temperature));
  const fahrenheit = $derived(entity.attributes.temperature_unit === "°F");
  const line = $derived(hourly.length ? weatherLine(hourly, entity.state, now) : "");
  const sun = $derived(hass.entities["sun.sun"]);
</script>

<div class="card sky-card" bind:this={root}>
  {#if name || options.showSentence !== false || options.showIcon !== false}
    <div class="top">
      <div class="words">
        {#if name}<div class="title">{name}</div>{/if}
        {#if options.showSentence !== false}<div class="line">{line || weatherWord(entity.state)}</div>{/if}
      </div>
      {#if options.showIcon !== false}<span class="icon"><WeatherIcon condition={entity.state} size={34} at="now" /></span>{/if}
    </div>
  {/if}
  <div class="band">
    {#if hourly.length >= 3}
      <SkyRibbon {hourly} {now} hours={span} {feels} {actual} {sun} {washScreen} {fahrenheit} material={made} glassRain markEnd={credit ? 88 : 94} pools={!free && wallPlan.pro} {themeTones} beamOnTouch windUnit={String(entity.attributes.wind_speed_unit ?? "km/h")} showNumber={options.showNumber !== false} hourLabels={options.hourLabels ?? "auto"} turnMarks={options.turnMarks !== false} fallLabels={options.fallLabels !== false} tint={options.tint !== false} nightSky={options.nightSky !== false} moment={options.moment} />
    {:else}
      <div class="wait label">{failed ? t("This weather entity has no forecast") : ""}</div>
    {/if}
    {#if credit}<a class="credit" class:ink={made === "print" || made === "clay"} class:themed={made === "theme"} href={credit} target="_blank" rel="noopener" title="Dashboard Studio" aria-label="Dashboard Studio"><StudioMark dim={made === "print" ? 0.42 : 0.32} /></a>{/if}
  </div>
</div>

<style>
  .sky-card { gap: 6px; min-height: 0; }
  .top { position: relative; z-index: 1; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex: none; }
  .words { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .title { font-size: var(--fs-xs); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line { font-size: var(--fs-m); font-weight: 600; letter-spacing: -0.01em; line-height: 1.2; }
  .icon { flex: none; display: flex; margin: -2px -2px 0 0; }
  /* The sky runs to the card's edges: left, right and bottom. Its sizes follow the band, not the screen. */
  .band { position: relative; flex: 1; min-height: 90px; display: flex; container-type: size; margin: 0 calc(var(--pad) * -1) calc(var(--pad) * -1); }
  .wait { margin: auto; }
  /* A quiet signature in the corner the hour marks leave free. It never takes a tap from the sky. */
  /* The Studio's mark, small, in the corner the hour marks leave free. It never takes a tap from the sky. */
  .credit { position: absolute; right: 12px; bottom: calc(var(--pad) * 0.6); z-index: 3; display: block; padding: 2px; line-height: 0; color: #fff; opacity: 0.8; transition: opacity 0.2s; }
  .credit:hover, .credit:focus-visible { opacity: 1; }
  .credit.themed { color: rgb(var(--ink)); }
  .credit.ink { color: rgb(40, 34, 30); }
  /* A low card (one row on a wide wall): the sky alone fills it, edge to edge, like a window. The sentence
     stays on the taller card, where it has room. */
  .sky-card { container: sky-card / size; }
  @container sky-card (max-height: 200px) {
    .top { display: none; }
    .band { margin: calc(var(--pad) * -1); }
    .band :global(.ribbon) { -webkit-mask-image: none; mask-image: none; border-radius: inherit; }
    .band :global(.act), .band :global(.turn span) { display: none; }
    .band :global(.num) { font-size: clamp(30px, 38cqh, 10cqw); }
    .band :global(.when) { margin-bottom: 2px; }
    .band :global(.orb) { left: max(calc(var(--x) * 1%), 56%); }
  }
</style>

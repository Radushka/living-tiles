<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { onDestroy } from "svelte";
  import { loc } from "../lib/i18n.svelte";
  import { getBackend, hass, type ForecastItem } from "../lib/ha.svelte";
  import { outdoor } from "../lib/outdoor.svelte";
  import { weatherLine } from "../lib/saverWeather";
  import { css, mix, skyColor, sunTimes, type Rgb } from "../lib/skyPaint";
  import WeatherIcon from "./WeatherIcon.svelte";
  import SkyRain from "./SkyRain.svelte";
  import Moon from "./Moon.svelte";
  import WindowSky from "./WindowSky.svelte";
  import { moonPhase } from "../lib/moon";

  // The Calm clock (Radu, 2026-11-29): the time, the date and the weather, and one quiet sentence about what
  // comes next ("Dry until 6 PM, then rain"). (The short sky-colored line under the time left on 30 Nov: Radu,
  // "way out of people's comprehension".) The same card is a Studio
  // card and the free Home Assistant card (renderer/cards). The other clock styles stay in the Studio.
  // The Window clock (Radu, 30 Nov: "it's not wow"): with windowSky the whole card is the sky over home right now,
  // with the sun or the moon where it really stands, rising on the left and setting on the right.
  let { entity, name, h24, windowSky = false }: { entity?: HassEntity; name?: string; h24?: boolean; windowSky?: boolean } = $props();

  // The weather of the card, else the home's weather.
  const weather = $derived(entity ?? (outdoor.weather ? hass.entities[outdoor.weather] : undefined) ?? Object.values(hass.entities).find((e) => e.entity_id.startsWith("weather.")));

  let now = $state(new Date());
  // On the minute, so the clock never shows a minute late.
  let tick: ReturnType<typeof setTimeout>;
  const step = () => {
    now = new Date();
    tick = setTimeout(step, 60_000 - (Date.now() % 60_000) + 50);
  };
  tick = setTimeout(step, 60_000 - (Date.now() % 60_000) + 50);
  onDestroy(() => clearTimeout(tick));

  let hourly = $state<ForecastItem[]>([]);
  // Only a new weather entity starts a new forecast, not each new reading of the same one.
  const weatherId = $derived(weather?.entity_id);
  $effect(() => {
    const id = weatherId;
    if (!id) return;
    let stop: (() => void) | undefined;
    let gone = false;
    getBackend()
      .subscribeForecast(id, (f, k) => k === "hourly" && (hourly = f), ["hourly"])
      .then((u) => (gone ? u() : (stop = u)), () => {});
    return () => {
      gone = true;
      stop?.();
    };
  });

  const hour12 = $derived(h24 === undefined ? undefined : !h24);
  const parts = $derived.by(() => {
    const list = new Intl.DateTimeFormat(loc(), { hour: "numeric", minute: "2-digit", ...(hour12 === undefined ? {} : { hour12 }) }).formatToParts(now);
    const time = list.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim();
    return { time, period: list.find((p) => p.type === "dayPeriod")?.value ?? "" };
  });
  const day = $derived(now.toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" }));
  const temp = $derived(typeof weather?.attributes.temperature === "number" ? `${Math.round(weather.attributes.temperature)}°` : "");
  const line = $derived(weather && hourly.length ? weatherLine(hourly, weather.state, now) : "");
  // The color of the sky right now, as the Sky card paints it.
  const skyRgb = $derived.by((): Rgb => {
    const feels = Number(weather?.attributes.apparent_temperature ?? weather?.attributes.temperature ?? 12);
    const c = weather?.attributes.temperature_unit === "°F" ? ((feels - 32) * 5) / 9 : feels;
    return skyColor(now.getTime(), weather?.state ?? "", Number.isFinite(c) ? c : 12, sunTimes(hass.entities["sun.sun"]));
  });
  // The weather of right now lives in the clock (Radu, 30 Nov: "there is no wow element"). The digits catch the sky's
  // light toward their foot; rain is our glass drops on the card, snow falls and settles on top of each digit, and a
  // clear night has stars. Nothing else moves, and only when the weather is there.
  const night = $derived(hass.entities["sun.sun"]?.state === "below_horizon");
  const cond = $derived(weather?.state ?? "");
  const wx = $derived(/snow/.test(cond) ? "snow" : /hail/.test(cond) ? "hail" : /rain|pouring/.test(cond) ? "rain" : cond === "fog" ? "fog" : night && /clear|sunny|partly/.test(cond) ? "stars" : "");
  const glass = $derived(`--sky: ${css(mix(skyRgb, [255, 255, 255], 0.25))}`);
  const strength = $derived(/pouring|lightning/.test(cond) ? 1 : 0.6);
</script>

<div class="card clock-card" class:window={windowSky}>
  {#if windowSky}<WindowSky {now} {cond} />{/if}
  {#if wx === "rain" || wx === "hail"}<span class="weather"><SkyRain glass x1={0} x2={100} {strength} hail={wx === "hail"} storm={/lightning/.test(cond)} /></span>
  {:else if wx === "snow"}<span class="weather"><SkyRain glass snow x1={0} x2={100} strength={0.8} /></span>
  {:else if wx === "stars" && !windowSky}<span class="weather stars"></span><span class="moon"><Moon phase={moonPhase(now.getTime())} at={now.getTime()} /></span>{/if}
  {#if name}<div class="title">{name}</div>{/if}
  <div class="face">
    <div class="time"><span class="digits {wx}" style={glass} data-t={parts.time}>{parts.time}</span>{#if parts.period}<span class="period">{parts.period}</span>{/if}</div>
    <div class="day">
      <span class="date">{day}</span>
      {#if temp}<span class="wx">{#if weather}<WeatherIcon condition={weather.state} size={22} at="now" />{/if}{temp}</span>{/if}
    </div>
    {#if line}<div class="next">{line}</div>{/if}
  </div>
</div>

<style>
  .clock-card { container-type: size; justify-content: center; }
  .title { position: absolute; top: var(--pad); left: var(--pad); right: var(--pad); font-size: var(--fs-xs); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .face { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
  .time { font-family: var(--clock-font, var(--font)); font-weight: 250; letter-spacing: -0.045em; line-height: 0.92; font-variant-numeric: tabular-nums; white-space: nowrap;
    font-size: clamp(40px, min(30cqw, 46cqh), 190px); }
  /* The weather behind the face, inside the card. */
  .weather { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
  .face, .title { position: relative; z-index: 1; }
  .weather.stars { inset: 0 0 35% 40%; opacity: 0.8;
    background-image: radial-gradient(1.2px 1.2px at 12% 30%, #fff, transparent), radial-gradient(1px 1px at 37% 62%, #fff, transparent), radial-gradient(1.4px 1.4px at 58% 22%, #fff, transparent), radial-gradient(1px 1px at 79% 48%, #fff, transparent), radial-gradient(1.2px 1.2px at 91% 15%, #fff, transparent);
    background-size: 160px 90px; animation: twinkle 5s ease-in-out infinite alternate; -webkit-mask-image: linear-gradient(90deg, transparent, #000 30%); mask-image: linear-gradient(90deg, transparent, #000 30%); }
  /* On a clear night the real moon, in its phase and turned as seen from home, rises in the corner. */
  .moon { position: absolute; z-index: 0; top: var(--pad); right: calc(var(--pad) * 1.2); width: clamp(34px, 9cqw, 64px); aspect-ratio: 1; pointer-events: none; }
  @keyframes twinkle { from { opacity: 0.45; } to { opacity: 0.9; } }
  /* The digits catch the light of the sky outside toward their foot. */
  .digits { position: relative; display: inline-block; color: transparent; -webkit-background-clip: text; background-clip: text;
    background-image: linear-gradient(180deg, var(--text, #fff) 35%, color-mix(in srgb, var(--text, #fff) 55%, var(--sky))); }
  /* Snow settles on the top of each digit: the same digits again, white only along their upper edge, a hair higher. */
  .digits.snow::after { content: attr(data-t); position: absolute; inset: 0; transform: translateY(-0.035em); color: transparent; -webkit-background-clip: text; background-clip: text;
    background-image: linear-gradient(180deg, transparent 0 12%, #fff 13.5% 18%, transparent 19%); filter: drop-shadow(0 1.5px 1px rgba(10, 30, 70, 0.45)); pointer-events: none; }
  @media (prefers-reduced-motion: reduce) { .weather.stars { animation: none; } }
  /* In the window the words sit on real sky, light or dark: a soft shadow keeps them readable on both. */
  .window { --text: #fff; --text-dim: rgba(255, 255, 255, 0.82); text-shadow: 0 1px 12px rgba(0, 20, 50, 0.35); }
  .window .digits { background-image: none; color: #fff; text-shadow: none; filter: drop-shadow(0 2px 14px rgba(0, 20, 60, 0.3)); }
  .period { font-size: 0.26em; font-weight: 600; letter-spacing: 0.02em; margin-left: 0.25em; color: var(--text-dim); }
  .day { margin-top: clamp(10px, 5cqh, 20px); display: flex; align-items: center; flex-wrap: wrap; column-gap: 14px; row-gap: 4px; font-size: clamp(var(--fs-s), 5cqw, 26px); font-weight: 500; }
  .wx { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
  .next { margin-top: 4px; font-size: clamp(var(--fs-xs), 4cqw, 20px); color: var(--text-dim); }
  .card :global(svg) { flex: none; }
</style>

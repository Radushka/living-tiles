<script lang="ts">
  import type { HassEntity } from "home-assistant-js-websocket";
  import { onDestroy } from "svelte";
  import { hourOnly, loc, t } from "../lib/i18n.svelte";
  import type { ForecastItem } from "../lib/ha.svelte";
  import { type Rgb, css, cover, light as lightAt, skyColor, skyWash, sunTimes as sunTimesOf, wetHour } from "../lib/skyPaint";
  import SkyRain from "./SkyRain.svelte";
  import WeatherGlass from "./WeatherGlass.svelte";
  import Moon from "./Moon.svelte";
  import { moonPhase } from "../lib/moon";
  import { findEclipse, solarView } from "../lib/eclipse";
  import { hass } from "../lib/ha.svelte";
  import { mix } from "../lib/skyPaint";

  // The sky ribbon (Radu, 2026-11-09: "nothing typical, ahead of everybody"): the coming hours painted as one
  // band of real sky instead of a chart. Night is deep blue with stars, dawn and dusk glow, clouds grey it,
  // rain falls where it will rain, and warm hours glow amber while cold ones turn icy. A faint horizon follows
  // the temperature. One big "feels like" number rides a line of light at now. Slide a finger along the sky:
  // the line follows, the number becomes that hour's, and the whole screen takes that hour's light.
  // Only transform and opacity move, so the wall tablets and the TV stay quick.
  let {
    hourly,
    now,
    hours,
    feels,
    actual,
    sun,
    showNumber = true,
    washScreen = true,
    fahrenheit = false,
    material = "sky",
    glassRain = false,
    markEnd = 94,
    pools = false,
    themeTones,
    beamOnTouch = false,
    windUnit = "km/h",
    hourLabels = "auto",
    turnMarks = true,
    fallLabels = true,
    tint = true,
    nightSky = true,
    moment,
  }: {
    hourly: ForecastItem[];
    now: Date;
    hours: number;
    feels?: number;
    actual?: number;
    sun?: HassEntity;
    showNumber?: boolean;
    /** The whole screen takes the light of the hour under the finger. Off in the free Home Assistant card:
     *  there the ribbon lives on someone else's dashboard, and the whole-room light stays a Studio wall moment. */
    washScreen?: boolean;
    /** The forecast is in °F. The sky's warm and icy tints are set in °C, so they are turned first. */
    fahrenheit?: boolean;
    /** What the sky is made of, after the look: real sky light, ink printed on paper, or fired clay. */
    material?: "sky" | "print" | "clay" | "theme";
    /** Rain as the real drops of Weather on the glass. */
    glassRain?: boolean;
    /** The hour marks stop here (percent), leaving the corner free for something else. */
    markEnd?: number;
    /** The rain gathers on the land, as deep as each hour's amount (Pro, as in the Living dashboard). */
    pools?: boolean;
    /** For material "theme": the card's own background (night) and the theme's main color (day). */
    themeTones?: [Rgb, Rgb];
    /** The line of light at now shows only while a finger is on the sky (Radu, 29 Nov: not always on the left). */
    beamOnTouch?: boolean;
    /** The weather entity's wind speed unit, so a windy hour is windy in any unit. */
    windUnit?: string;
    /** How many hour marks along the bottom: "auto" (every two or three hours) or an exact count (0 for none). */
    hourLabels?: "auto" | number;
    /** The sunset and sunrise marks with their times. */
    turnMarks?: boolean;
    /** The times written over rain and snow ("9 PM – 11 PM"). */
    fallLabels?: boolean;
    /** Warm hours glow amber and cold ones turn icy. Off: the sky keeps only the light of the hour and its clouds. */
    tint?: boolean;
    /** The moon and the stars of the night hours. */
    nightSky?: boolean;
    /** "My moment" (29 Nov, Radu: "be creative"): one time of the person's own day, such as "Dog walk" at 7:30,
     *  pinned on the sky with how warm it will be then, so the card answers the one question they ask every day. */
    moment?: { time: string; name?: string };
  } = $props();

  const sunTimes = $derived(sunTimesOf(sun));
  const kmh = (v?: number) => (typeof v !== "number" ? 0 : windUnit === "m/s" ? v * 3.6 : windUnit === "mph" ? v * 1.609 : windUnit === "kn" ? v * 1.852 : windUnit === "ft/s" ? v * 1.097 : v);
  const light = (at: number) => lightAt(at, sunTimes);
  const chill = $derived(feels !== undefined && actual !== undefined ? feels - actual : 0);
  const sky = $derived.by(() => {
    const from = now.getTime() - 1800_000;
    const until = now.getTime() + hours * 3600_000;
    const pts = hourly
      .map((f) => ({ at: Date.parse(f.datetime), temp: f.temperature as number, cond: f.condition ?? "", rain: f.precipitation_probability ?? 0, mm: f.precipitation ?? 0, kmh: kmh(f.wind_speed) }))
      .filter((p) => typeof p.temp === "number" && p.at >= from - 3600_000 && p.at <= until + 3600_000);
    if (pts.length < 3) return null;
    const t0 = now.getTime();
    const X = (at: number) => ((at - t0) / (until - t0)) * 100;
    const celsius = (v: number) => (fahrenheit ? ((v - 32) * 5) / 9 : v);
    // Paper: the sky is ink on cream paper, soft and muted. Clay: the sky is glazed into a warm clay slab.
    // Each is a two-tone print: the sky's light picks how much paper (or sand) shows through the ink (or the
    // terracotta), and a little of the real color stays, so dawn still glows and rain still greys the hour.
    const lum = (c: Rgb) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const tone = (c: Rgb, dark: Rgb, light: Rgb, floor: number, keep: number): Rgb =>
      mix(mix(dark, light, floor + (1 - floor) * Math.min(1, lum(c) * 1.6)), c, keep);
    const made = (c: Rgb): Rgb =>
      material === "print" ? ([244, 241, 234] as Rgb) : material === "clay" ? tone(c, [156, 98, 72], [242, 226, 204], 0.5, 0.12)
      : material === "theme" && themeTones ? tone(c, themeTones[0], themeTones[1], 0.12, 0.12) : c;
    const colorAt = (p: (typeof pts)[number]) => made(skyColor(p.at, p.cond, tint ? celsius(p.temp + chill) : 12, sunTimes));
    const stops = pts.map((p) => ({ x: X(p.at), c: colorAt(p) }));
    const gradient = `linear-gradient(90deg, ${stops.map((s) => `${css(s.c)} ${s.x.toFixed(2)}%`).join(", ")})`;
    // Rain or snow as stretches of the sky, each with its hours.
    const half = 100 / hours / 2;
    // How windy an hour is: 0 under 30 km/h (a breeze is not news), 1 at 60 km/h and more.
    const gust = (p: (typeof pts)[number]) => Math.max(0, Math.min(1, (p.kmh - 30) / 30));
    const falls: { x1: number; x2: number; snow: boolean; sleet: boolean; hail: boolean; storm: boolean; wind: number; strength: number; label: string }[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (!wetHour(pts[i])) continue;
      let j = i;
      while (j + 1 < pts.length && wetHour(pts[j + 1])) j++;
      const x1 = Math.max(0, X(pts[i].at) - half), x2 = Math.min(100, X(pts[j].at) + half);
      const run = pts.slice(i, j + 1);
      if (x2 > 0 && x1 < 100)
        falls.push({
          x1, x2,
          snow: run.some((p) => /snow/.test(p.cond)) && !run.some((p) => /rain|pouring|hail/.test(p.cond)),
          sleet: run.some((p) => /snow/.test(p.cond)) && run.some((p) => /rain|pouring/.test(p.cond)),
          hail: run.some((p) => /hail/.test(p.cond)),
          storm: run.some((p) => /lightning/.test(p.cond)),
          wind: Math.max(...run.map(gust)),
          strength: Math.min(1, Math.max(...run.map((p) => Math.max(p.rain / 100, p.mm / 3)))),
          label: `${pts[i].at <= t0 ? t("Now") : hourText(new Date(pts[i].at))} – ${hourText(new Date(pts[j].at + 3600_000))}`,
        });
      i = j;
    }
    // The hours that match, as stretches of the sky (one hour each side of a point is half a step).
    const stretches = (test: (p: (typeof pts)[number]) => boolean) => {
      const out: { x1: number; x2: number; n: number }[] = [];
      for (let i = 0; i < pts.length; i++) {
        if (!test(pts[i])) continue;
        let j = i;
        while (j + 1 < pts.length && test(pts[j + 1])) j++;
        const x1 = Math.max(0, X(pts[i].at) - half), x2 = Math.min(100, X(pts[j].at) + half);
        if (x2 > 0 && x1 < 100) out.push({ x1, x2, n: out.length });
        i = j;
      }
      return out;
    };
    // A thunderstorm flashes now and then, with a thin bolt; a dry thunder hour too.
    // (A storm with rain is drawn by the rain's own glass: forked lightning and the flash. This is for dry thunder.)
    const storms = stretches((p) => /lightning/.test(p.cond) && !wetHour(p));
    // Fog lies low over the land, in soft drifting wisps.
    const fogs = stretches((p) => p.cond === "fog");
    // Wind: the windy hours carry the word "Windy" (where no rain or snow already speaks), the clouds drift faster and
    // the snow falls at a slant. No lines of air: lines in the sky read as the streaks Radu dropped.
    const winds = stretches((p) => gust(p) > 0).filter((w) => w.x2 - w.x1 >= 8 && !falls.some((f) => f.x1 < w.x2 && f.x2 > w.x1));
    const windy = Math.max(0, ...pts.filter((p) => X(p.at) >= 0 && X(p.at) <= 100).map(gust));
    // Night stretches get stars.
    const nights: { x1: number; x2: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (light(pts[i].at).day > 0.15 || cover(pts[i].cond) > 0.5) continue;
      let j = i;
      while (j + 1 < pts.length && light(pts[j + 1].at).day <= 0.15 && cover(pts[j + 1].cond) <= 0.5) j++;
      nights.push({ x1: Math.max(0, X(pts[i].at) - half), x2: Math.min(100, X(pts[j].at) + half) });
      i = j;
    }
    // A faint horizon that follows the temperature: low when cold, high when warm.
    const lo = Math.min(...pts.map((p) => p.temp)), hi = Math.max(...pts.map((p) => p.temp));
    const rng = Math.max(5, hi - lo);
    // With the small name in the corner, the land stays a little higher so its line never runs through the name.
    const low = markEnd < 94 ? 82 : 88;
    const Y = (temp: number) => low - ((temp - lo) / rng) * 26;
    const xy = pts.map((p) => [X(p.at), Y(p.temp)] as const);
    // The horizon runs edge to edge, even when the forecast starts a little after now or ends early.
    let line = `M0,${xy[0][1]} L${xy[0][0]},${xy[0][1]}`;
    for (let i = 0; i < xy.length - 1; i++) {
      const [p0, p1, p2, p3] = [xy[i - 1] ?? xy[i], xy[i], xy[i + 1], xy[i + 2] ?? xy[i + 1]];
      line += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
    }
    if (xy[xy.length - 1][0] < 100) line += ` L100,${xy[xy.length - 1][1]}`;
    // The height of the drawn land at any point (the same curve as the line).
    const yOn = (x: number) => {
      if (x <= xy[0][0]) return xy[0][1];
      if (x >= xy[xy.length - 1][0]) return xy[xy.length - 1][1];
      const i = Math.max(0, xy.findIndex((p) => p[0] > x) - 1);
      const [p0, p1, p2, p3] = [xy[i - 1] ?? xy[i], xy[i], xy[i + 1], xy[i + 2] ?? xy[i + 1]];
      const c1 = p1[1] + (p2[1] - p0[1]) / 6, c2 = p2[1] - (p3[1] - p1[1]) / 6;
      const k = (x - p1[0]) / (p2[0] - p1[0] || 1), u = 1 - k;
      return u * u * u * p1[1] + 3 * u * u * k * c1 + 3 * u * k * k * c2 + k * k * k * p2[1];
    };
    // Frost: on a freezing night hour with no rain or snow (or when the forecast says frost), our ice ferns grow up from the ground over those hours, under the land line.
    const frost = stretches((p) => p.cond === "frost" || (celsius(p.temp) <= 0 && light(p.at).day < 0.4 && !wetHour(p) && p.cond !== "fog"))
      .map((f) => ({ ...f, top: Math.min(...[f.x1, (f.x1 + f.x2) / 2, f.x2].map(yOn)) }));
    // The rain gathers on the land (Pro): water lies on the horizon, as deep as the hour's amount (a millimetre a
    // thin film, four a deep pool), and snow lies white. It sits exactly on the drawn line, never under or over it.
    const water: { d: string; snow: boolean }[] = [];
    if (pools) {
      // A forecast that gives only a chance (Environment Canada does) still leaves a film, so a wet hour never looks dry.
      const wet = (p: (typeof pts)[number]) => (p.mm > 0 ? p.mm : wetHour(p) ? 0.2 + (p.rain / 100) * 0.8 : 0);
      const mmAt = (x: number) => {
        if (x <= xy[0][0]) return wet(pts[0]);
        if (x >= xy[xy.length - 1][0]) return wet(pts[pts.length - 1]);
        const i = Math.max(0, xy.findIndex((p) => p[0] > x) - 1);
        const k = (x - xy[i][0]) / (xy[i + 1][0] - xy[i][0] || 1);
        return wet(pts[i]) * (1 - k) + wet(pts[i + 1]) * k;
      };
      const depth = (mm: number) => (mm > 0.02 ? Math.min(10, 0.8 + mm * 2.6) : 0);
      let top: [number, number][] = [], base: [number, number][] = [], snowy = false;
      const close = () => {
        if (top.length > 1) water.push({ d: `M${top.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")} L${base.reverse().map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" L")} Z`, snow: snowy });
        top = []; base = []; snowy = false;
      };
      for (let x = 0; x <= 100.5; x += 0.5) {
        const y = yOn(x), d = depth(mmAt(x));
        if (d > 0) {
          if (!top.length) { top.push([x, y]); base.push([x, y]); }
          top.push([x, y - d]); base.push([x, y]);
          const near = pts.reduce((a, b) => (Math.abs(X(b.at) - x) < Math.abs(X(a.at) - x) ? b : a));
          if (/snow/.test(near.cond)) snowy = true;
        } else if (top.length) {
          top.push([x, y]); base.push([x, y]);
          close();
        }
      }
      close();
    }
    // Sunset (or sunrise) inside the window: a thin mark with its time, for the walk before dark.
    const turns: { x: number; label: string; kind: "set" | "rise" | "mine" }[] = [];
    if (turnMarks)
      for (const [kind, v] of [["set", sun?.attributes.next_dusk ?? sun?.attributes.next_setting], ["rise", sun?.attributes.next_rising]] as const) {
        const at = Date.parse(String(v ?? ""));
        if (Number.isFinite(at) && at > t0 && at < until) turns.push({ x: X(at), label: timeText(new Date(at)), kind });
      }
    // My moment: the next time of day it comes, if it falls inside the window, with that hour's temperature.
    const hm = moment?.time?.match(/^(\d{1,2}):(\d{2})/);
    if (hm) {
      const d = new Date(t0);
      d.setHours(+hm[1], +hm[2], 0, 0);
      if (d.getTime() <= t0) d.setDate(d.getDate() + 1);
      const at = d.getTime();
      if (at < until) {
        const near = pts.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
        const name = moment?.name?.trim();
        turns.push({ x: X(at), label: `${name ? name + " " : ""}${timeText(d)} · ${Math.round(near.temp + chill)}°`, kind: "mine" });
      }
    }
    // Quiet hour marks along the bottom, every two or three hours.
    // A set count (the card's "Hour labels" setting) spreads exactly that many over the window, evenly.
    const every = hours > 8 ? 3 : 2;
    const free = pts.filter((p) => p.at > t0 + 1800_000 && X(p.at) < markEnd);
    const chosen =
      hourLabels === "auto"
        ? free.filter((p) => new Date(p.at).getHours() % every === 0)
        : (() => {
            const n = Math.min(Math.max(0, Math.round(hourLabels)), free.length);
            // Spread from the first free hour to the last, so the labels cover the whole sky.
            if (n === 1) return [free[Math.floor(free.length / 2)]];
            return Array.from({ length: n }, (_, k) => free[Math.round((k * (free.length - 1)) / (n - 1))]);
          })();
    const marks = chosen.map((p) => ({ x: X(p.at), label: hourText(new Date(p.at)) }));
    // Clouds: soft white (or night grey) puffs over the cloudy hours, drifting very slowly.
    const clouds = pts
      .filter((p) => cover(p.cond) >= 0.3 && X(p.at) > -5 && X(p.at) < 105)
      .map((p, i) => ({ x: X(p.at), y: 22 + ((i * 37) % 30), size: 14 + cover(p.cond) * 22, a: cover(p.cond) * (0.5 + light(p.at).day * 0.45), dark: light(p.at).day < 0.3 }));
    // The sun where it stands highest in this window, and the moon in the middle of the night.
    const { rise, set } = sunTimes;
    let orb: { x: number; y: number; kind: "sun" | "moon"; veil: number; phase?: number; at?: number } | null = null;
    let best = -1;
    for (let m = 0; m <= hours * 60; m += 15) {
      const at = t0 + m * 60_000;
      const d = new Date(at);
      const mins = d.getHours() * 60 + d.getMinutes();
      const elev = mins > rise && mins < set ? Math.sin((Math.PI * (mins - rise)) / (set - rise)) : -1;
      if (elev > best) {
        best = elev;
        // Behind clouds the sun is only a glow.
        const near = pts.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
        orb = { x: X(at), y: 62 - elev * 40, kind: "sun", veil: cover(near.cond) };
      }
    }
    // A window that is mostly night keeps its moon (Radu, 29 Nov: "no more moon in my cards"): the morning sun at
    // the far edge does not push it out, however high it climbs by the end of the window.
    const nightShare = pts.filter((p) => light(p.at).day === 0).length / pts.length;
    if (best < 0.05 || nightShare > 0.5) {
      const night = pts.find((p) => light(p.at).day === 0 && X(p.at) > 15 && X(p.at) < 85);
      orb = night ? { x: X(night.at) + 6, y: 26, kind: "moon", veil: cover(night.cond), phase: moonPhase(night.at), at: night.at } : orb;
    }
    // An eclipse seen from home inside the window: the sun (or moon) stands at its deepest moment instead. The moon
    // bites into the sun, or the moon glows copper in the Earth's shadow. Computed here, for this home.
    const home = hass.entities["zone.home"]?.attributes as { latitude?: number; longitude?: number } | undefined;
    let eclipse: { kind: "solar" | "lunar"; x: number; label: string; amount: number; dx: number; dy: number } | null = null;
    if (typeof home?.latitude === "number" && typeof home?.longitude === "number") {
      const e = findEclipse(t0, until, home.latitude, home.longitude);
      if (e) {
        const near = pts.reduce((a, b) => (Math.abs(b.at - e.at) < Math.abs(a.at - e.at) ? b : a));
        const v = e.kind === "solar" ? solarView(e.at, home.latitude, home.longitude) : null;
        eclipse = { kind: e.kind, x: X(e.at), label: t("Eclipse {time}", { time: timeText(new Date(e.at)) }), amount: e.amount, dx: v?.dx ?? 0, dy: v?.dy ?? 0 };
        orb = e.kind === "solar" ? { x: X(e.at), y: 34, kind: "sun", veil: cover(near.cond) } : { x: X(e.at), y: 26, kind: "moon", veil: cover(near.cond), phase: moonPhase(e.at), at: e.at };
      }
    }
    // Clear of the big number on the left.
    if (orb) orb.x = Math.max(34, Math.min(92, orb.x));
    // The bolt stands in the storm, on the side away from the sun or moon, so it never strikes through them.
    for (const st of storms as { x1: number; x2: number; n: number; bx?: number }[]) {
      const w = st.x2 - st.x1, ox = orb ? (orb.x - st.x1) / (w || 1) : -1;
      st.bx = ox > 0.2 && ox < 0.8 ? (ox < 0.5 ? 78 : 22) : 55;
      // Behind the big number on the left the bolt would cross it: keep it to the right of the number.
      if (showNumber && st.x1 + (w * st.bx) / 100 < 30) st.bx = Math.min(90, ((32 - st.x1) / (w || 1)) * 100);
      // Still on the sun or moon (both are kept clear of the number too): the bolt strikes just past it.
      const at = st.x1 + (w * st.bx) / 100;
      if (orb && Math.abs(at - orb.x) < 8) st.bx = ((orb.x + 9 - st.x1) / (w || 1)) * 100;
    }
    // Words on a light stretch of sky are written in ink, on a dark stretch in white, so they always read.
    const lightAt = (x: number) => {
      const near = pts.reduce((a, b) => (Math.abs(X(b.at) - x) < Math.abs(X(a.at) - x) ? b : a));
      return lum(colorAt(near)) > 0.6;
    };
    for (const m of marks) (m as { ink?: boolean }).ink = lightAt(m.x);
    for (const tn of turns) (tn as { ink?: boolean }).ink = lightAt(tn.x + 6);
    return { firstX: xy[0][0], lastX: xy[xy.length - 1][0], pts, X, colorAt, gradient, falls, nights, line, water, storms, fogs, winds, windy, frost, turns, eclipse, marks, until, t0, clouds, orb, lightAt };
  });

  // "18 h", not "18 h" with a leading zero in the morning ("06 h"), which reads like a timer.
  const hourText = (dt: Date) => hourOnly(dt);
  const timeText = (dt: Date) => dt.toLocaleTimeString(loc(), { hour: "numeric", minute: "2-digit" });

  // Sliding a finger along the sky: where it is (0..100), or null when nobody touches it.
  let sel = $state<number | null>(null);
  let el = $state<HTMLDivElement>();
  const pick = (e: PointerEvent) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    sel = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
  };
  function down(e: PointerEvent) {
    e.stopPropagation();
    el?.setPointerCapture(e.pointerId);
    pick(e);
  }
  const move = (e: PointerEvent) => sel !== null && pick(e);
  const up = (e: PointerEvent) => {
    e.stopPropagation();
    sel = null;
  };

  // The hour under the finger: its time, how it feels, and its light.
  const at = $derived.by(() => {
    if (!sky) return null;
    if (sel === null) return { x: 0, label: t("Now"), temp: feels ?? actual, color: undefined as Rgb | undefined };
    const time = sky.t0 + (sel / 100) * (sky.until - sky.t0);
    const pts = sky.pts;
    const i = Math.max(0, pts.findIndex((p) => p.at > time) - 1);
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
    const p = b.at === a.at ? 0 : (time - a.at) / (b.at - a.at);
    const temp = Math.round(a.temp + (b.temp - a.temp) * Math.max(0, Math.min(1, p)) + chill);
    const near = Math.abs(time - a.at) < Math.abs(time - b.at) ? a : b;
    const d = new Date(time);
    d.setMinutes(d.getMinutes() < 30 ? 0 : 60, 0, 0);
    return { x: sel, label: hourText(d), temp, color: sky.colorAt(near) };
  });

  // The whole screen takes the light of the hour under the finger: a layer on the page, behind the cards.
  let wash: ReturnType<typeof skyWash> | undefined;
  $effect(() => {
    if (!washScreen) return;
    wash = skyWash();
    return () => wash?.remove();
  });
  $effect(() => {
    wash?.set(sel !== null ? (at?.color ?? null) : null);
  });
  onDestroy(() => wash?.remove());
</script>

{#if sky}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="ribbon {material}" class:touching={sel !== null} bind:this={el} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclick={(e) => e.stopPropagation()} role="presentation">
    <div class="sky" style="background: {sky.gradient}"></div>
    {#if sky.orb && (nightSky || sky.orb.kind === "sun")}<span class="orb {sky.orb.kind}" class:red={sky.eclipse?.kind === "lunar"} style="--x: {sky.orb.x}; --y: {sky.orb.y}; opacity: {1 - sky.orb.veil * (material === "sky" ? 0.8 : 0.3)}">{#if sky.orb.kind === "moon"}<Moon phase={sky.orb.phase} at={sky.orb.at} red={sky.eclipse?.kind === "lunar" ? sky.eclipse.amount : 0} />{/if}{#if sky.eclipse?.kind === "solar"}<span class="bite" style="--dx: {sky.eclipse.dx}; --dy: {sky.eclipse.dy}"></span>{/if}</span>{/if}
    {#if sky.eclipse && sky.orb}<span class="eclipse-word" class:ink={sky.lightAt(sky.orb.x)} style="--x: {sky.orb.x}; --y: {sky.orb.y}">{sky.eclipse.label}</span>{/if}
    <span class="clouds" style="--drift: {40 - sky.windy * 28}s">{#each sky.clouds as c, i (i)}<span class="puff" class:dark={c.dark} style="--x: {c.x}; --y: {c.y}; --sz: {c.size}; --a: {c.a}"></span>{/each}</span>
    {#each nightSky ? sky.nights : [] as n (n.x1)}<span class="stars" style="--x1: {n.x1}; --x2: {n.x2}"></span>{/each}
    {#each sky.fogs as f (f.n)}<span class="fog" style="--x1: {f.x1}; --x2: {f.x2}"><span class="wisp a"></span><span class="wisp b"></span><span class="wisp c"></span></span>{/each}
    {#each sky.storms as s (s.n)}<span class="storm" style="--x1: {s.x1}; --x2: {s.x2}; --sd: {s.n * 2.7}s"><span class="flash"></span><svg class="bolt" style="--bx: {(s as { bx?: number }).bx ?? 55}" viewBox="0 0 30 80" aria-hidden="true"><path d="M17 0 L14 11 L18 17 L11 31 L15 36 L9 52 L12 56 L6 80" /><path class="fork" d="M15 36 L22 44 L21 52 L26 60" /></svg></span>{/each}
    {#each sky.winds as w (w.n)}<span class="windy" style="--x1: {w.x1}; --x2: {w.x2}">{t("Windy")}</span>{/each}
    {#each sky.falls as f (f.x1)}
      <SkyRain glass={glassRain} x1={f.x1} x2={f.x2} snow={f.snow} sleet={f.sleet} hail={f.hail} storm={f.storm} wind={f.wind} strength={f.strength} edge={f.x2 > 96 && f.x2 - f.x1 < 30} label={fallLabels && f.x2 - f.x1 >= 12 && !(showNumber && f.x1 < 30) ? f.label : ""} />
    {/each}
    <svg class="horizon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="{sky.line} L100,100 L0,100 Z" />
      {#each sky.water as w, i (i)}<path class="pool" class:snow={w.snow} d={w.d} />{/each}
      <path class="edge" d={sky.line} vector-effect="non-scaling-stroke" />
    </svg>
    {#each sky.frost as f (f.n)}<span class="frostbed" style="--x1: {f.x1}; --x2: {f.x2}; --top: {f.top}"><WeatherGlass condition="frost" contained /></span>{/each}
    {#each sky.turns as s (s.kind)}
      <span class="turn {s.kind}" class:ink={(s as { ink?: boolean }).ink} class:flip={s.kind === "mine" && s.x > 62} style="--x: {s.x}"><span class:hide={s.kind !== "mine" && ((showNumber && s.x < 30) || s.x > 88)}>{s.kind === "set" ? t("Dark at {time}", { time: s.label }) : s.label}</span></span>
    {/each}
    {#each sky.marks as m (m.x)}<span class="mark" class:ink={(m as { ink?: boolean }).ink} style="--x: {m.x}">{m.label}</span>{/each}
    {#if at}
      {#if !beamOnTouch || sel !== null}<span class="beam" style="--x: {at.x}"></span>{/if}
      {#if showNumber || sel !== null}
        <span class="reading" class:ink={sky.lightAt(at.x + 8)} class:right={at.x > 60} style="--x: {at.x}">
          <span class="when">{at.label}{#if feels !== undefined} · {t("Feels like")}{/if}</span>
          {#if at.temp !== undefined}<span class="num">{at.temp}°</span>{/if}
          {#if sel === null && feels !== undefined && actual !== undefined && feels !== actual}<span class="act">{t("Actual {temp}°", { temp: actual })}</span>{/if}
        </span>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .ribbon { position: relative; flex: 1; min-width: 0; overflow: hidden; touch-action: pan-y; cursor: ew-resize; border-radius: 0 0 var(--radius, 24px) var(--radius, 24px);
    -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 22%); mask-image: linear-gradient(to bottom, transparent 0, #000 22%); }
  .sky { position: absolute; inset: 0; }
  .sky::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(255, 255, 255, 0.08), transparent 45%, rgba(0, 0, 0, 0.18)); }
  .orb { position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1%); width: max(56px, 6cqw); aspect-ratio: 1; border-radius: 50%; transform: translate(-50%, -50%); }
  /* The glow fades out inside the orb itself: a shadow outside it left a hard ring where the two met. */
  .orb.sun { background: radial-gradient(circle, #fff6d8 0 14%, rgba(255, 214, 120, 0.85) 17%, rgba(255, 190, 90, 0.3) 30%, rgba(255, 200, 110, 0.1) 50%, transparent 70%); width: max(112px, 12cqw); --sr: 7; }
  /* The moon draws its own disc, phase and glow (widgets/Moon.svelte). */
  .orb.moon { width: max(48px, 5cqw); border-radius: 0; }
  /* The moon in front of the sun, where it really stands (in sun radii; west is right, north up), dark with a thin
     bright rim of the sun around it. The sun's core is 28% of the orb, so one sun radius is 14% of its width. */
  .bite { position: absolute; left: calc(50% + var(--dx) * var(--sr, 14) * 1%); top: calc(50% - var(--dy) * var(--sr, 14) * 1%); width: calc(var(--sr, 14) * 2.07%); aspect-ratio: 1; border-radius: 50%; transform: translate(-50%, -50%);
    background: #1a2038; box-shadow: 0 0 2px 0.5px rgba(255, 236, 190, 0.6); }
  .eclipse-word { position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1% + max(34px, 3.6cqw)); transform: translateX(-50%); white-space: nowrap;
    font-size: max(var(--fs-xs, 12px), 1.15cqw); font-weight: 700; letter-spacing: 0.02em; color: rgba(255, 255, 255, 0.92); text-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); }
  .eclipse-word.ink { color: var(--ink-word); text-shadow: none; }
  .clouds { position: absolute; inset: 0; will-change: transform; animation: drift var(--drift, 40s) ease-in-out infinite alternate; }
  .puff { position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1%); width: calc(var(--sz) * 1cqw); height: calc(var(--sz) * 0.45cqw); transform: translate(-50%, -50%); border-radius: 50%;
    background: radial-gradient(closest-side, rgba(255, 255, 255, var(--a)), transparent); }
  .puff.dark { background: radial-gradient(closest-side, rgba(150, 160, 190, calc(var(--a) * 0.8)), transparent); }
  @keyframes drift { from { transform: translate3d(-1.5%, 0, 0); } to { transform: translate3d(1.5%, 0, 0); } }
  .stars { position: absolute; top: 18%; bottom: 30%; left: calc(var(--x1) * 1%); width: calc((var(--x2) - var(--x1)) * 1%); opacity: 0.8;
    background-image: radial-gradient(1.2px 1.2px at 12% 30%, #fff, transparent), radial-gradient(1px 1px at 37% 62%, #fff, transparent), radial-gradient(1.4px 1.4px at 58% 22%, #fff, transparent), radial-gradient(1px 1px at 79% 48%, #fff, transparent), radial-gradient(1.2px 1.2px at 91% 15%, #fff, transparent);
    background-size: 160px 90px; animation: twinkle 5s ease-in-out infinite alternate; will-change: opacity; }
  @keyframes twinkle { from { opacity: 0.45; } to { opacity: 0.9; } }
  .horizon { position: absolute; inset: 0; width: 100%; height: 100%; }
  .horizon path { fill: rgba(6, 10, 24, 0.22); }
  .horizon path.edge { fill: none; stroke: rgba(255, 255, 255, 0.45); stroke-width: 1.5; }
  .horizon path.pool { fill: rgba(120, 190, 255, 0.42); stroke: rgba(200, 230, 255, 0.75); stroke-width: 0.8; vector-effect: non-scaling-stroke; }
  .horizon path.pool.snow { fill: rgba(255, 255, 255, 0.62); stroke: rgba(255, 255, 255, 0.85); }
  .turn { position: absolute; top: 18%; bottom: 0; left: calc(var(--x) * 1%); width: 0; border-left: 1px dashed rgba(255, 255, 255, 0.35); }
  /* Next to the big number the line stays, but its words would sit on the number. */
  .turn span.hide { display: none; }
  /* My moment: a solid line in the look's own accent, its words on the side with room. */
  .ribbon .turn.mine { border-left: 1.5px solid var(--accent, #ff9f0a); top: 50%; }
  .turn.mine::before { content: ""; position: absolute; top: -4px; left: -4.75px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent, #ff9f0a); }
  .turn.mine.flip span { left: auto; right: 8px; }
  .turn span { position: absolute; top: 0; left: 8px; white-space: nowrap; font-size: max(var(--fs-xs), 1.25cqw); font-weight: 700; color: rgba(255, 255, 255, 0.85); text-shadow: 0 1px 8px rgba(0, 0, 0, 0.5); }
  .mark { position: absolute; bottom: calc(var(--pad) * 0.6); left: calc(var(--x) * 1%); transform: translateX(-50%); font-size: max(var(--fs-xs), 1.15cqw); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: rgba(255, 255, 255, 0.6); white-space: nowrap; }
  .beam { position: absolute; top: 14%; bottom: 0; left: calc(var(--x) * 1%); width: 2px; transform: translateX(-1px); background: linear-gradient(to bottom, transparent, rgba(255, 255, 255, 0.95) 30%, rgba(255, 255, 255, 0.5)); box-shadow: 0 0 18px 4px rgba(255, 255, 255, 0.35); }
  .ribbon:not(.touching) .beam { left: max(3px, 0.4%); transition: left 0.5s var(--ease, ease); }
  .reading { position: absolute; bottom: calc(var(--pad) * 0.6 + max(var(--fs-xs), 1.15cqw) + 14px); left: calc(var(--x) * 1% + 16px); display: flex; flex-direction: column; line-height: 1; color: #fff; text-shadow: 0 2px 20px rgba(0, 10, 40, 0.45); pointer-events: none; }
  .ribbon:not(.touching) .reading { left: calc(var(--pad) * 1.5); }
  .reading.right { left: auto; right: calc((100 - var(--x)) * 1% + 16px); align-items: flex-end; }
  .when { font-size: max(var(--fs-xs), 1.2cqw); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85; margin-bottom: 6px; }
  .num { font-family: var(--clock-font, var(--font)); font-weight: 300; letter-spacing: -0.04em; font-size: clamp(var(--fs-xl), 34cqh, 12cqw); }
  .act { margin-top: 6px; font-size: max(var(--fs-s), 1.5cqw); font-weight: 600; opacity: 0.85; }
  @media (prefers-reduced-motion: reduce) { .stars, .clouds { animation: none; } }
  /* Ink words on a light sky. */
  .ribbon { --ink-word: rgba(12, 22, 44, 0.86); }
  .ribbon.print { --ink-word: #1a1a1a; }
  .ribbon.clay { --ink-word: #3a2e25; }
  .ribbon .mark.ink, .ribbon .turn.ink span, .ribbon .reading.ink { color: var(--ink-word); text-shadow: none; }
  .ribbon .mark.ink { opacity: 0.75; }
  .ribbon .turn.ink { border-left-color: color-mix(in srgb, var(--ink-word) 45%, transparent); }

  /* Paper is plain paper (Radu, 2026-11-29: "paper to look like paper, no overlay, only drops"): no sky tint, no
     grain, no stars and no haze. What is left is printed in ink: the land line, the moon, the hours and the words. */
  .print .sky::after, .print .stars, .print .clouds, .clay .clouds { display: none; }
  .print .horizon path { fill: none; }
  .print .horizon path.edge { fill: none; stroke: #1a1a1a; stroke-width: 1.6; }
  .print .horizon path.pool { fill: rgba(52, 68, 128, 0.18); stroke: rgba(52, 68, 128, 0.7); }
  .print .mark, .print .turn span, .print .reading, .print :global(.fl) { color: #1a1a1a; text-shadow: none; }
  .print .mark { color: rgba(26, 26, 26, 0.75); }
  .print .turn { border-left-color: rgba(26, 26, 26, 0.35); }
  .print .turn.mine { border-left-color: #1a1a1a !important; }
  .print .turn.mine::before { background: #1a1a1a; }
  .print .orb.sun { background: radial-gradient(circle, #e9a23b 0 30%, transparent 32%); width: max(56px, 6cqw); --sr: 15; }
  /* On paper the moon is printed: grey ink seas on the paper's own white, with an ink edge and no glow. */
  .print .orb.moon { width: max(56px, 6cqw); filter: grayscale(1) contrast(1.25) drop-shadow(0 0 0.6px rgba(26, 26, 26, 0.9)); }
  .print .orb.moon :global(.glow) { display: none; }
  /* The copper moon of a lunar eclipse keeps its color, even in print. */
  .print .orb.moon.red { filter: drop-shadow(0 0 0.6px rgba(26, 26, 26, 0.9)); }
  .print .beam { background: #1a1a1a; box-shadow: none; width: 1.5px; }
  /* Clay: a warm slab with a soft pressed edge; the hills are a raised ridge lit from above. Matte, no shine. */
  .clay { box-shadow: inset 0 2px 8px rgba(110, 70, 40, 0.28), inset 0 -1px 0 rgba(255, 246, 234, 0.5); }
  .clay .sky::after { background: radial-gradient(90% 80% at 80% 0%, rgba(255, 246, 232, 0.28), transparent 70%); }
  .clay .horizon { filter: drop-shadow(0 -1.5px 0 rgba(255, 246, 234, 0.55)) drop-shadow(0 3px 4px rgba(90, 55, 30, 0.25)); }
  .clay .horizon path { fill: rgba(150, 105, 72, 0.32); }
  .clay .horizon path.edge { fill: none; stroke: none; }
  .clay .horizon path.pool { fill: rgba(120, 150, 170, 0.45); stroke: rgba(240, 236, 226, 0.6); }
  .clay .mark, .clay .turn span, .clay .reading { color: #fff6ea; text-shadow: 0 1px 1px rgba(90, 50, 30, 0.35); }
  .clay .mark { color: rgba(255, 246, 234, 0.82); }
  .clay .turn { border-left-color: rgba(255, 246, 234, 0.5); }
  .clay .stars { opacity: 0.45; }
  /* In clay the moon is a raised disc: lit on top, a soft shadow below. */
  .clay .orb.moon { width: max(56px, 6cqw); filter: sepia(0.3) contrast(1.3) drop-shadow(0 -1px 0 rgba(255, 246, 234, 0.7)) drop-shadow(0 3px 4px rgba(90, 55, 30, 0.45)); }
  .clay .orb.sun { background: radial-gradient(circle, #f6d7a8 0 30%, rgba(236, 170, 100, 0.55) 36%, transparent 62%); width: max(56px, 6cqw); --sr: 15; }
  /* My theme: the sky is a duotone of the person's own theme (card color at night, main color by day), edge to
     edge like the other looks (Radu: no frame around it), and the land is drawn in the theme's main color. */
  .theme .clouds { display: none; }
  .theme .horizon path { fill: rgba(var(--ink, 255, 255, 255), 0.06); }
  .theme .horizon path.edge { fill: none; stroke: var(--accent, #03a9f4); stroke-width: 2; }
  .theme .stars { opacity: 0.5; }

  /* Fog: three soft wisps low over the land, drifting very slowly. Only the fog hours, never the whole sky. */
  .fog { position: absolute; left: calc(var(--x1) * 1%); width: calc((var(--x2) - var(--x1)) * 1%); top: 40%; bottom: 0; pointer-events: none;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent); mask-image: linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent); }
  .wisp { position: absolute; left: -10%; width: 70%; height: 30%; border-radius: 50%; will-change: transform;
    background: radial-gradient(closest-side, rgba(var(--mist, 235, 240, 248), var(--mist-a, 0.55)), transparent); animation: wisp 26s ease-in-out infinite alternate; }
  .wisp.a { top: 30%; }
  .wisp.b { top: 48%; left: 35%; width: 80%; animation-duration: 34s; animation-delay: -12s; }
  .wisp.c { top: 62%; left: 5%; width: 90%; height: 26%; animation-duration: 40s; animation-delay: -20s; }
  @keyframes wisp { from { transform: translate3d(-8%, 0, 0); } to { transform: translate3d(12%, 0, 0); } }
  /* A storm: now and then the sky over the storm hours flashes, and a thin bolt shows for a moment. */
  .storm { position: absolute; left: calc(var(--x1) * 1%); width: calc((var(--x2) - var(--x1)) * 1%); top: 0; bottom: 0; pointer-events: none; }
  .flash { position: absolute; inset: 0; opacity: 0; will-change: opacity; background: radial-gradient(60% 70% at 50% 25%, rgba(230, 236, 255, 0.55), transparent 75%);
    animation: flash 9s linear infinite; animation-delay: var(--sd); }
  .bolt { position: absolute; left: calc(var(--bx) * 1%); top: 8%; height: 52%; overflow: visible; transform: translateX(-50%); opacity: 0; will-change: opacity; animation: flash 9s linear infinite; animation-delay: var(--sd); }
  .bolt path { fill: none; stroke: var(--bolt, #f4f6ff); stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(200, 215, 255, 0.95)); }
  .bolt path.fork { stroke-width: 1; opacity: 0.8; }
  @keyframes flash { 0%, 100% { opacity: 0; } 1% { opacity: 1; } 2% { opacity: 0.2; } 3% { opacity: 0.9; } 5% { opacity: 0; } }
  /* The word "Windy" over the windy hours, set like the rain's hours. */
  .windy { position: absolute; top: 26%; left: calc((var(--x1) + var(--x2)) / 2 * 1%); transform: translateX(-50%); white-space: nowrap; pointer-events: none;
    font-size: max(var(--fs-xs), 1.3cqw); font-weight: 700; letter-spacing: 0.03em; color: rgba(255, 255, 255, 0.85); text-shadow: 0 1px 10px rgba(0, 20, 60, 0.5); }
  .print .windy { color: #1a1a1a; text-shadow: none; }
  /* Frost: the ice ferns grow from the ground up over the frosty hours, fading out at the sides and toward the sky. */
  .frostbed { position: absolute; left: calc(var(--x1) * 1%); width: calc((var(--x2) - var(--x1)) * 1%); top: calc(var(--top) * 1%); bottom: 0; opacity: 0.55; pointer-events: none;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(to top, #000 30%, transparent 90%);
    mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent), linear-gradient(to top, #000 30%, transparent 90%);
    -webkit-mask-composite: source-in; mask-composite: intersect; }
  @media (prefers-reduced-motion: reduce) { .wisp, .flash, .bolt { animation: none; }  }
  /* On Paper every weather is printed in ink: grey flakes, ink hail, a pencil fog, an ink bolt, no flash. */
  .ribbon.print { --flake: rgba(26, 26, 26, 0.55); --ice: #f4f1ea; --ice-edge: rgba(26, 26, 26, 0.7); --mist: 150, 150, 150; --mist-a: 0.3; --bolt: #1a1a1a; }
  .print .flash { display: none; }
  /* Snow on Paper: the same crystal flakes, printed in ink. */
  .print :global(.fall.snow .weather-glass), .print :global(.fall.sleet .weather-glass), .print :global(.fall.hail .weather-glass) { filter: invert(1) opacity(0.7); }
  .print .bolt path { filter: none; }
  .print .frostbed { filter: invert(1) opacity(0.6); }
  .clay .beam { background: #fff6ea; box-shadow: 0 0 0 1px rgba(110, 70, 40, 0.15); }
</style>

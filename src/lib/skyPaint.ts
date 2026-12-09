import type { HassEntity } from "home-assistant-js-websocket";

// The colors of the sky ribbon and the next hour chart, so the two read as one sky.
// Night is deep blue, day is blue, dawn and dusk glow, clouds grey it, warm hours glow amber and cold ones turn icy.

export type Rgb = [number, number, number];
export const mix = (a: Rgb, b: Rgb, p: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, p)))) as Rgb;
export const css = (c: Rgb, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const NIGHT: Rgb = [16, 24, 58];
const DAY: Rgb = [86, 150, 222];
const GLOW: Rgb = [246, 146, 98];
const GREY: Rgb = [118, 128, 148];
const NIGHT_GREY: Rgb = [42, 48, 66];
const WARM: Rgb = [255, 186, 104];
const ICE: Rgb = [168, 214, 255];
/** How much of the sky each condition covers (0 clear .. 1 overcast). */
export const COVER: Record<string, number> = { sunny: 0, "clear-night": 0, partlycloudy: 0.3, cloudy: 0.65, fog: 0.75, rainy: 0.75, pouring: 0.9, snowy: 0.6, "snowy-rainy": 0.75, hail: 0.8, lightning: 0.85, "lightning-rainy": 0.9, windy: 0.25, "windy-variant": 0.4, exceptional: 0.6 };
export const cover = (cond: string) => COVER[cond] ?? 0.4;

export type SunTimes = { rise: number; set: number };
/** Sunrise and sunset as minutes of the day, from HA's sun.sun (a winter-ish 7:30 and 17:00 without it). */
export function sunTimes(sun?: HassEntity): SunTimes {
  const m = (v: unknown, dflt: number) => {
    const at = Date.parse(String(v ?? ""));
    if (!Number.isFinite(at)) return dflt;
    const d = new Date(at);
    return d.getHours() * 60 + d.getMinutes();
  };
  return { rise: m(sun?.attributes.next_rising, 450), set: m(sun?.attributes.next_setting, 1020) };
}

/** Daylight (0 night .. 1 day) and the dawn/dusk glow (0..1) at a time. */
export function light(at: number, { rise, set }: SunTimes) {
  const d = new Date(at);
  const mins = d.getHours() * 60 + d.getMinutes();
  const ramp = (x: number) => Math.max(0, Math.min(1, x));
  const day = Math.min(ramp((mins - rise + 45) / 120), ramp((set + 45 - mins) / 120));
  const glow = Math.max(0, 1 - Math.min(Math.abs(mins - rise), Math.abs(mins - set)) / 100) ** 1.5;
  return { day, glow };
}

/** The sky's color at a time, for a condition and how the air feels. */
export function skyColor(at: number, cond: string, feels: number, times: SunTimes): Rgb {
  const { day, glow } = light(at, times);
  let c = mix(NIGHT, DAY, day);
  c = mix(c, GLOW, glow * 0.65);
  c = mix(c, mix(NIGHT_GREY, GREY, day), cover(cond) * 0.7);
  c = mix(c, WARM, Math.max(0, Math.min(0.38, (feels - 12) / 16)) * (0.4 + day * 0.6));
  c = mix(c, ICE, Math.max(0, Math.min(0.3, (4 - feels) / 14)) * (0.3 + day * 0.7));
  return c;
}

/** The color of a temperature in °C: icy blue, cool teal, fresh green, sunny yellow, warm amber, hot coral. */
const STOPS: [number, number[]][] = [[-15, [122, 167, 255]], [0, [90, 200, 250]], [8, [100, 210, 200]], [14, [168, 224, 95]], [20, [255, 214, 10]], [26, [255, 159, 10]], [32, [255, 95, 69]]];
export function tempColor(c: number) {
  let i = 0;
  while (i < STOPS.length - 2 && c > STOPS[i + 1][0]) i++;
  const [[t0, c0], [t1, c1]] = [STOPS[i], STOPS[i + 1]];
  const k = Math.max(0, Math.min(1, (c - t0) / (t1 - t0)));
  return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join(",")})`;
}

/** Wet enough to draw rain: a likely chance, a real amount, or a wet condition. */
export const wetHour = (p: { rain: number; mm: number; cond: string }) => p.rain >= 50 || p.mm >= 0.3 || /rain|pouring|snow|hail/.test(p.cond);

/** An amount of rain for a label ("2.8 mm", "12 mm"), or nothing under half a millimetre. */
export const rainAmount = (mm: number, unit = "mm") => (mm >= 0.5 ? `${mm < 10 ? mm.toFixed(1).replace(/\.0$/, "") : Math.round(mm)} ${unit}` : "");

/** A smooth line through points (Catmull-Rom as Bézier curves), as an SVG path. */
export function smoothPath(xy: readonly (readonly [number, number])[]): string {
  if (!xy.length) return "";
  let line = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 0; i < xy.length - 1; i++) {
    const [p0, p1, p2, p3] = [xy[i - 1] ?? xy[i], xy[i], xy[i + 1], xy[i + 2] ?? xy[i + 1]];
    line += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return line;
}

/**
 * The height of that smooth line at an x (the same curves as smoothPath), so another drawing can sit exactly on
 * it. Between two points the curve is found by stepping along the Bézier.
 */
export function smoothY(xy: readonly (readonly [number, number])[], x: number): number {
  if (!xy.length) return 0;
  if (x <= xy[0][0]) return xy[0][1];
  if (x >= xy[xy.length - 1][0]) return xy[xy.length - 1][1];
  let i = 0;
  while (i < xy.length - 2 && xy[i + 1][0] < x) i++;
  const [p0, p1, p2, p3] = [xy[i - 1] ?? xy[i], xy[i], xy[i + 1], xy[i + 2] ?? xy[i + 1]];
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
  const at = (u: number, k: number) => (1 - u) ** 3 * p1[k] + 3 * (1 - u) ** 2 * u * c1[k] + 3 * (1 - u) * u * u * c2[k] + u ** 3 * p2[k];
  // The x of the curve grows with u here (the points are in time order), so a short search finds u for this x.
  let lo = 0, hi = 1;
  for (let n = 0; n < 18; n++) {
    const mid = (lo + hi) / 2;
    if (at(mid, 0) < x) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2, 1);
}

/** A layer behind the cards that takes the color of an hour (the finger slide's wash). */
export function skyWash() {
  const div = document.createElement("div");
  div.className = "sky-wash";
  div.setAttribute("aria-hidden", "true");
  Object.assign(div.style, { position: "fixed", inset: "0", zIndex: "-1", pointerEvents: "none", opacity: "0", transition: "opacity 0.5s ease" });
  // Beside the page's own mood layer, so it sits over the wallpaper and under the cards.
  const mood = document.querySelector(".mood") ?? document.querySelector(".wallpaper");
  if (mood?.parentElement) mood.parentElement.insertBefore(div, mood.nextSibling);
  else document.body.appendChild(div);
  return {
    set(c: Rgb | null) {
      if (c) {
        div.style.background = `radial-gradient(120% 90% at 50% 30%, ${css(c, 0.95)}, ${css(c, 0.55)})`;
        div.style.opacity = "0.75";
      } else div.style.opacity = "0";
    },
    remove: () => div.remove(),
  };
}

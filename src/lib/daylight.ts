import type { HassEntity } from "home-assistant-js-websocket";

/**
 * Daylight look: the wallpaper is the sky outside right now (Radu, 2026-11-09).
 * The sun's height picks the colors (night, blue hour, dawn or dusk glow, golden hour, day), the sun or moon
 * sits where it really is, and the weather softens the colors: grey and lower for rain, pale for snow and fog.
 * It is only a few CSS colors that change in small steps once a minute, so it costs nothing between steps.
 */

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const css = (c: Rgb) => `rgb(${c.map((v) => Math.round(v)).join(", ")})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t) as Rgb;

// The sky at each sun height, top to horizon. Evening stops are warmer and pinker than the morning ones.
type Stop = { at: number; top: string; mid: string; low: string };
const MORNING: Stop[] = [
  { at: -18, top: "#060a1a", mid: "#0b1230", low: "#141c3e" },
  { at: -10, top: "#0b1436", mid: "#1d2d5e", low: "#3d4a7e" },
  { at: -4, top: "#17275a", mid: "#4f5a92", low: "#d79a86" },
  { at: 1, top: "#24427e", mid: "#8f8fb4", low: "#ffbe8a" },
  { at: 7, top: "#2c5c9e", mid: "#7fa6cf", low: "#f6d3a6" },
  { at: 18, top: "#1f5aa3", mid: "#3d7fc0", low: "#7fb3df" },
  { at: 40, top: "#1a55a3", mid: "#3878bd", low: "#76acdb" },
];
const EVENING: Stop[] = [
  { at: -18, top: "#060a1a", mid: "#0b1230", low: "#141c3e" },
  { at: -10, top: "#0d1338", mid: "#26275e", low: "#4a3d74" },
  { at: -4, top: "#1b2457", mid: "#5d4f8e", low: "#e5806a" },
  { at: 1, top: "#2a3f7c", mid: "#a5799d", low: "#ff9a5c" },
  { at: 7, top: "#2d5a9c", mid: "#8ea2c8", low: "#ffc58a" },
  { at: 18, top: "#1f5aa3", mid: "#3d7fc0", low: "#7fb3df" },
  { at: 40, top: "#1a55a3", mid: "#3878bd", low: "#76acdb" },
];

function skyAt(stops: Stop[], elevation: number) {
  const e = Math.min(stops[stops.length - 1].at, Math.max(stops[0].at, elevation));
  const i = Math.max(0, stops.findIndex((s) => s.at >= e) - 1);
  const a = stops[i], b = stops[i + 1] ?? a;
  const t = b.at === a.at ? 0 : (e - a.at) / (b.at - a.at);
  return { top: mix(hex(a.top), hex(b.top), t), mid: mix(hex(a.mid), hex(b.mid), t), low: mix(hex(a.low), hex(b.low), t) };
}

/** Grey of the same lightness, for clouds and rain. */
const grey = (c: Rgb): Rgb => {
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return [l * 0.96, l, l * 1.06];
};

export type SkyWeather = "clear" | "cloudy" | "rain" | "snow" | "fog" | "storm";
export function skyWeather(condition: string | undefined): SkyWeather {
  if (!condition) return "clear";
  if (/lightning|hail|exceptional/.test(condition)) return "storm";
  if (/pouring|rainy/.test(condition)) return "rain";
  if (/snow/.test(condition)) return "snow";
  if (/fog/.test(condition)) return "fog";
  if (condition === "cloudy") return "cloudy";
  return "clear"; // sunny, clear-night, partlycloudy, windy
}

/** The sun's height when HA has no sun.sun: a simple day from 7 AM to 6 PM. */
function guessElevation(now: Date) {
  const h = now.getHours() + now.getMinutes() / 60;
  return Math.sin(((h - 7) / 11) * Math.PI) * 32 - (h < 7 || h > 18 ? 14 : 0);
}

export type DaylightSky = { vars: Record<string, string>; night: boolean; weather: SkyWeather };

export function daylightSky(sun: HassEntity | undefined, condition: string | undefined, now = new Date()): DaylightSky {
  const elevation = typeof sun?.attributes.elevation === "number" ? (sun.attributes.elevation as number) : guessElevation(now);
  const azimuth = typeof sun?.attributes.azimuth === "number" ? (sun.attributes.azimuth as number) : 90 + ((now.getHours() + now.getMinutes() / 60 - 6) / 13) * 180;
  const morning = azimuth < 180;
  const sky = skyAt(morning ? MORNING : EVENING, elevation);
  const weather = skyWeather(condition);
  // Clouds take the color out of the sky; rain and storms also make it lower and darker; snow and fog make it pale.
  const veil = { clear: 0, cloudy: 0.6, rain: 0.78, storm: 0.85, snow: 0.7, fog: 0.75 }[weather];
  const shade = { clear: 1, cloudy: 0.92, rain: 0.74, storm: 0.6, snow: 1.08, fog: 1.04 }[weather];
  const soften = (c: Rgb) => mix(c, grey(c), veil).map((v) => Math.min(255, v * shade)) as Rgb;
  const top = soften(sky.top), mid = soften(sky.mid), low = soften(sky.low);
  const night = elevation < -6;
  // East on the left, west on the right; the sun climbs with its height. At night the moon crosses the other way.
  const x = night ? 78 - ((((now.getHours() + 24 - 19) % 24) + now.getMinutes() / 60) / 11) * 56 : 8 + ((Math.min(270, Math.max(90, azimuth)) - 90) / 180) * 84;
  const y = night ? 9 : Math.max(5, 80 - Math.max(-6, elevation) * 2.6);
  // The disc fades behind clouds and below the horizon; the moon is a small cool light.
  const seen = night ? 0.9 * (1 - veil) : Math.max(0, Math.min(1, (elevation + 4) / 6)) * (1 - veil * 0.85);
  const core = night ? "255, 250, 235" : elevation < 8 ? "255, 214, 160" : "255, 248, 225";
  return {
    night,
    weather,
    vars: {
      "--sky1": css(top),
      "--sky2": css(mid),
      "--sky3": css(low),
      "--sun-x": `${x.toFixed(1)}%`,
      "--sun-y": `${y.toFixed(1)}%`,
      "--sun-core": `rgba(${core}, ${(seen * 0.95).toFixed(2)})`,
      "--sun-halo": `rgba(${core}, ${(seen * (night ? 0.08 : 0.32)).toFixed(2)})`,
      "--sun-size": night ? "0.9vmin" : "2.6vmin",
    },
  };
}

/** Night at a time: from HA's sun.sun (below the horizon now, or outside its next rising and setting), else the clock. */
export function isNight(sun: HassEntity | undefined, at = Date.now()): boolean {
  const d = new Date(at);
  if (!sun || sun.state === "unavailable" || sun.state === "unknown") {
    const h = d.getHours() + d.getMinutes() / 60;
    return h < 6.5 || h >= 18.5;
  }
  const rising = Date.parse(String(sun.attributes.next_rising ?? ""));
  const setting = Date.parse(String(sun.attributes.next_setting ?? ""));
  if (Math.abs(at - Date.now()) < 60_000 || !Number.isFinite(rising) || !Number.isFinite(setting)) return sun.state === "below_horizon";
  // The next rising and setting repeat every day: the time is night when a rising comes before a setting.
  const DAY = 86_400_000;
  const since = (next: number) => (((at - next) % DAY) + DAY) % DAY;
  return since(rising) > since(setting);
}

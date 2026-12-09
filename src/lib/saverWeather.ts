import { t } from "./i18n.svelte";
import { hourWhen } from "./when";

// The weather in the "Cards" screensaver (Martin, 2026-11-27: "lot of unused space"). Not a wall of numbers:
// one sentence about what comes next, and only the details that matter today. "Always show details" keeps them on.

export type Hour = { datetime: string; temperature: number; condition?: string; precipitation_probability?: number; precipitation?: number };

const FALLING = /rain|pouring|snow|hail/;
const snowy = (c: string | undefined) => /snow|hail/.test(c ?? "") && !/rain/.test(c ?? "");

/** An hour with rain or snow: likely (50% or more), a real amount, or a wet sky when the forecast gives no chance. */
export function wetHour(h: Hour) {
  if ((h.precipitation_probability ?? 0) >= 50 || (h.precipitation ?? 0) >= 0.5) return true;
  return h.precipitation_probability === undefined && FALLING.test(h.condition ?? "");
}

/** The hours from now on: the hour that is under way, then the next ones. */
export function hoursAhead(hours: Hour[], now = new Date()) {
  return hours.filter((h) => +new Date(h.datetime) > +now - 3_600_000);
}

/** One plain sentence about what comes next, such as "Dry until 6 PM, then rain" or "Rain until 4 PM". */
export function weatherLine(hours: Hour[], nowCondition: string, now = new Date()): string {
  const next = hoursAhead(hours, now).slice(0, 24);
  if (!next.length) return "";
  const later = (h: Hour) => +new Date(h.datetime) > +now;
  if (FALLING.test(nowCondition)) {
    const snow = snowy(nowCondition);
    const dry = next.find((h) => later(h) && !wetHour(h));
    if (!dry) return t(snow ? "Snow for the next 24 hours" : "Rain for the next 24 hours");
    return t(snow ? "Snow until {time}" : "Rain until {time}", { time: hourWhen(dry.datetime, now) });
  }
  const wet = next.find(wetHour);
  if (!wet) return t("No rain in the next 24 hours");
  const snow = snowy(wet.condition);
  if (!later(wet)) return t(snow ? "Snow soon" : "Rain soon");
  return t(snow ? "Dry until {time}, then snow" : "Dry until {time}, then rain", { time: hourWhen(wet.datetime, now) });
}

/** A few hours across the screen: every hour, or every second hour when there are many. */
export function hourSteps(hours: Hour[], now = new Date(), count = 7) {
  const next = hoursAhead(hours, now);
  const step = next.length >= count * 2 ? 2 : 1;
  return next.filter((_, i) => i % step === 0).slice(0, count);
}

export type DetailKey = "feels" | "wind" | "uv" | "sun" | "humidity" | "air" | "pressure" | "visibility";
export type Detail = { key: DetailKey; label: string; value: string; sub?: string };

/** Every detail the screensaver weather can show, in the order of the studio list. At most five show at once. */
export const DETAIL_KEYS: DetailKey[] = ["feels", "wind", "uv", "sun", "humidity", "air", "pressure", "visibility"];
/** The details "Always show weather details" starts with, until the studio sets its own list. */
export const DEFAULT_DETAILS: DetailKey[] = ["feels", "wind", "uv", "sun", "humidity"];
export const MAX_DETAILS = 5;

export type DetailInput = {
  temp?: number;
  feels?: number;
  fahrenheit: boolean;
  wind?: number;
  windUnit?: string;
  gust?: number;
  uv?: number;
  humidity?: number;
  /** Air quality (AQHI, 1 to 10 and more). */
  air?: number;
  airWord?: (v: number) => string;
  /** Pressure and visibility, already written out ("101.2", "kPa · Rising"); km for visibility. */
  pressure?: { value: string; sub?: string };
  visibility?: { value: string; sub?: string; km: number };
  /** The next sunrise and sunset, as times. */
  sunrise?: number;
  sunset?: number;
  night: boolean;
  now: Date;
  /** "Always show weather details": the details of this list, in its order (default DEFAULT_DETAILS), whatever the
   * weather. Off: only the ones that matter now. */
  always: boolean;
  order?: DetailKey[];
  time: (d: Date) => string;
  uvWord: (v: number) => string;
};

const kmh = (v: number, unit = "km/h") => (unit === "mph" ? v * 1.609 : unit === "m/s" ? v * 3.6 : unit === "kn" ? v * 1.852 : unit === "ft/s" ? v * 1.097 : v);

/** The details that matter now: a big gap between the temperature and how it feels, strong wind, a high UV level
 * in the day, the sun rising or setting within three hours, very damp or very dry air, poor air and poor visibility.
 * With "always": the chosen details in the chosen order (Radu, 2026-11-27), at most five. */
export function weatherDetails(d: DetailInput): Detail[] {
  const all = new Map<DetailKey, { detail: Detail; matters: boolean }>();
  const add = (detail: Detail, matters: boolean) => all.set(detail.key, { detail, matters });
  if (d.feels !== undefined && d.temp !== undefined)
    add({ key: "feels", label: t("Feels like"), value: `${Math.round(d.feels)}°` }, Math.abs(d.feels - d.temp) >= (d.fahrenheit ? 5 : 3));
  if (d.wind !== undefined)
    add(
      {
        key: "wind",
        label: t("Wind"),
        value: `${Math.round(d.wind)} ${d.windUnit ?? ""}`.trim(),
        sub: d.gust !== undefined && d.gust > d.wind ? t("gusts {n}", { n: Math.round(d.gust) }) : undefined,
      },
      kmh(d.wind, d.windUnit) >= 30 || (d.gust !== undefined && kmh(d.gust, d.windUnit) >= 45),
    );
  if (d.uv !== undefined && !d.night && d.uv >= 1) add({ key: "uv", label: t("UV index"), value: `${Math.round(d.uv)}`, sub: d.uvWord(d.uv) }, d.uv >= 6);
  const soon = [
    { at: d.sunrise, label: t("Sunrise") },
    { at: d.sunset, label: t("Sunset") },
  ].filter((s): s is { at: number; label: string } => typeof s.at === "number" && Number.isFinite(s.at) && s.at > +d.now).sort((a, b) => a.at - b.at)[0];
  if (soon) add({ key: "sun", label: soon.label, value: d.time(new Date(soon.at)) }, soon.at - +d.now <= 3 * 3_600_000);
  if (d.humidity !== undefined) add({ key: "humidity", label: t("Humidity"), value: `${Math.round(d.humidity)}%` }, d.humidity >= 85 || d.humidity <= 25);
  if (d.air !== undefined) add({ key: "air", label: t("Air quality"), value: `${Math.round(d.air)}`, sub: d.airWord?.(d.air) }, d.air >= 7);
  if (d.pressure) add({ key: "pressure", label: t("Pressure"), ...d.pressure }, false);
  if (d.visibility) add({ key: "visibility", label: t("Visibility"), value: d.visibility.value, sub: d.visibility.sub }, d.visibility.km < 4);
  if (!d.always) return DETAIL_KEYS.flatMap((k) => (all.get(k)?.matters ? [all.get(k)!.detail] : [])).slice(0, MAX_DETAILS);
  const order = d.order?.length ? d.order : DEFAULT_DETAILS;
  return [...new Set(order)].flatMap((k) => (all.has(k) ? [all.get(k)!.detail] : [])).slice(0, MAX_DETAILS);
}

/** The forecast hour that holds a time, for the weather at a calendar event. Nothing when the forecast does not reach it. */
export function hourAt(hours: Hour[], at: Date): Hour | undefined {
  const h = new Date(at);
  h.setMinutes(0, 0, 0);
  return hours.find((x) => Math.abs(+new Date(x.datetime) - +h) < 30 * 60_000);
}

/** How long until an event starts: "Now", "in 25 min", "in 2 h 10 min". Later than 12 hours: nothing (the time says it). */
export function startsIn(start: Date, end: Date, now = new Date()): string {
  if (+start <= +now && +end > +now) return t("Now");
  const min = Math.round((+start - +now) / 60_000);
  if (min < 1) return t("Now");
  if (min < 60) return t("in {n} min", { n: min });
  if (min >= 12 * 60) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return m ? t("in {h} h {m} min", { h, m }) : t("in {h} h", { h });
}

/** The curve and rain bars under the hours (SVG units, 1000 by 200): one point and one bar for every hour from the first
 * column to the last, each column's hour in the middle of its column. The curve sits in the top part, the bars rise from
 * the foot, as tall as the chance of rain. Nothing when there are fewer than two columns. */
export function hourChart(hours: Hour[], now = new Date(), count = 7) {
  const cols = hourSteps(hours, now, count);
  if (cols.length < 2) return undefined;
  const next = hoursAhead(hours, now);
  const step = next.length >= count * 2 ? 2 : 1;
  const span = next.slice(0, (cols.length - 1) * step + 1);
  const colW = 1000 / cols.length;
  const x = (i: number) => (i / step + 0.5) * colW;
  const temps = span.map((h) => h.temperature);
  const low = Math.min(...temps), high = Math.max(...temps);
  const y = (v: number) => 18 + (1 - (v - low) / (high - low || 1)) * 92;
  const pts = span.map((h, i) => [x(i), y(h.temperature)] as const);
  // A smooth curve through the points (Catmull-Rom, drawn as Bezier pieces).
  let line = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    line += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},200 L${pts[0][0].toFixed(1)},200 Z`;
  const barW = (colW / step) * 0.55;
  const bars = span
    .map((h, i) => {
      const p = Math.min(1, (h.precipitation_probability ?? ((h.precipitation ?? 0) > 0 ? 100 : 0)) / 100);
      return { x: x(i) - barW / 2, w: barW, h: p * 80, p };
    })
    .filter((b) => b.p >= 0.2);
  return { line, area, bars };
}

const DAY = 86_400_000;
/** How far the sun is along its path today, from the next sunrise and sunset: 0 at sunrise, 1 at sunset. At night
 * the sun waits below the horizon: at the end after sunset, at the start before sunrise. */
export function sunPct(rise: number, set: number, now = new Date()): number {
  if (set < rise) return (+now - (rise - DAY)) / (set - (rise - DAY));
  return +now > set - DAY / 2 ? 0 : 1;
}

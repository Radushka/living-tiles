// Eclipses as seen from home (Radu, 2026-11-29: "if we ever get any sun eclipses, would be nice if we had that too").
// The sun and the moon from the main terms of Meeus (Astronomical Algorithms, ch. 25 and 47), good to about a
// hundredth of a degree, then the moon seen from the home's own place on Earth (its parallax is up to a degree,
// which decides whether an eclipse is seen at all). Nothing is fetched: it is all computed on the screen.

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);
const EARTH = 6378.14, MOON_R = 1737.4, AU = 149_597_870.7;

// D, M, M', F, longitude (1e-6 deg), distance (m)
const LR: number[][] = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403], [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
];
// D, M, M', F, latitude (1e-6 deg)
const B: number[][] = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200],
];

type Vec = [number, number, number];
const eqVec = (lon: number, lat: number, dist: number, eps: number): Vec => {
  const x = dist * cos(lat) * cos(lon), y = dist * cos(lat) * sin(lon), z = dist * sin(lat);
  return [x, y * cos(eps) - z * sin(eps), y * sin(eps) + z * cos(eps)];
};
const len = (v: Vec) => Math.hypot(v[0], v[1], v[2]);
const angle = (a: Vec, b: Vec) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b))))) / RAD;

/** The sun and the moon as equatorial vectors in km from the Earth's centre, at a time (ms). */
export function sunMoon(at: number): { sun: Vec; moon: Vec; d: number } {
  const d = (at + 69_000) / 86_400_000 - 10957.5; // days from J2000, in Terrestrial Time
  const T = d / 36525;
  const eps = 23.439291 - 0.0130042 * T;
  // The sun.
  const M = 357.52911 + 35999.05029 * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const e = 0.016708634, nu = M + C;
  const R = (1.000001018 * (1 - e * e)) / (1 + e * cos(nu));
  const sun = eqVec(280.46646 + 36000.76983 * T + C - 0.00569, 0, R * AU, eps);
  // The moon.
  const Lp = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, Mm = 357.5291092 + 35999.0502909 * T;
  const Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T, E = 1 - 0.002516 * T;
  let sl = 0, sr = 0, sb = 0;
  for (const [a, b, c, f, l, r] of LR) {
    const k = Math.abs(b) === 1 ? E : Math.abs(b) === 2 ? E * E : 1, arg = a * D + b * Mm + c * Mp + f * F;
    sl += l * k * sin(arg); sr += r * k * cos(arg);
  }
  for (const [a, b, c, f, v] of B) {
    const k = Math.abs(b) === 1 ? E : Math.abs(b) === 2 ? E * E : 1;
    sb += v * k * sin(a * D + b * Mm + c * Mp + f * F);
  }
  const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  const moon = eqVec(Lp + sl / 1e6, sb / 1e6, 385000.56 + sr / 1000, eps);
  return { sun, moon, d };
}

/** Where home is in the same frame at that time (km). */
const homeVec = (d: number, lat: number, lon: number): Vec => {
  const lst = 280.46061837 + 360.98564736629 * d + lon;
  return [EARTH * cos(lat) * cos(lst), EARTH * cos(lat) * sin(lst), EARTH * sin(lat)];
};

export type SolarView = { cover: number; dx: number; dy: number; sunUp: boolean };

/** The sun as seen from home: how much of it the moon covers (0 to 1, by diameter) and where the moon's centre sits
 * against it, in sun radii (dx to the west on the sky, dy to the north). */
export function solarView(at: number, lat: number, lon: number): SolarView {
  const { sun, moon, d } = sunMoon(at);
  const h = homeVec(d, lat, lon);
  const s: Vec = [sun[0] - h[0], sun[1] - h[1], sun[2] - h[2]], m: Vec = [moon[0] - h[0], moon[1] - h[1], moon[2] - h[2]];
  const rs = Math.asin(696_000 / len(s)) / RAD, rm = Math.asin(MOON_R / len(m)) / RAD;
  const sep = angle(s, m);
  // The sun is up when it stands above the home's horizon.
  const sunUp = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / (len(s) * EARTH) > -0.01;
  const cover = Math.max(0, Math.min(1, (rs + rm - sep) / (2 * rs)));
  // Direction of the moon from the sun, in right ascension and declination.
  const ra = (v: Vec) => Math.atan2(v[1], v[0]) / RAD, dec = (v: Vec) => Math.asin(v[2] / len(v)) / RAD;
  let dra = ra(m) - ra(s);
  if (dra > 180) dra -= 360;
  if (dra < -180) dra += 360;
  return { cover, dx: (-dra * cos(dec(s))) / rs, dy: (dec(m) - dec(s)) / rs, sunUp };
}

/** The moon in the Earth's shadow: 0 outside, up to 1 when it is deep in the umbra (then it glows copper red). */
export function lunarShadow(at: number, lat: number, lon: number): { depth: number; moonUp: boolean } {
  const { sun, moon, d } = sunMoon(at);
  const anti: Vec = [-sun[0], -sun[1], -sun[2]];
  const pm = Math.asin(EARTH / len(moon)) / RAD, ps = Math.asin(EARTH / len(sun)) / RAD, ss = Math.asin(696_000 / len(sun)) / RAD;
  const umbra = 1.02 * (pm + ps - ss), rm = Math.asin(MOON_R / len(moon)) / RAD;
  const sep = angle(moon, anti);
  const h = homeVec(d, lat, lon);
  const m: Vec = [moon[0] - h[0], moon[1] - h[1], moon[2] - h[2]];
  const moonUp = (m[0] * h[0] + m[1] * h[1] + m[2] * h[2]) / (len(m) * EARTH) > -0.01;
  return { depth: Math.max(0, Math.min(1, (umbra + rm - sep) / (2 * rm))), moonUp };
}

/** The deepest moment of an eclipse seen from home between two times, if there is one. */
export function findEclipse(from: number, to: number, lat: number, lon: number): { kind: "solar" | "lunar"; at: number; amount: number } | null {
  let best: { kind: "solar" | "lunar"; at: number; amount: number } | null = null;
  for (let t = from; t <= to; t += 5 * 60_000) {
    const s = solarView(t, lat, lon);
    if (s.sunUp && s.cover > 0.01 && (!best || s.cover > best.amount)) best = { kind: "solar", at: t, amount: s.cover };
    const l = lunarShadow(t, lat, lon);
    if (l.moonUp && l.depth > 0.01 && (!best || l.depth > best.amount)) best = { kind: "lunar", at: t, amount: l.depth };
  }
  return best;
}

/** Where the sun or the moon stands in the sky from home: altitude above the horizon and azimuth (0 north, 90 east),
 * in degrees. The moon is seen from the home's own place, so its parallax is in. Used by the Window clock. */
export function skyPlace(at: number, lat: number, lon: number, body: "sun" | "moon"): { alt: number; az: number } {
  const { sun, moon, d } = sunMoon(at);
  const h = homeVec(d, lat, lon);
  const b = body === "sun" ? sun : moon;
  const v: Vec = [b[0] - h[0], b[1] - h[1], b[2] - h[2]];
  const lst = 280.46061837 + 360.98564736629 * d + lon;
  const up: Vec = [cos(lat) * cos(lst), cos(lat) * sin(lst), sin(lat)];
  const east: Vec = [-sin(lst), cos(lst), 0];
  const north: Vec = [-sin(lat) * cos(lst), -sin(lat) * sin(lst), cos(lat)];
  const dot = (a: Vec, c: Vec) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const n = len(v);
  const alt = Math.asin(dot(v, up) / n) / RAD;
  let az = Math.atan2(dot(v, east), dot(v, north)) / RAD;
  if (az < 0) az += 360;
  return { alt, az };
}

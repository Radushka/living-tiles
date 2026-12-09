// The moon as it really is tonight: its phase from the date, and the shadow to draw over the disc.
// Shared by the Living picture, the Sky ribbon and the free Sky card (Radu, 2026-11-29: "the moon needs to look
// like a beautiful moon in its phase").

const DAY = 86_400_000;

/** The moon's phase, 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter, 1 new again, from the new moon of
 * 6 January 2000 18:14 UTC and the synodic month. Good to a few hours, which is plenty for a picture. */
export function moonPhase(at: number): number {
  const p = ((at - 947182440000) / (29.530588853 * DAY)) % 1;
  return p < 0 ? p + 1 : p;
}

/** How much of the disc is lit, 0 to 1. */
export const moonLit = (p: number) => (1 - Math.cos(2 * Math.PI * p)) / 2;

/** The dark part of the moon for a phase, as an SVG path on a 100 by 100 disc: the lit side is on the right while
 * the moon waxes and on the left while it wanes, as seen from the northern half of the world. */
export function moonShade(p: number): string {
  const rx = (50 * Math.abs(Math.cos(2 * Math.PI * p))).toFixed(2);
  const waxing = p < 0.5, crescent = p < 0.25 || p > 0.75;
  // The dark half, then the terminator back to the top: it bulges into the lit half for a crescent.
  return waxing ? `M50,0 A50,50 0 0 0 50,100 A${rx},50 0 0 ${crescent ? 0 : 1} 50,0 Z` : `M50,0 A50,50 0 0 1 50,100 A${rx},50 0 0 ${crescent ? 1 : 0} 50,0 Z`;
}

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);

/** How the moon looks from a place at a time (Radu, 2026-11-29: "the moon spots in a realistic way they are from
 * my vantage point"). Low-precision positions of the sun and moon (good to a fraction of a degree), then:
 *  - turn: how far the moon's face is turned on the sky, in degrees, so "up" on the picture is up for the person
 *    looking (the parallactic angle: the seas lean one way in the evening and the other in the morning, and are
 *    upside down from the southern half of the world);
 *  - limb: where the lit side points, in degrees on the same picture (0 up, 90 right). */
export function moonView(at: number, lat: number, lon: number): { turn: number; limb: number } {
  const d = at / DAY - 10957.5; // days from 1 January 2000, 12:00 UTC
  const eps = 23.439 - 0.0000004 * d;
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d;
  const lm = L + 6.289 * sin(M), bm = 5.128 * sin(F);
  const g = 357.529 + 0.98560028 * d, ls = 280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g);
  const eq = (l: number, b: number) => ({
    ra: Math.atan2(sin(l) * cos(eps) - Math.tan(b * RAD) * sin(eps), cos(l)) / RAD,
    dec: Math.asin(sin(b) * cos(eps) + cos(b) * sin(eps) * sin(l)) / RAD,
  });
  const m = eq(lm, bm), s = eq(ls, 0);
  // Where the lit limb points, measured from north through east.
  const chi = Math.atan2(cos(s.dec) * sin(s.ra - m.ra), sin(s.dec) * cos(m.dec) - cos(s.dec) * sin(m.dec) * cos(s.ra - m.ra)) / RAD;
  // The parallactic angle: where the zenith lies, measured the same way.
  const lst = 280.46061837 + 360.98564736629 * d + lon;
  const h = lst - m.ra;
  const q = Math.atan2(sin(h), Math.tan(lat * RAD) * cos(m.dec) - sin(m.dec) * cos(h)) / RAD;
  // On the picture north is up and east is left (as on the sky); turning by q puts the zenith up.
  // A position angle p then points at screen angle (q - p), counted clockwise from up.
  return { turn: q, limb: q - chi };
}

/** The night side for a lit fraction, with the lit side on the right, before it is turned to its real direction. */
export function moonShadeRight(p: number): string {
  return moonShade(p <= 0.5 ? p : 1 - p);
}

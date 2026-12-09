<script lang="ts">
  import { hass } from "../lib/ha.svelte";
  import { moonLit, moonShade, moonShadeRight, moonView } from "../lib/moon";

  // A real moon: a pearl disc with its seas and a few bright craters, the night's shadow cut to tonight's phase with
  // a soft edge, and the dark side still faintly there, lit by the Earth, the way a thin crescent looks on a clear
  // evening. The glow grows with the lit part: a full moon shines, a thin crescent only glimmers.
  // Drawn once per phase change; nothing moves, so it costs nothing on the wall tablets.
  let { phase = 0.5, at, red = 0 }: { phase?: number; at?: number; /** 0 to 1: deep in the Earth's shadow it glows copper. */ red?: number } = $props();
  const uid = $props.id();
  const lit = $derived(moonLit(phase));
  // Seen from home: the seas turned the way they stand on the sky there and then, and the lit side facing the sun.
  // Without a home location, north is up and the lit side is right while it waxes, left while it wanes.
  const home = $derived(hass.entities["zone.home"]?.attributes as { latitude?: number; longitude?: number } | undefined);
  const view = $derived(typeof home?.latitude === "number" && typeof home?.longitude === "number" ? moonView(at ?? Date.now(), home.latitude, home.longitude) : null);
  const shade = $derived(view ? moonShadeRight(phase) : moonShade(phase));
  const turn = $derived(view ? view.turn : 0);
  // moonShadeRight lights the right side (90° clockwise from up); turn it to where the lit side really points.
  const shadeTurn = $derived(view ? view.limb - 90 : 0);

  // The real seas (maria) and bright craters, by their place on the moon (latitude, longitude, size in km), drawn
  // as seen from Earth with north up: Crisium near the right edge, Imbrium high on the left, Tycho low with its rays.
  const R = 1737;
  const spot = (lat: number, lon: number, km: number) => {
    const r = (d: number) => (d * Math.PI) / 180;
    const x = 50 + 49 * Math.cos(r(lat)) * Math.sin(r(lon)), y = 50 - 49 * Math.sin(r(lat));
    const c = Math.acos(Math.cos(r(lat)) * Math.cos(r(lon)));
    const a = 49 * Math.sin(Math.min(1.2, km / 2 / R));
    const angle = (Math.atan2(y - 50, x - 50) * 180) / Math.PI;
    return { x, y, rx: Math.max(0.6, a * Math.cos(c)), ry: a, angle };
  };
  const SEAS: [number, number, number, number][] = [
    // lat, lon, km, darkness
    [32.8, -15.6, 1100, 1], [28, 17.5, 680, 0.95], [8.5, 31.4, 820, 1], [17, 59.1, 520, 1.05], [-7.8, 51.3, 760, 0.85],
    [-15.2, 35.5, 330, 0.9], [-21.3, -16.6, 700, 0.8], [-24.4, -38.6, 380, 0.95], [13.3, 3.6, 245, 0.85],
    [7.5, -30.9, 500, 0.8], [-10, -23, 360, 0.75], [5, 1, 300, 0.7], [20, 26, 200, 0.6],
    // Oceanus Procellarum, a wide irregular sea on the left
    [28, -55, 900, 0.9], [12, -55, 1000, 0.95], [-2, -45, 800, 0.85], [40, -38, 500, 0.75],
    // Mare Frigoris, a thin band in the far north
    [56, -30, 380, 0.7], [57, -5, 400, 0.7], [56, 20, 380, 0.65], [55, 40, 300, 0.6],
  ];
  const seas = SEAS.map(([la, lo, km, k]) => ({ ...spot(la, lo, km), k }));
  const bright = [spot(-43.3, -11.2, 90), spot(9.6, -20.1, 95), spot(23.7, -47.4, 45), spot(8.1, -38, 35)];
  // Tycho's long bright rays.
  const tycho = spot(-43.3, -11.2, 0);
  const rays = [-160, -120, -80, -40, -10, 25, 60, 100, 140].map((a) => {
    const t = (a * Math.PI) / 180, len = 22 + ((a * 7) % 13);
    return `M${tycho.x.toFixed(1)},${tycho.y.toFixed(1)} L${(tycho.x + Math.cos(t) * len).toFixed(1)},${(tycho.y + Math.sin(t) * len).toFixed(1)}`;
  });
</script>

<svg class="moon" viewBox="-10 -10 120 120" aria-hidden="true" style="--lit: {lit.toFixed(3)}">
  <defs>
    <radialGradient id="{uid}-face" cx="44%" cy="40%" r="64%">
      <stop offset="0" stop-color="#fdfbf3" />
      <stop offset="0.7" stop-color="#e9e8e2" />
      <stop offset="1" stop-color="#c9cbd3" />
    </radialGradient>
    <radialGradient id="{uid}-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0.68" stop-color="rgb(235, 240, 255)" stop-opacity="0.5" />
      <stop offset="1" stop-color="rgb(235, 240, 255)" stop-opacity="0" />
    </radialGradient>
    <clipPath id="{uid}-disc"><circle cx="50" cy="50" r="49" /></clipPath>
    <filter id="{uid}-sea" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.4" /></filter>
    <filter id="{uid}-rough" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="3" seed="7" />
      <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.37  0 0 0 0 0.42  0 0 0 -2.2 1.25" />
    </filter>
    <filter id="{uid}-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6" /></filter>
  </defs>
  <circle class="glow" cx="50" cy="50" r="60" fill="url(#{uid}-glow)" />
  <g clip-path="url(#{uid}-disc)">
    <circle cx="50" cy="50" r="49" fill="url(#{uid}-face)" />
    <g transform="rotate({turn.toFixed(1)} 50 50)">
      <!-- The seas: soft grey-blue, blurred at their shores like the real basins. -->
      <!-- The seas merge into one another like the real basins: drawn solid, softened together, then laid on once. -->
      <g filter="url(#{uid}-sea)" opacity="0.5">
        {#each seas as m, i (i)}<ellipse cx={m.x} cy={m.y} rx={m.rx} ry={m.ry} transform="rotate({m.angle.toFixed(1)} {m.x.toFixed(1)} {m.y.toFixed(1)})" fill="rgb({Math.round(150 - 40 * m.k)}, {Math.round(156 - 40 * m.k)}, {Math.round(172 - 40 * m.k)})" />{/each}
      </g>
      <!-- The bright highlands are rough: a fine mottle of craters, strongest away from the seas. -->
      <rect x="0" y="0" width="100" height="100" filter="url(#{uid}-rough)" opacity="0.16" />
      <g stroke="#ffffff" stroke-width="0.7" opacity="0.16" filter="url(#{uid}-soft)">{#each rays as d (d)}<path {d} />{/each}</g>
      <g fill="#ffffff">{#each bright as b, i (i)}<ellipse cx={b.x} cy={b.y} rx={b.rx} ry={b.ry} transform="rotate({b.angle.toFixed(1)} {b.x.toFixed(1)} {b.y.toFixed(1)})" opacity={i === 0 ? 0.75 : 0.5} />{/each}</g>
    </g>
    {#if red > 0}<circle cx="50" cy="50" r="49" fill="rgb(150, 52, 24)" opacity={(0.72 * red).toFixed(2)} style="mix-blend-mode: multiply" />{/if}
    <!-- The edge of the disc is a little darker, as on a real sphere. -->
    <circle cx="50" cy="50" r="49" fill="none" stroke="rgba(90, 96, 120, 0.22)" stroke-width="6" />
    <!-- The night side: dark, with a faint earthshine, and a soft line between day and night. -->
    <path d={shade} transform="rotate({shadeTurn.toFixed(1)} 50 50)" fill="rgb(16, 22, 46)" opacity="0.86" filter="url(#{uid}-soft)" />
  </g>
</svg>

<style>
  .moon { display: block; width: 100%; height: 100%; overflow: visible; }
  .glow { opacity: calc(0.25 + var(--lit) * 0.75); }
</style>

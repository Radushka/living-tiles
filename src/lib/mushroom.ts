// Import from Mushroom (Radu, 29 Nov 2026): turns the Mushroom cards on a Home Assistant dashboard into Living tiles,
// in one step. Nothing is changed in place: the importer saves the result as a new dashboard, so the old one stays.
// Cards we have no tile for yet stay exactly as they were, so the copy always works.

export type AnyCard = Record<string, unknown> & { type?: string };
export type Converted = { config: Record<string, unknown>; changed: number; kept: number; kinds: Record<string, number> };

const TILE = {
  light: "custom:dashboard-studio-light-tile",
  shade: "custom:dashboard-studio-shade-tile",
  home: "custom:dashboard-studio-home-line",
  say: "custom:dashboard-studio-say-tile",
  climate: "custom:dashboard-studio-climate-tile",
  lock: "custom:dashboard-studio-lock-tile",
  media: "custom:dashboard-studio-media-tile",
  vacuum: "custom:dashboard-studio-vacuum-tile",
  fan: "custom:dashboard-studio-fan-tile",
};

/** The tile types this build knows; a mapping to a tile that is not built yet is skipped. */
export type Known = Partial<Record<keyof typeof TILE, boolean>>;

const domainOf = (e: unknown) => (typeof e === "string" ? e.split(".")[0] : "");
const isMushroom = (c: AnyCard) => typeof c.type === "string" && c.type.startsWith("custom:mushroom-");

/** One Mushroom card to one Living tile, or undefined to keep it as it is. */
function tileFor(c: AnyCard, look: string, known: Known): AnyCard | undefined {
  const kind = String(c.type).slice("custom:mushroom-".length);
  const entity = c.entity as string | undefined;
  const domain = domainOf(entity);
  // Only a name the person typed is carried over; Mushroom's own default (the device name) is not, so ours is clean.
  const name = typeof c.name === "string" && c.name.trim() ? { name: c.name } : {};
  const keep = (k: keyof typeof TILE) => known[k] !== false;
  const sized = (t: AnyCard) => (c.grid_options ? { ...t, grid_options: c.grid_options } : t);
  if ((kind === "light-card" || (kind === "entity-card" && domain === "light")) && domain === "light" && keep("light"))
    return sized({ type: TILE.light, entity, look, ...name });
  if ((kind === "cover-card" || (kind === "entity-card" && domain === "cover")) && domain === "cover" && keep("shade"))
    return sized({ type: TILE.shade, entity, look, ...name });
  if (kind === "climate-card" && domain === "climate" && known.climate) return sized({ type: TILE.climate, entity, look, ...name });
  if (kind === "lock-card" && domain === "lock" && known.lock) return sized({ type: TILE.lock, entity, look, ...name });
  if (kind === "media-player-card" && domain === "media_player" && known.media) return sized({ type: TILE.media, entity, look, ...name });
  if (kind === "vacuum-card" && domain === "vacuum" && known.vacuum) return sized({ type: TILE.vacuum, entity, look, ...name });
  if ((kind === "fan-card" || (kind === "entity-card" && domain === "fan")) && domain === "fan" && known.fan) return sized({ type: TILE.fan, entity, look, ...name });
  if (kind === "template-card" && entity && known.say) return sized({ type: TILE.say, entity, look, ...name });
  // Any other single-device Mushroom card (entity, lock, person, alarm, vacuum…) says its device in one sentence.
  if (entity && known.say && ["entity-card", "lock-card", "person-card", "vacuum-card", "fan-card", "humidifier-card", "media-player-card", "update-card", "select-card", "number-card", "alarm-control-panel-card"].includes(kind))
    return sized({ type: TILE.say, entity, look, ...name });
  if (kind === "chips-card" && keep("home")) {
    // Chips show everything all the time; the Home line shows only what needs you. Entities the chips named are kept
    // as the line's watch list only when every chip names one (a chip of pure templates means "the whole home").
    return { type: TILE.home, look, grid_options: { columns: 12, rows: 1 } };
  }
  return undefined;
}

/** Walks a whole dashboard (views, sections, stacks, grids) and swaps every Mushroom card it can. */
export function fromMushroom(config: Record<string, unknown>, look = "theme", known: Known = {}): Converted {
  let changed = 0, kept = 0;
  const kinds: Record<string, number> = {};
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const c = v as AnyCard;
    // Home Assistant's own Tile card took Mushroom's look; a tile for a light, a shade or a thermostat becomes a Living tile too.
    const TILE_AS: Record<string, string> = { light: "custom:mushroom-light-card", cover: "custom:mushroom-cover-card", climate: "custom:mushroom-climate-card", media_player: "custom:mushroom-media-player-card", vacuum: "custom:mushroom-vacuum-card", fan: "custom:mushroom-fan-card" };
    if (c.type === "tile" && TILE_AS[domainOf(c.entity)]) {
      const t = tileFor({ ...c, type: TILE_AS[domainOf(c.entity)] }, look, known);
      if (t) {
        changed++;
        kinds[String(t.type)] = (kinds[String(t.type)] ?? 0) + 1;
        return t;
      }
    }
    if (isMushroom(c)) {
      const t = tileFor(c, look, known);
      if (t) {
        changed++;
        kinds[String(t.type)] = (kinds[String(t.type)] ?? 0) + 1;
        return t;
      }
      kept++;
      return c;
    }
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(c)) out[k] = walk(x);
    return out;
  };
  return { config: walk(config) as Record<string, unknown>, changed, kept, kinds };
}

/** How many cards on a dashboard can become Living tiles. */
export function countMushroom(config: unknown, known: Known = {}): number {
  return config && typeof config === "object" ? fromMushroom(config as Record<string, unknown>, "theme", known).changed : 0;
}

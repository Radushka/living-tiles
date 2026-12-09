// Stands in for src/lib/ha.svelte.ts in the free Home Assistant cards (vite.config.ts swaps it in).
// The Studio talks to Home Assistant over its own connection; a card on a Home Assistant dashboard is handed
// Home Assistant's own "hass" object instead. Only the little the shared cards use is here.
import type { Connection, HassEntities, HassEntity } from "home-assistant-js-websocket";
import type { ForecastItem, ForecastKind } from "../src/lib/ha.svelte";
import type { Places } from "../src/lib/livingTiles";
import type { TileStyle } from "./style";

export type { ForecastItem, ForecastKind };

class CardHass {
  entities = $state.raw<HassEntities>({});
  /** Home Assistant's registries (areas, devices, entities), for plain names and rooms. */
  places = $state.raw<Places>({});
  /** The clock the living tiles read their "12 min" from. It moves once a minute (on the minute). */
  now = $state(Date.now());
  /** Whether the person looking is an administrator (the importer needs one). */
  admin = $state(false);
  /** My style, shared by a tile set to "everywhere" (kept in the person's own Home Assistant settings). */
  style = $state.raw<TileStyle | undefined>(undefined);
  /** Light tiles on this page and their rooms, for the Room glow hint in edit mode. */
  lightRooms = $state<Record<string, string>>({});
  demo = false;
}
export const hass = new CardHass();

let conn: Connection | undefined;
/** The card was given (or handed again) Home Assistant's connection. */
export const useConnection = (c: Connection) => (conn = c);

/** A websocket command, the way Home Assistant's own frontend sends it. */
export async function callWS<T>(msg: Record<string, unknown>): Promise<T> {
  for (let i = 0; i < 50 && !conn; i++) await new Promise((r) => setTimeout(r, 100));
  if (!conn) throw new Error("No connection");
  return conn.sendMessagePromise<T>(msg as { type: string });
}

type Caller = (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
let caller: Caller | undefined;
/** Home Assistant's own way to run an action, handed to the card with "hass". */
export const useCaller = (c: Caller) => (caller = c);
export const callService: Caller = (domain, service, data) => (caller ? caller(domain, service, data) : Promise.reject(new Error("No connection")));

/** Home Assistant's own "hass" object, kept for Home Assistant's own elements (like the icon of a device). */
let rawHass: unknown;
export const useHass = (h: unknown) => (rawHass = h);

/** Draws a device's icon with Home Assistant's own ha-state-icon, so a custom icon the person chose shows too. */
export function haIcon(node: HTMLElement, e: HassEntity | undefined) {
  // Outside Home Assistant (a preview page) there is no ha-state-icon: a plain dot keeps the place.
  if (!customElements.get("ha-state-icon")) {
    node.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor" opacity="0.6"/></svg>';
    return {};
  }
  const el = document.createElement("ha-state-icon") as HTMLElement & { hass?: unknown; stateObj?: unknown };
  node.appendChild(el);
  const set = (x: HassEntity | undefined) => { el.hass = rawHass; el.stateObj = x; };
  set(e);
  return { update: set, destroy: () => el.remove() };
}

let ticking = false;
/** Starts the minute clock once, the first time a living tile shows. */
export function tick() {
  if (ticking) return;
  ticking = true;
  const step = () => {
    hass.now = Date.now();
    setTimeout(step, 60_000 - (Date.now() % 60_000) + 50);
  };
  step();
}

const backend = {
  hassUrl: "",
  callService: (domain: string, service: string, data: Record<string, unknown>) => callService(domain, service, data),
  async subscribeForecast(entityId: string, onForecast: (f: ForecastItem[], kind: ForecastKind) => void, kinds: ForecastKind[] = ["hourly", "daily"]) {
    for (let i = 0; i < 50 && !conn; i++) await new Promise((r) => setTimeout(r, 100));
    if (!conn) throw new Error("No connection");
    for (const kind of kinds) {
      try {
        return await conn.subscribeMessage<{ forecast: ForecastItem[] | null }>((msg) => onForecast(msg.forecast ?? [], kind), {
          type: "weather/subscribe_forecast",
          entity_id: entityId,
          forecast_type: kind,
        });
      } catch {
        // This weather service does not offer this kind; try the next one.
      }
    }
    throw new Error("This weather entity has no forecast");
  },
};
export const getBackend = () => backend;

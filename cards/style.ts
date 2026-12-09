// My style (Radu, 30 Nov 2026: "dont forget about customization, they love it", "easy and powerful").
// Every Living tile takes the same few style settings, from the visual editor or a `style:` block in YAML.
// No card-mod and no CSS: the settings become the card's own design tokens.
//
//   style:
//     corners: 18            # 0 (square) to 32 (very round)
//     glow: strong           # none | soft | normal | strong (how much light falls into a Light tile)
//     accent: [255, 159, 10] # the color for "on" and for focus
//     word_size: large       # small | normal | large
//     picture_only: true     # no words, only the picture (the glow, the window, the icon)
//     icon: mdi:lamp         # your own icon
//     day_ribbon: false      # hide the thin line that shows when it was on today
//     everywhere: true       # use this style on all my tiles that have no style of their own
import { callWS, hass } from "./ha.svelte";

export type TileStyle = {
  corners?: number;
  glow?: "none" | "soft" | "normal" | "strong";
  accent?: number[] | string;
  word_size?: "small" | "normal" | "large";
  picture_only?: boolean;
  icon?: string;
  everywhere?: boolean;
  /** One thin line at the bottom: when the thing was on today. On unless turned off. */
  day_ribbon?: boolean;
};

/** Home Assistant's own action object, as its `ui_action` editor writes it. */
export type TileAction = {
  action?: "default" | "more-info" | "toggle" | "navigate" | "url" | "perform-action" | "call-service" | "none" | string;
  navigation_path?: string;
  url_path?: string;
  perform_action?: string;
  service?: string;
  data?: Record<string, unknown>;
  service_data?: Record<string, unknown>;
  target?: Record<string, unknown>;
};

const GLOW = { none: 0, soft: 0.55, normal: 1, strong: 1.35 } as const;
const WORDS = { small: 0.88, normal: 1, large: 1.2 } as const;

/** One style from the tile's own settings over the shared one. A tile's own setting always wins. */
export function mergedStyle(own: TileStyle | undefined): TileStyle {
  const shared = hass.style ?? {};
  return { ...shared, ...(own ?? {}) };
}

/** The style as the card's design tokens, put on the card's own root. */
export function styleVars(s: TileStyle): string {
  const out: string[] = [];
  if (typeof s.corners === "number" && Number.isFinite(s.corners)) out.push(`--radius: ${Math.max(0, Math.min(40, s.corners))}px`);
  if (s.glow && s.glow in GLOW) {
    const g = GLOW[s.glow];
    // Opacity stops at 1, so "strong" also makes the light's color a little deeper.
    out.push(`--glow: ${Math.min(1, g)}`, `--glow-color: ${g > 1 ? g : 1}`);
  }
  const rgb = Array.isArray(s.accent) && s.accent.length === 3 ? `rgb(${s.accent.map((n) => Math.round(Number(n)) || 0).join(",")})` : typeof s.accent === "string" && /^(#[0-9a-f]{3,8}|rgb|hsl)/i.test(s.accent.trim()) ? s.accent.trim() : "";
  if (rgb) out.push(`--accent: ${rgb}`);
  if (s.word_size && s.word_size in WORDS) out.push(`--word-scale: ${WORDS[s.word_size]}`);
  return out.join("; ");
}

/** Runs one of Home Assistant's own actions from a tile. Returns false for "default", so the tile does its own thing. */
export function runAction(a: TileAction | undefined, entityId: string | undefined, host: HTMLElement | undefined, call: (d: string, s: string, data: Record<string, unknown>) => Promise<unknown>): boolean {
  const kind = a?.action;
  if (!kind || kind === "default") return false;
  const fire = (type: string, detail: unknown) => host?.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
  if (kind === "none") return true;
  if (kind === "more-info") {
    if (entityId) fire("hass-more-info", { entityId });
  } else if (kind === "toggle") {
    if (entityId) void call("homeassistant", "toggle", { entity_id: entityId });
  } else if (kind === "navigate" && a?.navigation_path) {
    history.pushState(null, "", a.navigation_path);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  } else if (kind === "url" && a?.url_path) {
    window.open(a.url_path, "_blank", "noopener");
  } else if (kind === "perform-action" || kind === "call-service") {
    const name = a?.perform_action ?? a?.service ?? "";
    const [domain, service] = name.split(".");
    if (domain && service) void call(domain, service, { ...(a?.data ?? a?.service_data ?? {}), ...(a?.target ?? {}) });
  } else return false;
  return true;
}

const KEY = "dashboard_studio_style";
let loaded = false;
let saveTimer = 0;
let lastSaved = "";

/** The shared style lives in Home Assistant's own place for a person's frontend settings, so it follows them to every device. */
export async function loadSharedStyle() {
  if (loaded) return;
  loaded = true;
  try {
    const r = await callWS<{ value?: TileStyle | null }>({ type: "frontend/get_user_data", key: KEY });
    // A tile on this page that shares its style right now wins over the saved one.
    if (r?.value && typeof r.value === "object" && !hass.style) {
      hass.style = r.value;
      lastSaved = JSON.stringify(r.value);
    }
  } catch {
    // An older Home Assistant without user data: the style stays on each tile.
  }
}

/** A tile set to "everywhere" shares its style. It is saved a moment after the last change, not on every key press. */
export function shareStyle(s: TileStyle) {
  const { everywhere: _, ...rest } = s;
  const json = JSON.stringify(rest);
  if (json === JSON.stringify(hass.style ?? {})) return;
  hass.style = rest;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    if (json === lastSaved) return;
    lastSaved = json;
    callWS({ type: "frontend/set_user_data", key: KEY, value: rest }).catch(() => {});
  }, 1200);
}

/** An action for Svelte that draws one named icon with Home Assistant's own ha-icon. */
export function namedIcon(name: string) {
  return (node: HTMLElement) => {
    if (!customElements.get("ha-icon")) return {};
    const el = document.createElement("ha-icon") as HTMLElement & { icon?: string };
    el.icon = name;
    node.appendChild(el);
    return { destroy: () => el.remove() };
  };
}

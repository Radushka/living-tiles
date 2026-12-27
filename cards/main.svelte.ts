// The free Dashboard Studio cards for Home Assistant dashboards (Radu, 2026-11-29).
//   type: custom:dashboard-studio-sky-card    entity: weather.home   look: glass | monochrome | paper | daylight | theme
//     hours: 6..24   hour_labels: auto | 0..12   temperature: feels | actual
//     show_sentence / show_icon / show_temperature / show_sun_times / show_rain_times / warm_cold_colors / moon_and_stars / credit
//     my_moment: "07:30"   my_moment_name: Dog walk   tap_action: more-info | none
//   type: custom:dashboard-studio-clock-card  entity: weather.home (optional)
// They are the Studio's own Sky card and Calm clock. The rest of the wall (rooms, cameras, voice, the screensaver,
// the whole-room light of the sky) stays in the Studio.
import { mount, unmount } from "svelte";
import type { Connection, HassEntities } from "home-assistant-js-websocket";
import HaCard, { type CardConfig, type CardKind } from "./HaCard.svelte";
import EditorFooter from "./EditorFooter.svelte";
import { hass as store, useConnection, useCaller, useHass } from "./ha.svelte";
import { loadSharedStyle, shareStyle, type TileStyle } from "./style";
import { areaOf, type Places } from "../src/lib/livingTiles";
import { i18n, supported } from "../src/lib/i18n.svelte";
import words from "virtual:card-words";

const VERSION = "1.2.0";

type Hass = {
  states: HassEntities; connection: Connection; locale?: { language?: string; time_format?: string }; language?: string;
  callService?: (domain: string, service: string, data: Record<string, unknown>) => Promise<unknown>;
  user?: { is_admin?: boolean };
  entities?: Places["entities"]; devices?: Places["devices"]; areas?: Places["areas"];
};

function speak(h: Hass) {
  const code = h.locale?.language ?? h.language ?? "en";
  const lang = supported(code) ?? "en";
  if (i18n.lang !== lang) {
    i18n.words = (words as Record<string, Record<string, never>>)[lang] ?? {};
    i18n.lang = lang;
  }
  const locale = code.includes("-") ? code : lang === "en" ? undefined : lang;
  if (i18n.locale !== locale) i18n.locale = locale;
}

const LOOK_OPTIONS = [
  { value: "glass", label: "Glass" },
  { value: "monochrome", label: "Monochrome" },
  { value: "paper", label: "Paper" },
  { value: "daylight", label: "Daylight" },
  { value: "theme", label: "My theme" },
];
const LABELS: Record<string, string> = {
  entity: "Weather", look: "Look", hours: "Hours ahead", name: "Title (optional)", credit: "Show the small Dashboard Studio mark",
  hour_labels: "Hour labels", temperature: "Temperature", show_temperature: "Big temperature", show_sentence: "Sentence on top",
  show_icon: "Weather icon", show_sun_times: "Sunset and sunrise times", show_rain_times: "Rain and snow times", show: "What the card shows",
  warm_cold_colors: "Warm and cold colors in the sky", moon_and_stars: "Moon and stars", my_moment: "My moment (a time of your day)",
  my_moment_name: "My moment name, like Dog walk", moment: "My moment", tap_action: "Tap opens",
};
// My style: the same few settings on every Living tile, kept under `style:` in the card's YAML.
const STYLE_LABELS: Record<string, string> = {
  style: "My style", corners: "Corners (0 is square)", glow: "Glow", accent: "Accent color", word_size: "Word size",
  picture_only: "Picture only (no words)", day_ribbon: "Day ribbon (when it was on today)", icon: "Icon", everywhere: "Use this style on all my tiles",
  actions: "Tap and hold", tap_action: "Tap", hold_action: "Press and hold", slide: "Slide across the tile to dim (or to set the temperature, the volume or the fan's speed)",
};
const styleSection = (kind: "light" | "shade" | "say" | "home" | "climate" | "lock" | "media" | "vacuum" | "fan") => ({
  name: "style", type: "expandable", icon: "mdi:palette-outline",
  schema: [
    { name: "corners", selector: { number: { min: 0, max: 32, step: 2, mode: "slider", unit_of_measurement: "px" } } },
    ...(kind === "light" || kind === "climate" || kind === "media" ? [{ name: "glow", selector: { select: { mode: "dropdown", options: [
      { value: "none", label: "None" }, { value: "soft", label: "Soft" }, { value: "normal", label: "Normal" }, { value: "strong", label: "Strong" }] } } }] : []),
    { name: "accent", selector: { color_rgb: {} } },
    { name: "word_size", selector: { select: { mode: "dropdown", options: [{ value: "small", label: "Small" }, { value: "normal", label: "Normal" }, { value: "large", label: "Large" }] } } },
    ...(kind !== "home" ? [{ name: "picture_only", selector: { boolean: {} } }] : []),
    ...(kind === "light" || kind === "say" || kind === "climate" || kind === "media" ? [{ name: "icon", selector: { icon: {} } }] : []),
    ...(kind !== "shade" && kind !== "home" ? [{ name: "day_ribbon", default: true, selector: { boolean: {} } }] : []),
    { name: "everywhere", selector: { boolean: {} } },
  ],
});
const actionSection = (kind: "light" | "shade" | "say" | "climate" | "lock" | "media" | "vacuum" | "fan") => ({
  name: "actions", type: "expandable", flatten: true, icon: "mdi:gesture-tap",
  schema: [
    { name: "tap_action", selector: { ui_action: { default_action: kind === "say" || kind === "climate" ? "more-info" : kind === "vacuum" ? "none" : "toggle" } } },
    // The Lock tile's hold is the unlock; it can be changed, but only on purpose.
    ...(kind !== "lock" ? [{ name: "hold_action", selector: { ui_action: { default_action: "more-info" } } }] : []),
    ...(kind === "light" || kind === "climate" || kind === "media" || kind === "fan" ? [{ name: "slide", default: true, selector: { boolean: {} } }] : []),
  ],
});
const label = (own: Record<string, string>) => (s: { name: string }) => own[s.name] ?? STYLE_LABELS[s.name] ?? LABELS[s.name];

const TAP_OPTIONS = [{ value: "more-info", label: "The weather details" }, { value: "none", label: "Nothing" }];
const HOUR_LABEL_OPTIONS = [
  { value: "auto", label: "Automatic" },
  { value: "0", label: "None" },
  ...[2, 3, 4, 5, 6, 8, 12].map((n) => ({ value: String(n), label: String(n) })),
];

type Form = { schema: unknown[]; computeLabel?: (s: { name: string }) => string | undefined; computeHelper?: (s: { name: string }) => string | undefined };
type FormEl = HTMLElement & { hass?: Hass; data?: unknown; schema?: unknown[]; computeLabel?: Form["computeLabel"]; computeHelper?: Form["computeHelper"] };
/** Home Assistant draws its own form for a card that gives one; this editor draws the same form, with one quiet
 *  "Made with love by Dashboard Studio" line under it. */
class StudioEditor extends HTMLElement {
  form?: Form;
  private config: Record<string, unknown> = {};
  private h?: Hass;
  private el?: FormEl;
  private root = this.attachShadow({ mode: "open" });
  setConfig(config: Record<string, unknown>) { this.config = config; if (this.el) this.el.data = config; }
  set hass(h: Hass) { this.h = h; speak(h); if (this.el) this.el.hass = h; }
  connectedCallback() {
    if (this.el) return;
    void this.draw();
  }
  private async draw() {
    // Home Assistant loads its form only when an editor needs it; a card editor of its own brings it in.
    if (!customElements.get("ha-form")) {
      const helpers = await (window as unknown as { loadCardHelpers?: () => Promise<{ createCardElement: (c: object) => Promise<HTMLElement> }> }).loadCardHelpers?.();
      const tile = await helpers?.createCardElement({ type: "tile", entity: "sun.sun" });
      await (tile?.constructor as { getConfigElement?: () => Promise<unknown> } | undefined)?.getConfigElement?.();
      await customElements.whenDefined("ha-form");
    }
    if (this.el) return;
    const el = document.createElement("ha-form") as FormEl;
    el.hass = this.h; el.data = this.config; el.schema = this.form?.schema ?? [];
    el.computeLabel = this.form?.computeLabel; el.computeHelper = this.form?.computeHelper;
    el.addEventListener("value-changed", (e) => {
      e.stopPropagation();
      this.config = (e as CustomEvent<{ value: Record<string, unknown> }>).detail.value;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this.config }, bubbles: true, composed: true }));
    });
    const foot = document.createElement("div");
    this.root.append(el, foot);
    this.el = el;
    mount(EditorFooter, { target: foot, props: { version: VERSION } });
  }
}
customElements.get("dashboard-studio-editor") || customElements.define("dashboard-studio-editor", StudioEditor);

abstract class StudioCard extends HTMLElement {
  abstract kind: CardKind;
  /** The editor: the card's own form, with the "Made with love" line under it. */
  static getConfigElement(this: { getConfigForm?: () => Form }) {
    const el = document.createElement("dashboard-studio-editor") as StudioEditor;
    el.form = this.getConfigForm?.() ?? { schema: [] };
    return el;
  }
  private props = $state<{ kind: CardKind; config: CardConfig; h24?: boolean; free?: boolean; preview?: boolean; id: string }>({ kind: "sky", config: {}, id: Math.random().toString(36).slice(2) });
  /** Home Assistant sets this in edit mode and in the card editor. */
  set preview(v: boolean) { if (this.props.preview !== !!v) this.props.preview = !!v; }
  private sizer?: ResizeObserver;
  private app?: Record<string, unknown>;
  private root = this.attachShadow({ mode: "open" });

  setConfig(config: CardConfig) {
    if (!config) throw new Error("Invalid configuration");
    if (this.kind === "sky" && config.entity && !config.entity.startsWith("weather.")) throw new Error("The Sky card needs a weather entity");
    if (this.kind === "shade" && config.entity && !config.entity.startsWith("cover.")) throw new Error("The Shade tile needs a cover (a shade, blind or curtain)");
    if (this.kind === "light" && config.entity && !config.entity.startsWith("light.")) throw new Error("The Light tile needs a light");
    if (this.kind === "lock" && config.entity && !config.entity.startsWith("lock.") && !config.entity.startsWith("binary_sensor.") && !config.entity.startsWith("cover.")) throw new Error("The Lock tile needs a lock, a door sensor or a garage door");
    if (this.kind === "media" && config.entity && !config.entity.startsWith("media_player.")) throw new Error("The Now playing tile needs a media player");
    if (this.kind === "vacuum" && config.entity && !config.entity.startsWith("vacuum.")) throw new Error("The Robot vacuum tile needs a vacuum");
    if (this.kind === "fan" && config.entity && !config.entity.startsWith("fan.")) throw new Error("The Fan tile needs a fan");
    if (this.kind === "climate" && config.entity && !config.entity.startsWith("climate.")) throw new Error("The Climate tile needs a thermostat");
    this.props.config = { ...config };
    // A tile set to "everywhere" shares its style with all the person's tiles that have none of their own.
    const st = (config as { style?: TileStyle }).style;
    if (st?.everywhere) shareStyle(st);
  }
  set hass(h: Hass) {
    useConnection(h.connection);
    speak(h);
    useHass(h);
    void loadSharedStyle();
    store.entities = h.states;
    if (store.admin !== !!h.user?.is_admin) store.admin = !!h.user?.is_admin;
    if (h.callService) useCaller((d, sv, data) => h.callService!(d, sv, data));
    if (h.areas && (store.places.areas !== h.areas || store.places.entities !== h.entities || store.places.devices !== h.devices))
      store.places = { areas: h.areas, entities: h.entities, devices: h.devices };
    this.noteRoom();
    const tf = h.locale?.time_format;
    const h24 = tf === "24" ? true : tf === "12" ? false : undefined;
    if (this.props.h24 !== h24) this.props.h24 = h24;
  }
  /** A Light tile notes its room, for the Room glow hint in edit mode. */
  private noteRoom() {
    if (this.kind !== "light" || !this.props.config.entity || !this.isConnected) return;
    const room = areaOf(this.props.config.entity, store.places) ?? "";
    if (store.lightRooms[this.props.id] !== room) store.lightRooms[this.props.id] = room;
  }
  connectedCallback() {
    this.noteRoom();
    if (this.app) return;
    this.props.kind = this.kind;
    this.app = mount(HaCard, { target: this.root, props: this.props });
    // On a masonry dashboard (or in a stack) nothing gives a tile its height, and a tile drawn in layers has none of
    // its own. Such a card is told so, and takes its usual size; on a sections dashboard the grid sets the height.
    this.style.display = "block";
    this.style.height = "100%";
    this.sizer = new ResizeObserver(() => {
      if (!this.props.free && this.isConnected && this.clientHeight < 30) this.props.free = true;
    });
    this.sizer.observe(this);
  }
  disconnectedCallback() {
    if (store.lightRooms[this.props.id]) delete store.lightRooms[this.props.id];
    // Home Assistant moves cards around (edit mode, sections); only a card that stays away is taken down.
    setTimeout(() => {
      if (!this.isConnected && this.app) {
        unmount(this.app);
        this.app = undefined;
      }
    }, 1000);
  }
}

const firstWeather = (h: Hass) => Object.keys(h.states).find((id) => id.startsWith("weather."));

class SkyCardElement extends StudioCard {
  kind = "sky" as const;
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: 4, min_columns: 6, min_rows: 3 }; }
  static getStubConfig(h: Hass) { return { entity: firstWeather(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "weather" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "hours", selector: { number: { min: 6, max: 24, step: 1, mode: "slider" } } },
        { name: "hour_labels", default: "auto", selector: { select: { mode: "dropdown", options: HOUR_LABEL_OPTIONS } } },
        { name: "temperature", default: "feels", selector: { select: { mode: "dropdown", options: [{ value: "feels", label: "Feels like" }, { value: "actual", label: "Actual" }] } } },
        { name: "name", selector: { text: {} } },
        {
          name: "show", type: "expandable", flatten: true, icon: "mdi:eye-outline",
          schema: [
            { name: "show_sentence", default: true, selector: { boolean: {} } },
            { name: "show_icon", default: true, selector: { boolean: {} } },
            { name: "show_temperature", default: true, selector: { boolean: {} } },
            { name: "show_sun_times", default: true, selector: { boolean: {} } },
            { name: "show_rain_times", default: true, selector: { boolean: {} } },
            { name: "warm_cold_colors", default: true, selector: { boolean: {} } },
            { name: "moon_and_stars", default: true, selector: { boolean: {} } },
            { name: "credit", default: true, selector: { boolean: {} } },
          ],
        },
        {
          name: "moment", type: "expandable", flatten: true, icon: "mdi:map-marker-radius-outline",
          schema: [
            { name: "my_moment", selector: { time: {} } },
            { name: "my_moment_name", selector: { text: {} } },
          ],
        },
        { name: "tap_action", default: "more-info", selector: { select: { mode: "dropdown", options: TAP_OPTIONS } } },
      ],
      computeLabel: (s: { name: string }) => LABELS[s.name],
    };
  }
}

class ClockCardElement extends StudioCard {
  kind = "clock" as const;
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 6, rows: 3, min_columns: 4, min_rows: 2 }; }
  static getStubConfig(h: Hass) { return { entity: firstWeather(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", selector: { entity: { domain: "weather" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        { name: "credit", default: true, selector: { boolean: {} } },
      ],
      computeLabel: (s: { name: string }) => LABELS[s.name],
    };
  }
}

const firstLight = (h: Hass) => {
  const on = Object.values(h.states).find((e) => e.entity_id.startsWith("light.") && e.state === "on");
  return on?.entity_id ?? Object.keys(h.states).find((id) => id.startsWith("light."));
};

// Living tiles: The tile shows the thing itself, in plain words and time.
class LightTileElement extends StudioCard {
  kind = "light" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstLight(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "light" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        styleSection("light"),
        actionSection("light"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Light", name: "Name (optional; a clean name is made for you)", words: "Your own words for each state (optional), like on: Reading light" }),
    };
  }
}

const firstShade = (h: Hass) => Object.keys(h.states).find((id) => id.startsWith("cover.") && ["shade", "blind", "curtain", "window", "awning", "shutter"].includes(h.states[id].attributes.device_class as string))
  ?? Object.keys(h.states).find((id) => id.startsWith("cover."));

class ShadeTileElement extends StudioCard {
  kind = "shade" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstShade(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "cover" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        { name: "weather", selector: { entity: { domain: "weather" } } },
        styleSection("shade"),
        actionSection("shade"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Shade, blind or curtain", name: "Name (optional; a clean name is made for you)", weather: "Weather for the sky behind it (optional)", words: "Your own words for each state (optional), like closed: Night mode" }),
    };
  }
}

class HomeLineElement extends StudioCard {
  kind = "home" as const;
  getCardSize() { return 1; }
  getGridOptions() { return { columns: 12, rows: 1, min_columns: 6, min_rows: 1 }; }
  static getStubConfig() { return { look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "max", default: 3, selector: { number: { min: 1, max: 6, step: 1, mode: "slider" } } },
        { name: "entities", selector: { entity: { multiple: true } } },
        { name: "exclude", selector: { entity: { multiple: true } } },
        styleSection("home"),
        { name: "credit", default: true, selector: { boolean: {} } },
      ],
      computeLabel: label({ max: "Most things at once", entities: "Only watch these (empty = the whole home)", exclude: "Never show these" }),
    };
  }
}

class SayTileElement extends StudioCard {
  kind = "say" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) {
    const pick = Object.values(h.states).find((e) => e.entity_id.startsWith("binary_sensor.") && ["door", "window", "garage_door"].includes(e.attributes.device_class as string));
    return { entity: pick?.entity_id ?? Object.keys(h.states).find((id) => id.startsWith("sensor.")), look: "glass" };
  }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: {} } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        styleSection("say"),
        actionSection("say"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Any device", name: "Name (optional; a clean name is made for you)", words: "Your own words for each state (optional), like on: Garage open" }),
    };
  }
}

const firstClimate = (h: Hass) => Object.keys(h.states).find((id) => id.startsWith("climate."));

class ClimateTileElement extends StudioCard {
  kind = "climate" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstClimate(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "climate" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        styleSection("climate"),
        actionSection("climate"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Thermostat", name: "Name (optional; a clean name is made for you)", words: "Your own words for each state (optional), like off: Windows open" }),
    };
  }
}

const firstLock = (h: Hass) => Object.keys(h.states).find((id) => id.startsWith("lock."))
  ?? Object.keys(h.states).find((id) => id.startsWith("binary_sensor.") && h.states[id].attributes.device_class === "door");

class LockTileElement extends StudioCard {
  kind = "lock" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstLock(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { filter: [{ domain: "lock" }, { domain: "binary_sensor", device_class: ["door", "garage_door", "opening"] }, { domain: "cover", device_class: ["garage", "gate", "door"] }] } } },
        { name: "door", selector: { entity: { filter: [{ domain: "binary_sensor", device_class: ["door", "garage_door", "opening"] }, { domain: "cover", device_class: ["garage", "gate", "door"] }] } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        styleSection("lock"),
        actionSection("lock"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Lock (or a door or garage door on its own)", door: "Door sensor (optional; found by itself on the same device or in the same room)", name: "Name (optional; a clean name is made for you)", words: "Your own words for each state (optional), like unlocked: Come in" }),
    };
  }
}

// The speaker playing right now, else the first one.
const firstPlayer = (h: Hass) => {
  const ids = Object.keys(h.states).filter((id) => id.startsWith("media_player."));
  return ids.find((id) => h.states[id].state === "playing") ?? ids[0];
};

class MediaTileElement extends StudioCard {
  kind = "media" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstPlayer(h), look: "glass", name_from: "room" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "media_player" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name_from", selector: { select: { mode: "dropdown", options: [{ value: "room", label: "The room (Kitchen)" }, { value: "speaker", label: "The speaker's own name" }] } } },
        { name: "name", selector: { text: {} } },
        styleSection("media"),
        actionSection("media"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Speaker or player", name_from: "Name shown", name: "Name (optional; a clean name is made for you)", words: "Your own words for each state (optional), like off: Quiet house" }),
    };
  }
}

const firstVacuum = (h: Hass) => {
  const ids = Object.keys(h.states).filter((id) => id.startsWith("vacuum."));
  return ids.find((id) => h.states[id].state === "cleaning") ?? ids[0];
};

// The Robot vacuum tile: the tile is the floor, and the robot cleans it lane by lane. Tap starts or pauses,
// press and hold sends it home.
class VacuumTileElement extends StudioCard {
  kind = "vacuum" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstVacuum(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "vacuum" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        styleSection("vacuum"),
        actionSection("vacuum"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Robot vacuum", name: "Name (optional; a clean name is made for you)", tap_action: "Tap (empty: start or pause)", hold_action: "Press and hold (empty: send it home)", words: "Your own words for each state (optional), like docked: Resting" }),
    };
  }
}

// The fan running right now, else the first one.
const firstFan = (h: Hass) => {
  const ids = Object.keys(h.states).filter((id) => id.startsWith("fan."));
  return ids.find((id) => h.states[id].state === "on") ?? ids[0];
};

// The Fan tile: the blades turn as fast as the real fan. Slide across to set the speed, tap to turn it on or off.
class FanTileElement extends StudioCard {
  kind = "fan" as const;
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 }; }
  static getStubConfig(h: Hass) { return { entity: firstFan(h), look: "glass" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "fan" } } },
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "name", selector: { text: {} } },
        { name: "fan_type", default: "auto", selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Find it by itself" }, { value: "ceiling", label: "Ceiling fan" }, { value: "standing", label: "Standing or desk fan" }] } } },
        styleSection("fan"),
        actionSection("fan"),
        { name: "words", selector: { object: {} } },
      ],
      computeLabel: label({ entity: "Fan", name: "Name (optional; a clean name is made for you)", fan_type: "Kind of fan", words: "Your own words for each state (optional), like off: Quiet night" }),
    };
  }
}

class ImportElement extends StudioCard {
  kind = "import" as const;
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return { look: "glass", tiles_look: "theme" }; }
  static getConfigForm() {
    return {
      schema: [
        { name: "look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
        { name: "tiles_look", selector: { select: { mode: "dropdown", options: LOOK_OPTIONS } } },
      ],
      computeLabel: (s: { name: string }) => (s.name === "tiles_look" ? "Look of the new tiles" : LABELS[s.name]),
    };
  }
}

const define = (tag: string, el: CustomElementConstructor) => customElements.get(tag) || customElements.define(tag, el);
define("dashboard-studio-sky-card", SkyCardElement);
define("dashboard-studio-clock-card", ClockCardElement);
define("dashboard-studio-light-tile", LightTileElement);
define("dashboard-studio-home-line", HomeLineElement);
define("dashboard-studio-shade-tile", ShadeTileElement);
define("dashboard-studio-import", ImportElement);
define("dashboard-studio-say-tile", SayTileElement);
define("dashboard-studio-climate-tile", ClimateTileElement);
define("dashboard-studio-lock-tile", LockTileElement);
define("dashboard-studio-media-tile", MediaTileElement);
define("dashboard-studio-vacuum-tile", VacuumTileElement);
define("dashboard-studio-fan-tile", FanTileElement);

type CustomCard = { type: string; name: string; description: string; preview?: boolean; documentationURL?: string };
const w = window as unknown as { customCards?: CustomCard[] };
w.customCards = w.customCards ?? [];
for (const c of [
  { type: "dashboard-studio-sky-card", name: "Sky (Dashboard Studio)", description: "The coming hours painted as real sky, with one plain sentence about what comes next." },
  { type: "dashboard-studio-clock-card", name: "Window clock (Dashboard Studio)", description: "The time, the date and the weather, with a line in the color of the sky right now." },
  { type: "dashboard-studio-light-tile", name: "Light tile (Dashboard Studio)", description: "The lamp's own light falls into the tile. Plain words, no numbers. Slide across to dim." },
  { type: "dashboard-studio-shade-tile", name: "Shade tile (Dashboard Studio)", description: "The window with the real sky behind it, and the cloth drawn as far as your shade is. Pull the bar to move it." },
  { type: "dashboard-studio-say-tile", name: "Say tile (Dashboard Studio)", description: "Any device in one plain sentence, like \"Open 12 min\" or \"Air is getting stale\". No templates needed." },
  { type: "dashboard-studio-climate-tile", name: "Climate tile (Dashboard Studio)", description: "Warmth rises in the tile while the room heats, and it tells you when the room will be cozy, like \"Cozy by 10 PM\". Slide to set." },
  { type: "dashboard-studio-lock-tile", name: "Lock and Door tile (Dashboard Studio)", description: "The tile is the door: it stands ajar when open, and the bolt shows when locked. Tap to lock, press and hold to unlock." },
  { type: "dashboard-studio-media-tile", name: "Now playing tile (Dashboard Studio)", description: "The cover's own colors fill the tile while the music plays. Plain words, like \"3 min left\". Slide across for the volume, tap to play or pause." },
  { type: "dashboard-studio-vacuum-tile", name: "Robot vacuum tile (Dashboard Studio)", description: "The tile is the floor: the robot crosses it lane by lane and leaves a clean trail. Plain words, like \"Cleaning, 18 min in\". Tap to start or pause, press and hold to send it home." },
  { type: "dashboard-studio-fan-tile", name: "Fan tile (Dashboard Studio)", description: "The blades turn as fast as your fan, speed up and coast down like the real one, and sway when it oscillates. Plain words, like \"Medium, swaying\". Slide across to set the speed, tap to turn it on or off." },
  { type: "dashboard-studio-import", name: "Try Living tiles (Dashboard Studio)", description: "Makes a copy of one of your dashboards with Living tiles in place of the cards they can replace. Your dashboard stays as it is." },
  { type: "dashboard-studio-home-line", name: "Home line (Dashboard Studio)", description: "One quiet line with only what needs you, like a door left open. Calm when all is well." },
])
  if (!w.customCards.some((x) => x.type === c.type)) w.customCards.push({ ...c, preview: true, documentationURL: "https://github.com/Radushka/living-tiles" });

console.info(`%c Dashboard Studio cards %c ${VERSION} `, "background:#0e1222;color:#fff;padding:2px 6px;border-radius:4px 0 0 4px", "background:#ff9f0a;color:#111;padding:2px 6px;border-radius:0 4px 4px 0");

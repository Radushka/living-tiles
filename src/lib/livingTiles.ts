// Living tiles (Radu, 29 Nov 2026): our answer to the popular Mushroom cards. A Mushroom tile shows a device
// ("Kitchen Ceiling Light 2 · On · 60%"). A living tile shows the thing itself, in plain words and time:
// "Ceiling · Warm, soft" or "Back door · Open 12 min". These are the words and the rules; the tiles draw them.
import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import { stateWord, t, tk, tn } from "./i18n.svelte";

/** The area an entity sits in, from Home Assistant's registries (its own area, else its device's). */
export type Places = {
  entities?: Record<string, { area_id?: string | null; device_id?: string | null; hidden?: boolean; entity_category?: string | null; platform?: string } | undefined>;
  devices?: Record<string, { area_id?: string | null } | undefined>;
  areas?: Record<string, { name: string } | undefined>;
};

export function areaOf(id: string, places: Places): string | undefined {
  const ent = places.entities?.[id];
  const area = ent?.area_id ?? (ent?.device_id ? places.devices?.[ent.device_id]?.area_id : undefined);
  return area ? places.areas?.[area]?.name : undefined;
}

const DEVICE_WORDS: Record<string, RegExp> = {
  light: /\b(lights?|lamp light|bulbs?)\b/i,
  binary_sensor: /\b(sensors?|contact|opening|status)\b/i,
  lock: /\b(lock|smart lock)\b/i,
  cover: /\b(cover|shade|blinds?|roller|motor)\b/i,
  climate: /\b(thermostat|hvac|climate)\b/i,
  media_player: /\b(speakers?|media player|player)\b/i,
  // A robot is named by its maker and model ("Roborock S8 Pro Ultra"); the room it cleans is the name a person says.
  // A fan is named by its room or its place ("Ceiling"), not by its maker.
  fan: /\b(fans?|ventilator|dyson|vornado|levoit|hunter|minka( aire)?|modern forms|big ass fans?)\b/gi,
  vacuum: /\b(robot vacuum|robot|vacuum( cleaner)?|cleaner|roomba|irobot|braava|roborock|ecovacs|deebot|dreame(bot)?|neato|shark( ?iq)?|narwal|eufy|robovac|[a-z]{1,2}\d{1,3}\+?|max|pro|ultra|plus|combo)(?!\w)/gi,
};

/**
 * A name a person would say. In the Kitchen, "Kitchen Ceiling Light 2" is "Ceiling 2". When nothing is left
 * ("Kitchen Light" in the Kitchen), the room's own name is the best name. A name the person typed is kept.
 */
export function cleanName(e: HassEntity, places: Places, typed?: string): string {
  if (typed?.trim()) return typed.trim();
  const full = ((e.attributes.friendly_name as string | undefined) ?? readable(e.entity_id)).trim();
  const area = areaOf(e.entity_id, places);
  const domain = e.entity_id.split(".")[0];
  let s = full;
  if (area) {
    const esc = area.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`^${esc}(\\s*[-:·]\\s*|\\s+|'s\\s+)`, "i"), "");
  }
  const words = DEVICE_WORDS[domain];
  if (words) s = s.replace(words, "").replace(/\s{2,}/g, " ").trim();
  s = quiet(s, domain);
  s = s.replace(/^[-:·\s]+|[-:·\s]+$/g, "");
  if (domain === "person" && s.includes(" ")) s = s.split(" ")[0];
  if (area && Object.values(THING).some((w) => t(w) === s)) s = area;
  // "Garage Door Contact" in the Garage leaves only "Door": the room says it better ("Garage").
  if (area && /^(door|window)$/i.test(s)) s = area;
  // "Bedroom Ceiling Fan" in the Bedroom leaves "Ceiling": a fan keeps its word ("Ceiling fan").
  if (domain === "fan" && /^ceiling$/i.test(s)) s = t("Ceiling fan");
  else if (domain === "fan" && /^exhaust$/i.test(s)) s = t("Exhaust fan");
  if (!s || /^\d+$/.test(s)) return sentence(area ?? full);
  return sentence(s[0].toUpperCase() + s.slice(1));
}

// Words that name the maker or the box, not the thing: brand names, model codes ("199cf2", "2C21"), "My …".
const BRANDS = /\b(alarm panel|konnected|ecobee\d*|hue|philips|tapo|aqara|sonoff|shelly|zigbee|z2m|tuya|xiaomi|ikea|tradfri|eufy|wyze|ring|nest|google|amazon|echo|sensibo|switchbot|meross|kasa|govee|lifx|nanoleaf|yale|august|schlage|ultra|sonos|bose|soundtouch|homepod|chromecast|denon|heos|bluesound|marantz|yamaha|roku)\b/gi;
// The sentence already says what is measured ("21°, comfortable"), so the name drops it.
const MEASURED = /\b(temperature|humidity|occupancy|motion|illuminance|co2|carbon dioxide|battery( level)?|status|state|sensor)\b/gi;
function quiet(s: string, domain: string) {
  // Spotify's player is named after the account ("Spotify radubetiu"): the account is not a name a person says.
  if (domain === "media_player" && /\bspotify\b/i.test(s)) s = s.replace(/\bspotify\b.*$/i, "Spotify");
  let x = s.replace(/^my\s+/i, "").replace(BRANDS, "").replace(/\b(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{4,}\b/gi, "");
  if (domain === "sensor" || domain === "binary_sensor") x = x.replace(MEASURED, "");
  x = x.replace(/\s{2,}/g, " ").trim();
  if (x) return x;
  // Nothing left: what is measured ("Humidity"), or what the thing is ("Lock"); the room's name wins over both later.
  const measured = s.match(MEASURED)?.[0];
  if (measured && !/^(status|state|sensor)$/i.test(measured)) return measured;
  return THING[domain] ? t(THING[domain]) : s;
}
const THING: Record<string, string> = { lock: tk("Lock"), cover: tk("Shade"), climate: tk("Thermostat"), vacuum: tk("Vacuum"), media_player: tk("Speaker"), fan: tk("Fan") };

/** "Back Door" reads as "Back door", the way a person writes it. Words in capitals ("TV") stay. */
export function sentence(s: string): string {
  const w = s.split(" ");
  return w.map((x, i) => (i > 0 && /^[A-Z][a-z]+$/.test(x) ? x.toLowerCase() : x)).join(" ");
}

function readable(id: string) {
  const s = (id.split(".")[1] ?? id).replace(/_/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : id;
}

/** How long something has been the way it is: "just now", "12 min", "2 h", "since Monday". */
export function sinceWords(at: string | number | Date, now = Date.now()): string {
  const ms = Math.max(0, now - new Date(at).getTime());
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t("just now");
  if (min < 60) return t("{n} min", { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t("{n} h", { n: h });
  const d = Math.floor(h / 24);
  return tn(d, "{n} day", "{n} days", { n: d });
}

/** "6:10 PM" today, or the weekday when it was before today. */
export function sinceClock(at: string | number | Date, now = new Date(), h24?: boolean): string {
  const d = new Date(at);
  const sameDay = d.toDateString() === now.toDateString();
  // A time never breaks across two lines ("8:58" on one, "AM" on the next) on a narrow tile.
  if (sameDay) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: h24 === undefined ? undefined : !h24 }).replace(/\s/g, "\u00a0");
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ---- Light ----

export type LightLook = { on: boolean; rgb: [number, number, number]; level: number; dimmable: boolean; words: string; ok: boolean };

const WARM: [number, number, number] = [255, 184, 107];

/** The color of a light as the eye sees it: its own color, or its white from warm to cool. */
export function lightRgb(e: HassEntity): [number, number, number] {
  const a = e.attributes;
  const mode = a.color_mode as string | undefined;
  const k = a.color_temp_kelvin as number | undefined;
  if ((mode === "color_temp" || (!a.rgb_color && k)) && k) return kelvinRgb(k);
  const rgb = a.rgb_color as number[] | undefined;
  // Light seen on a wall is never pure: a fifth of white keeps a deep blue or red soft on the tile.
  if (rgb?.length === 3) return [0, 1, 2].map((i) => Math.round(rgb[i] + (255 - rgb[i]) * 0.2)) as [number, number, number];
  return WARM;
}

function kelvinRgb(k: number): [number, number, number] {
  // From candle to daylight, in the soft colors the eye calls warm, white and cool.
  const stops: [number, [number, number, number]][] = [
    [2000, [255, 150, 70]], [2700, [255, 184, 107]], [3500, [255, 214, 160]], [4500, [255, 236, 214]], [6500, [214, 228, 255]],
  ];
  if (k <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [k1, c1] = stops[i];
    const [k0, c0] = stops[i - 1];
    if (k <= k1) {
      const f = (k - k0) / (k1 - k0);
      return [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * f)) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}

/** A color in one word: "Warm", "White", "Cool", or the color's name. */
export function colorWord(e: HassEntity): string {
  const a = e.attributes;
  const k = a.color_temp_kelvin as number | undefined;
  const mode = a.color_mode as string | undefined;
  if (mode === "color_temp" || (k && !["hs", "rgb", "xy", "rgbw", "rgbww"].includes(mode ?? ""))) {
    if (!k) return t("Warm");
    return k < 3300 ? t("Warm") : k < 4800 ? t("White") : t("Cool white");
  }
  const hs = a.hs_color as number[] | undefined;
  if (!hs || mode === "brightness" || mode === "onoff" || !mode || mode === "white") return t("Warm");
  const [h, s] = hs;
  if (s < 18) return t("White");
  if (h < 15 || h >= 345) return t("Red");
  if (h < 40) return t("Orange");
  if (h < 65) return t("Yellow");
  if (h < 165) return t("Green");
  if (h < 200) return t("Teal");
  if (h < 255) return t("Blue");
  if (h < 290) return t("Purple");
  return t("Pink");
}

/** Brightness in a word: dim, soft, bright, full. */
export function levelWord(level: number): string {
  return level <= 20 ? t("dim") : level <= 50 ? t("soft") : level <= 85 ? t("bright") : t("full");
}

export function lightLook(e: HassEntity | undefined, now = Date.now(), h24?: boolean): LightLook {
  if (!e) return { on: false, rgb: WARM, level: 0, dimmable: false, words: t("Not found"), ok: false };
  const ok = e.state !== "unavailable" && e.state !== "unknown";
  const on = e.state === "on";
  const modes = (e.attributes.supported_color_modes as string[] | undefined) ?? ["brightness"];
  const dimmable = modes.some((m) => m !== "onoff");
  const level = on ? Math.max(1, Math.round(((e.attributes.brightness as number | undefined) ?? 255) / 2.55)) : 0;
  let words: string;
  if (!ok) words = t("Not answering");
  else if (on) words = dimmable ? `${colorWord(e)}, ${levelWord(level)}` : t("On since {time}", { time: sinceClock(e.last_changed, new Date(now), h24) });
  else words = t("Off since {time}", { time: sinceClock(e.last_changed, new Date(now), h24) });
  return { on, rgb: lightRgb(e), level, dimmable, words, ok };
}

// ---- Home line ----

export type LineItem = { id: string; text: string; level: 0 | 1 | 2; at: number };

const OPENINGS = new Set(["door", "garage_door", "window", "opening"]);
const DANGER = new Set(["smoke", "gas", "carbon_monoxide", "moisture", "heat"]);
// "Safety" and "problem" sensors are often a server or an app saying something is not right: worth a look, not an alarm.
const LOOK = new Set(["safety", "problem"]);

/** Only what needs you, most urgent first. Calm things never show. Level 2 = danger, 1 = needs a look, 0 = good to know. */
export function homeLineItems(states: HassEntities, places: Places, opts: { only?: string[]; skip?: string[]; now?: number } = {}): LineItem[] {
  const now = opts.now ?? Date.now();
  const skip = new Set(opts.skip ?? []);
  const ids = opts.only?.length ? opts.only : Object.keys(states);
  const items: LineItem[] = [];
  const nobodyHome = Object.values(states).some((s) => s.entity_id.startsWith("person.")) &&
    Object.values(states).filter((s) => s.entity_id.startsWith("person.")).every((s) => s.state !== "home");
  let lightsOn = 0;
  for (const id of ids) {
    const e = states[id];
    if (!e || skip.has(id)) continue;
    const reg = places.entities?.[id];
    if (!opts.only && (reg?.hidden || reg?.entity_category)) continue;
    const domain = id.split(".")[0];
    const cls = e.attributes.device_class as string | undefined;
    const name = cleanNameKeepRoom(e, places);
    const at = new Date(e.last_changed).getTime();
    const since = sinceWords(at, now);
    if (domain === "binary_sensor" && e.state === "on") {
      if (cls && LOOK.has(cls)) {
        items.push({ id, text: t("{name} needs a look", { name: name.replace(/\s+(status|state)$/i, "") }), level: 1, at });
      } else if (cls && DANGER.has(cls)) {
        const what = cls === "moisture" ? t("Water at {name}", { name }) : cls === "smoke" ? t("Smoke at {name}", { name }) : cls === "carbon_monoxide" ? t("Carbon monoxide at {name}", { name }) : cls === "gas" ? t("Gas at {name}", { name }) : t("Heat at {name}", { name });
        items.push({ id, text: what, level: 2, at });
      } else if (cls && OPENINGS.has(cls)) {
        const mins = (now - at) / 60_000;
        // A door opened a moment ago is just someone passing. It shows after two minutes, or at once when nobody is home.
        if (mins >= 2 || nobodyHome) items.push({ id, text: t("{name} open {since}", { name, since }), level: nobodyHome || mins >= 30 ? 2 : 1, at });
      }
    } else if (domain === "lock" && ["unlocked", "open", "jammed", "opening"].includes(e.state)) {
      const mins = (now - at) / 60_000;
      if (e.state === "jammed") items.push({ id, text: t("{name} is stuck", { name }), level: 2, at });
      else if (mins >= 5 || nobodyHome) items.push({ id, text: t("{name} unlocked {since}", { name, since }), level: nobodyHome ? 2 : 1, at });
    } else if (domain === "cover" && (cls === "garage" || cls === "gate" || cls === "door") && e.state === "open") {
      items.push({ id, text: t("{name} open {since}", { name, since }), level: nobodyHome ? 2 : 1, at });
    } else if (domain === "sensor" && cls === "battery" && reg?.platform !== "mobile_app") {
      // Phones and laptops are charged every day; only the batteries a person forgets (sensors, locks, alarms) show.
      const v = Number(e.state);
      if (Number.isFinite(v) && v <= 15) items.push({ id, text: t("{name} needs a battery", { name: name.replace(/\s*battery\s*(level)?$/i, "") }), level: 0, at });
    } else if (domain === "light" && e.state === "on") lightsOn++;
  }
  if (nobodyHome && lightsOn > 0) items.push({ id: "", text: tn(lightsOn, "Nobody home, 1 light on", "Nobody home, {n} lights on", { n: lightsOn }), level: 1, at: now });
  return items.sort((a, b) => b.level - a.level || a.at - b.at);
}

/** In a line about the whole home, the room stays in the name: "Back door", "Kitchen window". */
function cleanNameKeepRoom(e: HassEntity, places: Places): string {
  const full = ((e.attributes.friendly_name as string | undefined) ?? readable(e.entity_id)).trim();
  const domain = e.entity_id.split(".")[0];
  const words = DEVICE_WORDS[domain];
  let s = words ? full.replace(words, "").replace(/\s{2,}/g, " ").trim() : full;
  s = s.replace(/^[-:·\s]+|[-:·\s]+$/g, "");
  if (!s) s = areaOf(e.entity_id, places) ?? full;
  return sentence(s[0].toUpperCase() + s.slice(1));
}

// ---- Shade ----

export type ShadeLook = { open: number; moving: "" | "opening" | "closing"; canSet: boolean; curtain: boolean; words: string; ok: boolean };

/** How open a shade, blind or curtain is (0 closed to 100 open), and what to say about it. */
export function shadeLook(e: HassEntity | undefined, sun?: HassEntity, now = Date.now(), h24?: boolean): ShadeLook {
  if (!e) return { open: 0, moving: "", canSet: false, curtain: false, words: t("Not found"), ok: false };
  const ok = e.state !== "unavailable" && e.state !== "unknown";
  const pos = e.attributes.current_position as number | undefined;
  const open = typeof pos === "number" ? Math.max(0, Math.min(100, pos)) : e.state === "closed" ? 0 : 100;
  const moving = e.state === "opening" ? "opening" : e.state === "closing" ? "closing" : "";
  const canSet = (((e.attributes.supported_features as number | undefined) ?? 0) & 4) !== 0;
  const curtain = e.attributes.device_class === "curtain";
  let words: string;
  if (!ok) words = t("Not answering");
  else if (moving) words = moving === "opening" ? t("Opening") : t("Closing");
  else {
    words = open >= 97 ? t("Open") : open <= 3 ? t("Closed") : open >= 70 ? t("Mostly open") : open <= 30 ? t("Mostly closed") : t("Half open");
    // The one thing worth knowing next to it: open after dark (the street can see in), or the sun about to set.
    const up = sun?.state === "above_horizon";
    const set = sun?.attributes.next_setting as string | undefined;
    if (open > 3 && sun && !up) words = t("{state}, dark outside", { state: words });
    else if (open > 3 && up && set) {
      const left = new Date(set).getTime() - now;
      if (left > 0 && left < 3 * 3_600_000) words = t("{state}, sunset {time}", { state: words, time: sinceClock(set, new Date(now), h24) });
    }
  }
  return { open, moving, canSet, curtain, words, ok };
}

// ---- Say tile ----

export type Said = { text: string; level: 0 | 1 | 2; toggles: boolean };

const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);
const num = (e: HassEntity) => Number(e.state);
const unit = (e: HassEntity) => (e.attributes.unit_of_measurement as string | undefined) ?? "";

/**
 * Any device, in one sentence a person would say: "Open 12 min", "Movement 3 min ago", "Air is getting stale".
 * This replaces Mushroom's Template card for the things people most often write templates for, with no code.
 * The person's own words win: words: { on: "Garage open", off: "Garage shut" }.
 */
export function sayWords(e: HassEntity | undefined, now = Date.now(), h24?: boolean, own?: Record<string, string>): Said {
  if (!e) return { text: t("Not found"), level: 0, toggles: false };
  const domain = e.entity_id.split(".")[0];
  const cls = e.attributes.device_class as string | undefined;
  const since = sinceWords(e.last_changed, now);
  const at = sinceClock(e.last_changed, new Date(now), h24);
  const mins = (now - new Date(e.last_changed).getTime()) / 60_000;
  const toggles = ["switch", "input_boolean", "fan", "light", "siren", "humidifier"].includes(domain);
  const say = (text: string, level: 0 | 1 | 2 = 0): Said => ({ text: own?.[e.state] ?? text, level, toggles });
  if (e.state === "unavailable" || e.state === "unknown") return say(t("Not answering for {since}", { since }), mins > 60 ? 1 : 0);

  if (domain === "binary_sensor") {
    const on = e.state === "on";
    switch (cls) {
      case "door": case "window": case "garage_door": case "opening":
        return on ? say(t("Open {since}", { since }), mins >= 30 ? 2 : mins >= 10 ? 1 : 0) : say(t("Closed since {time}", { time: at }));
      case "motion": case "occupancy": case "presence":
        return on ? say(t("Movement now")) : say(mins < 60 ? t("Movement {since} ago", { since }) : t("Still for {since}", { since }));
      case "moisture": return on ? say(t("Water found"), 2) : say(t("Dry"));
      case "smoke": return on ? say(t("Smoke!"), 2) : say(t("No smoke"));
      case "gas": case "carbon_monoxide": return on ? say(t("Gas found"), 2) : say(t("Air is safe"));
      case "connectivity": return on ? say(t("Online")) : say(t("Offline {since}", { since }), 1);
      case "battery": return on ? say(t("Battery low"), 1) : say(t("Battery good"));
      case "plug": case "power": case "running": return on ? say(t("Running {since}", { since })) : say(t("Stopped since {time}", { time: at }));
      case "lock": return on ? say(t("Unlocked {since}", { since }), mins >= 10 ? 1 : 0) : say(t("Locked"));
      case "problem": case "safety": return on ? say(t("Needs a look"), 1) : say(t("All good"));
      case "light": return on ? say(t("Light on")) : say(t("Dark"));
      case "vibration": case "sound": return on ? say(t("Something is happening")) : say(t("Quiet for {since}", { since }));
      default: return say(on ? t("On {since}", { since }) : t("Off since {time}", { time: at }));
    }
  }
  if (domain === "sensor" && Number.isFinite(num(e))) {
    const v = num(e);
    const u = unit(e);
    switch (cls) {
      case "temperature": {
        const c = u.includes("F") ? (v - 32) / 1.8 : v;
        const word = c < 10 ? t("cold") : c < 18 ? t("cool") : c < 24 ? t("comfortable") : c < 28 ? t("warm") : t("hot");
        return say(`${Math.round(v)}°, ${word}`);
      }
      case "humidity": return v < 30 ? say(t("Dry air"), 1) : v > 65 ? say(t("Humid air"), 1) : say(t("Comfortable air"));
      case "carbon_dioxide": return v > 1400 ? say(t("Open a window"), 1) : v > 1000 ? say(t("Air is getting stale")) : say(t("Fresh air"));
      case "pm25": return v > 35 ? say(t("Hazy air"), 1) : say(t("Clean air"));
      case "battery": return v <= 15 ? say(t("Battery low"), 1) : v <= 40 ? say(t("Battery half")) : say(t("Battery good"));
      case "illuminance": return say(v < 10 ? t("Dark") : v < 200 ? t("Dim") : v < 2000 ? t("Bright") : t("Very bright"));
      case "power": return v > 5 ? say(t("Running {since}", { since })) : say(t("Resting"));
      case "moisture": return v < 20 ? say(t("Needs water"), 1) : say(t("Moist enough"));
    }
    return say(`${Math.round(v * 10) / 10}${u ? " " + u : ""}`);
  }
  if (domain === "sensor" && cls === "timestamp") {
    const d = new Date(e.state).getTime();
    if (Number.isFinite(d)) return say(d > now ? t("In {since}", { since: sinceWords(now, d) }) : t("{since} ago", { since: sinceWords(d, now) }));
  }
  if (domain === "person" || domain === "device_tracker") {
    if (e.state === "home") return say(t("Home since {time}", { time: at }));
    if (e.state === "not_home") return say(t("Away {since}", { since }));
    return say(t("At {place}", { place: e.state }));
  }
  if (domain === "lock") return e.state === "locked" ? say(t("Locked")) : say(t("Unlocked {since}", { since }), e.state === "jammed" ? 2 : mins >= 10 ? 1 : 0);
  if (domain === "cover") return e.state === "open" ? say(t("Open {since}", { since }), (cls === "garage" || cls === "gate") && mins >= 30 ? 1 : 0) : say(cap(stateWord(e.state)));
  if (domain === "media_player") {
    const title = e.attributes.media_title as string | undefined;
    return e.state === "playing" ? say(title ? t("Playing {title}", { title }) : t("Playing")) : say(cap(stateWord(e.state)));
  }
  if (domain === "vacuum") return say(cap(stateWord(e.state)), e.state === "error" ? 1 : 0);
  if (domain === "update") return e.state === "on" ? say(t("Update ready"), 0) : say(t("Up to date"));
  if (domain === "sun") {
    const next = e.state === "above_horizon" ? (e.attributes.next_setting as string) : (e.attributes.next_rising as string);
    return say(e.state === "above_horizon" ? t("Sunset at {time}", { time: sinceClock(next, new Date(now), h24) }) : t("Sunrise at {time}", { time: sinceClock(next, new Date(now), h24) }));
  }
  if (toggles || domain === "input_boolean") return say(e.state === "on" ? t("On since {time}", { time: at }) : t("Off since {time}", { time: at }));
  return say(cap(stateWord(e.state)));
}

// ---- Climate ----
// The Climate tile (Radu, 29 Nov 2026: "Cozy by 10 PM"). The tile warms from below while the room heats, and cools
// from above while it cools. It says when the room will be comfortable, from how fast it has really been changing.

export type ClimateLook = {
  ok: boolean;
  /** "heat" warms from below, "cool" cools from above, "frost" is a heat pump clearing ice from its outdoor part
   * (a frost edge creeps in from the sides), "air" is fan or drying (the air drifts sideways), "" rests. */
  mode: "heat" | "cool" | "frost" | "air" | "";
  /** How far the room is on its way to the target, 0..1 (1 = there). */
  fill: number;
  now?: number;
  target?: number;
  step: number;
  min: number;
  max: number;
  words: string;
  off: boolean;
};

/** The target the thermostat works to now (for a heat-cool range: the side it is working on). */
export function climateTarget(e: HassEntity): number | undefined {
  const a = e.attributes;
  const lo = Number(a.target_temp_low), hi = Number(a.target_temp_high), one = Number(a.temperature);
  if (Number.isFinite(one) && a.temperature !== null) return one;
  if (a.hvac_action === "cooling" && Number.isFinite(hi)) return hi;
  if (Number.isFinite(lo)) return lo;
  return Number.isFinite(hi) ? hi : undefined;
}

/**
 * @param rate degrees per hour the room has been moving lately (from its own history); unknown leaves out the time.
 */
export function climateLook(e: HassEntity | undefined, now = Date.now(), h24?: boolean, rate?: number): ClimateLook {
  const base = { ok: false, mode: "" as const, fill: 0, step: 0.5, min: 7, max: 35, words: t("Not found"), off: true };
  if (!e || e.state === "unavailable" || e.state === "unknown") return { ...base, words: e ? t("Not answering") : base.words };
  const a = e.attributes;
  const cur = Number(a.current_temperature);
  const has = a.current_temperature !== undefined && a.current_temperature !== null && Number.isFinite(cur);
  const target = climateTarget(e);
  const action = String(a.hvac_action ?? "");
  const off = e.state === "off";
  const step = Number(a.target_temp_step) || (String(a.temperature_unit ?? "").includes("F") ? 1 : 0.5);
  const min = Number(a.min_temp) || 7, max = Number(a.max_temp) || 35;
  const round = (v: number) => `${Math.round(v * 2) / 2}°`.replace(".5°", "½°");
  const heating = action === "heating" || action === "preheating" || (!action && e.state === "heat" && has && target !== undefined && cur < target - 0.3);
  const cooling = action === "cooling" || (!action && e.state === "cool" && has && target !== undefined && cur > target + 0.3);
  const mode = heating ? "heat" : cooling ? "cool" : "";
  // On the way: a 4 degree run up to the target fills the tile; at the target it is full.
  const fill = has && target !== undefined ? Math.max(0, Math.min(1, 1 - Math.abs(target - cur) / 4)) : 0;
  const look = { ok: true, mode, fill, now: has ? cur : undefined, target, step, min, max, off } as ClimateLook;

  // The temperature inside already shows at the top right, so the words never say it again.
  if (off) return { ...look, words: t("Off") };
  // A heat pump shows its work. While it defrosts, it blows cool air for a few minutes; the tile says why, so
  // nobody thinks it broke. Fan and drying move the air without heating it.
  if (action === "defrosting") return { ...look, mode: "frost", words: t("Defrosting, warm air soon") };
  if (action === "drying") return { ...look, mode: "air", words: t("Drying the air") };
  if (action === "fan") return { ...look, mode: "air", words: t("Moving the air") };
  if (mode && has && target !== undefined) {
    const gap = Math.abs(target - cur);
    const right = mode === "heat" ? rate !== undefined && rate > 0.1 : rate !== undefined && rate < -0.1;
    if (right && gap > 0.2) {
      const hours = gap / Math.abs(rate!);
      if (hours <= 8) {
        // Round to five minutes, so the time does not jump about.
        const when = Math.ceil((now + hours * 3_600_000) / 300_000) * 300_000;
        const time = sinceClock(when, new Date(now), h24);
        return { ...look, words: mode === "heat" ? t("Cozy by {time}", { time }) : t("Cool by {time}", { time }) };
      }
    }
    return { ...look, words: mode === "heat" ? t("Warming to {temp}", { temp: round(target) }) : t("Cooling to {temp}", { temp: round(target) }) };
  }
  if (has && target !== undefined) {
    const c = String(a.temperature_unit ?? "").includes("F") ? (cur - 32) / 1.8 : cur;
    if (Math.abs(target - cur) <= 0.6) return { ...look, fill: 1, words: t("Comfortable") };
    return { ...look, words: c < 18 ? t("Chilly") : c > 25 ? t("Warm in here") : t("Holding {temp}", { temp: round(target) }) };
  }
  return { ...look, words: sentence(stateWord(e.state)) };
}

/** Degrees per hour over the last readings (oldest first). Needs 20 minutes of history and a real change. */
export function climateRate(points: { t: number; v: number }[]): number | undefined {
  const p = points.filter((x) => Number.isFinite(x.v));
  if (p.length < 2) return undefined;
  const last = p[p.length - 1];
  const from = p.find((x) => last.t - x.t <= 90 * 60_000) ?? p[0];
  const hours = (last.t - from.t) / 3_600_000;
  if (hours < 1 / 3) return undefined;
  return (last.v - from.v) / hours;
}

// ---- Day ribbon ----
// One thin line at the bottom of a tile: when the thing was on today, like a lamp from 6 PM to 11 PM. The day at a
// glance, without opening the history (Radu, 29 Nov 2026). It is one line only, and only for things that are on or off.

/** Whether this state counts as "on" for the ribbon, and how (heat and cool are drawn in their own colors). */
export function dayActive(domain: string, state: string, a?: Record<string, unknown>): "" | "on" | "heat" | "cool" {
  switch (domain) {
    case "light": case "switch": case "fan": case "input_boolean": case "binary_sensor": case "siren": case "humidifier":
      return state === "on" ? "on" : "";
    case "lock": return state === "unlocked" || state === "open" || state === "opening" ? "on" : "";
    case "media_player": return state === "playing" ? "on" : "";
    case "person": case "device_tracker": return state === "home" ? "on" : "";
    case "vacuum": return state === "cleaning" ? "on" : "";
    case "climate": {
      const act = String(a?.hvac_action ?? "");
      return act === "heating" || act === "preheating" ? "heat" : act === "cooling" ? "cool" : "";
    }
  }
  return "";
}

/** Whether a tile of this device can carry a day ribbon at all. */
const RIBBON = new Set(["light", "switch", "fan", "input_boolean", "binary_sensor", "siren", "humidifier", "lock", "media_player", "person", "device_tracker", "vacuum", "climate"]);
export const hasDayRibbon = (domain: string) => RIBBON.has(domain);

export type DaySpan = { from: number; to: number; kind: "on" | "heat" | "cool" };

/**
 * The parts of today (0 = midnight, 1 = next midnight) the thing was on, from its changes (oldest first).
 * A span shorter than a few minutes still shows as a short mark, so a door opened once is not lost.
 */
export function daySpans(points: { t: number; s: string; a?: Record<string, unknown> }[], domain: string, now: number): DaySpan[] {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const end = start + 86_400_000;
  const frac = (t: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
  const out: DaySpan[] = [];
  let open: { t: number; kind: DaySpan["kind"] } | undefined;
  for (const p of points) {
    const k = dayActive(domain, p.s, p.a);
    if (open && k !== open.kind) {
      if (p.t > start) out.push({ from: frac(open.t), to: frac(p.t), kind: open.kind });
      open = undefined;
    }
    if (k && !open) open = { t: Math.max(p.t, start), kind: k };
  }
  if (open) out.push({ from: frac(open.t), to: frac(now), kind: open.kind });
  // At least four minutes wide, and spans that nearly touch are one.
  const min = 4 / 1440;
  const merged: DaySpan[] = [];
  for (const s of out.filter((x) => x.to > 0 && x.from < 1)) {
    const x = { ...s, to: Math.max(s.to, s.from + min) };
    const last = merged[merged.length - 1];
    if (last && last.kind === x.kind && x.from - last.to < min) last.to = Math.max(last.to, x.to);
    else merged.push(x);
  }
  return merged;
}

// ---- Lock and door ----
// The Lock and Door tile (Radu, 29 Nov 2026): the tile is the door. It stands ajar when the door is open, and the bolt
// slides into the frame when it is locked. Words in time ("Open 12 min"), never "on". Unlocking takes a press and hold.

/** The door sensor that belongs to a lock: on the same device first, else the only door in the same room. */
export function findDoor(lockId: string, states: HassEntities, places: Places): string | undefined {
  const doors = Object.values(states).filter((e) => e.entity_id.startsWith("binary_sensor.") && ["door", "garage_door", "opening"].includes(e.attributes.device_class as string));
  const dev = places.entities?.[lockId]?.device_id;
  const same = dev ? doors.find((d) => places.entities?.[d.entity_id]?.device_id === dev) : undefined;
  if (same) return same.entity_id;
  const room = areaOf(lockId, places);
  const inRoom = room ? doors.filter((d) => areaOf(d.entity_id, places) === room) : [];
  return inRoom.length === 1 ? inRoom[0].entity_id : undefined;
}

export type DoorLook = {
  ok: boolean;
  /** undefined when there is no lock (a door on its own). */
  locked?: boolean;
  open: boolean;
  moving: boolean;
  jammed: boolean;
  words: string;
  level: 0 | 1 | 2;
};

export function doorLook(lock: HassEntity | undefined, door: HassEntity | undefined, now = Date.now(), h24?: boolean): DoorLook {
  const gone = (e?: HassEntity) => !e || e.state === "unavailable" || e.state === "unknown";
  if (gone(lock) && gone(door)) return { ok: false, open: false, moving: false, jammed: false, words: lock || door ? t("Not answering") : t("Not found"), level: 0 };
  const mins = (e: HassEntity) => (now - new Date(e.last_changed).getTime()) / 60_000;
  const since = (e: HassEntity) => sinceWords(e.last_changed, now);
  const lockState = gone(lock) ? "" : lock!.state;
  // A door is a door sensor ("on" is open) or a garage door opener (a cover: open, opening, closing).
  const doorOpen = !gone(door) && (door!.state === "on" || door!.state === "open" || door!.state === "opening" || door!.state === "closing");
  const doorMoving = !gone(door) && (door!.state === "opening" || door!.state === "closing");
  const open = doorOpen || lockState === "open" || lockState === "opening";
  const jammed = lockState === "jammed";
  const moving = lockState === "locking" || lockState === "unlocking" || lockState === "opening" || doorMoving;
  const locked = lockState ? lockState === "locked" || lockState === "locking" : undefined;
  const look = { ok: true, locked, open, moving, jammed };
  if (jammed) return { ...look, words: t("Jammed, check the lock"), level: 2 };
  if (doorMoving) return { ...look, words: door!.state === "opening" ? t("Opening…") : t("Closing…"), level: 0 };
  if (doorOpen) {
    const m = mins(door!);
    return { ...look, words: t("Open {since}", { since: since(door!) }), level: m >= 30 ? 2 : m >= 10 ? 1 : 0 };
  }
  if (lockState === "locking") return { ...look, words: t("Locking…"), level: 0 };
  if (lockState === "unlocking") return { ...look, words: t("Unlocking…"), level: 0 };
  if (lockState === "unlocked" || lockState === "open") {
    const m = mins(lock!);
    return { ...look, words: t("Unlocked {since}", { since: since(lock!) }), level: m >= 30 ? 1 : 0 };
  }
  if (lockState === "locked") return { ...look, words: t("Locked since {time}", { time: sinceClock(lock!.last_changed, new Date(now), h24) }), level: 0 };
  // A door on its own.
  return { ...look, words: t("Closed since {time}", { time: sinceClock(door!.last_changed, new Date(now), h24) }), level: 0 };
}

// ---- Now playing ----
// The Now playing tile (Radu, 30 Nov 2026: "sweeten it all with our media player card"): the cover's own colors fill
// the tile, the way a lamp's light fills the Light tile. Plain words in time ("Bohemian Rhapsody, 3 min left",
// "Paused 10 min ago"), never a progress bar. Slide across for the volume, tap to play or pause, hold for details.

export type MediaLook = {
  ok: boolean;
  playing: boolean;
  paused: boolean;
  /** Off, idle or standby: nothing is loaded. */
  quiet: boolean;
  title?: string;
  artist?: string;
  picture?: string;
  /** 0 to 100, or undefined when the player does not say. */
  volume?: number;
  muted: boolean;
  canVolume: boolean;
  canPlay: boolean;
  canTurnOn: boolean;
  words: string;
};

// Home Assistant's media player features (MediaPlayerEntityFeature).
const F = { PAUSE: 1, VOLUME_SET: 4, TURN_ON: 128, PLAY: 16384 };

/** The song's name without the singer in front ("HUGEL - Movin' To The Sun" by HUGEL is "Movin' To The Sun"). */
function bareTitle(title: string, artist?: string) {
  const a = artist?.trim();
  if (!a) return title;
  const esc = a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cut = title.replace(new RegExp(`^${esc}\\s*[-–—:|]\\s*`, "i"), "").replace(new RegExp(`\\s*[-–—|]\\s*${esc}$`, "i"), "");
  return cut.trim() || title;
}

/** Seconds left in the song, when the player says where it is and how long the song is. */
export function mediaLeft(e: HassEntity, now = Date.now()): number | undefined {
  const a = e.attributes;
  const dur = Number(a.media_duration);
  const at = Number(a.media_position);
  if (!(dur > 0) || a.media_position == null || !Number.isFinite(at)) return undefined;
  const since = e.state === "playing" && a.media_position_updated_at ? (now - Date.parse(String(a.media_position_updated_at))) / 1000 : 0;
  const pos = at + (since > 0 ? since : 0);
  // Far past the end: the reading is old (the player stopped telling).
  if (pos > dur + 5) return undefined;
  return Math.max(0, dur - pos);
}

export function mediaLook(e: HassEntity | undefined, now = Date.now(), h24?: boolean): MediaLook {
  const none = { playing: false, paused: false, quiet: true, muted: false, canVolume: false, canPlay: false, canTurnOn: false };
  if (!e) return { ok: false, ...none, words: t("Not found") };
  if (e.state === "unavailable" || e.state === "unknown") return { ok: false, ...none, words: t("Not answering") };
  const a = e.attributes;
  const f = Number(a.supported_features) || 0;
  const artist = (a.media_artist ?? a.media_album_artist ?? a.media_series_title) as string | undefined;
  const rawTitle = (a.media_title ?? a.media_channel) as string | undefined;
  const title = rawTitle ? bareTitle(String(rawTitle), artist) : undefined;
  const playing = e.state === "playing" || e.state === "buffering";
  const paused = e.state === "paused";
  const quiet = !playing && !paused;
  const vol = Number(a.volume_level);
  const look = {
    ok: true, playing, paused, quiet, title, artist: artist ? String(artist) : undefined,
    picture: (a.entity_picture_local ?? a.entity_picture) as string | undefined,
    volume: Number.isFinite(vol) && a.volume_level != null ? Math.round(vol * 100) : undefined,
    muted: a.is_volume_muted === true,
    canVolume: (f & F.VOLUME_SET) !== 0 && e.state !== "off",
    canPlay: (f & (F.PAUSE | F.PLAY)) !== 0,
    canTurnOn: (f & F.TURN_ON) !== 0,
  };
  if (playing) {
    if (!title) return { ...look, words: e.state === "buffering" ? t("Starting…") : t("Playing") };
    const left = mediaLeft(e, now);
    if (left !== undefined) {
      const m = Math.round(left / 60);
      return { ...look, words: m < 1 ? t("{title}, ending", { title }) : t("{title}, {n} min left", { title, n: m }) };
    }
    return { ...look, words: look.artist ? t("{title} by {artist}", { title, artist: look.artist }) : title };
  }
  if (paused) {
    const min = (now - new Date(e.last_changed).getTime()) / 60_000;
    return { ...look, words: min < 1 ? t("Paused") : t("Paused {since} ago", { since: sinceWords(e.last_changed, now) }) };
  }
  if (e.state === "off") return { ...look, words: t("Off since {time}", { time: sinceClock(e.last_changed, new Date(now), h24) }) };
  return { ...look, words: t("Quiet since {time}", { time: sinceClock(e.last_changed, new Date(now), h24) }) };
}

/** "rgb(12, 34, 56)" as three numbers, made bright enough to glow: a dark cover still gives a color you can see. */
export function glowRgb(css: string | undefined): [number, number, number] | undefined {
  const m = css?.match(/(\d+)\D+(\d+)\D+(\d+)/);
  if (!m) return undefined;
  let [r, g, b] = [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let l = (max + min) / 2;
  let s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  let h = 0;
  if (max !== min) {
    const d = max - min;
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  // A grey cover stays grey; a colored one keeps its color, lifted out of the dark and a little richer.
  l = Math.min(0.66, Math.max(0.5, l));
  if (s > 0.08) s = Math.min(1, Math.max(0.55, s * 1.25));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const ch = (x: number) => {
    x = x < 0 ? x + 1 : x > 1 ? x - 1 : x;
    return x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
  };
  [r, g, b] = s === 0 ? [l, l, l] : [ch(h + 1 / 3), ch(h), ch(h - 1 / 3)];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/** A garage door: by its kind (a garage door sensor or opener), else by its name. */
export function isGarage(...things: (HassEntity | undefined)[]): boolean {
  return things.some((e) => {
    if (!e) return false;
    const cls = String(e.attributes.device_class ?? "");
    if (cls === "garage_door" || cls === "garage") return true;
    return /garage/i.test(`${e.entity_id} ${e.attributes.friendly_name ?? ""}`);
  });
}

// ---- Robot vacuum ----
// The Robot vacuum tile (20 Dec 2026, the first weekly tile): the tile is the floor. While the robot cleans, it crosses
// the floor in lanes and leaves a cleaner trail; when it is home, it rests at its dock. Home Assistant gives no map, so
// the floor is drawn, not the real rooms: the trail shows that work is being done, never where. Words in time
// ("Cleaning, 18 min in", "Cleaned today, done at 10:12 AM", "Stuck, needs a hand"), never "docked".

/** The battery of a robot: its own battery_level (older integrations), else a battery sensor on the same device. */
export function findBattery(vacId: string, states: HassEntities, places: Places): number | undefined {
  const own = Number(states[vacId]?.attributes.battery_level);
  if (states[vacId]?.attributes.battery_level != null && Number.isFinite(own)) return own;
  const s = onDevice(vacId, states, places).find((e) => e.entity_id.startsWith("sensor.") && e.attributes.device_class === "battery");
  const v = Number(s?.state);
  return s && Number.isFinite(v) ? v : undefined;
}

const onDevice = (id: string, states: HassEntities, places: Places) => {
  const dev = places.entities?.[id]?.device_id;
  return dev ? Object.values(states).filter((e) => e.entity_id !== id && places.entities?.[e.entity_id]?.device_id === dev) : [];
};

/** What the robot's own device tells beside its state: whether it charges (a charging sensor, when it has one) and
 *  whether its bin is full. Seen on a real Roomba (20 Dec 2026): binary_sensor.<name>_charging and _bin_full. */
export function vacuumParts(vacId: string, states: HassEntities, places: Places): { battery?: number; charging?: boolean; binFull: boolean } {
  const parts = onDevice(vacId, states, places).filter((e) => e.entity_id.startsWith("binary_sensor."));
  const ch = parts.find((e) => e.attributes.device_class === "battery_charging" || /_charging$/.test(e.entity_id));
  const bin = parts.find((e) => /(bin|dust ?bin|dustbin)_?full/i.test(e.entity_id) || /\bbin full\b/i.test(String(e.attributes.friendly_name ?? "")));
  // Some robots say it in their own attributes instead (the Roomba does both: bin_full, status "Charging").
  const a = states[vacId]?.attributes ?? {};
  const said = typeof a.status === "string" ? a.status.toLowerCase() : "";
  return {
    battery: findBattery(vacId, states, places),
    charging: ch && ch.state !== "unavailable" && ch.state !== "unknown" ? ch.state === "on" : said === "charging" ? true : undefined,
    binFull: bin?.state === "on" || a.bin_full === true,
  };
}

export type VacuumLook = {
  ok: boolean;
  mode: "cleaning" | "returning" | "docked" | "paused" | "idle" | "error";
  /** Docked and filling its battery. */
  charging: boolean;
  /** It cleaned today (the floor stays clean on the tile). */
  cleaned: boolean;
  canStart: boolean;
  canPause: boolean;
  canHome: boolean;
  words: string;
  level: 0 | 1 | 2;
};

// Home Assistant's vacuum features (VacuumEntityFeature).
const VF = { PAUSE: 4, STOP: 8, RETURN_HOME: 16, START: 8192 };

/**
 * `lastClean` is when the last cleaning of today ended (from the day's history), when there was one. `prev` is the
 * state before this one. `charging` is the robot's own charging sensor, when it has one; `binFull` its bin sensor.
 */
export function vacuumLook(e: HassEntity | undefined, now = Date.now(), h24?: boolean, battery?: number, lastClean?: number,
  more: { prev?: string; charging?: boolean; binFull?: boolean } = {}): VacuumLook {
  const none = { mode: "idle" as const, charging: false, cleaned: false, canStart: false, canPause: false, canHome: false, level: 0 as const };
  if (!e) return { ok: false, ...none, words: t("Not found") };
  if (e.state === "unavailable" || e.state === "unknown") return { ok: false, ...none, words: t("Not answering") };
  const f = Number(e.attributes.supported_features) || 0;
  const can = { canStart: (f & VF.START) !== 0, canPause: (f & VF.PAUSE) !== 0, canHome: (f & VF.RETURN_HOME) !== 0 };
  const mins = Math.max(0, (now - new Date(e.last_changed).getTime()) / 60_000);
  const low = battery !== undefined && battery <= 15;
  const cleaned = lastClean !== undefined;
  const at = (x: string | number) => sinceClock(x, new Date(now), h24);
  const base = { ok: true, ...can, charging: false, cleaned, level: 0 as 0 | 1 | 2 };
  // A Roomba on its dock flips between "docked" and "returning" for a few seconds (seen on a real one, 20 Dec 2026).
  // A robot that was at its dock cannot be heading home, so the tile keeps it at the dock.
  const state = e.state === "returning" && (more.prev === "docked" || more.prev === "returning") ? "docked" : e.state;
  // Its own charging sensor wins; a full battery is not "Charging" even while the dock tops it up.
  const charging = state === "docked" && (battery !== undefined && battery >= 100 ? false : more.charging ?? (battery !== undefined && battery < 97));
  if (more.binFull && state !== "cleaning" && state !== "error")
    return { ...base, mode: state === "docked" ? "docked" : state === "returning" ? "returning" : state === "paused" ? "paused" : "idle",
      charging, words: t("Bin full, empty it"), level: 1 };
  switch (state) {
    case "cleaning":
      return { ...base, mode: "cleaning", cleaned: false, words: mins < 1 ? t("Cleaning, just started") : t("Cleaning, {n} min in", { n: Math.round(mins) }) };
    case "returning":
      return { ...base, mode: "returning", words: low ? t("Heading home to charge") : t("Heading home") };
    case "paused":
      return { ...base, mode: "paused", words: mins < 1 ? t("Paused") : t("Paused {since} ago", { since: sinceWords(e.last_changed, now) }), level: mins >= 60 ? 1 : 0 };
    case "error":
      return { ...base, mode: "error", words: t("Stuck, needs a hand"), level: 2 };
    case "docked": {
      if (cleaned) return { ...base, mode: "docked", charging, words: t("Cleaned today, done at {time}", { time: at(lastClean!) }) };
      if (charging) return { ...base, mode: "docked", charging, words: low ? t("Charging, battery low") : t("Charging") };
      return { ...base, mode: "docked", words: t("Ready to clean") };
    }
  }
  // idle, or a state of its own: out of its dock and waiting.
  return { ...base, mode: "idle", words: t("Waiting since {time}", { time: at(e.last_changed) }), level: mins >= 120 ? 1 : 0 };
}

// ---- Fan ----
// The Fan tile (27 Dec 2026, the weekly tile): the tile is the fan. Its blades turn as fast as the real fan, they
// speed up and coast down the way a real one does, the fan head sways when it oscillates, and a ceiling fan turns the
// other way when it is reversed. A slide across the tile sets the speed, in the fan's own steps. Words, not numbers:
// "Medium, swaying", "Off since 6:10 PM", "High, on for 5 h".

// Home Assistant's fan features (FanEntityFeature).
const FF = { SET_SPEED: 1, OSCILLATE: 2, DIRECTION: 4, PRESET_MODE: 8 };

export type FanLook = {
  ok: boolean;
  on: boolean;
  /** 0..100: how fast it turns (an on/off fan turns at a calm middle speed). */
  level: number;
  /** The fan's own speeds (3 for a low, medium, high fan); 0 when any percentage goes. */
  steps: number;
  canSet: boolean;
  swaying: boolean;
  reverse: boolean;
  /** A ceiling fan, seen from below; else a standing or desk fan with its grille. */
  ceiling: boolean;
  words: string;
  /** Shorter words, for a tile where the full ones would be cut. */
  brief?: string;
};

/** How many speeds a fan has, from its step (33.33 = 3 speeds). 0 = any percentage. */
export function fanSteps(e: HassEntity | undefined): number {
  const step = Number(e?.attributes.percentage_step);
  if (!Number.isFinite(step) || step <= 0 || step >= 100) return 0;
  const n = Math.round(100 / step);
  return n >= 2 && n <= 10 ? n : 0;
}

/** The nearest of the fan's own speeds, as a percentage (with 3 speeds: 33, 67, 100). */
export function snapFan(value: number, steps: number): number {
  const v = Math.min(100, Math.max(0, value));
  if (!steps) return Math.round(v);
  return Math.round((Math.round((v / 100) * steps) / steps) * 100);
}

/** A speed in the words people use for a fan. A fan with a few speeds says the names on its own buttons. */
export function fanSpeedWord(level: number, steps = 0): string {
  const ladder = steps === 2 ? [tk("Low"), tk("High")]
    : steps === 3 ? [tk("Low"), tk("Medium"), tk("High")]
    : steps === 4 ? [tk("Low"), tk("Medium"), tk("High"), tk("Full speed")]
    : steps === 5 ? [tk("Gentle"), tk("Low"), tk("Medium"), tk("High"), tk("Full speed")]
    : undefined;
  if (ladder) return t(ladder[Math.min(ladder.length, Math.max(1, Math.round((level / 100) * steps))) - 1]);
  return level <= 20 ? t("Gentle") : level <= 40 ? t("Low") : level <= 60 ? t("Medium") : level < 95 ? t("High") : t("Full speed");
}

// Presets say what the fan does in a word a person knows; a preset of its own keeps its name.
const PRESETS: Record<string, string> = {
  auto: tk("Auto"), smart: tk("Auto"), sleep: tk("Sleep"), night: tk("Sleep"), nature: tk("Natural breeze"), natural: tk("Natural breeze"),
  breeze: tk("Natural breeze"), eco: tk("Eco"), turbo: tk("Turbo"), boost: tk("Turbo"), quiet: tk("Quiet"), silent: tk("Quiet"),
};
const PLAIN_PRESETS = new Set(["normal", "manual", "none", "off", "on", "direct"]);

const CEILING = /\b(ceiling|plafond|plafonnier|decke(nventilator)?|techo)\b/i;

export function fanLook(e: HassEntity | undefined, now = Date.now(), h24?: boolean, kind: "auto" | "ceiling" | "standing" = "auto"): FanLook {
  const none = { on: false, level: 0, steps: 0, canSet: false, swaying: false, reverse: false, ceiling: kind === "ceiling" };
  if (!e) return { ok: false, ...none, words: t("Not found") };
  const f = Number(e.attributes.supported_features) || 0;
  const name = `${e.entity_id} ${e.attributes.friendly_name ?? ""}`;
  // A fan that can turn the other way and cannot sway is a ceiling fan, as is one named so.
  const ceiling = kind === "ceiling" || (kind === "auto" && (CEILING.test(name) || ((f & FF.DIRECTION) !== 0 && (f & FF.OSCILLATE) === 0)));
  if (e.state === "unavailable" || e.state === "unknown") return { ok: false, ...none, ceiling, words: t("Not answering") };
  const on = e.state === "on";
  const canSet = (f & FF.SET_SPEED) !== 0;
  const steps = canSet ? fanSteps(e) : 0;
  const pct = Number(e.attributes.percentage);
  // An on/off fan (or one that does not say its speed) turns at a calm middle speed.
  const level = !on ? 0 : canSet && Number.isFinite(pct) && pct > 0 ? Math.min(100, pct) : 50;
  const swaying = on && e.attributes.oscillating === true;
  const reverse = e.attributes.direction === "reverse";
  const base = { ok: true, on, level, steps, canSet, swaying, reverse, ceiling };
  const clock = sinceClock(e.last_changed, new Date(now), h24);
  if (!on) return { ...base, words: t("Off since {time}", { time: clock }) };
  const raw = String(e.attributes.preset_mode ?? "").trim();
  const preset = raw && !PLAIN_PRESETS.has(raw.toLowerCase()) ? (PRESETS[raw.toLowerCase()] ? t(PRESETS[raw.toLowerCase()]) : cap(raw.replace(/_/g, " ").toLowerCase())) : "";
  // A fan with no speed of its own says only that it runs.
  const speed = preset || (canSet ? fanSpeedWord(level, steps) : t("On since {time}", { time: clock }));
  const hours = (now - new Date(e.last_changed).getTime()) / 3_600_000;
  // A fan left running for hours says so, gently: often nobody remembers turning it on.
  const extra = swaying ? t("swaying") : hours >= 3 && canSet ? t("on for {since}", { since: sinceWords(e.last_changed, now) }) : "";
  return { ...base, words: extra ? `${speed}, ${extra}` : speed, brief: extra ? speed : undefined };
}

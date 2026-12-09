// Languages. English is written in the code; French, German and Spanish come from lib/lang/*.ts.
//
// A text is looked up by its English words: t("Lights on"). Changing a text in the code means the
// translations must change too (tools/i18n-check.mjs lists the ones that are missing).
// Words in braces are filled in: t("Since {day}", { day }). Counts use tn(), which picks the
// singular or the plural the way each language does (French says "0 lumière", English "0 lights").
//
// Which language: ?lang=fr in the address (one tablet), else the layout's choice (the whole house),
// else the language of the Home Assistant user, else Home Assistant's own language, else the browser's.

export type Lang = "en" | "fr" | "de" | "es";
export const LANGS: { id: Lang; name: string }[] = [
  { id: "en", name: "English" },
  { id: "fr", name: "Français" },
  { id: "de", name: "Deutsch" },
  { id: "es", name: "Español" },
];

/** A translation: one text, or the singular and the plural for tn(). */
export type Entry = string | [one: string, other: string];
export type Dictionary = Record<string, Entry>;

const LOADERS: Record<Exclude<Lang, "en">, () => Promise<{ default: Dictionary }>> = {
  fr: () => import("./lang/fr"),
  de: () => import("./lang/de"),
  es: () => import("./lang/es"),
};

const STORE_KEY = "hadash.lang";
const fromUrl = typeof location !== "undefined" ? supported(new URLSearchParams(location.search).get("lang")) : undefined;

class I18n {
  /** The language shown now. */
  lang = $state<Lang>("en");
  /** The words of that language. Raw: a big table that never changes once loaded. */
  words = $state.raw<Dictionary>({});
  /** "fr-CA" and the like, for dates and times. Undefined: the browser's own. */
  locale = $state<string | undefined>(undefined);
  /** What Home Assistant says, filled in once connected. */
  haUser = $state<string | undefined>(undefined);
  haSystem = $state<string | undefined>(undefined);
  country = $state<string | undefined>(undefined);
}
export const i18n = new I18n();

/** "fr-CA" → "fr". Undefined for a language we do not have. */
export function supported(code: string | null | undefined): Lang | undefined {
  const c = (code ?? "").toLowerCase().split(/[-_]/)[0];
  return c === "en" || c === "fr" || c === "de" || c === "es" ? c : undefined;
}

/** The browser's language, when we have it. */
export const browserLang = (): Lang | undefined =>
  typeof navigator === "undefined" ? undefined : (navigator.languages ?? [navigator.language]).map(supported).find(Boolean);

/** The automatic choice: the Home Assistant user, then Home Assistant, then the browser, then English. */
export const autoLang = (): Lang => supported(i18n.haUser) ?? supported(i18n.haSystem) ?? browserLang() ?? "en";

let loading: Lang | undefined;

/** Shows the given language. The words load first, so the screen changes once, not word by word. */
export async function setLang(lang: Lang) {
  if (lang === i18n.lang && (lang === "en" || Object.keys(i18n.words).length)) return applyLocale();
  loading = lang;
  const words = lang === "en" ? {} : (await LOADERS[lang]().catch(() => ({ default: {} }))).default;
  if (loading !== lang) return; // a newer choice came in while this one loaded
  i18n.words = words;
  i18n.lang = lang;
  applyLocale();
  try {
    localStorage.setItem(STORE_KEY, lang);
  } catch {}
}

function applyLocale() {
  const lang = i18n.lang;
  // The browser's own form when it speaks this language ("fr-CA" on a Canadian tablet), else the
  // language with the home's country from Home Assistant, else the language alone.
  const nav = typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]).find((l) => supported(l) === lang) : undefined;
  i18n.locale = lang === "en" && !nav ? undefined : nav ?? (i18n.country ? `${lang}-${i18n.country}` : lang);
  if (typeof document !== "undefined") document.documentElement.lang = i18n.locale ?? lang;
}

/**
 * Picks the language: the address first, then the layout's choice ("auto" or none: automatic).
 * Called again when the layout or Home Assistant's answer changes.
 */
export function chooseLang(layoutChoice?: string | null) {
  return setLang(fromUrl ?? supported(layoutChoice) ?? autoLang());
}

/** Before the first paint: the language this screen showed last time, so it does not start in English. */
export function startLang() {
  let last: Lang | undefined;
  try {
    last = supported(localStorage.getItem(STORE_KEY));
  } catch {}
  return setLang(fromUrl ?? last ?? browserLang() ?? "en");
}

function fill(text: string, vars?: Record<string, string | number>) {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;
}

/**
 * Marks an English text kept in a list outside a component (a menu, a set of options) so the
 * checker finds it. It returns the text as it is; show it with t() where it is drawn.
 */
export const tk = (en: string) => en;

/**
 * The text in the language shown now. When one English word has two meanings, a note after "|"
 * tells them apart ("Open|verb" is the button, "Open" the state); English shows only the word.
 */
export function t(en: string, vars?: Record<string, string | number>): string {
  const w = i18n.words[en];
  return fill(typeof w === "string" ? w : Array.isArray(w) ? w[1] : en.replace(/\|[^|]*$/, ""), vars);
}

/** A text with a count: tn(3, "{n} light", "{n} lights"). The dictionary key is the singular. */
export function tn(n: number, one: string, other: string, vars?: Record<string, string | number>): string {
  const w = i18n.words[one];
  const pair = Array.isArray(w) ? w : typeof w === "string" ? [w, w] : [one, other];
  const rule = plural(i18n.lang).select(n) === "one" ? 0 : 1;
  return fill(pair[rule], { n, ...vars });
}

const rules = new Map<string, Intl.PluralRules>();
function plural(lang: Lang) {
  let r = rules.get(lang);
  if (!r) rules.set(lang, (r = new Intl.PluralRules(lang)));
  return r;
}

/** For dates and times: toLocaleTimeString(loc(), …). */
export const loc = (): string | undefined => i18n.locale;

/** A list joined the way the language does: "A, B and C", "A, B et C". */
export function listText(items: string[]): string {
  if (items.length < 2) return items.join("");
  try {
    return new (Intl as any).ListFormat(i18n.locale ?? i18n.lang, { type: "conjunction" }).format(items);
  } catch {
    return `${items.slice(0, -1).join(", ")} ${t("and")} ${items[items.length - 1]}`;
  }
}

/** A Home Assistant state said in words: "not_home" → "not home", "locked" → "verrouillé". */
export function stateWord(s: string): string {
  const words: Record<string, string> = {
    on: t("on"), off: t("off"), open: t("open"), closed: t("closed"), opening: t("opening"), closing: t("closing"),
    locked: t("locked"), unlocked: t("unlocked"), locking: t("locking"), unlocking: t("unlocking"), jammed: t("jammed"),
    home: t("home"), not_home: t("not home"), playing: t("playing"), paused: t("paused"), idle: t("idle"), standby: t("standby"),
    buffering: t("buffering"), cleaning: t("cleaning"), docked: t("docked"), returning: t("returning"), error: t("error"),
    heating: t("heating"), cooling: t("cooling"), drying: t("drying"), fan: t("fan"), preheating: t("preheating"), defrosting: t("defrosting"),
    rising: t("rising"), falling: t("falling"), steady: t("steady"), auto: t("auto"), low: t("low"), medium: t("medium"), high: t("high"),
    unavailable: t("unavailable"), unknown: t("unknown"), detected: t("detected"), clear: t("clear"), above_horizon: t("above horizon"), below_horizon: t("below horizon"),
    active: t("active"), disarmed: t("disarmed"), armed_home: t("armed home"), armed_away: t("armed away"), armed_night: t("armed night"),
    armed_vacation: t("armed vacation"), arming: t("arming"), pending: t("pending"), triggered: t("triggered"),
  };
  return words[s] ?? s.replace(/_/g, " ");
}

/** A weather condition from Home Assistant in words: "partlycloudy" → "partly cloudy". */
export function weatherWord(c: string): string {
  const words: Record<string, string> = {
    "clear-night": t("clear night"), cloudy: t("cloudy"), exceptional: t("exceptional"), fog: t("fog"), hail: t("hail"),
    lightning: t("lightning"), "lightning-rainy": t("lightning rainy"), partlycloudy: t("partly cloudy"), pouring: t("pouring"),
    rainy: t("rainy"), snowy: t("snowy"), "snowy-rainy": t("snowy rainy"), sunny: t("sunny"), windy: t("windy"), "windy-variant": t("windy variant"),
  };
  return words[c] ?? c.replace(/-/g, " ");
}

/** A number with a set count of decimals, the way the language writes it: 21.5 in English, 21,5 in French. */
export const decimal = (v: number, digits = 1): string =>
  v.toLocaleString(i18n.locale ?? i18n.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });

/**
 * An hour alone, the way people say it: "6 PM" in English, "18 h" in French, "18 Uhr" in German,
 * "18:00" in Spanish. The browser's own form for French is "18 h" with a leading zero in the morning
 * ("06 h"), which reads like a timer.
 */
export function hourOnly(d: Date, h12?: boolean): string {
  const lang = i18n.lang;
  const twelve = h12 ?? new Intl.DateTimeFormat(i18n.locale ?? lang, { hour: "numeric" }).resolvedOptions().hour12;
  if (lang === "en" || twelve) return d.toLocaleTimeString(i18n.locale ?? lang, { hour: "numeric" });
  const h = d.getHours();
  return lang === "fr" ? `${h} h` : lang === "de" ? `${h} Uhr` : `${h}:00`;
}

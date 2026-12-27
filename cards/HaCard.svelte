<script module lang="ts">
  import type { TileStyle, TileAction } from "./style";
  export type CardConfig = {
    entity?: string; name?: string; look?: string; hours?: number; credit?: boolean;
    hour_labels?: string | number; temperature?: "feels" | "actual"; show_temperature?: boolean; show_sentence?: boolean;
    show_icon?: boolean; show_sun_times?: boolean; show_rain_times?: boolean; warm_cold_colors?: boolean; moon_and_stars?: boolean;
    my_moment?: string; my_moment_name?: string; tap_action?: "more-info" | "none" | TileAction;
    /** Home line: only these entities (empty = the whole home), these never, and how many things at most. */
    entities?: string[]; exclude?: string[]; max?: number;
    /** Shade: the weather that paints the sky behind it (the first one when not set). */
    weather?: string;
    /** Lock tile: the door sensor that belongs to the lock (found by itself when not set). */
    door?: string;
    /** Import from Mushroom: the look the new tiles wear. */
    tiles_look?: string;
    /** Say tile: the person's own words for each state, like { on: "Garage open" }. */
    words?: Record<string, string>;
    /** My style, for every Living tile (see style.ts), and the person's own actions. */
    style?: TileStyle;
    hold_action?: TileAction;
    /** Light tile: false keeps the tile from dimming when a finger slides across it. */
    slide?: boolean;
    /** Now playing tile: "room" (the default, a clean name from the room) or "speaker" (the speaker's own name). */
    name_from?: "room" | "speaker";
    /** Fan tile: "ceiling" or "standing" (found by itself when not set). */
    fan_type?: "auto" | "ceiling" | "standing";
  };
  export type CardKind = "sky" | "clock" | "light" | "home" | "shade" | "import" | "say" | "climate" | "lock" | "media" | "vacuum" | "fan";
</script>

<script lang="ts">
  import { hass, callService, tick, callWS } from "./ha.svelte";
  import LivingLight from "../src/widgets/LivingLight.svelte";
  import HomeLine from "../src/widgets/HomeLine.svelte";
  import LivingShade from "../src/widgets/LivingShade.svelte";
  import ImportCard from "./ImportCard.svelte";
  import SayTile from "../src/widgets/SayTile.svelte";
  import LivingClimate from "../src/widgets/LivingClimate.svelte";
  import LivingDoor from "../src/widgets/LivingDoor.svelte";
  import LivingMedia from "../src/widgets/LivingMedia.svelte";
  import LivingVacuum from "../src/widgets/LivingVacuum.svelte";
  import LivingFan from "../src/widgets/LivingFan.svelte";
  import { haIcon } from "./ha.svelte";
  import { mergedStyle, styleVars, runAction, namedIcon } from "./style";
  import { cleanName, homeLineItems, climateRate, daySpans, hasDayRibbon, lightRgb, findDoor, vacuumParts } from "../src/lib/livingTiles";
  import DayRibbon from "../src/widgets/DayRibbon.svelte";
  import { untrack } from "svelte";
  import { t } from "../src/lib/i18n.svelte";
  import SkyCard from "../src/widgets/SkyCard.svelte";
  import ClockCard from "../src/widgets/ClockCard.svelte";
  import StudioMark from "../src/widgets/StudioMark.svelte";

  // One free card on a Home Assistant dashboard, in one of the Studio's free looks. The card brings its own
  // surface, so it looks the same on any Home Assistant theme, light or dark.
  let { kind, config, h24, free, preview, id }: { kind: CardKind; config: CardConfig; h24?: boolean; free?: boolean; preview?: boolean; id?: string } = $props();
  const living = $derived(kind === "light" || kind === "home" || kind === "shade" || kind === "import" || kind === "say" || kind === "climate" || kind === "lock" || kind === "media" || kind === "vacuum" || kind === "fan");
  $effect(() => { if (living) tick(); });

  const CREDIT = "https://lukaps.com/dashboardstudio/?from=";
  // Clay left the free cards on 29 Nov (Radu: too close to Paper); a card still set to it wears Paper.
  const LOOKS = ["glass", "monochrome", "paper", "daylight", "theme"];
  const look = $derived(config.look === "clay" ? "paper" : LOOKS.includes(config.look ?? "") ? config.look : "glass");
  const entity = $derived(config.entity ? hass.entities[config.entity] : undefined);
  // The Sky card's settings, from the card's YAML or its editor. "auto" or nothing keeps the usual marks.
  const options = $derived.by(() => {
    const n = Number(config.hour_labels);
    return {
      hourLabels: config.hour_labels === undefined || config.hour_labels === "auto" || !Number.isFinite(n) ? ("auto" as const) : n,
      temperature: config.temperature,
      showNumber: config.show_temperature,
      showSentence: config.show_sentence,
      showIcon: config.show_icon,
      turnMarks: config.show_sun_times,
      fallLabels: config.show_rain_times,
      tint: config.warm_cold_colors,
      nightSky: config.moon_and_stars,
      moment: config.my_moment ? { time: String(config.my_moment), name: config.my_moment_name } : undefined,
    };
  });
  // A tap on the card opens Home Assistant's own weather window, like any other card. (Sliding on the sky still
  // reads the hours; that never counts as a tap.) "none" keeps the card still.
  const tapAction = $derived(typeof config.tap_action === "object" ? config.tap_action?.action : config.tap_action);
  const taps = $derived(tapAction !== "none" && !!(config.entity ?? entity?.entity_id));
  const more = (entityId: string) => (host?.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } })));
  let host = $state<HTMLElement>();
  const weatherNow = $derived(kind === "shade" ? (config.weather ? hass.entities[config.weather] : Object.values(hass.entities).find((e) => e.entity_id.startsWith("weather."))) : undefined);
  // The Now playing tile can show the speaker's own name instead of the room ("name_from: speaker").
  const speakerOwn = $derived(kind === "media" && config.name_from === "speaker" && entity && !config.name ? String(entity.attributes.friendly_name ?? "").trim() : "");
  const lightName0 = $derived((kind === "light" || kind === "shade" || kind === "say" || kind === "climate" || kind === "lock" || kind === "media" || kind === "vacuum" || kind === "fan") && entity ? cleanName(entity, hass.places, config.name) : config.name ?? "");
  const lightName = $derived(speakerOwn || lightName0);
  const line = $derived(kind === "home" ? homeLineItems(hass.entities, hass.places, { only: config.entities, skip: config.exclude, now: hass.now }) : []);
  // Room glow hint (edit mode only): three or more Light tiles from one room. The first of them says, once, that the
  // Studio can show the whole room as one picture of its light. Nobody sees it on the dashboard itself.
  const roomHint = $derived.by(() => {
    if (kind !== "light" || !preview || !id) return "";
    const room = hass.lightRooms[id];
    if (!room) return "";
    const same = Object.entries(hass.lightRooms).filter(([, r]) => r === room).map(([k]) => k);
    return same.length >= 3 && same[0] === id ? room : "";
  });
  // Lock tile: the lock and its door. A door sensor (or a garage door opener) on its own makes a door tile with no bolt.
  const lockEntity = $derived(kind === "lock" && entity?.entity_id.startsWith("lock.") ? entity : undefined);
  const doorId = $derived(kind !== "lock" ? undefined : entity && !lockEntity ? entity.entity_id : config.door ?? (config.entity ? findDoor(config.entity, hass.entities, hass.places) : undefined));
  const doorEntity = $derived(doorId ? hass.entities[doorId] : undefined);
  // My style: one style over every tile (a tile's own setting wins), and the person's own tap and hold.
  const style = $derived(living ? mergedStyle(config.style) : {});
  const vars = $derived(styleVars(style));
  const ownIcon = $derived(style.icon ? namedIcon(style.icon) : undefined);
  const tapObj = $derived(typeof config.tap_action === "object" ? config.tap_action : undefined);
  const tapAs = $derived(tapObj && tapObj.action && tapObj.action !== "default" ? () => runAction(tapObj, entity?.entity_id, host, callService) : undefined);
  const holdAs = $derived(config.hold_action?.action && config.hold_action.action !== "default" ? () => runAction(config.hold_action, entity?.entity_id, host, callService) : undefined);
  // Own words for a state work on every tile ("on: Reading light", "closed: Night mode").
  const own = $derived(entity && config.words ? config.words[entity.state] : undefined);
  // The tile's own recent past, from Home Assistant's history and every change since: the Day ribbon (since midnight)
  // and, for a thermostat, how fast the room has really been changing (the last two hours).
  type Point = { t: number; s: string; a?: Record<string, unknown> };
  let past = $state.raw<Point[]>([]);
  let fetchedFor = "";
  const domain = $derived(config.entity?.split(".")[0] ?? "");
  const ribbonOn = $derived(kind !== "shade" && kind !== "home" && kind !== "import" && style.day_ribbon !== false && hasDayRibbon(domain));
  const wantsPast = $derived(kind === "climate" || kind === "vacuum" || ribbonOn);
  const today = $derived(new Date(hass.now).toDateString());
  $effect(() => {
    const id = wantsPast ? config.entity : undefined;
    const key = `${id}|${today}`;
    if (!id || fetchedFor === key) return;
    fetchedFor = key;
    const d = new Date();
    const start = Math.min(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), Date.now() - 2 * 3_600_000);
    const attrs = domain === "climate";
    callWS<Record<string, { s: string; a?: Record<string, unknown>; lu: number; lc?: number }[]>>({
      type: "history/history_during_period", start_time: new Date(start).toISOString(), entity_ids: [id],
      minimal_response: !attrs, no_attributes: !attrs, significant_changes_only: false,
    }).then((r) => {
      let lastA: Record<string, unknown> | undefined;
      const got = (r?.[id] ?? []).map((x) => {
        lastA = x.a ?? lastA;
        return { t: (x.lu ?? x.lc ?? 0) * 1000, s: x.s, a: lastA };
      });
      const since = got.length ? got[got.length - 1].t : 0;
      past = [...got, ...past.filter((p) => p.t > since)].sort((a, b) => a.t - b.t);
    }).catch(() => {});
  });
  $effect(() => {
    if (!wantsPast || !entity) return;
    const e = entity;
    const t = new Date(e.last_updated ?? e.last_changed).getTime();
    if (!Number.isFinite(t)) return;
    // Reads the list without following it, so adding to it does not run this again.
    untrack(() => {
      const last = past[past.length - 1];
      if (last && last.t >= t) return;
      const keepFrom = Math.min(new Date(new Date().toDateString()).getTime(), Date.now() - 2 * 3_600_000);
      past = [...past.filter((p) => p.t >= keepFrom), { t, s: e.state, a: e.attributes as Record<string, unknown> }];
    });
  });
  // A room that has not changed lately still counts its quiet minutes, up to now.
  const rate = $derived.by(() => {
    if (kind !== "climate") return undefined;
    const pts = past.map((p) => ({ t: p.t, v: Number(p.a?.current_temperature) })).filter((p) => Number.isFinite(p.v));
    return pts.length ? climateRate([...pts, { t: hass.now, v: pts[pts.length - 1].v }]) : undefined;
  });
  const spans = $derived(ribbonOn ? daySpans(past, domain, hass.now) : []);
  // Robot vacuum: its battery (its own, or the battery sensor on its device), and when its last cleaning of today ended.
  const parts = $derived(kind === "vacuum" && config.entity ? vacuumParts(config.entity, hass.entities, hass.places) : undefined);
  // The state before this one, from the day's changes (a robot that was docked is not heading home).
  const prevState = $derived.by(() => {
    if (kind !== "vacuum" || !entity) return undefined;
    const since = new Date(entity.last_changed).getTime();
    for (let i = past.length - 1; i >= 0; i--) if (past[i].t < since - 500 && past[i].s !== entity.state) return past[i].s;
    return undefined;
  });
  const lastClean = $derived.by(() => {
    if (kind !== "vacuum") return undefined;
    const midnight = new Date(new Date(hass.now).toDateString()).getTime();
    let end: number | undefined;
    for (let i = 1; i < past.length; i++) if (past[i - 1].s === "cleaning" && past[i].s !== "cleaning" && past[i].t >= midnight) end = past[i].t;
    return end;
  });
  const ribbonRgb = $derived(kind === "light" && entity ? lightRgb(entity).join(", ") : undefined);
  function tap(e: MouseEvent) {
    if (living) return;
    if (!taps || (e.target as HTMLElement).closest("a")) return;
    (e.currentTarget as HTMLElement).dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: config.entity } }));
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="ds look-{look} kind-{kind}" class:pic-only={style.picture_only} class:has-ribbon={ribbonOn} style={vars} class:free-height={free} class:taps={taps && (kind === "sky" || kind === "clock")} onclick={tap} bind:this={host}>
  {#if kind === "light"}
    {#if entity}
      <LivingLight {entity} name={lightName} {h24} now={hass.now} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} slide={config.slide !== false} icon={ownIcon} />
    {:else}
      <div class="card"><span class="label">{t("Light not found")}</span></div>
    {/if}
  {:else if kind === "shade"}
    {#if entity}
      <LivingShade {entity} name={lightName} {h24} now={hass.now} sun={hass.entities["sun.sun"]} cond={weatherNow?.state ?? ""} sky={look !== "paper"} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} />
    {:else}
      <div class="card"><span class="label">{t("Shade not found")}</span></div>
    {/if}
  {:else if kind === "say"}
    {#if entity}
      <SayTile {entity} name={lightName} {h24} now={hass.now} words={config.words} icon={ownIcon ?? haIcon} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} />
    {:else}
      <div class="card"><span class="label">{t("Not found")}</span></div>
    {/if}
  {:else if kind === "climate"}
    {#if entity}
      <LivingClimate {entity} name={lightName} {h24} now={hass.now} {rate} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} slide={config.slide !== false} icon={ownIcon} />
    {:else}
      <div class="card"><span class="label">{t("Thermostat not found")}</span></div>
    {/if}
  {:else if kind === "lock"}
    {#if entity}
      <LivingDoor lock={lockEntity} door={doorEntity} name={lightName} {h24} now={hass.now} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} />
    {:else}
      <div class="card"><span class="label">{t("Lock not found")}</span></div>
    {/if}
  {:else if kind === "media"}
    {#if entity}
      <LivingMedia {entity} name={lightName} {h24} now={hass.now} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} slide={config.slide !== false} icon={ownIcon} />
    {:else}
      <div class="card"><span class="label">{t("Speaker not found")}</span></div>
    {/if}
  {:else if kind === "vacuum"}
    {#if entity}
      <LivingVacuum {entity} name={lightName} {h24} now={hass.now} battery={parts?.battery} charging={parts?.charging} binFull={parts?.binFull} prev={prevState} {lastClean} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} />
    {:else}
      <div class="card"><span class="label">{t("Robot not found")}</span></div>
    {/if}
  {:else if kind === "fan"}
    {#if entity}
      <LivingFan {entity} name={lightName} {h24} now={hass.now} call={callService} more={() => more(entity.entity_id)} {tapAs} {holdAs} {own} slide={config.slide !== false} kind={config.fan_type ?? "auto"} />
    {:else}
      <div class="card"><span class="label">{t("Fan not found")}</span></div>
    {/if}
  {:else if kind === "import"}
    <ImportCard look={config.tiles_look ?? "theme"} />
  {:else if kind === "home"}
    <HomeLine items={line} max={config.max ?? 3} open={more} credit={config.credit !== false ? CREDIT + "home-line" : undefined} />
  {:else if kind === "sky"}
    {#if entity}
      <SkyCard free {entity} name={config.name} hours={config.hours ?? 12} washScreen={false} material={look === "paper" ? "print" : look === "theme" ? "theme" : "sky"} credit={config.credit !== false ? CREDIT + "sky-card" : undefined} {options} />
    {:else}
      <div class="card"><span class="label">{t("Weather entity not found")}</span></div>
    {/if}
  {:else}
    <ClockCard {entity} name={config.name} {h24} windowSky={look !== "paper"} />
  {/if}
  {#if roomHint}
    <a class="room-hint" href="{CREDIT}room-glow" target="_blank" rel="noopener" title={t("In Dashboard Studio, Room glow shows these lights as one picture of the {room}'s light, with one slide for the whole room.", { room: roomHint })}>
      <StudioMark dim={0.5} />{t("Room glow")}
    </a>
  {/if}
  {#if ribbonOn && entity}
    <DayRibbon {spans} now={hass.now} rgb={ribbonRgb} />
  {/if}
  {#if config.credit !== false && kind === "clock"}
    <a class="credit" href="{CREDIT}clock-card" target="_blank" rel="noopener" title="Dashboard Studio" aria-label="Dashboard Studio"><StudioMark dim={look === "paper" ? 0.42 : 0.32} /></a>
  {/if}
</div>

<style>
  .taps { cursor: pointer; }
  /* The Studio's design tokens, inside the card only. */
  .ds {
    --text: #fff; --ink: 255, 255, 255; --text-dim: rgba(235, 235, 245, 0.66); --accent: #ff9f0a;
    --radius: 24px; --pad: 18px;
    --font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, Roboto, sans-serif;
    --fs-xs: 12px; --fs-s: 14px; --fs-m: 17px; --fs-l: 34px; --fs-xl: 44px;
    --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
    --surface: radial-gradient(120% 90% at 0% 0%, rgba(59, 91, 219, 0.55), transparent 60%), radial-gradient(110% 90% at 100% 0%, rgba(194, 37, 92, 0.38), transparent 60%), radial-gradient(120% 100% at 50% 120%, rgba(11, 114, 133, 0.45), transparent 60%), #0e1222;
    --edge: inset 1px 1px 0 rgba(255, 255, 255, 0.3), inset -1px -1px 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.07);
    --shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.45);
    position: relative; height: 100%; min-height: inherit; display: flex; flex-direction: column;
    font-family: var(--font); color: var(--text); -webkit-font-smoothing: antialiased;
  }
  /* Tiles sit many to a page, so Glass is a calm dark glass on them; the colored glass stays for the big cards. */
  .look-glass.kind-light, .look-glass.kind-home, .look-glass.kind-shade, .look-glass.kind-say, .look-glass.kind-climate, .look-glass.kind-lock, .look-glass.kind-media, .look-glass.kind-vacuum, .look-glass.kind-fan { --surface: linear-gradient(160deg, #1d2333 0%, #141824 100%); }
  /* My style: word size scales the words of a tile; picture only leaves the picture. */
  .ds:not(.kind-sky):not(.kind-clock) :global(.living .text) { zoom: var(--word-scale, 1); }
  .ds:not(.kind-sky):not(.kind-clock) :global(.home-line) { font-size: calc(var(--fs-m) * var(--word-scale, 1)); }
  .pic-only :global(.living .text) { display: none; }
  /* The Day ribbon sits under the words: the words move up a little to give it room. */
  .has-ribbon :global(.living:not(.low) .text) { bottom: 20px; }
  .has-ribbon:has(:global(.living.low)) :global(.ribbon) { bottom: 4px; height: 2px; left: 14px; right: 14px; }
  .pic-only :global(.living .icon) { top: 50%; left: 50%; transform: translate(-50%, -50%); width: 40px; height: 40px; --mdc-icon-size: 40px; }
  .pic-only.kind-shade :global(.living .icon) { display: none; }
  /* With no height from the dashboard, a tile takes its usual size: two rows for a tile, one for the Home line. */
  .free-height.kind-light, .free-height.kind-shade, .free-height.kind-say, .free-height.kind-climate, .free-height.kind-lock, .free-height.kind-media, .free-height.kind-vacuum, .free-height.kind-fan { min-height: 112px; }
  .free-height.kind-home { min-height: 56px; }
  .look-monochrome { --surface: #0b0b0c; --accent: #fff; --text-dim: rgba(255, 255, 255, 0.55); --edge: inset 0 0 0 1px rgba(255, 255, 255, 0.09); --shadow: none; }
  .look-monochrome :global(.sky), .look-monochrome :global(.orb), .look-monochrome :global(.puff) { filter: grayscale(1); }
  .look-paper { --surface: #f4f1ea; --text: #1a1a1a; --ink: 26, 26, 26; --text-dim: rgba(26, 26, 26, 0.6); --edge: inset 0 0 0 2px #1a1a1a; --shadow: none; --radius: 10px; }
  .look-daylight { --surface: linear-gradient(180deg, #2563ac 0%, #4f8fca 58%, #9cc6e6 100%); --text-dim: rgba(255, 255, 255, 0.8); --shadow: 0 12px 34px -12px rgba(10, 20, 50, 0.45); --edge: inset 0 1px 0 rgba(255, 255, 255, 0.35); }
  /* Theme: the card takes the colors, corners and shadow of the person's own Home Assistant theme, so it sits
     on any dashboard like one of its own cards. The sky inside stays real sky. */
  .look-theme { --surface-solid: var(--card-background-color, #1c1c1c); --surface: var(--ha-card-background, var(--card-background-color, #1c1c1c)); --text: var(--primary-text-color, #e1e1e1);
    --ink: var(--rgb-primary-text-color, 225, 225, 225); --text-dim: var(--secondary-text-color, rgba(225, 225, 225, 0.7)); --accent: var(--primary-color, #03a9f4);
    --radius: var(--ha-card-border-radius, 12px); --shadow: var(--ha-card-box-shadow, none);
    --edge: inset 0 0 0 var(--ha-card-border-width, 1px) var(--ha-card-border-color, var(--divider-color, rgba(127, 127, 127, 0.2))); --font: var(--paper-font-body1_-_font-family, var(--ha-font-family-body, inherit)); }

  .ds :global(.card) {
    position: relative; flex: 1; overflow: hidden; display: flex; flex-direction: column; min-width: 0; min-height: 0;
    padding: var(--pad); border-radius: var(--radius); background: var(--surface); box-shadow: var(--edge), var(--shadow);
  }
  /* The pale parts of the weather icons (moon, clouds) get a soft ink line on the light looks, as in the Studio. */
  .look-paper :global(.pale) { stroke: rgba(var(--ink), 0.35); stroke-width: 1.2; }
  /* On Paper the digits stay plain ink, and snow falls in ink. */
  .look-paper :global(.digits) { background-image: none; color: var(--text); }
  .look-paper { --flake: rgba(26, 26, 26, 0.55); }
  .look-paper :global(.weather.stars) { display: none; }
  .look-paper :global(.clock-card .fall.snow .weather-glass) { filter: invert(1) opacity(0.7); }
  .look-paper :global(.clock-card .moon) { filter: grayscale(1) contrast(1.25) drop-shadow(0 0 0.6px rgba(26, 26, 26, 0.9)); }
  .look-paper :global(.clock-card .moon .glow) { display: none; }
  .look-monochrome :global(.clock-card .window) { filter: grayscale(1); }
  .ds :global(.label) { font-size: var(--fs-s); color: var(--text-dim); }
  /* Paper draws the sky inside its ink line, the way a print sits in a frame. */
  .look-paper :global(.band) { margin: 0 calc(var(--pad) * -1 + 2px) calc(var(--pad) * -1 + 2px); }
  /* A low card has no sentence on top: the print fills the frame on all four sides, with no empty strip above. */
  @container sky-card (max-height: 200px) { .look-paper :global(.band) { margin: calc(var(--pad) * -1 + 2px); } }

  /* Edit mode only: a quiet pill on the first Light tile of a room with three or more. */
  .room-hint { position: absolute; right: 10px; top: 10px; z-index: 3; display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px 4px 6px;
    border-radius: 999px; background: rgba(0, 0, 0, 0.45); color: #fff; font-size: 12px; text-decoration: none; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  .look-paper .room-hint, .look-theme .room-hint { background: var(--surface); color: var(--text); box-shadow: inset 0 0 0 1px rgba(var(--ink), 0.3); }
  /* The Studio's mark, the way a print carries its maker's stamp. It never takes a tap from the card. */
  .credit { position: absolute; right: 12px; bottom: 10px; z-index: 2; display: block; padding: 2px; line-height: 0; color: #fff; opacity: 0.8; transition: opacity 0.2s; }
  .credit:hover, .credit:focus-visible { opacity: 1; }
  .look-paper .credit, .look-theme .credit { color: rgb(var(--ink)); }
</style>

<script lang="ts">
  import { hass, callWS } from "./ha.svelte";
  import { t, tn } from "../src/lib/i18n.svelte";
  import { countMushroom, fromMushroom } from "../src/lib/mushroom";
  import StudioMark from "../src/widgets/StudioMark.svelte";

  // Try Living tiles (was "Import from Mushroom"; Radu 30 Nov: no finger pointing at another project): finds the dashboards whose cards can become Living tiles and makes a copy of each with Living tiles.
  // The original dashboard is never touched. Add this card once, press the button, then remove it.
  // The tiles this build has. A Mushroom card with no tile yet stays as it is.
  const KNOWN = { light: true, shade: true, home: true, say: true, climate: true, lock: true, media: true, vacuum: true, fan: true };
  let { look = "theme" }: { look?: string } = $props();

  type Board = { path: string | null; title: string; count: number; config?: Record<string, unknown>; done?: string; error?: string; busy?: boolean };
  let boards = $state<Board[]>([]);
  let loading = $state(true);
  let problem = $state("");

  async function load() {
    loading = true;
    problem = "";
    try {
      const list = await callWS<{ url_path: string; title: string; mode: string }[]>({ type: "lovelace/dashboards/list" });
      // Newer Home Assistant lists the default dashboard too ("lovelace"); older ones leave it out.
      const stored = list.filter((d) => d.mode === "storage");
      const all: { url_path: string | null; title: string }[] = stored.some((d) => d.url_path === "lovelace") ? stored : [{ url_path: null, title: t("Overview") }, ...stored];
      const found: Board[] = [];
      for (const d of all) {
        try {
          const config = await callWS<Record<string, unknown>>({ type: "lovelace/config", url_path: d.url_path });
          const count = countMushroom(config, KNOWN);
          if (count) found.push({ path: d.url_path, title: d.title, count, config });
        } catch {
          // An empty or auto-generated dashboard has no saved cards; nothing to import there.
        }
      }
      boards = found;
    } catch (e) {
      problem = (e as Error).message;
    }
    loading = false;
  }
  $effect(() => { if (hass.admin) void load(); });

  async function copy(b: Board) {
    b.busy = true;
    b.error = undefined;
    try {
      const { config, changed, kept } = fromMushroom(b.config!, look, KNOWN);
      const base = (b.path === null || b.path === "lovelace" ? "overview" : b.path).replace(/-living(-\d+)?$/, "");
      const existing = new Set((await callWS<{ url_path: string }[]>({ type: "lovelace/dashboards/list" })).map((d) => d.url_path));
      let path = `${base}-living`;
      for (let i = 2; existing.has(path); i++) path = `${base}-living-${i}`;
      await callWS({ type: "lovelace/dashboards/create", url_path: path, title: `${b.title} · Living tiles`, icon: "mdi:lightbulb-on-outline", mode: "storage", show_in_sidebar: true, require_admin: false });
      await callWS({ type: "lovelace/config/save", url_path: path, config });
      b.done = path;
      b.error = changed ? tn(changed, "1 card is now a Living tile", "{n} cards are now Living tiles", { n: changed }) + (kept ? ". " + tn(kept, "1 card stayed as it was", "{n} cards stayed as they were", { n: kept }) + "." : ".") : t("Nothing could be changed yet.");
    } catch (e) {
      b.error = (e as Error).message;
    }
    b.busy = false;
  }
</script>

<div class="card import">
  <div class="head">
    <span class="title">{t("Try Living tiles on a dashboard")}</span>
    <span class="sub">{t("Makes a copy of a dashboard with Living tiles. Your dashboard stays as it is.")}</span>
  </div>
  {#if !hass.admin}
    <span class="note">{t("Only an administrator can import dashboards.")}</span>
  {:else if loading}
    <span class="note">{t("Looking at your dashboards…")}</span>
  {:else if problem}
    <span class="note">{problem}</span>
  {:else if boards.length === 0}
    <span class="note">{t("No dashboard here has cards that can become Living tiles.")}</span>
  {:else}
    {#each boards as b (b.path ?? "")}
      <div class="row">
        <span class="what"><span class="name">{b.title}</span><span class="count">{tn(b.count, "1 card can become a Living tile", "{n} cards can become Living tiles", { n: b.count })}</span></span>
        {#if b.done}
          <a class="go" href="/{b.done}" target="_top">{t("Open the copy")}</a>
        {:else}
          <button class="go" type="button" disabled={b.busy} onclick={() => copy(b)}>{b.busy ? t("Copying…") : t("Make a Living tiles copy")}</button>
        {/if}
      </div>
      {#if b.error}<span class="note done">{b.error}</span>{/if}
    {/each}
  {/if}
  <span class="mark"><StudioMark dim={0.3} /></span>
</div>

<style>
  .import { gap: 12px; padding-bottom: 30px; }
  .head { display: flex; flex-direction: column; gap: 4px; }
  .title { font-size: var(--fs-m); font-weight: 600; }
  .sub, .note { font-size: var(--fs-s); color: var(--text-dim); }
  .note.done { margin-top: -6px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid rgba(var(--ink), 0.1); }
  .what { display: flex; flex-direction: column; min-width: 0; }
  .name { font-weight: 600; }
  .count { font-size: var(--fs-s); color: var(--text-dim); }
  .go { all: unset; flex: none; cursor: pointer; padding: 8px 14px; border-radius: 999px; font-size: var(--fs-s); font-weight: 600;
    background: var(--accent); color: #111; text-decoration: none; }
  .go:disabled { opacity: 0.6; cursor: default; }
  .go:focus-visible { outline: 2px solid rgb(var(--ink)); outline-offset: 2px; }
  :global(.look-paper) .go { background: none; color: rgb(var(--ink)); box-shadow: inset 0 0 0 1.5px rgb(var(--ink)); }
  .mark { position: absolute; right: 12px; bottom: 10px; line-height: 0; color: rgb(var(--ink)); }
</style>

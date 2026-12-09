<script lang="ts">
  // One quiet line at the bottom of every card editor (Radu, 30 Nov 2026): "Made with love by Dashboard Studio".
  // Only the person who sets up the card sees it; the card on the wall stays clean. The version helps when someone
  // asks for help.
  import { t } from "../src/lib/i18n.svelte";
  import StudioMark from "../src/widgets/StudioMark.svelte";
  let { version }: { version: string } = $props();
</script>

<p class="made">
  <StudioMark size={14} dim={0.32} />
  <span>{t("Made with love by")} <a href="https://lukaps.com/dashboardstudio/?from=editor" target="_blank" rel="noopener">Dashboard Studio</a></span>
  <span class="v">v{version}</span>
</p>

<style>
  .made {
    display: flex; align-items: center; gap: 8px; margin: 20px 0 4px; padding-top: 12px;
    border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
    font-size: 12px; line-height: 1.3; color: var(--secondary-text-color, #888);
  }
  a { color: inherit; font-weight: 600; text-decoration: none; }
  a:hover, a:focus-visible { color: var(--primary-text-color, inherit); text-decoration: underline; }
  .v { margin-left: auto; opacity: 0.7; font-variant-numeric: tabular-nums; }
</style>

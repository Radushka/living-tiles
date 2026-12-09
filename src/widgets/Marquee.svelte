<script lang="ts">
  // Text that is too long for its space scrolls across when it changes or is tapped,
  // twice there and back, then rests at the start with "…". Short text never moves.
  // Only a transform animates, so the slow tablets do not lay the page out again.
  // `when`: scroll again only when this changes (the Now playing tile's words change every minute, its song does not).
  let { text, when }: { text: string; when?: string } = $props();

  let box: HTMLSpanElement;
  let inner: HTMLSpanElement;
  let shift = $state(0);
  let running = $state(false);

  function run() {
    if (!box || !inner) return;
    running = false;
    // Measure with the text at its full width, then start on the next frame.
    requestAnimationFrame(() => {
      // The text can be gone by the next frame (its card changed).
      if (!box || !inner) return;
      const over = inner.scrollWidth - box.clientWidth;
      if (over <= 2) return;
      shift = over + 8;
      running = true;
    });
  }

  $effect(() => {
    void (when ?? text);
    run();
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<span class="marquee" bind:this={box} onclick={run} title={text}>
  <span
    class="inner"
    class:running
    bind:this={inner}
    style="--shift: -{shift}px; --time: {Math.max(4, shift / 30 + 3)}s"
    onanimationend={() => (running = false)}>{text}</span>
</span>

<style>
  .marquee { display: block; min-width: 0; overflow: hidden; white-space: nowrap; }
  .inner { display: block; overflow: hidden; text-overflow: ellipsis; }
  .inner.running { display: inline-block; overflow: visible; animation: marquee var(--time) ease-in-out 1.5s 4 alternate; will-change: transform; }
  @keyframes marquee {
    0%, 15% { transform: translateX(0); }
    85%, 100% { transform: translateX(var(--shift)); }
  }
</style>

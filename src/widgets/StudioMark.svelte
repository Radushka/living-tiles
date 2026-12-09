<script lang="ts">
  // The Dashboard Studio mark, "One light on" (Radu, 30 Nov 2026): four tiles, the top left one lit warm. It signs the
  // free cards in place of the "Dashboard Studio" words. The three dark tiles take the text color of the look.
  let { size = 16, dim = 0.28 }: { size?: number; dim?: number } = $props();
  // Two cards on one page must not share a gradient id.
  const uid = $props.id();
  const id = `ds-lit-${uid}`;
</script>

<svg viewBox="18 18 64 64" width={size} height={size} aria-hidden="true" style="display:block">
  <defs><linearGradient {id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a3" /><stop offset="1" stop-color="#ffb54a" /></linearGradient></defs>
  <rect x="18" y="18" width="28" height="28" rx="8" fill="url(#{id})" />
  <rect x="54" y="18" width="28" height="28" rx="8" fill="currentColor" fill-opacity={dim} />
  <rect x="18" y="54" width="28" height="28" rx="8" fill="currentColor" fill-opacity={dim} />
  <rect x="54" y="54" width="28" height="28" rx="8" fill="currentColor" fill-opacity={dim} />
</svg>

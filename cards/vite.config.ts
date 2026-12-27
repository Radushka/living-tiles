import { defineConfig, transformWithEsbuild, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The free Home Assistant cards: one file, dashboard-studio-cards.js, that a Home Assistant dashboard loads as a
// resource. The cards are the Studio's own cards (src/widgets/SkyCard.svelte, ClockCard.svelte), so they look and
// behave the same; only the connection and the words are swapped for small stand-ins here.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const SRC = here("../src/");

// The texts the cards can show, in French, German and Spanish, taken from the Studio's word lists at build time.
// The full lists are large; the cards need only a few dozen words.
const WORD_FILES = ["widgets/SkyCard.svelte", "widgets/ClockCard.svelte", "widgets/SkyRibbon.svelte", "widgets/SkyRain.svelte", "lib/saverWeather.ts", "lib/when.ts", "lib/i18n.svelte.ts", "../cards/HaCard.svelte", "lib/livingTiles.ts", "widgets/LivingLight.svelte", "widgets/HomeLine.svelte", "widgets/LivingShade.svelte", "../cards/ImportCard.svelte", "widgets/SayTile.svelte", "widgets/LivingClimate.svelte", "widgets/LivingDoor.svelte", "widgets/LivingMedia.svelte", "widgets/LivingVacuum.svelte", "widgets/LivingFan.svelte", "../cards/EditorFooter.svelte"];
function cardWords(): Plugin {
  const keys = new Set<string>();
  for (const f of WORD_FILES) for (const m of readFileSync(SRC + f, "utf8").matchAll(/\bt\(\s*(?:[^"()]*\?\s*)?"((?:[^"\\]|\\.)+)"(?:\s*:\s*"((?:[^"\\]|\\.)+)")?/g)) {
    keys.add(m[1]);
    if (m[2]) keys.add(m[2]);
  }
  return {
    name: "card-words",
    resolveId: (id) => (id === "virtual:card-words" ? "\0card-words" : null),
    load(id) {
      if (id !== "\0card-words") return null;
      const out: Record<string, Record<string, unknown>> = {};
      for (const lang of ["fr", "de", "es"]) {
        const text = readFileSync(SRC + `lib/lang/${lang}.ts`, "utf8");
        const words: Record<string, unknown> = {};
        for (const line of text.split("\n")) {
          const m = line.match(/^\s*("(?:[^"\\]|\\.)+")\s*:\s*(.+?),?\s*$/);
          if (!m) continue;
          const key = JSON.parse(m[1]) as string;
          if (!keys.has(key)) continue;
          try {
            words[key] = JSON.parse(m[2]);
          } catch {
            /* not a plain string or pair */
          }
        }
        out[lang] = words;
      }
      return `export default ${JSON.stringify(out)};`;
    },
  };
}

// The Studio's connection is swapped for the card's, and the Studio's loaders of the full word lists are left out.
function cardSwaps(): Plugin {
  return {
    name: "card-swaps",
    enforce: "pre",
    async resolveId(id, importer) {
      if (importer && /\/ha\.svelte(\.ts)?$/.test(id) && importer.startsWith(SRC)) return here("./ha.svelte.ts");
      return null;
    },
    transform(code, id) {
      if (!id.endsWith("lib/i18n.svelte.ts")) return null;
      return code.replace(/\(\) => import\("\.\/lang\/(fr|de|es)"\)/g, "() => Promise.resolve({ default: {} })");
    },
  };
}

// Vite leaves the spaces and line breaks in an ES library. The cards are one file that every dashboard loads, so the
// finished file is packed fully: smaller to download and quicker to read on a slow tablet.
function packed(): Plugin {
  return {
    name: "packed",
    apply: "build",
    async generateBundle(_, bundle) {
      for (const out of Object.values(bundle)) {
        if (out.type !== "chunk") continue;
        out.code = (await transformWithEsbuild(out.code, out.fileName, { minify: true, legalComments: "none", target: ["chrome100", "safari15.4"] })).code;
      }
    },
  };
}

export default defineConfig({
  plugins: [packed(), cardSwaps(), cardWords(), svelte({ configFile: false, preprocess: vitePreprocess(), emitCss: false, compilerOptions: { css: "injected" } })],
  build: {
    target: ["chrome100", "safari15.4"],
    outDir: here("../dist-cards"),
    emptyOutDir: true,
    lib: { entry: here("./main.svelte.ts"), formats: ["es"], fileName: () => "dashboard-studio-cards.js" },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});

// The colors of a cover picture, shared by the Studio's music cards and the free Now playing tile.
// It has no other imports, so the free cards can take it without the Studio's connection.

/**
 * Two colors from the cover: the artwork drawn into a tiny canvas, averaged in two halves.
 * Cheap on the Fire tablets, and kept per picture so a song change costs nothing the second time.
 */
const colorCache = new Map<string, Promise<[string, string] | undefined>>();
export function coverColors(src: string | undefined): Promise<[string, string] | undefined> {
  if (!src) return Promise.resolve(undefined);
  let p = colorCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = c.height = 8;
          const ctx = c.getContext("2d");
          if (!ctx) return resolve(undefined);
          ctx.drawImage(img, 0, 0, 8, 8);
          const d = ctx.getImageData(0, 0, 8, 8).data;
          const avg = (from: number, to: number) => {
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = from; i < to; i += 4) {
              r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
            }
            return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
          };
          resolve([avg(0, d.length / 2), avg(d.length / 2, d.length)]);
        } catch {
          // A picture from another site without permission cannot be read; the look's own colors stay.
          resolve(undefined);
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = src;
    });
    colorCache.set(src, p);
  }
  return p;
}

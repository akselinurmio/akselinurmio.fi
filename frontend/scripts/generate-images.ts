import sharp from "sharp";
import { createHash } from "node:crypto";
import { readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const source = sharp(join(import.meta.dirname, "akseli.jpg"));
const dist = join(import.meta.dirname, "../dist");
const out = join(dist, "assets");
const pages = ["index.html", "en/index.html"];

const meta = await source.metadata();
console.log(`Source image: ${meta.width}x${meta.height}`);

const widths = [200, 400, 600, 800];
const formats = [
  { format: "avif", quality: 65 },
  { format: "webp", quality: 85 },
] as const;

const files = new Map<string, string>();

await Promise.all(
  widths.flatMap((width) =>
    formats.map(async ({ format, quality }) => {
      const { data, info } = await source
        .clone()
        .resize(width)
        .toFormat(format, { quality })
        .toBuffer({ resolveWithObject: true });
      const hash = createHash("sha256").update(data).digest("hex").slice(0, 8);
      const file = `akseli-${width}.${hash}.${format}`;
      await writeFile(join(out, file), data);
      files.set(`${width}.${format}`, file);
      console.log(
        `${file}: ${info.width}x${info.height}, ${Math.round(info.size / 1000)} KB`,
      );
    }),
  ),
);

const generated = new Set(files.values());
for (const file of await readdir(out)) {
  if (/^akseli-\d+\./.test(file) && !generated.has(file)) {
    await unlink(join(out, file));
    console.log(`Removed ${file}`);
  }
}

const reference = /\/assets\/akseli-(\d+)(?:\.[0-9a-f]{8})?\.(avif|webp)/g;
for (const page of pages) {
  const path = join(dist, page);
  const html = await readFile(path, "utf8");
  const updated = html.replace(reference, (match, width, format) => {
    const file = files.get(`${width}.${format}`);
    if (!file) throw new Error(`${page}: no generated image for ${match}`);
    return `/assets/${file}`;
  });
  if (updated !== html) {
    await writeFile(path, updated);
    console.log(`Updated ${page}`);
  }
}

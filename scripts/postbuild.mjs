// Next's static export is not loadable as an extension as-is:
//  - Chrome refuses paths beginning with "_", so _next/ is renamed to next/
//  - MV3's CSP forbids inline <script>, so each one is written out as a file
//  - other root entries starting with "_" are prerender metadata the popup
//    never fetches, so they are dropped rather than renamed
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const out = "out";
await rename(join(out, "_next"), join(out, "next"));

for (const entry of await readdir(out)) {
  if (entry.startsWith("_")) await rm(join(out, entry), { recursive: true });
}

await mkdir(join(out, "next", "inline"), { recursive: true });

const htmlFiles = (await readdir(out, { recursive: true })).filter((f) =>
  f.endsWith(".html"),
);

for (const file of htmlFiles) {
  const path = join(out, file);
  let html = (await readFile(path, "utf8")).replaceAll("/_next/", "/next/");

  let i = 0;
  const inline = [];
  html = html.replace(
    /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g,
    (match, body) => {
      if (!body.trim()) return match;
      const name = `${file.replace(/[\\/]/g, "-").replace(/\.html$/, "")}-${i++}.js`;
      inline.push([name, body]);
      return `<script src="/next/inline/${name}"></script>`;
    },
  );

  for (const [name, body] of inline) {
    await writeFile(join(out, "next", "inline", name), body);
  }
  await writeFile(path, html);
}

console.log(`postbuild: rewrote ${htmlFiles.length} html file(s)`);

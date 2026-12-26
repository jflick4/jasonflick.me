// Runs before every build. Adds the visit counter (public/t.js) to each static page in public/<name>/, so a new or rebuilt game is counted without anyone remembering to.
// Pages marked noindex are private and are left alone.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = "public", tag = '<script defer src="/t.js"></script>';
for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  for (const file of readdirSync(join(root, dir.name)).filter((f) => f.endsWith(".html"))) {
    const path = join(root, dir.name, file), html = readFileSync(path, "utf8");
    if (html.includes('src="/t.js"') || /<meta[^>]*noindex/i.test(html)) continue;
    const at = html.search(/<head[^>]*>/i);
    if (at < 0) { console.warn(`counter: no <head> in ${path}, skipped`); continue; }
    const end = html.indexOf(">", at) + 1;
    writeFileSync(path, html.slice(0, end) + tag + html.slice(end));
    console.log(`counter: added to ${path}`);
  }
}

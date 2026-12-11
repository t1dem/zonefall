// Writes the home page's row of sites (src/reel.json) and their icons (public/favicons), so the row
// shows on the first frame instead of after Relate starts, and a visitor's browser asks no third party.
// The rows are the over_limit and on_edge results checked into tests/golden. Run from web/: node scripts/reel.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const rows = (q) => JSON.parse(readFileSync(new URL(`../../tests/golden/${q}.json`, import.meta.url), 'utf8')).rows;
// Every top site past 10, each followed by one at 9 or 10 (both by rank), so the row alternates the two.
const past = rows('over_limit');
const near = rows('on_edge');
const sites = past.flatMap((site, i) => (near[i] ? [site, near[i]] : [site]));

for (const site of sites) {
  const file = new URL(`../public/favicons/${site.seed}.png`, import.meta.url);
  if (!existsSync(file)) {
    const res = await fetch(`https://www.google.com/s2/favicons?domain=${site.seed}&sz=64`);
    if (res.ok) writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  site.icon = existsSync(file); // no icon: the card shows the name's first letter
}
writeFileSync(new URL('../src/reel.json', import.meta.url), JSON.stringify(sites) + '\n');
console.log(`${sites.length} sites, ${sites.filter((s) => s.icon).length} icons`);

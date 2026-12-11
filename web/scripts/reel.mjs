// Writes the home page's row of sites (src/reel.json) and their icons (public/favicons), so the row
// shows on the first frame instead of after Relate starts, and a visitor's browser asks no third party.
// The rows are the over_limit and on_edge results checked into tests/golden. Run from web/: node scripts/reel.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const rows = (q) => JSON.parse(readFileSync(new URL(`../../tests/golden/${q}.json`, import.meta.url), 'utf8')).rows;
// The 30 best-ranked sites past 10, each followed by one at 9 or 10, so the row alternates the two. At the
// row's pace that is a five-minute loop; more cards would only add page weight nobody scrolls to.
const SITES = 30;
const near = rows('on_edge');
const sites = rows('over_limit').slice(0, SITES).flatMap((site, i) => [site, near[i]]);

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

// Copies the Relate engine and the snapshot export into public/, before dev and build.
import { cpSync, existsSync, rmSync } from 'node:fs';

const engine = 'node_modules/@relate/relate-wasm';
rmSync('public/relate', { recursive: true, force: true });
for (const file of ['relate.js', 'relate_bg.wasm', 'snippets']) cpSync(`${engine}/${file}`, `public/relate/${file}`, { recursive: true });

if (existsSync('../data/graph.json')) cpSync('../data/graph.json', 'public/graph.json');
else console.warn('sync: ../data/graph.json not found, the app starts without a snapshot');

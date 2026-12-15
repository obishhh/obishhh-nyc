// Lists every module a page loads in its HTML, so the browser fetches them all at once instead of finding each one
// only once the one importing it has arrived (nine rounds of that on a phone, before anything shows). Every page with
// a script has its list.
//
// Run after adding, removing or moving an import: node scripts/preloads.mjs. With --check, it only says whether the
// lists are out of date (and exits 1 if they are).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reachable } from './modules.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PAGES = [
  { page: 'index.html', entry: 'src/pages/home.js' },
  { page: 'admin/index.html', entry: 'admin/main.js' },
  { page: 'credits/index.html', entry: 'src/pages/credits.js' },
  { page: '404.html', entry: 'src/pages/missing.js' },
  { page: 'shrike/1/index.html', entry: 'src/pages/shrike.js' },
];
const START = '<!-- modules: written by scripts/preloads.mjs -->';
const END = '<!-- /modules -->';

// A page as it is, and as it should be with its list written in.
function listed({ page, entry }) {
  const file = join(ROOT, page);
  const html = readFileSync(file, 'utf8');
  const [before, rest] = html.split(START);
  const after = rest?.split(END)[1];
  if (after === undefined) throw new Error(`${page} needs ${START} … ${END} where the list goes`);
  // Everything the entry loads; the entry itself has its own script tag.
  const modules = reachable(ROOT, [entry]).filter((module) => module !== entry);
  const list = modules.map((module) => `  <link rel="modulepreload" href="/${module}">`).join('\n');
  return { page, file, html, next: `${before}${START}\n${list}\n  ${END}${after}`, count: modules.length };
}

const pages = PAGES.map(listed);
const stale = pages.filter(({ html, next }) => html !== next);

if (process.argv.includes('--check')) {
  console.log(stale.length
    ? `Module lists out of date in ${stale.map(({ page }) => page).join(', ')}: run node scripts/preloads.mjs.`
    : 'Module lists are up to date.');
  process.exit(stale.length ? 1 : 0);
}
for (const { page, file, next, count } of pages) {
  writeFileSync(file, next);
  console.log(`Listed ${count} modules in ${page}.`);
}

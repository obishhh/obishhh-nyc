// The site's cards, kept as files in src/data/: binder.json, deck.json and pokedex.json. Each is the list as the site
// shows it: only published cards, and a binder card still in the works as just its sealed picture and its art's credit.
//
// Always asked fresh: a kept copy could show an old binder.
async function ask(name) {
  const response = await fetch(`/src/data/${name}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${name} failed with ${response.status}`);
  return response.json();
}

// Asked as the page is read, before the rest of its code has arrived (see src/pages/early.js): the first to ask after
// gets that answer, and anyone after that asks again.
const early = new Map();
const used = new Set();

export function askEarly(name) {
  if (!used.has(name) && !early.has(name)) early.set(name, ask(name));
  return early.get(name) ?? null;
}

export function load(name) {
  used.add(name);
  const answer = early.get(name);
  early.delete(name);
  return answer ?? ask(name);
}

# obishhh.nyc

Source for [obishhh.nyc](https://obishhh.nyc), served by GitHub Pages from `main`.

The cards live in `src/data/`: `binder.json` (the binder, in order), `deck.json` (the deck box, newest first) and `pokedex.json`. Each holds only what the site shows. A binder card still in the works is just its sealed picture and its art’s credit; a deck card or Pokédex card that isn’t out yet isn’t in the file at all. Their photos are in `assets/uploads/`. While Shrike/1 has the front of the site, none of these are in the repo: they’re kept off the site, and `.gitignore` keeps them out.

Every page with a script lists every module it loads in its HTML, so they all download at once: the home page, the editor’s room, the credits and the 404 page. After adding, removing or moving an import, run `node scripts/preloads.mjs`. A push checks the lists are up to date (`.github/workflows/checks.yml`; `node scripts/preloads.mjs --check` does the same).

Each published deck card and article has a page of its own, so a link to it shows the card in a message: `d/<number>/` and `c/<slug>/`, drawn by `scripts/share-pages.mjs`. `.github/workflows/share-pages.yml` runs it and commits what changed; it’s paused to run by hand only for now. Leave `d/` and `c/` to it.

The energy notes’ paintings are made once, by `node scripts/energy-art.mjs [type …]`, into `assets/energy/`. Both scripts draw in a browser: `npm i --no-save playwright` first.

[Shrike/1](https://shrike1.org) has moved to its own site and repo (`obishhh/shrike1`); `/shrike/1/` here only forwards there. `src/pages/front.js` holds a switch, on for now, that gives it the front of the site: while it’s `true`, every other page sends its visitor there, the editor’s room included. Add `?binder` to an address to see the binder anyway. Set it to `false` to bring the binder back.

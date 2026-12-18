import { h } from '../lib/dom.js';

// What each card looks like at work: the real picture Shrike takes in, seen from above, scanned into squares like the
// title's, with what it picks out drawn over them in amber. All of it happened. People and companies are blocked out,
// and facilities are only roughly where they are.

const FONT = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const PACE = 1000 / 24;
// How much faster the scenes below play than the seconds they're written in.
const SPEED = 1.6;
// How many lights a square can be.
const STEPS = 7;
const BLOCK = '█';
const BONE = '232, 226, 210';
const AMBER = '240, 166, 58';
const NIGHT = '11, 12, 11';
// A square that isn't lit, solid enough to tell from the picture under it.
const UNLIT = '92, 89, 82';

const clamp = (value, low = 0, high = 1) => Math.min(Math.max(value, low), high);
// How far through a stretch of seconds it is, from 0 to 1.
const through = (seconds, from, to) => clamp((seconds - from) / (to - from));
// The same, setting off and stopping gently.
const smooth = (part) => part * part * (3 - 2 * part);
// The last of [from second, words] that has come round.
const said = (seconds, lines) => lines.findLast(([from]) => seconds >= from)[1];
const bar = (length) => BLOCK.repeat(length);

const loaded = new Map();
function load(file) {
  if (!loaded.has(file)) {
    const asked = file.endsWith('.json') ? data(file) : picture(file);
    asked.catch(() => loaded.delete(file)); // so it's asked for again next time
    loaded.set(file, asked);
  }
  return loaded.get(file);
}
async function data(file) {
  const answer = await fetch(`/assets/shrike/${file}`);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return answer.json();
}
async function picture(file) {
  const image = new Image();
  image.src = `/assets/shrike/${file}`;
  await image.decode();
  return createImageBitmap(image); // unpacked now, rather than the first time it's drawn
}

// A map of yes and no, one digit a point, as a picture to lay over another: all of it, or only round its edge.
function stencil(bits, size, colour, edge = false) {
  const canvas = h('canvas', { width: size, height: size });
  const pen = canvas.getContext('2d');
  pen.fillStyle = `rgb(${colour})`;
  const on = (x, y) => x >= 0 && y >= 0 && x < size && y < size && bits[y * size + x] === '1';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (on(x, y) && !(edge && on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) pen.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

// A picture as a block of squares `across` each way: how light each is, in a few steps from nearly nothing to bone.
// `range` is what counts as black and white, or else it's the picture's own darkest and lightest.
function squares(image, cut, across, range, dark) {
  const canvas = h('canvas', { width: across, height: across });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, ...cut, 0, 0, across, across);
  const dots = pen.getImageData(0, 0, across, across);
  const light = new Float32Array(across * across);
  for (let at = 0; at < light.length; at++) light[at] = 0.3 * dots.data[at * 4] + 0.59 * dots.data[at * 4 + 1] + 0.11 * dots.data[at * 4 + 2];
  const order = range ? [] : light.slice().sort();
  const [black, white] = range ?? [order[Math.floor(order.length * 0.02)], order[Math.floor(order.length * 0.985)]];
  const [red, green, blue] = BONE.split(', ').map(Number);
  light.forEach((each, at) => {
    const step = Math.round(clamp((each - black) / (white - black || 1)) ** dark * STEPS) / STEPS;
    dots.data.set([red, green, blue, 10 + step * 200], at * 4);
  });
  pen.putImageData(dots, 0, 0);
  return canvas;
}
// A stencil in those squares: each one all there, or not.
function stamp(image, across) {
  const canvas = h('canvas', { width: across, height: across });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0, across, across);
  const dots = pen.getImageData(0, 0, across, across);
  for (let at = 3; at < dots.data.length; at += 4) dots.data[at] = dots.data[at] > 90 ? 255 : 0;
  pen.putImageData(dots, 0, 0);
  return canvas;
}

// A grey picture as one colour, stronger where it was lighter and clear where it was black. `range` is what counts as
// black and white, and `most` how strong the lightest gets.
function toned(image, colour, [black, white] = [10, 165], most = 240) {
  const canvas = h('canvas', { width: image.width, height: image.height });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const dots = pen.getImageData(0, 0, image.width, image.height);
  const [red, green, blue] = colour.split(', ').map(Number);
  for (let at = 0; at < dots.data.length; at += 4) {
    const light = dots.data[at];
    const step = Math.round(clamp((light - black) / (white - black)) ** 1.1 * STEPS) / STEPS;
    dots.data.set([red, green, blue, light > 4 ? 40 + step * (most - 40) : 0], at);
  }
  pen.putImageData(dots, 0, 0);
  return canvas;
}

// Gets a scene's pictures in and worked out, once, so it's there the moment it's shown.
const prepared = new Map();
export function prepare(name) {
  if (!prepared.has(name)) {
    const { files, ready } = SCENES[name];
    const made = Promise.all([Promise.all(files.map(load)), document.fonts.load(`500 10px ${FONT}`)]).then(([all]) => ready(all));
    made.catch(() => prepared.delete(name)); // so it's tried again next time
    prepared.set(name, made);
  }
  return prepared.get(name);
}

// Gets a scene's files in and no more. Working them out holds the page up a moment, so that waits till nothing's moving.
export function fetched(name) {
  return Promise.all(SCENES[name].files.map(load));
}

// Only those of a picture's squares that are light in a stencil, on black.
function inside(scanned, { image, cut }, across) {
  const canvas = h('canvas', { width: across, height: across });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, ...cut, 0, 0, across, across);
  const dots = pen.getImageData(0, 0, across, across);
  for (let at = 0; at < dots.data.length; at += 4) dots.data.set([11, 12, 11, dots.data[at] > 127 ? 255 : 0], at);
  pen.putImageData(dots, 0, 0);
  pen.globalCompositeOperation = 'source-atop';
  pen.drawImage(scanned, 0, 0);
  return canvas;
}

const SCENES = {
  // How the infrared picture is made. The photo comes apart into two of the bands the satellite records, red and
  // near-infrared, which are near enough opposites; one taken from the other leaves living trees glowing. A year on
  // the glow has faded in places; the plan that's allowed goes over it, and the dark patches outside are the question.
  Forests: {
    files: ['forest-before.webp', 'forest-bands.webp', 'forest-green.webp', 'forest.json'],
    lasts: 22,
    // What's worked out the first time it's drawn, done before it starts.
    warm: [3, 9, 13, 21],
    label: 'A satellite image of a forest comes apart into two pictures: one in red light, where trees are dark and bare ground bright, and one in near-infrared, where trees are bright. The two come together and, one subtracted from the other, living trees glow. A year later the glow has faded in places. Three of the dark patches are outside the approved logging plan and under no other permit: 3 hectares.',
    credit: 'Real images, summer 2025 and 2026. Contains modified Copernicus Sentinel data.',
    ready: ([photo, bands, green, { size, plan, gone, flag, ...facts }]) => ({
      photo,
      bands,
      size,
      facts,
      glow: toned(green, AMBER, [70, 245], 215),
      plan: stencil(plan, size, BONE, true),
      flag: stencil(flag, size, BONE),
    }),
    draw(view, { photo, bands, glow, size, facts, plan, flag }, seconds) {
      const between = (from, to, share) => from.map((each, at) => each + (to[at] - each) * share);
      const WHOLE = [0, 0, 1, 1];
      const MIDDLE = [0.2725, 0.27, 0.455, 0.455];
      const shown = through(seconds, 1.6, 2.2);
      const apart = smooth(through(seconds, 1.6, 3));
      const joined = smooth(through(seconds, 7, 8));
      const solved = through(seconds, 7.4, 8.2);
      const grown = smooth(through(seconds, 9.6, 10.8));
      const later = smooth(through(seconds, 12, 14.2));
      const planned = through(seconds, 15, 15.8);
      const asked = through(seconds, 17.2, 18);
      view.picture(photo);
      view.shade(0.88 * through(seconds, 1.6, 2.4));
      // The two bands, out of the photo and to either side, then back together.
      const named = through(seconds, 2.8, 3.4) * (1 - through(seconds, 6.6, 7));
      if (solved < 1) {
        for (const [row, left, name] of [[0, 0.03, 'RED LIGHT'], [1, 0.515, 'NEAR-INFRARED']]) {
          const at = between(between(WHOLE, [left, 0.27, 0.455, 0.455], apart), MIDDLE, joined);
          view.picture(bands, { cut: [0, row * size, size, size], at, strong: shown * (row ? 1 - 0.5 * joined : 1) });
          view.brackets(at, { strong: shown * apart * (1 - solved) });
          view.label(left, 0.745, name, { strong: named });
        }
      }
      // One taken from the other.
      const answer = between(MIDDLE, WHOLE, grown);
      view.picture(glow, { cut: [0, 0, size, size], at: answer, back: true, strong: solved });
      if (solved && grown < 1) view.brackets(answer, { strong: solved * (1 - grown), amber: true });
      view.label(0.2725, 0.745, 'NEAR-INFRARED MINUS RED', { strong: through(seconds, 7.8, 8.2) * (1 - through(seconds, 9.3, 9.6)) });
      view.picture(glow, { cut: [0, size, size, size], back: true, strong: later });
      if (grown === 1) view.gaps();
      view.shade(0.5 * asked);
      view.marks('plan', plan, 0.9 * planned);
      view.marks('flag', flag, asked * (0.85 + 0.15 * Math.cos(seconds * 4)));
      for (const box of facts.boxes) view.brackets(box, { strong: asked });
      view.label(0.03, 0.035, later < 0.5 ? 'SUMMER 2025' : 'SUMMER 2026');
      view.label(0.03, 0.94, `■ ${facts.hectares.toFixed(1)} HECTARES, NO PERMIT`, { strong: through(seconds, 19.2, 19.8) });
    },
    says: (seconds, { facts }) => said(seconds, [
      [0, 'A forest from space, last summer.'],
      [1.6, 'The satellite records each band of light on its own, including ones we can’t see.'],
      [4, 'Leaves soak up red light and bounce back near-infrared. Bare ground doesn’t.'],
      [7, 'Subtract one from the other, and living trees glow.'],
      [12, 'A year later, the glow has faded in places. Those trees are gone.'],
      [15, 'The outlines are where logging was approved.'],
      [17.2, `${facts.patches} dark patches are outside them, and no other permit explains them.`],
      [19.2, `${facts.hectares} hectares in all. Shrike asks the state about them.`],
    ]),
  },

  // One pass of a radar satellite: the ships in it, which said they were there, and where the other one was.
  Oceans: {
    files: ['sea.webp', 'ships.webp', 'sea.json'],
    lasts: 20,
    warm: [3.3],
    label: 'A satellite radar picture of the Mendocino coast with two ships. One broadcasts its position. The other does not, and is inside a marine sanctuary, 5 km from a seabird colony.',
    credit: 'One real pass, October 2026. Contains modified Copernicus Sentinel data. Ships from Global Fishing Watch.',
    ready: ([sea, ships, places]) => ({ sea, ships, ...places }),
    draw(view, { sea, ships, sanctuary, dark, known, colony }, seconds) {
      const sorted = through(seconds, 7, 7.6);
      const lined = through(seconds, 10, 11);
      const near = through(seconds, 13.2, 13.9);
      view.picture(sea);
      view.scan('sea', sea, through(seconds, 1.8, 3.2), { dark: 1.5 });
      view.shade(0.35 * sorted);
      if (lined) {
        for (const ring of sanctuary) view.area([ring], 0.16 * lined);
        view.gaps();
        for (const ring of sanctuary) view.line(ring, { strong: 0.8 * lined, amber: true });
        view.label(0.03, 0.235, 'MARINE SANCTUARY', { strong: lined, amber: true });
      }

      // Each ship, and the radar's own picture of it up close: a square round it comes away and grows.
      [[known, 1, 0.04], [dark, 0, 0.31]].forEach(([spot, at, left], order) => {
        const from = 3.6 + order * 1.2;
        const seen = through(seconds, from, from + 0.3);
        if (!seen) return;
        const silent = at === 0 && sorted > 0;
        const strong = seen * (silent ? 1 : 1 - 0.45 * sorted);
        const grown = smooth(through(seconds, from + 0.4, from + 1.4));
        const there = [spot[0] - 0.024, spot[1] - 0.024, 0.048, 0.048];
        const here = [left, 0.67, 0.23, 0.23].map((to, each) => there[each] + (to - there[each]) * grown);
        view.cell(spot, 2, { strong: strong * (silent ? 0.7 + 0.3 * Math.cos(seconds * 5) : 1), amber: silent });
        if (silent) view.brackets(there, { strong: sorted, amber: true });
        view.picture(ships, { strong: seen, cut: [at * 200 + 50, 50, 100, 100], at: here, sharp: true });
        view.brackets(here, { strong, amber: silent });
        view.label(left, 0.915, at ? 'BROADCASTING' : 'NO BROADCAST', { strong: sorted * strong, amber: silent });
      });

      if (near) {
        view.line([dark, colony], { strong: near, amber: true });
        view.cell(colony, 2, { strong: near });
        view.label(colony[0] + 0.02, colony[1] - 0.105, 'ANCHOR BAY', { strong: near });
        view.label(colony[0] + 0.02, colony[1] - 0.068, 'SEABIRD COLONY', { strong: near });
        view.label(dark[0] + 0.035, dark[1] + 0.02, '5 KM', { strong: near, amber: true });
      }
    },
    says: (seconds) => said(seconds, [
      [0, 'The Mendocino coast, on satellite radar. It sees through cloud and dark.'],
      [3.6, 'Steel hulls bounce the beam back, so ships show up bright.'],
      [7, 'Each is checked against the positions ships broadcast. One matches. The other doesn’t.'],
      [10, 'And it’s inside a marine sanctuary.'],
      [13.2, 'It’s 5 km from the Anchor Bay seabird colony.'],
      [16.8, 'So Shrike reports it to the sanctuary.'],
    ]),
  },

  // Weather radar through one evening: a storm, then something else all round it. Which is rain, and of the rest,
  // layer by layer up the sky, which is flying and which only drifting.
  Skies: {
    files: ['night.webp', 'night-rain.webp', 'night-near.webp', 'night-layers.webp', 'night.json'],
    lasts: 31,
    label: 'Weather radar on a September evening. One rainstorm before sunset, then the whole sky fills. Up close the storm’s echoes all match and the rest don’t, so the rest is alive. The sky is split into 15 layers by height. Nine fly faster than the wind there, so they are birds: 373 over each square kilometer. Six only drift, and are left out. Before sunset all of them only drifted.',
    credit: 'Real scans from one radar in the Midwest, September 2026. NOAA. Winds from Open-Meteo. Some insects and bats are still counted.',
    ready: ([strip, rain, near, layers, night]) => ({ strip, rain, near, night, flying: toned(layers, AMBER), drifting: toned(layers, BONE) }),
    // The evening runs till the sky has filled, waits while that's told from the rain, and runs on two hours.
    at: ({ frames, sorted }, seconds) => sorted * through(seconds, 3.4, 6.8) + (frames.length - 1 - sorted) * through(seconds, 14.2, 16.4),
    draw(view, { strip, rain, near, night, flying, drifting }, seconds) {
      const { frames, sorted, layers } = night;
      const point = this.at(night, seconds);
      const now = Math.floor(point);
      const next = Math.min(now + 1, frames.length - 1);
      const scanned = through(seconds, 7, 8);
      const told = through(seconds, 12.2, 13);
      const wide = 0.9;
      const at = view.snap([(1 - wide) / 2, 0, wide, wide]);
      const on = ([x, y]) => [at[0] + x * at[2], at[1] + y * at[3]];
      const cut = (frame, size = 400) => [0, frame * size, size, size];
      view.picture(strip, { cut: cut(now), at, round: true });
      view.picture(strip, { cut: cut(next), at, strong: point - now, round: true });
      view.scan(`night${now}`, strip, scanned, { cut: cut(now), at, round: true, range: [10, 165], dark: 1.1, tint: told, but: { image: rain, cut: cut(now, 200) } });

      // The sky by height. The round picture tips over to lie flat, and comes apart into the layers it's made of.
      const tipped = smooth(through(seconds, 16.6, 17.7)) * (1 - smooth(through(seconds, 25.8, 26.7)));
      const apart = smooth(through(seconds, 17.7, 18.9)) * (1 - smooth(through(seconds, 24.8, 25.8)));
      const dark = smooth(through(seconds, 20.8, 21.8));
      const judged = through(seconds, 22.4, 23);
      const dropped = through(seconds, 24, 24.6);
      const read = through(seconds, 19.2, 19.6) * clamp(apart * 4) * (1 - through(seconds, 24.4, 24.8));
      const between = (from, to) => from + (to - from) * tipped;
      const lying = { centre: [between(0.5, 0.36), between(at[1] + at[3] / 2, 0.8)], wide: between(at[2], 0.64), flat: between(1, 0.24) };
      const rise = 0.043;
      if (tipped) {
        view.keep('sky', at);
        view.shade(1);
        view.plate('sky', { ...lying, strong: 1 - apart });
        layers.forEach((layer, each) => {
          const centre = [lying.centre[0], lying.centre[1] - each * rise * apart];
          const there = clamp(apart * 4) * (layer.flying ? 1 : 1 - dropped);
          const part = { cut: [0, each * 96, 96, 96], centre, wide: lying.wide, flat: lying.flat, sharp: true };
          view.plate(flying, { ...part, strong: there * (layer.flying ? 1 : 1 - judged), back: 0.9 * there, reach: layer.reach });
          if (!layer.flying) view.plate(drifting, { ...part, strong: there * judged * 0.6 });

          // How fast it's going once the wind there is taken away.
          const speed = (layer.early ?? 0) + (layer.air - (layer.early ?? 0)) * dark;
          if (read) view.bar([0.73, centre[1] - 0.007, 0.02 * speed * through(seconds, 19.2 + each * 0.05, 19.5 + each * 0.05), 0.014], { strong: read * (layer.flying ? 1 : 1 - 0.5 * judged), amber: layer.flying && judged > 0.5 });
        });
        if (read) {
          const top = lying.centre[1] - 14 * rise;
          view.line([[0.83, top - 0.03], [0.83, lying.centre[1] + 0.03]], { strong: 0.5 * read });
          view.label(1, 0.035, 'SPEED WITHOUT THE WIND', { strong: read });
          view.label(1, 0.075, `AT ${clock(frames.at(dark < 0.5 ? 0 : -1).at)}`, { strong: 0.7 * read });
          view.label(0.8, lying.centre[1] + 0.045, '5 M/S', { strong: read });
          view.label(0.02, top - 0.012, '3 KM UP', { strong: read });
          view.label(0.02, lying.centre[1] - 0.012, 'GROUND', { strong: read });
          view.label(1, lying.centre[1] - 4 * rise - 0.012, 'FLYING', { strong: read * judged, amber: true });
          view.label(1, lying.centre[1] - 11.5 * rise - 0.012, 'DRIFTING', { strong: read * judged * (1 - dropped) });
        }
      }

      // To begin with: where the radar is.
      const named = through(seconds, 0.5, 1) * (1 - through(seconds, 3, 3.4));
      if (named) {
        view.cell(on([0.5, 0.5]), 2, { strong: named });
        view.label(at[0] + 0.5 * at[2] + 0.02, at[1] + 0.5 * at[3] - 0.015, 'RADAR', { strong: named });
      }

      // The two of them up close: a square is picked out of each, comes away and grows, and turns from how strong its
      // echoes are into how alike they are.
      const away = 1 - through(seconds, 13.8, 14.2);
      [['rain', 0, 0.73, 8.2, 'RAIN: UNIFORM'], ['birds', 1, 0.04, 10.6, 'BIOLOGICAL: NON-UNIFORM']].forEach(([which, order, left, from, words]) => {
        const strong = through(seconds, from, from + 0.3) * away;
        if (!strong) return;
        const amber = which === 'birds';
        const [x, y, across] = night.near[which];
        const grown = smooth(through(seconds, from + 0.5, from + 1.5));
        const turned = through(seconds, from + 1, from + 1.7);
        const there = [...on([x, y]), across * at[2], across * at[3]];
        const here = [left, 0.71, 0.23, 0.23].map((to, each) => there[each] + (to - there[each]) * grown);
        if (grown) {
          view.picture(strip, { strong, cut: [x * 400, (now + y) * 400, 24, 24], at: here, sharp: true });
          view.picture(near, { strong: strong * turned, cut: [order * 24, 0, 24, 24], at: here, sharp: true });
        }
        view.brackets(here, { strong, amber });
        view.label(left, 0.955, words, { strong: strong * turned, amber });
      });

      const scan = Math.round(point);
      view.label(0.03, 0.035, clock(frames[scan].at));
      view.label(0.03, 0.075, scan < SUNSET ? 'STILL LIGHT' : 'AFTER SUNSET', { strong: 0.7 });
      const counted = through(seconds, 26.9, 27.5);
      if (counted) {
        view.label(0.03, 0.9, `■ ${frames.at(-1).birds} BIRDS`, { strong: counted, amber: true });
        view.label(0.03, 0.94, '  OVER EACH SQUARE KILOMETER', { strong: counted, amber: true });
        view.label(1, 0.94, '■ RAIN', { strong: counted });
      }
    },
    says: (seconds, { night }) => said(seconds, [
      [0, 'The view from a weather radar, before sunset.'],
      [3.4, 'Then it gets dark, and something fills the whole sky.'],
      [6.8, 'More rain? Shrike looks closer.'],
      [8.6, 'Raindrops are all alike, so their echoes come back uniform.'],
      [11, 'These echoes don’t match one another. They’re alive: birds, or insects.'],
      [14.2, 'Which? It watches for two more hours.'],
      [16.6, `Then it rebuilds the sky as ${night.layers.length} layers, each 200 meters deep.`],
      [19.2, 'From each layer it takes away the wind. Before sunset nothing beat it: insects, drifting.'],
      [20.8, `After dark the lowest ${night.layers.filter((layer) => layer.flying).length} fly faster than the wind. Those are birds.`],
      [24, 'The layers that only drift are dropped.'],
      [26.9, `What’s left is birds: ${night.frames.at(-1).birds} over every square kilometer. A big night, so Shrike asks buildings to go dark.`],
    ]),
  },

  // The sign-in sheet for one meeting.
  Lobbyists: {
    files: ['house.webp'],
    lasts: 16,
    label: 'The White House from above, and the public record of one meeting, names blocked out, with who asked for it picked out.',
    credit: 'A real meeting record, names blocked out. Aerial photo: USDA, 2025.',
    ready: ([house]) => ({ house }),
    draw(view, { house }, seconds) {
      view.picture(house);
      view.scan('house', house, through(seconds, 1.2, 2.4));
      view.shade(0.5 * through(seconds, 2.4, 3));
      const name = (first, last) => `  ${bar(first)} ${bar(last)}`.padEnd(21);
      view.page([
        [['MEETING RECORD', 0.6]],
        [],
        [['RULE      ', 0.6], ['Listing endangered species', 0.95]],
        [['          and designating ', 0.95], ['critical habitat', 0.95, 5]],
        [['STATUS    ', 0.6], ['Proposed', 0.95]],
        [['ASKED BY  ', 0.6], [`${bar(8)} ${bar(9)} `, 0.6, 8], ['oil industry', 0.95, 8]],
        [],
        [['IN THE ROOM', 0.6]],
        ...[[4, 7], [9, 7], [5, 7], [4, 8]].map(([first, last]) => [[name(first, last), 0.6, 10.5], ['oil industry', 0.95, 10.5]]),
        ...[[6, 9], [4, 6], [5, 5]].map(([first, last]) => [[name(first, last), 0.4], ['government', 0.6]]),
        [['  and 9 more from government', 0.6]],
      ], seconds - 2.4);
    },
    says: (seconds) => said(seconds, [
      [0, 'Anyone can ask to discuss a coming rule here.'],
      [2.6, 'Every meeting goes in a public log.'],
      [5, 'Shrike looks for rules that affect birds.'],
      [8, 'Then who asked for the meeting.'],
      [10.5, 'And who was in the room. Reporters get all of it.'],
    ]),
  },

  // One city's facilities, each a block of the last twelve quarters: lit for the ones it was in violation.
  Polluters: {
    files: ['city.webp', 'city.json'],
    lasts: 16,
    label: 'Washington from space, with fifteen facilities marked. Each was in violation for at least a year of the last three, with no formal action against it.',
    credit: 'Real EPA records, December 2026. Spots are approximate. Contains modified Copernicus Sentinel data.',
    ready: ([city, { places }]) => ({ city, places }),
    draw(view, { city, places }, seconds) {
      const unpunished = through(seconds, 9.4, 10);
      view.picture(city);
      view.scan('city', city, through(seconds, 1.2, 2.4));
      view.shade(0.5 * through(seconds, 2.4, 3));
      places.forEach(([x, y, quarters], at) => {
        const shown = through(seconds, 2.6 + at * 0.08, 2.9 + at * 0.08);
        if (shown) view.tally([x, y], 12, (each) => each < quarters && seconds > 4.8 + each * 0.28 + at * 0.02, shown);
      });
      if (unpunished) view.label(0.03, 0.035, 'FORMAL ACTIONS: 0', { strong: unpunished, amber: true });
    },
    says: (seconds) => said(seconds, [
      [0, 'Washington, from space.'],
      [2.6, 'Each block is a facility on Shrike’s list.'],
      [4.8, 'Each square is three months. Amber means it was in violation.'],
      [9.4, 'Formal actions against them in five years: none.'],
      [12.4, 'So it asks the regulator why.'],
    ]),
  },

  // The land a proposal is about, what the proposal says, and the clock it starts.
  Laws: {
    files: ['owl.webp', 'owl.json'],
    lasts: 18,
    label: 'A forest from space with the northern spotted owl’s protected habitat outlined, a real proposal to shrink it, and the 45 days there are to ask for a hearing.',
    credit: 'A real proposal from 2020, shortened. Today’s boundaries. The clock is an example. Contains modified Copernicus Sentinel data.',
    ready: ([forest, { habitat }]) => ({ forest, habitat }),
    draw(view, { forest, habitat }, seconds) {
      const outlined = through(seconds, 3.2, 4);
      const read = through(seconds, 6.5, 7.2);
      view.picture(forest);
      view.scan('forest', forest, through(seconds, 1.8, 3));
      view.shade(0.3 * outlined + 0.25 * read);
      view.area(habitat, 0.22 * outlined * (1 - 0.5 * read));
      if (outlined) view.gaps();
      for (const ring of habitat) view.line(ring, { strong: 0.9 * outlined * (1 - 0.6 * read), amber: true });
      if (outlined) view.label(0.03, 0.035, 'OWL HABITAT', { strong: outlined, amber: true });
      if (!read) return;
      const days = 45 - Math.round(through(seconds, 11.5, 14) * 9);
      const clock = seconds > 10.5;
      view.page([
        ...PROPOSAL,
        [],
        [],
        clock ? [[`${days} DAYS LEFT TO ASK FOR A HEARING`, 0.95]] : [],
        clock ? [['|'.repeat(days), 0.9], ['.'.repeat(45 - days), 0.4]] : [],
        [],
        seconds > 14.2 ? [['> HEARING REQUESTED', 1, 0]] : [],
      ], seconds - 6.5, { wide: 45, quick: true });
    },
    says: (seconds) => said(seconds, [
      [0, 'Forest in the Northwest, from space.'],
      [3.2, 'Outlined: protected habitat for the northern spotted owl.'],
      [6.5, 'Here’s a proposal that would shrink it.'],
      [10.5, 'That starts a clock: 45 days to ask for a hearing.'],
      [14.2, 'Asked in time, they have to hold one.'],
    ]),
  },
};

// The scan the sun sets before, in the evening above, and the time of one where that radar is.
const SUNSET = 4;
const clock = (at) => new Date(at).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
const PROPOSAL = [
  [['…we propose to revise the species’', 0.8]],
  [['designated critical habitat by ', 0.8], ['newly', 0.8, 2]],
  [['excluding approximately 204,653 acres', 0.8, 2], ['…', 0.8]],
];

// The screen they're drawn on, and the line under it that says what's happening. Each plays once and stays on how it
// ends; `onPlay` hears how far through it is, from 0 to 1.
export function shrikeScene({ onPlay } = {}) {
  const canvas = h('canvas', { class: 'shrike__scene-screen', role: 'img' });
  const says = h('p', { class: 'shrike__scene-says' });
  const credit = h('p', { class: 'shrike__scene-credit' });
  const figure = h('figure', { class: 'shrike__scene' }, canvas, h('figcaption', {}, says, credit));
  const pen = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let scene = null;
  let ready = null;
  let began = 0;
  let drawn = 0;
  // How far into the scene what's up is.
  let painted = 0;
  let frame = 0;
  // Counts up each time a scene is asked for or put away, so one that loads late knows it's not wanted.
  let asked = 0;
  let side = 1;
  let fitted = {};
  // The squares pictures are scanned into: how big each is, how many across, and the gap between.
  let cell = 3;
  let cells = 1;
  const scans = new Map();

  const ink = (strong, amber) => `rgba(${amber ? AMBER : BONE}, ${clamp(strong).toFixed(3)})`;
  const trace = (points) => points.forEach(([x, y], at) => (at ? pen.lineTo(x * side, y * side) : pen.moveTo(x * side, y * side)));
  const typeface = (size) => {
    pen.font = `500 ${size}px ${FONT}`;
    return pen.measureText('M').width;
  };

  // Everything is placed from 0 to 1, across and down.
  const view = {
    // A picture, or a `cut` of one, filling the screen or only `at` part of it, or only `upTo` some way down, or `round`,
    // or with black at its `back`.
    picture(image, { strong = 1, cut = [0, 0, image.width, image.height], at = [0, 0, 1, 1], upTo = 1, sharp = false, round = false, back = false } = {}) {
      if (strong <= 0 || upTo <= 0) return;
      const [x, y, wide, high] = cut;
      const [left, top, across, down] = at;
      pen.save();
      // On black, where the picture has gaps in it.
      if (back) {
        pen.fillStyle = `rgba(${NIGHT}, ${clamp(strong)})`;
        pen.fillRect(left * side, top * side, across * side, down * side * upTo);
      }
      if (round) {
        pen.beginPath();
        pen.arc((left + across / 2) * side, (top + down / 2) * side, (across / 2) * side, 0, Math.PI * 2);
        pen.clip();
      }
      pen.globalAlpha = clamp(strong);
      pen.imageSmoothingEnabled = !sharp;
      pen.drawImage(image, x, y, wide, high * upTo, left * side, top * side, across * side, down * side * upTo);
      pen.restore();
    },
    // Holds on to what's drawn in one part of the screen, under a name, to draw again some other way.
    keep(name, part) {
      if (scans.has(name)) return;
      const [left, top, wide, high] = part.map((each) => Math.round((each * side * canvas.width) / side));
      const copy = h('canvas', { width: wide, height: high });
      copy.getContext('2d').drawImage(canvas, left, top, wide, high, 0, 0, wide, high);
      scans.set(name, copy);
    },
    // A round picture seen from one side: `flat` is how far it's tipped, from 1 (face on) to 0 (edge on). `back` darkens
    // what's behind it, out to `reach` of its width.
    plate(what, { cut, centre, wide, flat, strong = 1, sharp = false, back = 0, reach = 1 }) {
      const image = typeof what === 'string' ? scans.get(what) : what;
      const [x, y] = [centre[0] * side, centre[1] * side];
      const [across, down] = [(wide / 2) * side, (wide / 2) * side * flat];
      if (back > 0) {
        pen.beginPath();
        pen.ellipse(x, y, across * reach, down * reach, 0, 0, Math.PI * 2);
        pen.fillStyle = `rgba(${NIGHT}, ${clamp(back)})`;
        pen.fill();
      }
      if (strong <= 0) return;
      pen.save();
      pen.beginPath();
      pen.ellipse(x, y, across, down, 0, 0, Math.PI * 2);
      pen.clip();
      pen.globalAlpha = clamp(strong);
      pen.imageSmoothingEnabled = !sharp;
      pen.drawImage(image, ...(cut ?? [0, 0, image.width, image.height]), x - across, y - down, across * 2, down * 2);
      pen.restore();
    },
    // A plain block.
    bar([left, top, wide, high], { strong = 1, amber = false } = {}) {
      pen.fillStyle = ink(strong, amber);
      pen.fillRect(left * side, top * side, wide * side, high * side);
    },
    // Turns down what's there, so what goes over it reads.
    shade(strong) {
      pen.fillStyle = `rgba(${NIGHT}, ${strong})`;
      pen.fillRect(0, 0, side, side);
    },
    // The nearest whole squares to a part of the screen.
    snap: (part) => part.map((each) => Math.round(each * cells) / cells),
    // The line a scan has got to.
    edge(down) {
      if (down > 0 && down < 1) this.line([[0, down], [1, down]], { strong: 0.9, amber: true });
    },
    // A picture turned into squares, as far down as `upTo`.
    scan(name, image, upTo, { cut = [0, 0, image.width, image.height], at = [0, 0, 1, 1], round = false, range, dark = 1.15, tint = 0, but } = {}) {
      if (upTo <= 0) return;
      const across = Math.round(at[2] * cells);
      if (!scans.has(name)) scans.set(name, squares(image, cut, across, range, dark));
      const rows = Math.round(upTo * across);
      const down = rows / across;
      pen.save();
      pen.beginPath();
      if (round) pen.arc((at[0] + at[2] / 2) * side, (at[1] + at[3] / 2) * side, (at[2] / 2) * side, 0, Math.PI * 2);
      else pen.rect(0, 0, side, side);
      pen.clip();
      pen.fillStyle = `rgb(${NIGHT})`;
      pen.fillRect(at[0] * side, at[1] * side, at[2] * side, at[3] * side * down);
      if (rows) pen.drawImage(scans.get(name), 0, 0, across, rows, ...blurless(at[0], at[1], at[2], at[3] * down));
      if (tint) {
        pen.globalCompositeOperation = 'multiply';
        pen.fillStyle = ink(tint, true);
        pen.fillRect(at[0] * side, at[1] * side, at[2] * side, at[3] * side * down);
        pen.globalCompositeOperation = 'source-over';
        // All `but` what's in this stencil, which keeps its own colour.
        if (but) {
          const kept = `${name} but`;
          if (!scans.has(kept)) scans.set(kept, inside(scans.get(name), but, across));
          pen.globalAlpha = tint;
          pen.drawImage(scans.get(kept), 0, 0, across, rows, ...blurless(at[0], at[1], at[2], at[3] * down));
          pen.globalAlpha = 1;
        }
      }
      this.gaps([at[0], at[1], at[2], at[3] * down]);
      pen.restore();
      if (upTo < 1) this.line([[at[0], at[1] + at[3] * upTo], [at[0] + at[2], at[1] + at[3] * upTo]], { strong: 0.9, amber: true });
    },
    // A stencil, in the same squares, as far down as `upTo`.
    marks(name, image, strong, upTo = 1) {
      const rows = Math.round(clamp(upTo) * cells);
      if (strong <= 0 || !rows) return;
      if (!scans.has(name)) scans.set(name, stamp(image, cells));
      pen.globalAlpha = clamp(strong);
      pen.drawImage(scans.get(name), 0, 0, cells, rows, ...blurless(0, 0, 1, rows / cells));
      pen.globalAlpha = 1;
      this.gaps();
    },
    // What keeps the squares apart.
    gaps([left, top, wide, high] = [0, 0, 1, 1]) {
      const thin = cell / 3;
      const part = [left, top, left + wide, top + high].map((each) => Math.round(each * cells));
      pen.fillStyle = `rgb(${NIGHT})`;
      for (let col = part[0]; col < part[2]; col++) pen.fillRect((col + 1) * cell - thin, part[1] * cell, thin, (part[3] - part[1]) * cell);
      for (let row = part[1]; row < part[3]; row++) pen.fillRect(part[0] * cell, (row + 1) * cell - thin, (part[2] - part[0]) * cell, thin);
    },
    // One big square, `size` of them across, round a spot.
    cell([x, y], size, { strong = 1, amber = false } = {}) {
      const from = (each) => (Math.round(each * cells) - size / 2) * cell;
      pen.fillStyle = ink(strong, amber);
      pen.fillRect(from(x), from(y), size * cell, size * cell);
    },
    // A block of squares round a spot, four across, some of them lit.
    tally([x, y], count, lit, strong) {
      const each = side < 480 ? 4 : 6;
      const wide = each * 4 - 1;
      const high = each * Math.ceil(count / 4) - 1;
      const left = Math.round(x * side - wide / 2);
      const top = Math.round(y * side - high / 2);
      for (let at = 0; at < count; at++) {
        pen.fillStyle = lit(at) ? ink(1, true) : `rgba(${UNLIT}, ${strong})`;
        pen.fillRect(left + (at % 4) * each, top + Math.floor(at / 4) * each, each - 1, each - 1);
      }
      this.brackets([(left - 5) / side, (top - 5) / side, (wide + 10) / side, (high + 10) / side], { strong: 0.6 * strong, along: 4 });
    },
    // Where a corner of those below is drawn.
    corner: (x, y) => [x, y].map((each) => (Math.round(each * side) + 0.5) / side),
    // Corners only, like the Specs button's.
    brackets([left, top, wide, high], { strong = 1, amber = false, along = 7 } = {}) {
      const [x, y, toX, toY] = [left, top, left + wide, top + high].map((each) => Math.round(each * side) + 0.5);
      pen.beginPath();
      for (const [cornerX, way] of [[x, 1], [toX, -1]]) {
        for (const [cornerY, down] of [[y, 1], [toY, -1]]) {
          pen.moveTo(cornerX + way * along, cornerY);
          pen.lineTo(cornerX, cornerY);
          pen.lineTo(cornerX, cornerY + down * along);
        }
      }
      pen.strokeStyle = ink(strong, amber);
      pen.lineWidth = 1;
      pen.stroke();
    },
    // One ring, or many with holes in them.
    area(rings, strong) {
      if (!strong) return;
      pen.beginPath();
      rings.forEach(trace);
      pen.fillStyle = ink(strong, true);
      pen.fill('evenodd');
    },
    line(points, { strong = 1, amber = false } = {}) {
      if (!strong) return;
      pen.beginPath();
      trace(points);
      pen.strokeStyle = ink(strong, amber);
      pen.lineWidth = 1;
      pen.stroke();
    },
    // A few words on a dark strip, kept inside the picture.
    label(x, y, words, { strong = 1, amber = false } = {}) {
      const size = side < 480 ? 9 : 11;
      const wide = typeface(size) * words.length + 10;
      const left = clamp(x * side, 0, side - wide);
      pen.fillStyle = `rgba(${NIGHT}, ${0.88 * strong})`;
      pen.fillRect(left, y * side, wide, size + 8);
      pen.fillStyle = ink(strong, amber);
      pen.fillText(words, left + 5, y * side + size + 2.5);
    },
    // A typed page: lines of [words, how strong, when it's picked out], `wide` letters across.
    page(lines, seconds, { wide = 44, quick = false } = {}) {
      if (seconds <= 0) return;
      const size = Math.min((side * 0.9) / (wide * 0.6), 14);
      const letter = typeface(size);
      const leading = size * 1.75;
      const left = (side - wide * letter) / 2;
      const top = (side - lines.length * leading) / 2 + size;
      pen.fillStyle = `rgba(${NIGHT}, ${0.72 * through(seconds, 0, 0.5)})`;
      pen.fillRect(left - size * 1.5, top - size * 2.6, wide * letter + size * 3, lines.length * leading + size * 3);
      this.brackets([(left - size * 1.5) / side, (top - size * 2.6) / side, (wide * letter + size * 3) / side, (lines.length * leading + size * 3) / side], { strong: 0.62 * through(seconds, 0, 0.5) });
      lines.forEach((line, at) => {
        let col = 0;
        const typed = quick ? (seconds - at * 0.5) * 70 : (seconds - at * 0.12) * 48;
        for (const [words, strong, from] of line) {
          const caught = from !== undefined && seconds >= from - (quick ? 0 : 2.4);
          pen.fillStyle = ink(caught ? 1 : strong, caught);
          pen.fillText(words.slice(0, Math.max(Math.floor(typed - col), 0)), left + col * letter, top + at * leading);
          col += words.length;
        }
      });
    },
  };

  // Where to draw squares so none of them blurs into the next.
  function blurless(left, top, wide, high) {
    pen.imageSmoothingEnabled = false;
    return [left * side, top * side, wide * side, high * side];
  }

  function measure() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    const room = figure.getBoundingClientRect().width;
    // Setting a canvas's size wipes it, so only when it's changed.
    if (!room || (room === fitted.room && scale === fitted.scale)) return;
    fitted = { room, scale };
    cell = room < 480 ? 2 : 3;
    cells = Math.floor(room / cell);
    side = cells * cell;
    scans.clear();
    canvas.style.width = `${side}px`;
    canvas.width = Math.round(side * scale);
    canvas.height = Math.round(side * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function paint(seconds) {
    painted = seconds;
    pen.clearRect(0, 0, side, side);
    scene.draw(view, ready, seconds);
    const words = scene.says(seconds, ready);
    if (says.textContent !== words) says.textContent = words;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    // The first frame can be stamped a moment before it was asked for.
    const seconds = (Math.max(now - began, 0) / 1000) * SPEED;
    if (seconds >= scene.lasts) return finish();
    if (now - drawn < PACE) return;
    drawn = now;
    paint(seconds);
    onPlay?.(seconds / scene.lasts);
  }

  // How it ends, and nothing moving.
  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    paint(scene.lasts);
    onPlay?.(1);
  }

  function stop() {
    asked += 1;
    cancelAnimationFrame(frame);
    frame = 0;
  }

  // Done once its first picture is up.
  async function show(name) {
    stop();
    const mine = asked;
    const next = SCENES[name];
    scene = next;
    ready = null;
    canvas.setAttribute('aria-label', next.label);
    credit.textContent = next.credit;
    says.textContent = '';
    pen.clearRect(0, 0, side, side);
    let made;
    try {
      made = await prepare(name);
    } catch {
      if (asked === mine) says.textContent = 'The picture didn’t load.';
      return;
    }
    // Another card was opened, or it was closed, while that was coming.
    if (asked !== mine || !canvas.offsetWidth) return;
    ready = made;
    measure();
    // With motion turned down it goes straight to the end.
    if (still.matches) finish();
    else {
      for (const seconds of next.warm ?? []) next.draw(view, ready, seconds);
      began = performance.now();
      paint(0);
      frame = requestAnimationFrame(tick);
    }
  }

  new ResizeObserver(() => {
    if (!scene || !ready || !canvas.offsetWidth) return;
    measure();
    paint(painted);
  }).observe(figure);

  return { figure, show, stop };
}

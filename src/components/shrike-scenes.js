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
// A day as it's said on a label.
const date = (day) => new Date(`${day}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();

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

// How light each dot of a grey picture is, from 0 to 1, row after row.
function shades(image) {
  const canvas = h('canvas', { width: image.width, height: image.height });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const dots = pen.getImageData(0, 0, image.width, image.height).data;
  return Float32Array.from({ length: image.width * image.height }, (_, at) => dots[at * 4] / 255);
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
  // Two summers of one forest, read for how green they are. A line goes down them comparing the two, and counts what
  // lost its green. The permits go over that, and what none of them explains is the question.
  Forests: {
    files: ['forest-before.webp', 'forest-after.webp', 'forest-green.webp', 'forest.json'],
    lasts: 25,
    label: 'Satellite images of the same forest in two summers, three passes from each, read in infrared for how green the ground is. Compared line by line, 766 squares of ground lost their green. Under the approved logging plan and 116 other permits nearby, 3 patches are left that none of them explains: 3 hectares outside the lines.',
    credit: 'Real images, summer 2025 and 2026. Contains modified Copernicus Sentinel data. Permits as the state maps them.',
    ready: ([before, after, green, { size, plan, gone, flag, other, ...facts }]) => ({
      before,
      after,
      size,
      facts,
      // How many squares have lost their green by each row down.
      lost: Array.from({ length: size }, (_, row) => gone.slice(0, (row + 1) * size).split('1').length - 1),
      light: shades(green),
      green: toned(green, BONE, [70, 245], 170),
      plan: stencil(plan, size, BONE, true),
      found: stencil(gone, size, AMBER),
      gone: stencil(gone, size, BONE),
      flag: stencil(flag, size, AMBER),
      other: stencil(other, size, BONE),
    }),
    draw(view, { before, after, green, light, lost, size, facts, plan, found, gone, flag, other }, seconds) {
      const turned = through(seconds, 2.4, 3.8);
      const scanned = through(seconds, 5, 6.2);
      const read = through(seconds, 6.4, 7.2) * (1 - through(seconds, 14.8, 15.8));
      // One summer then the other, turn about, to see what's changed.
      const blinking = seconds >= 8.4 && seconds < 10.4;
      const year = blinking ? Math.floor((seconds - 8.4) / 0.5) % 2 : 1;
      const swept = through(seconds, 10.8, 14.4);
      const permits = through(seconds, 16.2, 17);
      const sifted = through(seconds, 18.6, 19.4);
      const counted = through(seconds, 21.4, 22);
      view.picture(before);
      view.picture(after, { upTo: turned });
      view.edge(turned);
      view.scan('after', after, scanned, { dark: 0.8 });
      if (read) {
        view.shade(0.9 * read);
        view.picture(green, { cut: [0, year * size, size, size], strong: read });
        view.gaps();
      }
      view.shade(0.3 * through(seconds, 14.8, 15.8));
      view.marks('found', found, 0.95 * (1 - sifted), swept);
      view.marks('gone', gone, 0.25 * sifted);
      view.marks('other', other, 0.14 * permits);
      view.marks('plan', plan, 0.8 * permits);
      view.marks('flag', flag, sifted * (0.85 + 0.15 * Math.cos(seconds * 4)));

      // The line comparing them, and under it how green each summer was along that line.
      const row = Math.min(Math.floor(swept * size), size - 1);
      const tracing = through(seconds, 10.4, 10.8) * (1 - through(seconds, 14.4, 14.8));
      if (tracing) {
        const [top, high] = [0.8, 0.2];
        view.edge(swept);
        view.panel([0, top, 1, high], tracing);
        for (const summer of [0, 1]) {
          const along = Array.from({ length: size }, (_, col) => [(col + 0.5) / size, top + 0.05 + (1 - light[(summer * size + row) * size + col]) * (high - 0.07)]);
          view.line(along, { strong: tracing * (summer ? 1 : 0.6), amber: summer === 1 });
        }
        view.label(0.03, top + 0.012, 'HOW GREEN, ALONG THE LINE', { strong: 0.7 * tracing });
        view.label(0.6, top + 0.012, '2025', { strong: 0.7 * tracing });
        view.label(0.72, top + 0.012, '2026', { strong: tracing, amber: true });
      }

      view.label(0.03, 0.035, seconds < 3.1 || (blinking && !year) ? 'SUMMER 2025' : 'SUMMER 2026');
      view.label(0.03, 0.075, 'INFRARED, 3 PASSES BLENDED', { strong: 0.7 * read });
      const tally = through(seconds, 10.8, 11.2) * (1 - counted);
      if (tally) view.label(1, 0.035, sifted < 0.5 ? `LOST GREEN: ${swept ? lost[row] : 0} SQUARES` : `NO PERMIT: ${facts.left} SQUARES`, { strong: tally, amber: true });
      if (counted) {
        view.label(0.03, 0.9, `■ ${facts.patches} PATCHES, ${facts.hectares.toFixed(1)} HECTARES`, { strong: counted, amber: true });
        view.label(0.03, 0.94, '  OUTSIDE THE APPROVED LINES', { strong: counted, amber: true });
      }
    },
    says: (seconds, { facts }) => said(seconds, [
      [0, 'A forest from space, last summer.'],
      [2.4, 'The same forest this summer.'],
      [5, 'Shrike reads it in infrared, where healthy leaves glow.'],
      [8.4, 'It blends three passes from each summer, so no cloud or shadow fools it.'],
      [10.8, 'Then it compares the two, line by line. Where the green drops sharply, trees are gone.'],
      [14.6, `${facts.lost} squares of them, each 10 meters wide.`],
      [16.2, `Over those go the approved plan’s lines, and ${facts.maps} other permits the state has mapped nearby.`],
      [18.6, 'Whatever a permit explains is set aside. So are small patches, and distant ones.'],
      [21.4, `${facts.patches} patches are left, ${facts.hectares} hectares in all. Shrike asks the state about them.`],
    ]),
  },

  // One pass of a radar satellite: the ships in it, and which said they were there. Then ninety days of passes run by,
  // leaving every hull where it was seen, and a ring goes out from the colony to say which of them count.
  Oceans: {
    files: ['sea.webp', 'ships.webp', 'sea.json'],
    lasts: 28,
    label: 'A satellite radar picture of the Mendocino coast with two ships. One broadcasts its position. The other does not. Ninety days of passes are run through: hulls near shore are dropped, and so are those more than 25 km from a seabird colony. One is left, inside a marine sanctuary, 5 km from the colony.',
    credit: 'One real pass, October 2026. Contains modified Copernicus Sentinel data. Ships from Global Fishing Watch.',
    ready: ([sea, ships, places]) => {
      const from = Date.parse(`${places.seen.from}T12:00Z`);
      const days = places.days.map((day) => ({ ...day, part: (Date.parse(`${day.at}T12:00Z`) - from) / (places.seen.days * 864e5) }));
      return { sea, ships, ...places, days, from };
    },
    draw(view, { sea, ships, sanctuary, dark, known, colony, days, seen, from }, seconds) {
      const sorted = through(seconds, 6.8, 7.4);
      const away = 1 - through(seconds, 9.2, 9.6);
      const run = through(seconds, 10.2, 14.4);
      const lapse = through(seconds, 9.8, 10.2) * (1 - through(seconds, 19.8, 20.4));
      const shored = through(seconds, 14.8, 15.4);
      const reach = smooth(through(seconds, 17.2, 18.6));
      const ranged = through(seconds, 18.4, 19);
      const lined = through(seconds, 21, 22);
      const near = through(seconds, 23.4, 24.1);
      view.picture(sea);
      view.scan('sea', sea, through(seconds, 1.8, 3.2), { dark: 1.5 });
      view.shade(0.35 * sorted);
      if (lined) {
        for (const ring of sanctuary) view.area([ring], 0.16 * lined);
        view.gaps();
        for (const ring of sanctuary) view.line(ring, { strong: 0.8 * lined, amber: true });
        view.label(0.03, 0.235, 'MARINE SANCTUARY', { strong: lined, amber: true });
      }

      // Every hull seen here in ninety days, left where it was: the ones that broadcast, and the ones that didn't.
      if (lapse) {
        for (const day of days) {
          const shown = through(run, day.part, day.part + 0.02) * lapse;
          const flash = 2 + 2 * (1 - through(run, day.part, day.part + 0.06));
          for (const spot of day.known) if (spot !== known) view.spot(spot, { size: flash, strong: 0.55 * shown });
          for (const [x, y, why] of day.silent) {
            if (why === 'near') continue;
            const out = why === 'shore' ? shored : ranged;
            view.spot([x, y], { size: flash, strong: shown * (1 - 0.7 * out), amber: out < 0.5 });
            if (why === 'shore') view.label(x + 0.02, y - 0.05, 'TOO NEAR SHORE', { strong: shored * lapse });
          }
        }
        // The ninety days, and how far through them it's got.
        const [left, wide, down] = [0.05, 0.9, 0.955];
        view.panel([0, 0.885, 1, 0.115], lapse);
        view.line([[left, down], [left + wide, down]], { strong: 0.5 * lapse });
        for (const day of days) view.spot([left + day.part * wide, down], { size: 1, strong: lapse * (day.part <= run ? 1 : 0.35), amber: day.silent.length > 0 && day.part <= run });
        view.line([[left + run * wide, down - 0.022], [left + run * wide, down + 0.022]], { strong: lapse, amber: true });
        view.label(left + run * wide - 0.04, 0.895, date(new Date(from + run * seen.days * 864e5).toISOString().slice(0, 10)), { strong: lapse, amber: true });
        view.label(1, 0.035, `DAY ${Math.round(run * seen.days)} OF ${seen.days}`, { strong: lapse });
      }

      // How far from the colony still counts.
      const ringed = through(seconds, 17.2, 17.5) * (1 - through(seconds, 19.8, 20.4));
      if (ringed) {
        const far = (25 / 5) * Math.hypot(dark[0] - colony[0], dark[1] - colony[1]);
        view.ring(colony, far * reach, { strong: 0.8 * ringed, amber: true });
        view.label(colony[0] - far * reach * 0.82, colony[1] - far * reach * 0.62, '25 KM', { strong: ringed * through(reach, 0.9, 1), amber: true });
      }

      const ships2 = [[known, 1, 0.04], [dark, 0, 0.31]];
      ships2.forEach(([spot, at], order) => {
        const seen2 = through(seconds, 3.6 + order * 1.2, 4 + order * 1.2);
        const silent = at === 0 && sorted > 0;
        view.cell(spot, 2, { strong: seen2 * (silent ? 0.7 + 0.3 * Math.cos(seconds * 5) : 1 - 0.45 * sorted), amber: silent });
      });
      view.brackets([dark[0] - 0.024, dark[1] - 0.024, 0.048, 0.048], { strong: through(seconds, 19.8, 20.4), amber: true });

      // Each ship up close, in the radar's own picture of it: a square round it comes away and grows.
      ships2.forEach(([spot, at, left], order) => {
        const start = 3.6 + order * 1.2;
        const strong = through(seconds, start, start + 0.3) * away;
        if (!strong) return;
        const silent = at === 0 && sorted > 0;
        const grown = smooth(through(seconds, start + 0.4, start + 1.4));
        const there = [spot[0] - 0.024, spot[1] - 0.024, 0.048, 0.048];
        const here = [left, 0.67, 0.23, 0.23].map((to, each) => there[each] + (to - there[each]) * grown);
        view.picture(ships, { strong, cut: [at * 200 + 50, 50, 100, 100], at: here, sharp: true });
        view.brackets(here, { strong: strong * (silent ? 1 : 1 - 0.45 * sorted), amber: silent });
        view.label(left, 0.915, at ? 'BROADCASTING' : 'NO BROADCAST', { strong: sorted * strong * (silent ? 1 : 0.55), amber: silent });
      });

      const colonied = Math.max(through(seconds, 17.2, 17.6), near);
      if (colonied) {
        view.line([dark, colony], { strong: near, amber: true });
        view.cell(colony, 2, { strong: colonied });
        view.label(colony[0] + 0.02, colony[1] - 0.105, 'ANCHOR BAY', { strong: colonied });
        view.label(colony[0] + 0.02, colony[1] - 0.068, 'SEABIRD COLONY', { strong: colonied });
        view.label(dark[0] + 0.035, dark[1] + 0.02, '5 KM', { strong: near, amber: true });
      }
    },
    says: (seconds, { seen }) => said(seconds, [
      [0, 'The Mendocino coast, on satellite radar. It sees through cloud and dark.'],
      [3.6, 'Steel hulls bounce the beam back, so ships show up as bright dots.'],
      [6.8, 'One is broadcasting who it is. The other isn’t.'],
      [9.8, `One pass proves little. So Shrike runs back through ${seen.days} days of them.`],
      [14.8, `Across the region, ${seen.silent} hulls matched no broadcast. ${seen.fixed} never moved: buoys. ${seen.shore} hugged the shore: rocks, or surf.`],
      [17.2, 'Of the rest, it keeps what came within 25 km of a seabird colony.'],
      [19.8, 'Here, that leaves one ship.'],
      [21, 'It’s inside a marine sanctuary.'],
      [23.4, 'And 5 km from the colony. So Shrike reports it to the sanctuary.'],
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
    // A picture, or a `cut` of one, filling the screen or only `at` part of it, or only `upTo` some way down, or `round`.
    picture(image, { strong = 1, cut = [0, 0, image.width, image.height], at = [0, 0, 1, 1], upTo = 1, sharp = false, round = false } = {}) {
      if (strong <= 0 || upTo <= 0) return;
      const [x, y, wide, high] = cut;
      const [left, top, across, down] = at;
      pen.save();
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
    // A circle round a spot.
    ring([x, y], reach, { strong = 1, amber = false } = {}) {
      if (strong <= 0 || reach <= 0) return;
      pen.beginPath();
      pen.arc(x * side, y * side, reach * side, 0, Math.PI * 2);
      pen.strokeStyle = ink(strong, amber);
      pen.lineWidth = 1;
      pen.stroke();
    },
    // A dark strip to draw a reading on.
    panel([left, top, wide, high], strong = 1) {
      pen.fillStyle = `rgba(${NIGHT}, ${0.9 * clamp(strong)})`;
      pen.fillRect(left * side, top * side, wide * side, high * side);
    },
    // A dot, wherever it falls.
    spot([x, y], { size = 2, strong = 1, amber = false } = {}) {
      const wide = size * cell;
      pen.fillStyle = ink(strong, amber);
      pen.fillRect(Math.round(x * side - wide / 2), Math.round(y * side - wide / 2), wide, wide);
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
    began = performance.now();
    // With motion turned down it goes straight to the end.
    if (still.matches) finish();
    else {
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

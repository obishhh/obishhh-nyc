import { h } from '../lib/dom.js';

// What each card looks like at work: the thing Shrike looks at, drawn in the page's letters, and what it picks out of
// it, in amber. All of it happened: a night's radar, a satellite's pass, two summers of one forest, the record of real
// facilities, a real meeting and a real proposal. None of it says where, or who: names are blocked out.

const FONT = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SIZE = { wide: 10.5, narrow: 8 };
// For the ones that are there to be read.
const TYPED = { wide: 13, narrow: 9 };
const LEADING = 1.16;
const PACE = 1000 / 24;
// From faint to solid.
const INK = ' .:-=+*x#%@';
const BLOCK = '█';
const COLOURS = { bone: '232, 226, 210', amber: '240, 166, 58' };
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

const clamp = (value, low = 0, high = 1) => Math.min(Math.max(value, low), high);
// How far through a stretch of seconds it is, from 0 to 1.
const through = (seconds, from, to) => clamp((seconds - from) / (to - from));
// The last of [from second, words] that has come round.
const said = (seconds, lines) => lines.findLast(([from]) => seconds >= from)[1];

const loaded = new Map();
function load(name) {
  if (!loaded.has(name)) {
    const asked = fetch(`/assets/shrike/${name}.json`).then((answer) => {
      if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
      return answer.json();
    });
    asked.catch(() => loaded.delete(name)); // so it's asked for again next time
    loaded.set(name, asked);
  }
  return loaded.get(name);
}

// A square picture, one digit a point, as a light from 0 to 1 for each letter of a block `cols` by `rows`.
function fit(cells, size, cols, rows, worth = (digit) => DIGITS.indexOf(digit) / 35, most = false) {
  const lights = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    const top = Math.floor((row / rows) * size);
    const bottom = Math.max(Math.floor(((row + 1) / rows) * size), top + 1);
    for (let col = 0; col < cols; col++) {
      const left = Math.floor((col / cols) * size);
      const right = Math.max(Math.floor(((col + 1) / cols) * size), left + 1);
      let sum = 0;
      let top1 = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const each = worth(cells[y * size + x]);
          sum += each;
          top1 = Math.max(top1, each);
        }
      }
      lights[row * cols + col] = most ? top1 : sum / ((bottom - top) * (right - left));
    }
  }
  return lights;
}

// The same spot always gets the same number, from 0 to 1.
function speck(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
// Soft lumps of it, to drift across.
function lumps(x, y) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const across = x - left;
  const down = y - top;
  const upper = speck(left, top) * (1 - across) + speck(left + 1, top) * across;
  const lower = speck(left, top + 1) * (1 - across) + speck(left + 1, top + 1) * across;
  return upper * (1 - down) + lower * down;
}

const flag = (digit) => (digit === '1' ? 1 : 0);

const SCENES = {
  // Two summers of one forest. What's missing shows, then the plan that's allowed, and what's left is the question.
  Forests: {
    data: 'forest',
    lasts: 17,
    label: 'Two summers of the same forest from space. Trees are missing near an approved logging plan, outside its lines.',
    credit: 'Real images, summer 2025 and 2026. Contains modified Copernicus Sentinel data.',
    fit: ({ size, before, after, plan, flag: marked }, cols, rows) => {
      const was = [...before].map((digit) => DIGITS.indexOf(digit));
      const is = [...after].map((digit) => DIGITS.indexOf(digit));
      const gone = was.map((each, at) => (each >= 16 && each - is[at] >= 19 ? '1' : '0'));
      return {
        before: fit(before, size, cols, rows),
        after: fit(after, size, cols, rows),
        plan: fit(plan, size, cols, rows, flag),
        gone: fit(gone, size, cols, rows, flag),
        marked: fit(marked, size, cols, rows, flag, true),
      };
    },
    draw(screen, { before, after, plan, gone, marked }, seconds) {
      const turned = through(seconds, 2.6, 4.2) * screen.rows;
      const missing = through(seconds, 5.6, 6.4);
      const planned = through(seconds, 8, 9);
      const asked = through(seconds, 11, 11.8);
      screen.each((col, row, at) => {
        const light = row < turned ? after[at] : before[at];
        // Forest is all nearly as green as the rest: stretched, so the stands and clearings tell apart.
        const shown = clamp((light - 0.45) / 0.52) ** 1.6;
        const edge = plan[at] > 0.5 && planned > 0;
        screen.put(col, row, shown, (0.1 + 0.5 * shown) * (1 - 0.45 * missing));
        if (Math.abs(row - turned) < 0.6 && turned > 0 && turned < screen.rows) screen.mark(col, row, '-', 0.7);
        if (edge) screen.mark(col, row, '/', 0.42 * planned);
        if (gone[at] > 0.34 && missing && !marked[at]) screen.mark(col, row, 'o', 0.95 * missing * (1 - 0.72 * asked));
        if (marked[at] && missing) screen.mark(col, row, asked ? '#' : 'o', 0.95 * missing, asked > 0);
      });
    },
    says: (seconds) => said(seconds, [
      [0, 'Last summer, from space. The denser the letters, the greener the forest.'],
      [2.6, 'The same forest this summer.'],
      [5.6, 'Where trees went missing in between.'],
      [8, 'The slashes are where logging was approved. This is outside them.'],
      [11, 'It sets aside small patches and distant ones, and asks the state about the rest.'],
    ]),
  },

  // One pass of a radar satellite: every ship in it, then which of them said they were there.
  Oceans: {
    data: 'sea',
    lasts: 15,
    label: 'A satellite radar picture of a coast, with seven ships. Three broadcast their position and four do not.',
    credit: 'One real pass, October 2026. Contains modified Copernicus Sentinel data. Ships from Global Fishing Watch.',
    fit: ({ size, cells, ships }, cols, rows) => ({
      light: fit(cells, size, cols, rows),
      ships: ships.map(([x, y, known]) => ({ col: Math.floor(x * cols), row: Math.floor(y * rows), known })),
    }),
    draw(screen, { light, ships }, seconds) {
      const swept = through(seconds, 0, 2.4) * (screen.rows + 1);
      const sorted = through(seconds, 6, 6.8);
      const told = through(seconds, 9, 9.8);
      screen.each((col, row, at) => {
        if (row > swept) return;
        const swell = light[at] < 0.4 ? 0.05 * (lumps(col / 5 + seconds * 0.5, row / 2 - seconds * 0.2) - 0.5) : 0;
        const shown = clamp(light[at] + swell);
        screen.put(col, row, shown, 0.12 + 0.6 * shown);
        if (row > swept - 1 && swept < screen.rows) screen.mark(col, row, '-', 0.8);
      });
      ships.forEach(({ col, row, known }, at) => {
        const seen = through(seconds, 3.2 + at * 0.22, 3.4 + at * 0.22);
        if (!seen) return;
        const silent = !known && told > 0;
        const strong = known ? 1 - 0.5 * told : 1;
        const beat = silent ? 0.75 + 0.25 * Math.cos(seconds * 5) : strong;
        screen.write(col - 2, row, '[ + ]', beat, silent);
        if (known && sorted) screen.write(col + 4, row, 'broadcasting', 0.75 * sorted * strong);
        if (silent) screen.write(col + 4, row, 'no broadcast', told, true);
      });
    },
    says: (seconds) => said(seconds, [
      [0, 'Satellite radar sees the sea in the dark, and through cloud.'],
      [3.2, 'Each ship is a bright speck. There are seven here.'],
      [6, 'Three are broadcasting where they are.'],
      [9, 'Four match no broadcast. Those are the ones it reports.'],
    ]),
  },

  // Weather radar through one evening, from before dark to after midnight.
  Skies: {
    data: 'night',
    lasts: 15,
    label: 'Weather radar on an October night. Almost nothing at sunset, then migrating birds fill the sky.',
    credit: 'Real scans from one radar, October 2026. NOAA.',
    fit: ({ size, frames }, cols, rows) => {
      // A strip along the bottom for the count.
      const deep = rows - 7;
      const wide = Math.min(cols, Math.round((deep * rows * cols) / (rows * rows)));
      return { deep, wide, left: Math.floor((cols - wide) / 2), frames: frames.map((each) => ({ ...each, light: fit(each.cells, size, wide, deep) })) };
    },
    at: (frames, seconds) => through(seconds, 0.6, 12.5) * (frames.length - 1),
    draw(screen, { deep, wide, left, frames }, seconds) {
      const point = this.at(frames, seconds);
      const now = frames[Math.floor(point)];
      const next = frames[Math.min(Math.floor(point) + 1, frames.length - 1)];
      const part = point % 1;
      const birds = now.birds + (next.birds - now.birds) * part;
      const big = through(birds, BIG_NIGHT, BIG_NIGHT + 12);
      // They drift the way they were really going.
      const way = ((now.towards ?? 180) * Math.PI) / 180;
      const east = Math.sin(way) * seconds * 2.4;
      const south = -Math.cos(way) * seconds * 1.4;
      for (let row = 0; row < deep; row++) {
        for (let col = 0; col < wide; col++) {
          const at = row * wide + col;
          const light = now.light[at] + (next.light[at] - now.light[at]) * part;
          if (light < 0.08) continue;
          const shown = clamp((light - 0.08) * 1.15 * (0.62 + 0.76 * lumps((col - east) / 2.6, (row - south) / 1.5)));
          screen.put(left + col, row, shown, 0.14 + 0.86 * shown, shown > 0.98 - 0.4 * big && big > 0);
        }
      }
      // The count so far, a bar for each scan, and the line that makes it a big night.
      const gap = Math.max(Math.floor((screen.cols - 4) / frames.length), 1);
      const from = Math.floor((screen.cols - gap * frames.length) / 2);
      const line = screen.rows - 1 - Math.round((BIG_NIGHT / 110) * 5);
      for (let col = from; col < from + gap * frames.length; col++) screen.mark(col, line, '-', 0.26);
      frames.forEach((each, at) => {
        if (at > point) return;
        const tall = Math.max(Math.round((each.birds / 110) * 5), each.birds > 4 ? 1 : 0);
        for (let up = 0; up < tall; up++) {
          for (let col = 0; col < Math.max(gap - 1, 1); col++) screen.mark(from + at * gap + col, screen.rows - 1 - up, '#', 0.85, each.birds >= BIG_NIGHT);
        }
        if (!tall) screen.mark(from + at * gap, screen.rows - 1, '.', 0.5);
      });
    },
    says(seconds, { frames }) {
      const { at, birds } = frames[Math.round(this.at(frames, seconds))];
      const clock = new Date(at).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }).toLowerCase();
      const count = `${clock}. ${birds} ${birds === 1 ? 'bird' : 'birds'} over each square kilometre.`;
      return birds >= BIG_NIGHT ? `${count} A big night: lights out.` : count;
    },
  },

  // The sign-in sheet for one meeting.
  Lobbyists: {
    size: TYPED,
    lasts: 14,
    label: 'The public record of one White House meeting, names blocked out, with who asked for it picked out.',
    credit: 'A real meeting record, names blocked out.',
    draw(screen, _, seconds) {
      const sheet = [
        [['MEETING RECORD', 0.5]],
        [],
        [['RULE       ', 0.5], ['Listing endangered species and', 0.85]],
        [['           designating ', 0.85], ['critical habitat', 0.85, 2.6]],
        [['STATUS     ', 0.5], ['Proposed', 0.85]],
        [['ASKED BY   ', 0.5], [`${bar(8)} ${bar(9)} `, 0.45, 6], ['oil industry', 0.85, 6]],
        [],
        [['IN THE ROOM', 0.5]],
        ...[[4, 7], [9, 7], [5, 7], [4, 8]].map(([first, last]) => [[`  ${`${bar(first)} ${bar(last)}`.padEnd(22)}`, 0.45, 8.5], ['oil industry', 0.85, 8.5]]),
        ...[[6, 9], [4, 6], [5, 5]].map(([first, last]) => [[`  ${`${bar(first)} ${bar(last)}`.padEnd(22)}`, 0.28], ['government', 0.4]]),
        [['  and 9 more from government', 0.4]],
      ];
      screen.page(sheet, seconds, 24);
    },
    says: (seconds) => said(seconds, [
      [0, 'Before a rule is public, anyone can ask to discuss it with the White House.'],
      [2.6, 'It reads the log for rules that affect birds. This one covers their habitat.'],
      [6, 'Then looks at who asked for the meeting.'],
      [8.5, 'And who was in the room. Reporters get all of it.'],
    ]),
  },

  // Every facility on its list: how many of the last twelve quarters it was in violation.
  Polluters: {
    lasts: 14,
    label: 'Nineteen facilities, each in violation for at least a year of the last three, with no formal action against them.',
    credit: 'Real EPA records, December 2026, names blocked out.',
    draw(screen, _, seconds) {
      const step = Math.max(Math.floor((screen.rows - 3) / OVERDUE.length), 1);
      const wide = 18 + 12 * 2 + 10;
      const left = Math.max(Math.floor((screen.cols - wide) / 2), 0);
      const top = Math.max(Math.floor((screen.rows - 3 - OVERDUE.length * step) / 2), 0);
      const unpunished = through(seconds, 7, 7.8);
      screen.write(left, top, 'FACILITY', 0.5);
      screen.write(left + 18, top, 'QUARTERS IN VIOLATION', 0.5);
      if (unpunished) screen.write(left + 44, top, 'ACTIONS', 0.5 * unpunished);
      OVERDUE.forEach((quarters, at) => {
        const row = top + 2 + at * step;
        const shown = through(seconds, at * 0.06, at * 0.06 + 0.3);
        screen.write(left, row, bar(7 + Math.floor(speck(at, 3) * 9)), 0.3 * shown);
        for (let each = 0; each < 12; each++) {
          const on = each < quarters && seconds > 1.4 + each * 0.32 + at * 0.03;
          screen.write(left + 18 + each * 2, row, on ? '#' : '.', on ? 0.95 : 0.25 * shown, on && unpunished > 0);
        }
        if (seconds > 7 + at * 0.07) screen.write(left + 47, row, '0', 0.9, true);
      });
    },
    says: (seconds) => said(seconds, [
      [0, 'Each row is a facility on its list.'],
      [1.4, 'Each mark is three months in violation, out of the last three years.'],
      [7, 'Formal actions against them in five years: none.'],
      [10.4, 'So it asks the regulator why.'],
    ]),
  },

  // A proposal, as it was printed, and the clock it starts.
  Laws: {
    size: TYPED,
    lasts: 15,
    label: 'The text of a real proposal to take land out of an owl’s protected habitat, and the 45 days there are to ask for a hearing.',
    credit: 'A real proposal from 2020, shortened, with places blocked out. The clock is an example.',
    draw(screen, _, seconds) {
      const wide = Math.min(screen.cols - 4, 62);
      const left = Math.floor((screen.cols - wide) / 2);
      const lines = wrap(PROPOSAL, wide);
      const top = Math.max(Math.floor((screen.rows - lines.length - 8) / 2), 0);
      const read = through(seconds, 0, 5) * lines.length;
      lines.forEach((words, at) => {
        if (at > read) return;
        for (const { text, col, key } of words) {
          const caught = key && seconds > 0.4 + (at / lines.length) * 5;
          screen.write(left + col, top + at, text, caught ? 1 : text[0] === BLOCK ? 0.28 : 0.5, caught);
        }
      });
      const days = Math.round(through(seconds, 8, 11) * 9);
      const clock = through(seconds, 7, 7.6);
      if (!clock) return;
      const row = top + lines.length + 3;
      screen.write(left, row, `${45 - days} DAYS LEFT TO ASK FOR A HEARING`, 0.9 * clock);
      for (let each = 0; each < 45; each++) screen.write(left + each, row + 2, each < 45 - days ? '|' : '.', clock * (each < 45 - days ? 0.8 : 0.3));
      if (seconds > 11) screen.write(left, row + 4, '> HEARING REQUESTED', 1, true);
    },
    says: (seconds) => said(seconds, [
      [0, 'It reads every new federal proposal about protected wildlife.'],
      [3, 'This one would take land out of an owl’s protected habitat.'],
      [7, 'That starts a clock: 45 days to ask for a public hearing.'],
      [11, 'Asked in time, they have to hold one.'],
    ]),
  },
};

// Birds over each square kilometre that make it one of that radar's ten biggest autumn nights in a hundred.
const BIG_NIGHT = 58;
const OVERDUE = [12, 12, 12, 12, 12, 12, 11, 11, 11, 11, 10, 9, 9, 8, 8, 8, 7, 6, 4];
const bar = (length) => BLOCK.repeat(length);
// {what it looks for}, and [what's blocked out].
const PROPOSAL = 'We, the U.S. Fish and Wildlife Service, {propose to revise} the designated {critical habitat} for the northern spotted owl under the Endangered Species Act of 1973, as amended. After a review of the best available scientific and commercial information, we propose to revise the species’ designated critical habitat by {newly excluding approximately 204,653 acres} in [Benton, Clackamas, Coos, Curry, Douglas, Jackson, Josephine, Klamath, Lane, Lincoln] Counties, [Oregon], under section 4(b)(2) of the Act.';

// The proposal in lines no wider than `wide`: each word, where it goes, and whether it's one to catch.
function wrap(text, wide) {
  const lines = [[]];
  let col = 0;
  let key = false;
  let hidden = false;
  for (const word of text.split(' ')) {
    if (word.includes('{')) key = true;
    if (word.includes('[')) hidden = true;
    const plain = word.replace(/[[\]{}]/g, '');
    if (col + plain.length > wide) {
      lines.push([]);
      col = 0;
    }
    lines.at(-1).push({ text: hidden ? plain.replace(/[^,]/g, BLOCK) : plain, col, key });
    col += plain.length + 1;
    if (word.includes('}')) key = false;
    if (word.includes(']')) hidden = false;
  }
  return lines;
}

// The screen they're drawn on, and the line under it that says what's happening.
export function shrikeScene() {
  const canvas = h('canvas', { class: 'shrike__scene-screen', role: 'img' });
  const says = h('p', { class: 'shrike__scene-says' });
  const credit = h('p', { class: 'shrike__scene-credit' });
  const figure = h('figure', { class: 'shrike__scene' }, canvas, h('figcaption', {}, says, credit));
  const pen = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let scene = null;
  let raw = null;
  let ready = null;
  let began = 0;
  let drawn = 0;
  let frame = 0;
  // Counts up each time a scene is asked for or put away, so one that loads late knows it's not wanted.
  let asked = 0;
  let cellW = 1;
  let cellH = 1;

  const screen = {
    cols: 0,
    rows: 0,
    each(look) {
      for (let row = 0; row < this.rows; row++) for (let col = 0; col < this.cols; col++) look(col, row, row * this.cols + col);
    },
    // A letter as dense as the light.
    put(col, row, light, strong, amber = false) {
      const letter = INK[Math.min(Math.floor(light * INK.length), INK.length - 1)];
      if (letter !== ' ') ink(letter, col, row, strong, amber);
    },
    // A letter in place of whatever was there.
    mark(col, row, letter, strong, amber = false) {
      if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
      pen.clearRect(col * cellW, row * cellH, cellW, cellH);
      ink(letter, col, row, strong, amber);
    },
    write(col, row, words, strong, amber = false) {
      [...words].forEach((letter, at) => this.mark(col + at, row, letter, strong, amber));
    },
    // A typed page: lines of [words, how strong, when it's picked out], typed out `pace` pairs of letters a second.
    page(lines, seconds, pace) {
      const wide = Math.max(...lines.map((line) => line.reduce((sum, [words]) => sum + words.length, 0)));
      const left = Math.max(Math.floor((this.cols - wide) / 2), 0);
      const apart = this.rows > lines.length * 2 + 2 ? 2 : 1;
      const top = Math.max(Math.floor((this.rows - lines.length * apart) / 2), 0);
      lines.forEach((line, at) => {
        let col = 0;
        const typed = (seconds - at * 0.14) * pace * 2;
        for (const [words, strong, from] of line) {
          const shown = words.slice(0, Math.max(Math.floor(typed - col), 0));
          const caught = from !== undefined && seconds >= from;
          this.write(left + col, top + at * apart, shown, caught ? 1 : strong, caught);
          col += words.length;
        }
      });
    },
  };

  function ink(letter, col, row, strong, amber) {
    pen.fillStyle = `rgba(${amber ? COLOURS.amber : COLOURS.bone}, ${clamp(strong).toFixed(2)})`;
    pen.fillText(letter, col * cellW, row * cellH + cellH * 0.78);
  }

  function measure() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    const { wide, narrow } = scene.size ?? SIZE;
    const size = box.width < 480 ? narrow : wide;
    pen.font = `${size}px ${FONT}`;
    screen.cols = Math.floor(box.width / pen.measureText('M').width);
    screen.rows = Math.floor(box.height / (size * LEADING));
    cellW = box.width / screen.cols;
    cellH = box.height / screen.rows;
    ready = raw && scene.fit ? scene.fit(raw, screen.cols, screen.rows) : {};
  }

  function paint(seconds) {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    scene.draw(screen, ready, seconds);
    const words = scene.says(seconds, ready);
    if (says.textContent !== words) says.textContent = words;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - drawn < PACE) return;
    drawn = now;
    // The first frame can be stamped a moment before it was asked for.
    paint((Math.max(now - began, 0) / 1000) % scene.lasts);
  }

  function stop() {
    asked += 1;
    cancelAnimationFrame(frame);
    frame = 0;
  }

  async function show(name) {
    stop();
    const mine = asked;
    const next = SCENES[name];
    scene = next;
    ready = null;
    canvas.setAttribute('aria-label', next.label);
    credit.textContent = next.credit;
    says.textContent = '';
    pen.clearRect(0, 0, canvas.width, canvas.height);
    try {
      const [data] = await Promise.all([next.data ? load(next.data) : null, document.fonts.load(`10px ${FONT}`)]);
      // Another card was opened, or it was closed, while that was coming.
      if (asked !== mine || !canvas.offsetWidth) return;
      raw = data;
    } catch {
      if (asked === mine) says.textContent = 'The picture didn’t load.';
      return;
    }
    measure();
    began = performance.now();
    // With motion turned down: how it ends, and nothing moving.
    if (still.matches) paint(next.lasts - 0.01);
    else frame = requestAnimationFrame(tick);
  }

  new ResizeObserver(() => {
    if (!scene || !ready || !canvas.offsetWidth) return;
    measure();
    if (still.matches) paint(scene.lasts - 0.01);
  }).observe(canvas);

  return { figure, show, stop };
}

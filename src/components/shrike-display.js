import { h } from '../lib/dom.js';
import { PERCH, REACH, footing, look, pose, seen, view } from '../lib/shrike-bird.js';
import { ABOVE, SPREAD, blades, caught, foothold, leaves, limb } from '../lib/shrike-perch.js';

// The bird's screen: a grid of letters filling whatever holds it, with a shrike on a thorny branch drawn in them where
// the stage is. It comes up as static, its letters find their way to their places in the picture, and the moment
// they're all there the bird comes alive: it looks about, hops round, shuffles along, and leans out to peer at
// something, several of those at once and none of them on the beat. The branch keeps still.

const DEG = Math.PI / 180;
// Frames a second: as smoothly as most screens go, since a hop is over in a fifth of a second.
const RATE = 60;
// The size of the letters, and so of the grid, in pixels: the stage is this many of them high, so the bird keeps its
// detail in a small one.
const SIZE = { high: 62, least: 6.5, most: 12 };
const LEADING = 1.18;
const FONT = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
// How much of the bird's world the stage shows, up and across.
const SHOWN = { up: 2.1, across: 1.95 };

// From faint to solid. A letter is two half-height looks at the picture: both landing picks from INK, one from an
// edge set.
const INK = '.:-=+*x#%@';
const UPPER = '`\'"';
const LOWER = '.,_';
const NOISE = '01<>[]{}/\\|=+-*#%&?;:.,^~';
// How strongly each brightness is drawn.
const STRENGTH = [0.42, 0.58, 0.72, 0.86, 1, 1];
const BONE = '232, 226, 210';

// When things happen, in seconds from the start.
const NOISE_FOR = 0.35;
const GATHER_FOR = 1.7;
const HOLD_FOR = 0.1;

// Which way the bird faces: degrees round from side on and facing right, towards the viewer. It sits across the
// branch, so it's one of these or near it, mostly ones that show its face.
const FACINGS = [14, 26, 26, 40, 60, 85, 100, 200, 228, 262];
const START = 26;
// How upright it sits: at rest, leaning out to peer at something, and drawn up tall.
const LEAN = { rest: 44, peer: 22, tall: 57 };

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const between = (low, high) => low + Math.random() * (high - low);
// An angle in degrees as the nearest way round to it: between -180 and 180.
const nearest = (degrees) => ((degrees % 360) + 540) % 360 - 180;

// Something with weight: pulled towards where it should be, it overshoots and settles. `quick` is how fast it
// swings, `loose` how long it takes to stop (0 never, 1 at once).
const sprung = (at, quick, loose) => ({ at, to: at, speed: 0, quick, loose });
function swing(spring, seconds) {
  // In small steps: a quick spring taken a whole frame at a time flies off.
  const step = seconds / 4;
  for (let each = 0; each < 4; each++) {
    spring.speed += (-spring.quick * spring.quick * (spring.at - spring.to) - 2 * spring.loose * spring.quick * spring.speed) * step;
    spring.at += spring.speed * step;
  }
}

// `covered` says whether there's something over it: it holds still till there isn't.
export function shrikeDisplay({ stage, covered }) {
  const canvas = h('canvas', { class: 'shrike__display', 'aria-hidden': 'true' });
  const pen = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // The grid: how many letters, how big, and which cell the spot the bird stands on is in.
  let cols = 0;
  let rows = 0;
  let cellW = 0;
  let cellH = 0;
  let size = SIZE.most;
  let ground = { col: 0, row: 0 };
  // How much of the bird's world one letter covers, across and up.
  let perCol = 1;
  let perRow = 1;
  // What's in each cell: its letter, how strongly it's drawn (0 for nothing), and how deep the picture is there.
  let letters = new Uint16Array(0);
  let strength = new Uint8Array(0);
  let depth = new Float32Array(0);
  // The branch, which never moves: drawn once and copied in each frame.
  let woodLetters = new Uint16Array(0);
  let woodStrength = new Uint8Array(0);
  let woodDepth = new Float32Array(0);
  let dust = [];
  // The letters on their way into the picture, and the static left over, till it's all there.
  let motes = null;
  let spare = [];

  const grade = (light) => 1 + Math.min(Math.floor(light * STRENGTH.length), STRENGTH.length - 1);
  const pick = (set, light) => set.charCodeAt(Math.min(Math.floor(light * set.length), set.length - 1));

  // Puts what two half-height looks found into a cell, if it's nearer than what's there.
  function mark(at, first, firstLight, second, secondLight, deep) {
    if (deep >= depth[at]) return;
    depth[at] = deep;
    if (first && second) {
      // Squared up a little, so the greys and whites sit further apart.
      const light = Math.pow((firstLight + secondLight) / 2, 0.85);
      letters[at] = pick(INK, light);
      strength[at] = grade(light);
    } else {
      const light = first ? firstLight : secondLight;
      letters[at] = pick(first ? UPPER : LOWER, light);
      strength[at] = grade(light * 0.8);
    }
  }

  // Looks for something in every cell of a block of the grid, through `find(across, up)`, which leaves what it saw
  // in `saw`. `left` and `top` are where the block's looks are measured from, and `nearer` is added to their depths.
  function scan(find, saw, from, to, origin, nearer = 0) {
    const left = Math.max(Math.floor(from.col), 0);
    const right = Math.min(Math.ceil(to.col), cols - 1);
    const top = Math.max(Math.floor(from.row), 0);
    const bottom = Math.min(Math.ceil(to.row), rows - 1);
    for (let row = top; row <= bottom; row++) {
      const upper = (origin.row - row - 0.25) * perRow;
      const lower = (origin.row - row - 0.75) * perRow;
      for (let col = left; col <= right; col++) {
        const across = (col + 0.5 - origin.col) * perCol;
        const first = find(across, upper);
        const firstLight = saw.light;
        const firstDepth = saw.depth;
        const second = find(across, lower);
        if (!first && !second) continue;
        const deep = first && second ? Math.min(firstDepth, saw.depth) : first ? firstDepth : saw.depth;
        mark(row * cols + col, first, firstLight, second, saw.light, deep + nearer);
      }
    }
  }

  function measure() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const spot = stage.getBoundingClientRect();
    size = clamp(spot.height / SIZE.high, SIZE.least, SIZE.most);
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.font = `500 ${size}px ${FONT}`;
    pen.textBaseline = 'alphabetic';
    cellW = pen.measureText('M').width;
    cellH = Math.round(size * LEADING);
    cols = Math.ceil(box.width / cellW);
    rows = Math.ceil(box.height / cellH);
    letters = new Uint16Array(cols * rows);
    strength = new Uint8Array(cols * rows);
    depth = new Float32Array(cols * rows);

    // The bird fills the stage, standing with its feet this far right of and below the stage's middle.
    const perPixel = Math.max(SHOWN.up / spot.height, SHOWN.across / spot.width);
    perCol = perPixel * cellW;
    perRow = perPixel * cellH;
    ground = {
      col: (spot.left - box.left + spot.width / 2) / cellW + (PERCH[0] - REACH.x) / perCol,
      row: (spot.top - box.top + spot.height / 2) / cellH - ((PERCH[1] - REACH.y) * Math.cos(ABOVE)) / perRow,
    };

    // The branch and its leaves, once.
    depth.fill(Infinity);
    strength.fill(0);
    scan(limb, caught, { col: 0, row: ground.row - SPREAD.above / perRow }, { col: cols - 1, row: ground.row + SPREAD.below / perRow }, ground);
    for (const leaf of leaves) {
      const col = ground.col + leaf.across / perCol;
      const row = ground.row - leaf.up / perRow;
      scan(
        (across, up) => blades(leaf, across, up),
        caught,
        { col: col - leaf.reach / perCol, row: row - leaf.reach / perRow },
        { col: col + leaf.reach / perCol, row: row + leaf.reach / perRow },
        ground,
      );
    }
    woodLetters = letters.slice();
    woodStrength = strength.slice();
    woodDepth = depth.slice();
    motes = null;

    // A little dust on the wind, so the dark isn't dead.
    dust = Array.from({ length: Math.round(cols * rows * 0.004) }, () => ({
      col: Math.random() * cols,
      row: Math.floor(Math.random() * rows),
      speed: between(0.02, 0.11),
      letter: (Math.random() < 0.7 ? '.' : '·').charCodeAt(0),
    }));
  }

  // The bird: where it is, which way it faces, and how it's holding itself. Nearly all of it has weight, so it's on
  // springs: which way it faces (degrees), how far along the branch it is, how upright it sits (degrees), how far its
  // legs are bent, and where its tail hangs (degrees). The tail's the one it holds: it puts it somewhere and it
  // stays, where the rest swing and settle.
  const bird = {
    facing: sprung(START, 14, 0.72),
    along: sprung(0, 14, 0.75),
    lean: sprung(LEAN.rest, 13, 0.42),
    legs: sprung(0, 20, 0.38),
    tail: sprung(0, 26, 0.72),
    // The lean its head is held at. It follows the body's without the wobble, so the head keeps still while the body
    // rocks and breathes under it.
    neck: sprung(LEAN.rest, 18, 1),
    // How upright it means to sit just now: the hops lean from here.
    stance: LEAN.rest,
    flick: 0,
    turn: 0,
    cock: 0,
    cockTo: 0,
    // Where it's looking, round the same way as it faces, when it isn't watching the viewer.
    gaze: START,
    watching: true,
    glanceAt: 0,
    // The hop it's in the air for, if any: when it left, how long it's up and how high.
    hop: null,
    // What it has planned: things to do and when, soonest first.
    plans: [],
    // When its feet, its stance and its tail next have something to do. Each keeps its own time, so they overlap.
    nextMove: 0.3,
    nextStance: 4,
    nextPump: 0.05,
    last: 0,
  };
  const feet = { across: 0, up: 0, depth: 0 };
  const toes = { across: 0, up: 0, depth: 0 };

  const plan = (at, run) => {
    bird.plans.push({ at, run });
    bird.plans.sort((a, b) => a.at - b.at);
  };

  // A pump of its tail, at `at`: down sharply by `far` degrees and straight back, because it means to.
  function pump(at, far) {
    plan(at, () => (bird.tail.to = far));
    // Unless something else has moved it since.
    plan(at + between(0.09, 0.13), () => bird.tail.to === far && (bird.tail.to = 0));
  }

  // A hop, the way a small bird does one, starting at `at`: its legs fold and it tips forward, it shoves off, tucks
  // its feet and flicks its wings, and comes down on its legs again (see `behave` for the landing). Says how long it
  // all takes.
  function hop(at, { round = 0, shuffle = 0, high, length }) {
    const gather = 0.07 + 0.5 * high;
    plan(at, () => {
      bird.legs.to = 0.04 + 0.4 * high;
      bird.lean.to = bird.stance - 4 - 45 * high;
      // Its tail comes up as it tips forward, and stays up till it's down again.
      bird.tail.to = -4 - 25 * high;
    });
    plan(at + gather, (now) => {
      // The shove: its legs straighten faster than it can follow.
      bird.legs.to = 0;
      bird.legs.speed -= 1.2 + 6 * high;
      bird.lean.to = bird.stance - 2;
      bird.facing.to += round;
      bird.along.to = clamp(bird.along.to + shuffle, -0.4, 0.4);
      // It's round and across by the time it's down, give or take: the rest it settles on the branch.
      bird.facing.quick = bird.along.quick = 4.6 / length;
      bird.hop = { at: now, length, high };
    });
    return gather + length;
  }

  // Its feet: picks the next thing for them to do. Says how long it takes.
  function move(time) {
    const whim = Math.random();
    if (whim < 0.28) {
      // Hops round to face another way, the shorter way round and higher the further it is. Its head goes first.
      let facing = bird.facing.to;
      while (Math.abs(nearest(facing - bird.facing.to)) < 12) facing = FACINGS[Math.floor(Math.random() * FACINGS.length)];
      const round = nearest(facing - bird.facing.to);
      const far = Math.abs(round) / 180;
      const lead = between(0.12, 0.3);
      bird.watching = false;
      bird.gaze = bird.facing.to + clamp(round, -76, 76);
      bird.glanceAt = time + lead + 0.7;
      return lead + hop(time + lead, { round, high: 0.07 + 0.17 * far, length: 0.2 + 0.22 * far });
    }
    if (whim < 0.56) {
      // Shuffles along the branch in two or three quick hops, none quite like the last.
      const way = bird.along.to > 0.15 ? -1 : bird.along.to < -0.15 ? 1 : Math.random() < 0.5 ? -1 : 1;
      let took = 0;
      for (let each = Math.random() < 0.5 ? 2 : 3; each > 0; each--) {
        took += hop(time + took, { shuffle: way * between(0.08, 0.17), round: between(-8, 8), high: between(0.03, 0.065), length: between(0.14, 0.2) }) + between(0.06, 0.26);
      }
      return took;
    }
    if (whim < 0.88) {
      // Fidgets: shifts its feet and settles again, a little differently.
      return hop(time, { round: between(-14, 14), shuffle: between(-0.04, 0.04), high: between(0.012, 0.03), length: 0.12 });
    }
    // Bobs on the spot, twice, the second smaller.
    const again = time + between(0.24, 0.34);
    plan(time, () => (bird.legs.speed += 1.3));
    plan(again, () => (bird.legs.speed += 0.9));
    pump(time, 16);
    pump(again, 10);
    return 0.6;
  }

  // Its stance: now and then it leans right out after something below, or draws itself up tall. Says how long for.
  function shift(time) {
    const held = between(0.9, 2.6);
    if (Math.random() < 0.6) {
      // It looks first, then leans out after its head, and has a look with the other eye before it sits back.
      bird.watching = false;
      bird.gaze = bird.facing.to + between(-14, 14);
      bird.cockTo = between(12, 24) * (Math.random() < 0.5 ? -1 : 1) * DEG;
      bird.glanceAt = time + held + 0.4;
      plan(time + 0.16, () => { bird.stance = bird.lean.to = LEAN.peer; bird.legs.to = 0.04; });
      plan(time + held * between(0.4, 0.65), () => (bird.cockTo = -bird.cockTo));
    } else {
      plan(time, () => { bird.stance = bird.lean.to = LEAN.tall; bird.legs.to = -0.03; });
      pump(time, 11);
    }
    plan(time + held, () => { bird.stance = bird.lean.to = LEAN.rest; bird.legs.to = 0; });
    return held;
  }

  // The bird's own business, `time` seconds after it came alive.
  function behave(time) {
    const passed = clamp(time - bird.last, 0, 0.06);
    bird.last = time;
    while (bird.plans.length && bird.plans[0].at <= time) bird.plans.shift().run(time);
    // Things come in fits and starts: as often as not the next follows straight on, then nothing for a while.
    if (time > bird.nextMove && !bird.hop) {
      bird.nextMove = time + move(time) + (Math.random() < 0.45 ? between(0.1, 0.55) : between(1.2, 4.4));
    }
    if (time > bird.nextStance && !bird.hop) bird.nextStance = time + shift(time) + between(2.5, 8);
    if (time > bird.nextPump && !bird.hop) {
      pump(time, between(14, 26));
      bird.nextPump = time + (Math.random() < 0.3 ? between(0.25, 0.5) : between(1.6, 6));
    }

    if (bird.hop) {
      const part = clamp((time - bird.hop.at) / bird.hop.length, 0, 1);
      const big = clamp(bird.hop.high / 0.09, 0.25, 1);
      // Wings out in a flutter or two, and upright again on the way down, to land on its feet.
      bird.flick = big * Math.sin(Math.PI * part) ** 0.5 * (0.6 + 0.4 * Math.sin(part * Math.PI * (big > 0.8 ? 5 : 3)));
      if (part > 0.5) bird.lean.to = bird.stance + 5;
      if (part === 1) {
        // Landing: its legs take it, its weight carries on forward, and its tail goes down to steady it.
        bird.legs.speed += 0.8 + 8 * bird.hop.high;
        bird.lean.speed -= 30 + 380 * bird.hop.high;
        pump(time, 8 + 70 * bird.hop.high);
        bird.lean.to = bird.stance;
        bird.hop = null;
      }
    } else bird.flick *= Math.exp(-21 * passed);
    bird.neck.to = bird.lean.to;
    for (const each of [bird.facing, bird.along, bird.lean, bird.legs, bird.tail, bird.neck]) swing(each, passed);

    // It watches whoever's looking for as long as its neck allows, and looks off now and then. A look is a real one:
    // somewhere well away from the last, or the same place with its head tipped the other way. Then it holds.
    const viewer = nearest(90 - bird.facing.at);
    if (time > bird.glanceAt) {
      const from = bird.turn / DEG;
      if (Math.random() < 0.3) {
        bird.cockTo = between(10, 20) * DEG * (bird.cockTo ? -Math.sign(bird.cockTo) : Math.random() < 0.5 ? -1 : 1);
      } else {
        const back = !bird.watching && Math.abs(viewer) < 100 && Math.abs(viewer - from) > 18 && Math.random() < 0.8;
        let off = from;
        for (let tries = 0; tries < 8 && Math.abs(off - from) < 24; tries++) off = between(-70, 70);
        bird.watching = back;
        bird.gaze = bird.facing.to + off;
        bird.cockTo = Math.random() < 0.5 ? 0 : between(-14, 14) * DEG;
      }
      // Now and then a second look follows straight on; otherwise it stays on what it's found.
      bird.glanceAt = time + (Math.random() < 0.3 ? between(0.35, 0.8) : between(1.5, 4.5));
    }
    // Its head goes in one quick jerk and stops dead, and stays on what it's looking at while the rest of it hops
    // about: no drifting in, and nothing in between.
    const aim = clamp(bird.watching && Math.abs(viewer) < 100 ? viewer : nearest(bird.gaze - bird.facing.at), -78, 78) * DEG;
    const round = aim - bird.turn;
    const tip = bird.cockTo - bird.cock;
    bird.turn += clamp(round, -(4 + 16 * Math.abs(round)) * passed, (4 + 16 * Math.abs(round)) * passed);
    bird.cock += clamp(tip, -(2.5 + 14 * Math.abs(tip)) * passed, (2.5 + 14 * Math.abs(tip)) * passed);
  }

  function drawBird(time) {
    // In the air: how high it is, and how far its feet are tucked up under it.
    let lift = 0;
    let tuck = 0;
    if (bird.hop) {
      const part = clamp((time - bird.hop.at) / bird.hop.length, 0, 1);
      lift = bird.hop.high * 4 * part * (1 - part);
      tuck = 0.14 * clamp(bird.hop.high / 0.08, 0.2, 1) * Math.sin(Math.PI * part) ** 0.7;
    }
    // It breathes, and it's never quite still: its weight wanders, and it sways a little. Its head doesn't go with
    // any of that.
    const breath = Math.sin(time * 2.4);
    const wander = Math.sin(time * 0.53 + 1) * Math.sin(time * 0.31);
    const sway = 2.5 * Math.sin(time * 0.41 + 2) * Math.sin(time * 0.17 + 0.5);
    view(-(bird.facing.at + sway) * DEG, ABOVE);
    pose({
      lean: (bird.lean.at + 0.8 * breath + 2.2 * wander) * DEG,
      neck: bird.neck.at * DEG,
      turn: bird.turn - sway * DEG,
      cock: bird.cock,
      dip: clamp(bird.tail.at, -22, 42) * DEG,
      flick: bird.flick,
      crouch: bird.legs.at + tuck + 0.006 * breath,
    });
    // Its feet go where the branch is, however it's turned, or as far above it as it's hopped: the rest of it
    // follows from there.
    foothold(bird.along.at, feet);
    footing(toes);
    const middle = {
      col: ground.col + (feet.across - toes.across) / perCol,
      row: ground.row - (feet.up + lift + tuck - toes.up) / perRow,
    };
    scan(
      look,
      seen,
      { col: middle.col - REACH.radius / perCol, row: middle.row - REACH.radius / perRow },
      { col: middle.col + REACH.radius / perCol, row: middle.row + REACH.radius / perRow },
      middle,
      feet.depth - toes.depth,
    );
  }

  // `drift` is how far it's blown since the last frame, in thirtieths of a second.
  function drawDust(drift) {
    for (const mote of dust) {
      mote.col = (mote.col + mote.speed * drift) % cols;
      const at = mote.row * cols + Math.floor(mote.col);
      if (!strength[at]) {
        letters[at] = mote.letter;
        strength[at] = 1;
      }
    }
  }

  // Takes the picture that's there apart: each of its letters starts somewhere else, as static, with a way back.
  function scatter() {
    const anywhere = () => ({ col: Math.random() * cols, row: Math.random() * rows });
    motes = [];
    strength.forEach((strong, at) => {
      if (!strong) return;
      const to = { col: at % cols, row: Math.floor(at / cols) };
      // From anywhere in the frame, but nearer more often than not, so they don't all have to cross it.
      const far = (from) => Math.hypot((from.col - to.col) * cellW, (from.row - to.row) * cellH);
      const from = [anywhere(), anywhere(), anywhere()].sort((a, b) => far(a) - far(b))[0];
      const takes = between(0.4, 0.65);
      motes.push({ at, from, to, strong, letter: letters[at], leaves: between(0, 1 - takes), takes, bend: between(-0.3, 0.3) });
    });
    // Enough more that the whole frame's alive with it at first. It goes out as the rest settles.
    spare = Array.from({ length: Math.round(cols * rows * 0.16) }, () => ({ ...anywhere(), until: between(0.05, 0.75) }));
  }

  const flicker = () => pick(NOISE, Math.random());

  // The static settling into the picture, `part` of the way from 0 to 1.
  function gather(part) {
    strength.fill(0);
    const put = (col, row, letter, strong) => {
      if (col < 0 || col >= cols || row < 0 || row >= rows) return;
      const at = Math.floor(row) * cols + Math.floor(col);
      letters[at] = letter;
      strength[at] = strong;
    };
    for (const each of spare) if (part < each.until && Math.random() < 0.75) put(each.col, each.row, flicker(), 1);
    for (const { from, to, leaves, takes, bend } of motes) {
      const gone = clamp((part - leaves) / takes, 0, 1);
      if (gone === 1 || (!gone && Math.random() < 0.25)) continue;
      // Slow to leave, quick across and gently in, on a bit of a curve.
      const way = gone < 0.5 ? 4 * gone ** 3 : 1 - (2 - 2 * gone) ** 3 / 2;
      const aside = bend * Math.sin(Math.PI * way);
      const across = to.col - from.col;
      const down = to.row - from.row;
      put(from.col + across * way - (down * aside * cellH) / cellW, from.row + down * way + (across * aside * cellW) / cellH, flicker(), gone > 0.5 ? 3 : 2);
    }
    // The ones that are home, over the rest: lit up as they land.
    for (const { at, strong, letter, leaves, takes } of motes) {
      const since = part - leaves - takes;
      if (since < 0) continue;
      letters[at] = letter;
      strength[at] = since < 0.04 ? STRENGTH.length : strong;
    }
  }

  function paint() {
    pen.clearRect(0, 0, cols * cellW + 1, rows * cellH + 1);
    const base = Math.round(cellH * 0.76);
    for (let level = 1; level <= STRENGTH.length; level++) {
      pen.fillStyle = `rgba(${BONE}, ${STRENGTH[level - 1]})`;
      for (let at = 0; at < letters.length; at++) {
        if (strength[at] !== level) continue;
        pen.fillText(String.fromCharCode(letters[at]), (at % cols) * cellW, Math.floor(at / cols) * cellH + base);
      }
    }
  }

  // One frame, `time` seconds in.
  let drawn = 0;
  function frame(time) {
    if (!cols) return;
    const since = clamp(time - drawn, 0, 0.06);
    drawn = time;
    const gathered = (time - NOISE_FOR) / GATHER_FOR;
    if (gathered < 1 && motes) {
      gather(gathered);
      paint();
      return;
    }
    const alive = Math.max(time - NOISE_FOR - GATHER_FOR - HOLD_FOR, 0);
    letters.set(woodLetters);
    strength.set(woodStrength);
    depth.set(woodDepth);
    if (alive > 0) behave(alive);
    drawBird(alive);
    drawDust(alive > 0 ? since * 30 : 0);
    if (gathered < 1) {
      scatter();
      gather(gathered);
    } else motes = null;
    paint();
  }

  let started = 0;
  let last = -Infinity;
  let held = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    if (still.matches) return;
    if (covered()) {
      held ||= now;
      return;
    }
    if (now - last < 1000 / RATE - 2) return;
    last = now;
    started ||= now;
    // It carries on from where it was.
    if (held) started += now - held;
    held = 0;
    frame((now - started) / 1000);
  }

  // Someone who's asked for less motion gets the picture all there and sitting still.
  const settle = () => still.matches && frame(NOISE_FOR + GATHER_FOR);

  new ResizeObserver(() => {
    measure();
    settle();
  }).observe(canvas);
  new ResizeObserver(() => {
    measure();
    settle();
  }).observe(stage);
  still.addEventListener('change', settle);

  // The letters are measured in the page's own typeface, so it has to be here first.
  (document.fonts?.load(`500 ${SIZE.most}px "IBM Plex Mono"`) ?? Promise.resolve()).catch(() => {}).then(() => {
    measure();
    settle();
    requestAnimationFrame(tick);
  });

  return canvas;
}

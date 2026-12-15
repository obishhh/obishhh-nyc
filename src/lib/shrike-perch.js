// What the shrike stands on: a thorny branch that comes in from the right and away from the viewer, and ends in a few
// twigs and leaves. Made the way the bird is (see shrike-bird.js), in the bird's units, and looked at from one fixed
// place. Nothing on it moves: the bird does the moving.
//
// Right is +x, up is +y, and +z comes towards the viewer. The bird stands at the origin until it shuffles along.
import { LIGHT } from './shrike-bird.js';

const DEG = Math.PI / 180;

// How long a line is, from how far it goes each way. (Math.hypot is slow, and this is asked millions of times.)
const far = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
// Looked at from a little above.
export const ABOVE = 9 * DEG;
const UP_COS = Math.cos(ABOVE);
const UP_SIN = Math.sin(ABOVE);
// The branch runs off to the right and away at this angle, so the bird can sit across it and still be seen side on.
const SLANT = 32 * DEG;
const RUN = [Math.cos(SLANT), 0, -Math.sin(SLANT)];
const OUT = [Math.sin(SLANT), 0, Math.cos(SLANT)];

// The light the bird's seen by, in this world.
const light = [LIGHT[0], LIGHT[1] * UP_COS - LIGHT[2] * UP_SIN, -LIGHT[1] * UP_SIN - LIGHT[2] * UP_COS];

// A spot on or by the branch: `along` it, `up`, and `out` to the side nearer the viewer.
const at = (along, up, out = 0) => [along * RUN[0] + out * OUT[0], up, along * RUN[2] + out * OUT[2]];

// The limb, as a run of spots and how thick it is at each: from way off screen to its tip.
const LIMB = [
  [at(7, -2.3), 0.15],
  [at(2.9, -0.62), 0.11],
  [at(1.9, -0.3, 0.05), 0.095],
  [at(1, -0.1), 0.08],
  [at(0.45, -0.02), 0.07],
  [at(-0.45, 0.02), 0.06],
  [at(-1, 0.1, 0.03), 0.045],
  [at(-1.45, 0.24), 0.03],
  [at(-1.75, 0.4, -0.02), 0.013],
];
// Where the bird can stand: the level stretch in the middle.
const STAND = { from: LIMB[5][0], to: LIMB[4][0], low: -0.45, high: 0.45 };

const TWIGS = [
  [[at(1.15, -0.13), 0.04], [at(1.35, 0.25, 0.1), 0.03], [at(1.7, 0.55, 0.16), 0.012]],
  [[at(-0.78, 0.07), 0.03], [at(-0.95, -0.16, 0.12), 0.022], [at(-1.2, -0.3, 0.2), 0.01]],
];
// Thorns: where each starts, and where its point is.
const THORNS = [
  [at(2.3, -0.42), at(2.36, -0.2, 0.03)],
  [at(1.55, -0.2), at(1.5, 0.0, 0.06)],
  [at(0.66, -0.02), at(0.72, 0.16, 0.05)],
  [at(-0.64, 0.06), at(-0.7, 0.22, -0.02)],
  [at(-1.2, 0.2), at(-1.14, 0.36, 0.04)],
  [at(1.3, 0.2, 0.09), at(1.18, 0.3, 0.12)],
];

// Every straight piece of wood: from, to, and how thick at each end. Filled in once, below.
const WOOD = [];
for (const run of [LIMB, ...TWIGS]) {
  for (let i = 1; i < run.length; i++) WOOD.push([run[i - 1][0], run[i][0], run[i - 1][1], run[i][1], 0]);
}
for (const [from, to] of THORNS) WOOD.push([from, to, 0.022, 0.003, 1]);

// The leaves: where each hangs from, which way it points (right, up, towards the viewer), and how long it is.
const LEAVES = [
  [at(1.7, 0.55, 0.16), [0.5, 0.8, 0.2], 0.3],
  [at(1.52, 0.4, 0.13), [-0.7, 0.6, 0.3], 0.26],
  [at(1.4, 0.3, 0.11), [0.9, 0.15, 0.3], 0.27],
  [at(1.62, 0.48, 0.15), [0.95, 0.3, -0.1], 0.22],
  [at(-1.2, -0.3, 0.2), [-0.6, -0.75, 0.2], 0.28],
  [at(-1.05, -0.22, 0.15), [0.2, -0.95, 0.2], 0.24],
  [at(-1.75, 0.4, -0.02), [-0.75, 0.6, 0.1], 0.28],
  [at(-1.7, 0.37, -0.02), [-0.95, -0.2, 0.2], 0.24],
  [at(-1.45, 0.24), [-0.1, 0.95, 0.2], 0.22],
].map(([from, towards, length], number) => {
  const size = Math.hypot(...towards);
  return {
    from,
    rest: towards.map((each) => each / size),
    length,
    number,
    // Where it hangs: its middle, which way it points, and which way its face and its edge look.
    middle: [0, 0, 0],
    axis: [0, 0, 0],
    face: [0, 0, 0],
    edge: [0, 0, 0],
    // Where its middle shows in the view, and how far it reaches from there.
    across: 0,
    up: 0,
    depth: 0,
    reach: length * 0.6,
  };
});
export const leaves = LEAVES;

// Hangs each leaf where it rests: on its stalk, its face turned a little off the viewer, each by its own amount.
for (const leaf of LEAVES) {
  const twist = 0.35 + 0.5 * Math.sin(leaf.number * 2.3);
  const [ax, ay, az] = leaf.rest;
  leaf.axis[0] = ax; leaf.axis[1] = ay; leaf.axis[2] = az;
  // Its face looks at the viewer as near as it can, then turns by its twist.
  let fx = -az * ax;
  let fy = -az * ay;
  let fz = 1 - az * az;
  const size = far(fx, fy, fz) || 1;
  fx /= size; fy /= size; fz /= size;
  const ex = ay * fz - az * fy;
  const ey = az * fx - ax * fz;
  const ez = ax * fy - ay * fx;
  const tc = Math.cos(twist);
  const ts = Math.sin(twist);
  leaf.face[0] = fx * tc + ex * ts; leaf.face[1] = fy * tc + ey * ts; leaf.face[2] = fz * tc + ez * ts;
  leaf.edge[0] = ex * tc - fx * ts; leaf.edge[1] = ey * tc - fy * ts; leaf.edge[2] = ez * tc - fz * ts;
  for (let i = 0; i < 3; i++) leaf.middle[i] = leaf.from[i] + leaf.axis[i] * leaf.length * 0.5;
  leaf.across = leaf.middle[0];
  leaf.up = leaf.middle[1] * UP_COS - leaf.middle[2] * UP_SIN;
  leaf.depth = -leaf.middle[1] * UP_SIN - leaf.middle[2] * UP_COS;
}

// How light the last spot asked about is, before the light falls on it.
let tone = 0;

// How far (x, y, z) is from the wood.
function wood(x, y, z) {
  let nearest = Infinity;
  for (const [a, b, thick, thin, thorn] of WOOD) {
    const bx = b[0] - a[0];
    const by = b[1] - a[1];
    const bz = b[2] - a[2];
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const along = Math.min(Math.max((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0), 1);
    const gap = far(px - bx * along, py - by * along, pz - bz * along) - (thick + (thin - thick) * along);
    if (gap < nearest) {
      nearest = gap;
      // Bark: dull, with a grain along it. Thorns are paler.
      tone = thorn ? 0.5 : 0.3 + 0.1 * Math.sin(x * 21 + y * 9) * Math.sin(x * 8.3 + z * 5 + 1.3);
    }
  }
  return nearest;
}

// How far (x, y, z) is from one leaf: a thin pointed oval.
let leaf = LEAVES[0];
function blade(x, y, z) {
  const px = x - leaf.middle[0];
  const py = y - leaf.middle[1];
  const pz = z - leaf.middle[2];
  const a = (px * leaf.axis[0] + py * leaf.axis[1] + pz * leaf.axis[2]) / (leaf.length * 0.5);
  const e = (px * leaf.edge[0] + py * leaf.edge[1] + pz * leaf.edge[2]) / (leaf.length * 0.24);
  const f = (px * leaf.face[0] + py * leaf.face[1] + pz * leaf.face[2]) / 0.02;
  const k0 = far(a, e, f);
  const k1 = far(a / (leaf.length * 0.5), e / (leaf.length * 0.24), f / 0.02);
  // Paler down its middle, where the rib is.
  tone = Math.abs(e) < 0.22 ? 0.66 : 0.5;
  return k1 < 1e-6 ? -0.02 : (k0 * (k0 - 1)) / k1;
}

// What a ray saw: how deep, and how bright.
export const caught = { depth: Infinity, light: 0 };

// Walks a ray away from the viewer through the spot `across` and `up` from where the bird stands, from `near` to
// `end`, asking `shape` how far off it is.
function cast(shape, across, up, near, end) {
  const ox = across;
  const oy = up * UP_COS;
  const oz = -up * UP_SIN;
  let t = near;
  for (let step = 0; step < 48 && t < end; step++) {
    const x = ox;
    const y = oy - UP_SIN * t;
    const z = oz - UP_COS * t;
    const gap = shape(x, y, z);
    if (gap < 0.006) {
      const hue = tone;
      const e = 0.01;
      const a = shape(x + e, y - e, z - e);
      const b = shape(x - e, y - e, z + e);
      const c = shape(x - e, y + e, z - e);
      const f = shape(x + e, y + e, z + e);
      let nx = a - b - c + f;
      let ny = -a - b + c + f;
      let nz = -a + b - c + f;
      const size = far(nx, ny, nz) || 1;
      nx /= size; ny /= size; nz /= size;
      // A leaf's lit on whichever face is showing.
      let lit = nx * light[0] + ny * light[1] + nz * light[2];
      lit = shape === blade ? Math.abs(lit) : Math.max(lit, 0);
      caught.depth = t;
      caught.light = Math.min(hue * (0.25 + 0.75 * lit), 1);
      return true;
    }
    t += gap * 0.9;
  }
  return false;
}

// Looks for the wood through a spot in the view. The branch goes away to the right, so that's where to look.
export function limb(across, up) {
  const about = (across / RUN[0]) * -RUN[2] * UP_COS;
  return cast(wood, across, up, about - 0.9, about + 0.9);
}

// Looks for one of the leaves.
export function blades(which, across, up) {
  leaf = which;
  return cast(blade, across, up, which.depth - which.reach, which.depth + which.reach);
}

// How far above and below where the bird stands the wood shows on the screen.
export const SPREAD = { above: 0.75, below: 2.6 };

// Where the bird's feet are when it has shuffled `along` the branch: across, up, and how deep, written to `into`.
// Says how far along it could actually get.
export function foothold(along, into) {
  const went = Math.min(Math.max(along, STAND.low), STAND.high);
  const part = (went - STAND.low) / (STAND.high - STAND.low);
  const x = STAND.from[0] + (STAND.to[0] - STAND.from[0]) * part;
  const y = STAND.from[1] + (STAND.to[1] - STAND.from[1]) * part;
  const z = STAND.from[2] + (STAND.to[2] - STAND.from[2]) * part;
  into.across = x;
  into.up = y * UP_COS - z * UP_SIN;
  into.depth = -y * UP_SIN - z * UP_COS;
  return went;
}

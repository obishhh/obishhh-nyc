// A loggerhead shrike, as a shape you can ask "how far is the nearest feather from here?" The display walks a ray
// from each letter's spot on the screen towards the bird and asks that until it lands, then asks how bright that
// spot is. No picture anywhere: the bird is a handful of rounded solids, so it can turn, lean, look about and pump
// its tail.
//
// The bird looks along +x, up is +y, and it's about two units from bill to tail tip. One bird at a time.
const DEG = Math.PI / 180;

// How long a line is, from how far it goes each way. (Math.hypot is slow, and this is asked millions of times.)
const far = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

const BODY = 1;
const HEAD = 2;
const BILL = 3;
const WING = 4;
const TAIL = 5;
const LEG = 6;

// Where the head sits and the tail starts, along the body and off its back.
const NECK = [0.606, 0.109];
const RUMP = [-0.424, -0.007];
// How far the tail hangs below the line of the body.
const DROOP = 16 * DEG;
// Where the feet hold on, standing straight.
export const PERCH = [0.1, -0.64, 0];
// Everything the bird can reach in any pose is inside this ball.
export const REACH = { x: -0.02, y: -0.2, z: 0, radius: 1.32 };

// Feathers, from black to white.
const BLACK = 0.02;
const GREY = 0.4;
const WHITE = 0.96;

// The light, as the viewer sees it: how far to the right, up and away it shines from. Over the left shoulder. The
// branch is lit by it too.
const lightSize = far(-0.5, 0.62, -0.6);
export const LIGHT = [-0.5 / lightSize, 0.62 / lightSize, -0.6 / lightSize];

// The pose: how upright it sits, where the head is and how it's turned and cocked, and where the tail is and points.
let leanCos = 1;
let leanSin = 0;
let headX = 0;
let headY = 0;
let headCos = 1;
let headSin = 0;
let cockCos = 1;
let cockSin = 0;
let rumpX = 0;
let rumpY = 0;
let tailX = 0;
let tailY = -1;
// How far the wings are lifted off the body and the tail's fanned, from 0 to 1: it flicks them when it hops.
let flare = 0;
// How far its legs are bent: the body comes down this far towards its feet. Negative, and it's up on its toes.
let bent = 0;

// The view: looking along `d`, with `r` to the right and `u` up, and the light it's seen by.
const d = [0, 0, -1];
const r = [1, 0, 0];
const u = [0, 1, 0];
const light = [0, 1, 0];

// Which part the last look at the shape was nearest.
let part = 0;

// `lean` is the body's long axis up from level, `neck` the lean the head's held at (the body's, unless it's keeping
// its head still), `turn` and `cock` the head's, `dip` the tail's below where it hangs: all in radians. `flick` is how far the wings and tail are flicked out, from 0 to 1, and `crouch` how far the legs
// are bent, in the bird's own units: the feet come up under it, so stand it by `footing`, not PERCH.
export function pose({ lean = 44 * DEG, neck = lean, turn = 0, cock = 0, dip = 0, flick = 0, crouch = 0 }) {
  flare = flick;
  bent = Math.min(Math.max(crouch, -0.05), 0.3);
  leanCos = Math.cos(lean);
  leanSin = Math.sin(lean);
  headX = NECK[0] * Math.cos(neck) - NECK[1] * Math.sin(neck);
  headY = NECK[0] * Math.sin(neck) + NECK[1] * Math.cos(neck);
  rumpX = RUMP[0] * leanCos - RUMP[1] * leanSin;
  rumpY = RUMP[0] * leanSin + RUMP[1] * leanCos;
  headCos = Math.cos(turn);
  headSin = Math.sin(turn);
  cockCos = Math.cos(cock);
  cockSin = Math.sin(cock);
  const tail = lean + DROOP + dip;
  tailX = -Math.cos(tail);
  tailY = -Math.sin(tail);
}

// Looked at from `around` the bird (0 is side on, the bird facing right) and from a little `above`. The shading
// stays put as the bird turns: the light belongs to the viewer.
export function view(around, above) {
  const ca = Math.cos(around);
  const sa = Math.sin(around);
  const cb = Math.cos(above);
  const sb = Math.sin(above);
  d[0] = sa * cb; d[1] = -sb; d[2] = -ca * cb;
  r[0] = ca; r[1] = 0; r[2] = sa;
  u[0] = sa * sb; u[1] = cb; u[2] = -ca * sb;
  for (let i = 0; i < 3; i++) light[i] = LIGHT[0] * r[i] + LIGHT[1] * u[i] + LIGHT[2] * d[i];
}

function ellipsoid(x, y, z, rx, ry, rz) {
  const k0 = far(x / rx, y / ry, z / rz);
  const k1 = far(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

// The head's own corner of the world: turned and cocked with it. Written to `local`.
const local = [0, 0, 0];
function inHead(x, y, z) {
  const hx = x - headX;
  const hy = y - headY;
  const tx = hx * headCos + z * headSin;
  const tz = -hx * headSin + z * headCos;
  local[0] = tx;
  local[1] = hy * cockCos + tz * cockSin;
  local[2] = -hy * cockSin + tz * cockCos;
}

// How far (x, y, z) is from the bird: negative inside. Leaves which part is nearest in `part`.
function distance(x, y, z) {
  // The body, leaning back.
  const bx = x * leanCos + y * leanSin;
  const by = -x * leanSin + y * leanCos;
  const body = ellipsoid(bx, by, z, 0.5, 0.33, 0.31);

  // The head: big for the bird, and flat on top. Melted into the body, so there's a neck.
  inHead(x, y, z);
  const hx = local[0];
  const hy = local[1];
  const hz = local[2];
  const head = ellipsoid(hx, hy, hz, 0.265, 0.235, 0.24);
  const blend = Math.max(0.14 - Math.abs(body - head), 0) / 0.14;
  let nearest = Math.min(body, head) - blend * blend * 0.14 * 0.25;
  part = head < body ? HEAD : BODY;

  // The bill: stout, tapering, and hooked at the tip.
  let along = Math.min(Math.max((hx - 0.2) / 0.2, 0), 1);
  const bill = far(hx - 0.2 - 0.2 * along, hy + 0.01 + 0.035 * along, hz) - (0.078 - 0.05 * along);
  const hook = far(hx - 0.405, hy + 0.085, hz) - 0.028;
  const beak = Math.min(bill, hook);
  if (beak < nearest) { nearest = beak; part = BILL; }

  // The wings, folded flat against each side and crossing over the rump.
  const wing = ellipsoid(bx + 0.11, by - 0.05 - 0.05 * flare, Math.abs(z) - 0.265 - 0.07 * flare, 0.46, 0.2, 0.075);
  if (wing < nearest) { nearest = wing; part = WING; }

  // The tail: long, thin, and a little wider at the tip.
  const px = x - rumpX;
  const py = y - rumpY;
  const down = px * tailX + py * tailY;
  const across = -px * tailY + py * tailX;
  const qx = Math.abs(down - 0.5) - 0.47;
  const qy = Math.abs(across) - 0.012;
  const qz = Math.abs(z) - (0.06 + 0.035 * down) * (1 + 0.7 * flare);
  const tail = far(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.02;
  if (tail < nearest) { nearest = tail; part = TAIL; }

  // Two thin legs down to the branch, and a foot round it.
  const lz = Math.abs(z) - 0.085;
  const shin = 0.36 - bent;
  along = Math.min(Math.max((-0.26 - y) / shin, 0), 1);
  const leg = far(x - 0.06 - 0.04 * along, y + 0.26 + shin * along, lz) - 0.03;
  const foot = far(x - PERCH[0], y - PERCH[1] - bent, lz) - 0.055;
  const stand = Math.min(leg, foot);
  if (stand < nearest) { nearest = stand; part = LEG; }

  return nearest;
}

// How light the feathers are at a spot on the bird: the grey back, the white front, and the black mask, wings and tail.
function feathers(x, y, z) {
  distance(x, y, z);
  const bx = x * leanCos + y * leanSin;
  const by = -x * leanSin + y * leanCos;
  switch (part) {
    case BODY:
      return by < 0.05 + 0.12 * bx ? WHITE : GREY;
    case HEAD: {
      inHead(x, y, z);
      const [hx, hy, hz] = local;
      // The mask: from the bill back through the eye, and thinly over the bill.
      if (hy > -0.04 && hy < 0.07 && hx > -0.15 && (Math.abs(hz) > 0.1 || hx > 0.19)) return BLACK;
      return hy <= -0.04 ? WHITE : GREY;
    }
    case WING: {
      const wx = bx + 0.11;
      const wy = by - 0.05 - 0.05 * flare;
      // A white flash at the base of the flight feathers, and grey shoulders.
      if (wx > -0.2 && wx < -0.07 && wy < 0.02 && wy > -0.13) return WHITE;
      return wx > 0.24 ? GREY : BLACK;
    }
    case TAIL: {
      const down = (x - rumpX) * tailX + (y - rumpY) * tailY;
      // White outer feathers and a white tip.
      return Math.abs(z) > (0.04 + 0.035 * down) * (1 + 0.7 * flare) || down > 0.9 ? WHITE : BLACK;
    }
    case BILL:
      return BLACK;
    default:
      return 0.05;
  }
}

// What a ray sees: how far along it the bird is, and how bright the spot it lands on.
export const seen = { depth: Infinity, light: 0 };

// Looks at the bird through the point `across` and `up` from the middle of its ball, in the view's own directions.
// Says whether there's any bird there, and leaves what it saw in `seen`.
export function look(across, up) {
  const off = across * across + up * up;
  const reach = REACH.radius * REACH.radius;
  if (off >= reach) return false;
  const half = Math.sqrt(reach - off);
  const ox = REACH.x + r[0] * across + u[0] * up;
  const oy = REACH.y + r[1] * across + u[1] * up;
  const oz = REACH.z + r[2] * across + u[2] * up;
  let t = -half;
  for (let step = 0; step < 56 && t < half; step++) {
    const x = ox + d[0] * t;
    const y = oy + d[1] * t;
    const z = oz + d[2] * t;
    const gap = distance(x, y, z);
    if (gap < 0.006) {
      // Which way the surface faces, from how the distance changes around it.
      const e = 0.012;
      const a = distance(x + e, y - e, z - e);
      const b = distance(x - e, y - e, z + e);
      const c = distance(x - e, y + e, z - e);
      const f = distance(x + e, y + e, z + e);
      let nx = a - b - c + f;
      let ny = -a - b + c + f;
      let nz = -a + b - c + f;
      const size = far(nx, ny, nz) || 1;
      nx /= size; ny /= size; nz /= size;
      const lit = Math.max(nx * light[0] + ny * light[1] + nz * light[2], 0);
      const edge = 1 - Math.abs(nx * d[0] + ny * d[1] + nz * d[2]);
      // Black feathers still catch a little light, or they'd be holes in a dark page.
      const tone = 0.13 + 0.87 * feathers(x, y, z);
      seen.depth = t;
      seen.light = Math.min(tone * (0.2 + 0.8 * lit) + 0.2 * edge * edge * edge, 1);
      return true;
    }
    t += gap * 0.9;
  }
  return false;
}

// Where a spot in the bird's world lands in the view: across, up, and how deep, measured as `look` measures them.
export function place(x, y, z, into) {
  const px = x - REACH.x;
  const py = y - REACH.y;
  const pz = z - REACH.z;
  into.across = px * r[0] + py * r[1] + pz * r[2];
  into.up = px * u[0] + py * u[1] + pz * u[2];
  into.depth = px * d[0] + py * d[1] + pz * d[2];
  return into;
}

// Where its feet are in the view, as it's standing now.
export function footing(into) {
  return place(PERCH[0], PERCH[1] + bent, PERCH[2], into);
}

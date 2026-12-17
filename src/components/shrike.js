import { h } from '../lib/dom.js';
import { shrikeDisplay } from './shrike-display.js';
import { shrikeScene } from './shrike-scenes.js';
import { shrikeSpecs } from './shrike-specs.js';

// What it does, in six: what it watches, what it does about it, and what a card says when it's opened: the point of it
// in a line or two, then how it works, from what it looks at to what it does about it. Nothing here names a place, a
// company or a person: keep it so.
const DOES = [
  {
    sees: 'Forests',
    acts: 'Fights bad logging',
    lead: 'Objects to logging in protected bird habitat, and uses satellites to flag cutting outside approved areas.',
    rows: [
      ['Input', 'Proposed logging, and protected bird habitat.'],
      ['Analysis', 'Lays one map over the other and measures the overlap.'],
      ['Action', 'Files a public comment. The state answers in writing.'],
      ['Then', 'Checks satellite images every season for trees cut outside the lines.'],
    ],
  },
  {
    sees: 'Oceans',
    acts: 'Reports dark ships',
    lead: 'Finds possible oil slicks and untracked ships near seabird waters, and reports them to the marine sanctuary.',
    rows: [
      ['Input', 'Satellite radar, and the positions ships broadcast.'],
      ['Analysis', 'Finds ships that match no broadcast, and possible oil slicks.'],
      ['Action', 'Reports them to the marine sanctuary.'],
    ],
  },
  {
    sees: 'Skies',
    acts: 'Calls lights out',
    lead: 'Tracks migrating birds on weather radar, and asks buildings to turn off their lights on the busiest nights.',
    rows: [
      ['Input', 'Raw weather radar, every night of migration season.'],
      ['Analysis', 'Tells birds from rain. Counts how many, how high, which way.'],
      ['Action', 'On big nights, asks buildings to go dark and forecasters to spread the word.'],
    ],
  },
  {
    sees: 'Lobbyists',
    acts: 'Tips off reporters',
    lead: 'Tracks who meets with the White House about rules that affect birds, and tips off reporters.',
    rows: [
      ['Input', 'The public log of White House meetings.'],
      ['Analysis', 'Finds the ones about birds, and who asked for them.'],
      ['Action', 'Tips off reporters: the rule, the date, who was there.'],
    ],
  },
  {
    sees: 'Polluters',
    acts: 'Demands answers',
    lead: 'Asks regulators why long-term polluters haven’t been penalized, and tips off reporters if they don’t answer.',
    rows: [
      ['Input', 'EPA’s compliance file, every week.'],
      ['Analysis', 'Finds serious, long-running violations with no formal action.'],
      ['Action', 'Asks the regulator why.'],
      ['Then', 'Silence for 14 days? It tips off reporters. For 30? It requests the records.'],
    ],
  },
  {
    sees: 'Laws',
    acts: 'Forces hearings',
    lead: 'Watches for plans to weaken protections for birds, and requests public hearings on them.',
    rows: [
      ['Input', 'The Federal Register, every day.'],
      ['Analysis', 'Spots plans to weaken a bird’s protection or shrink its habitat.'],
      ['Action', 'Requests a public hearing. Asked in time, they have to hold one.'],
      ['Also', 'Comments on state wildlife rules, and writes to local officials.'],
    ],
  },
];

// What a line opens, over the page, with the page blurred behind it. One of them, filled in for whichever was asked for.
function note() {
  const name = h('h2', { class: 'shrike__note-name', id: 'shrike-note-name', 'aria-live': 'polite' });
  const back = h('button', { class: 'shrike__note-step is-back', type: 'button', 'aria-label': 'Previous' });
  const on = h('button', { class: 'shrike__note-step', type: 'button', 'aria-label': 'Next' });
  const lead = h('p', { class: 'shrike__note-lead' });
  const rows = h('dl', { class: 'shrike__note-rows' });
  const shut = h('button', { class: 'shrike__note-shut', type: 'button', 'aria-label': 'Close' }, 'esc');
  const scene = shrikeScene();
  const card = h('article', { class: 'shrike__note-card' }, shut, name, lead, rows);
  const dialog = h('dialog', { class: 'shrike__note shrike__note--steps', 'aria-labelledby': 'shrike-note-name' }, back, card, scene.figure, on);
  shut.autofocus = true; // or it'd open on the chevron
  shut.addEventListener('click', () => dialog.close());
  // A click on the blur, not the words, puts it away.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());

  const row = ([does, what]) => h('div', { class: 'shrike__note-row' }, h('dt', {}, does), h('dd', {}, what));

  let shown = 0;
  function show(at) {
    shown = (at + DOES.length) % DOES.length;
    const does = DOES[shown];
    name.replaceChildren(h('span', { class: 'shrike__note-number' }, `0${shown + 1}`), does.sees);
    lead.textContent = does.lead;
    rows.replaceChildren(...does.rows.map(row));
  }

  // Every card gets the height of the tallest, so the chevrons stay under the pointer from one to the next.
  function level() {
    const at = shown;
    card.style.minHeight = '';
    const tallest = Math.max(...DOES.map((_, each) => { show(each); return card.offsetHeight; }));
    card.style.minHeight = `${tallest}px`;
    show(at);
  }

  function turn(by) {
    show(shown + by);
    scene.show(DOES[shown].sees);
  }

  back.addEventListener('click', () => turn(-1));
  on.addEventListener('click', () => turn(1));
  // It says it's closed a moment after: by then it could be open again.
  dialog.addEventListener('close', () => dialog.open || scene.stop());
  dialog.addEventListener('keydown', (event) => {
    // Up and down still scroll when there's more card than screen.
    const scrolls = dialog.scrollHeight > dialog.clientHeight;
    const step = { ArrowLeft: -1, ArrowRight: 1, ...(!scrolls && { ArrowUp: -1, ArrowDown: 1 }) }[event.key];
    if (!step) return;
    event.preventDefault();
    turn(step);
  });
  addEventListener('resize', () => dialog.open && level());

  function open(at) {
    show(at);
    dialog.showModal();
    level();
    scene.show(DOES[shown].sees);
  }

  return { dialog, open };
}

// How long it stays on each line when nobody's pointing at one, in milliseconds.
const PATROL = 2800;

// Goes down the lines one at a time, over and over, lighting each. A line that's pointed at, or tabbed to, holds it
// there. With motion turned down it stays put until then.
function patrol(lines, busy) {
  let on = -1;
  let held = false;
  function to(at) {
    if (at === on) return;
    lines[on]?.classList.remove('is-on');
    lines[at].classList.add('is-on');
    on = at;
  }
  lines.forEach((line, at) => {
    const hold = () => { held = true; to(at); };
    const go = () => { held = false; };
    line.addEventListener('pointerenter', hold);
    line.addEventListener('pointerleave', go);
    // Only for the keyboard: closing a card gives the line its focus back, and a tap shouldn't hold it there.
    line.addEventListener('focus', () => line.matches(':focus-visible') && hold());
    line.addEventListener('blur', go);
  });
  to(0);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  setInterval(() => held || busy() || still.matches || document.hidden || to((on + 1) % lines.length), PATROL);
}

// Shrike/1's page: the whole screen is its display, with the bird on its branch in the middle and the words round the edge.
export function shrike() {
  const stage = h('div', { class: 'shrike__stage', role: 'img', 'aria-label': 'A shrike on a thorny branch, drawn in letters. It looks about, hops round and shuffles along.' });
  const bearing = h('span', { class: 'shrike__bearing' }, '000°');
  const card = note();
  const specs = shrikeSpecs();

  const lines = DOES.map((does, at) => {
    const line = h('button', { class: 'shrike__order', type: 'button', 'aria-haspopup': 'dialog' },
      h('span', { class: 'shrike__order-sees' }, does.sees),
      h('span', { class: 'shrike__order-arrow', 'aria-hidden': 'true' }),
      h('span', { class: 'shrike__order-acts' }, does.acts),
    );
    line.addEventListener('click', () => card.open(at));
    return line;
  });
  patrol(lines, () => card.dialog.open || specs.dialog.open);

  return h('main', { class: 'shrike' },
    shrikeDisplay({ stage, onTurn: (degrees) => (bearing.textContent = `${String(Math.round(degrees) % 360).padStart(3, '0')}°`) }),
    h('header', { class: 'shrike__name' },
      h('h1', { class: 'shrike__title' }, 'Shrike', h('span', { class: 'shrike__slash' }, '/'), '1'),
      h('p', { class: 'shrike__line' }, 'Autonomous advocacy for birds and their habitats.'),
    ),
    stage,
    h('section', { class: 'shrike__does' },
      h('p', { class: 'shrike__heads', 'aria-hidden': 'true' }, h('span', {}, 'Watches'), h('span', {}, 'Does')),
      h('ol', { class: 'shrike__orders' }, lines.map((line) => h('li', {}, line))),
    ),
    specs.button,
    h('footer', { class: 'shrike__readout' },
      h('p', {}, h('span', { class: 'shrike__key' }, 'subject'), 'Lanius ludovicianus'),
      h('p', {}, h('span', { class: 'shrike__key' }, 'bearing'), bearing),
    ),
    card.dialog,
    specs.dialog,
  );
}

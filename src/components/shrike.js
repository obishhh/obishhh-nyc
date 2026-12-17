import { h } from '../lib/dom.js';
import { shrikeDisplay } from './shrike-display.js';
import { shrikeSpecs } from './shrike-specs.js';

// What it does, in six: what it watches, what it does about it, what the readout says of it, and what a card says when it's opened: the point of it in a line
// or two, then how it works, from what it looks at to what it does about it. A `Status` row marks the ones still being
// built: take it off when they're done. Nothing here names a place, a company or a person: keep it so.
const DOES = [
  {
    sees: 'Forests',
    acts: 'Fights bad logging',
    source: 'satellites, logging maps',
    status: 'part built',
    lead: 'Every new logging plan gets checked before the first tree falls.',
    rows: [
      ['Input', 'State maps of proposed logging, and federal maps of protected bird habitat.'],
      ['Analysis', 'Lays one over the other. If a plan cuts into habitat, it measures how much.'],
      ['Action', 'Puts a comment on the record. The state answers in writing.'],
      ['Then', 'Keeps watching. It compares satellite images summer to summer, and asks about trees cut outside the lines.'],
      ['Status', 'Satellites ready. Plan checks in the works.'],
    ],
  },
  {
    sees: 'Oceans',
    acts: 'Reports dark ships',
    source: 'satellite radar',
    status: 'in the works',
    lead: 'Some ships don’t say where they are. Satellites see them anyway.',
    rows: [
      ['Input', 'Satellite radar, which sees through cloud and dark, and the positions ships broadcast.'],
      ['Analysis', 'Looks for ships on radar that match no broadcast, and dark streaks that could be oil. Rules out buoys and harbours.'],
      ['Action', 'Reports anything near seabird waters to the marine sanctuary. It says “unidentified”, never “guilty”.'],
      ['Status', 'In the works.'],
    ],
  },
  {
    sees: 'Skies',
    acts: 'Calls lights out',
    source: 'weather radar',
    status: 'in the works',
    lead: 'Millions of birds migrate in the dark. Weather radar can see them go.',
    rows: [
      ['Input', 'Raw weather radar scans, all night, all migration season.'],
      ['Analysis', 'Tells birds from rain, then works out how many are up, how high, and which way they’re headed.'],
      ['Action', 'On the biggest nights, asks bright buildings to go dark and forecasters to spread the word.'],
      ['Status', 'In the works. Takes off in spring.'],
    ],
  },
  {
    sees: 'Lobbyists',
    acts: 'Tips off reporters',
    source: 'meeting logs',
    status: 'in the works',
    lead: 'Before a rule comes out, lobbyists can meet the White House about it. Shrike reads the guest list.',
    rows: [
      ['Input', 'The public log of meetings on rules under review.'],
      ['Analysis', 'Picks out the rules that touch birds, then checks who asked for the meeting and who they work for.'],
      ['Action', 'Tips off reporters: the rule, the date, and who was in the room.'],
      ['Status', 'In the works.'],
    ],
  },
  {
    sees: 'Polluters',
    acts: 'Demands answers',
    source: 'EPA records',
    status: 'ready',
    lead: 'A year of violations and no penalty? Shrike wants to know why.',
    rows: [
      ['Input', 'EPA’s compliance file, every week.'],
      ['Analysis', 'Finds serious violators with at least four bad quarters in the last three years, and no formal action in five.'],
      ['Action', 'Asks the regulator what it plans to do, and tips off reporters.'],
      ['Then', 'No answer in 30 days? It files a public records request.'],
    ],
  },
  {
    sees: 'Laws',
    acts: 'Forces hearings',
    source: 'Federal Register',
    status: 'ready',
    lead: 'When a bird is about to lose its protection, anyone can demand a hearing. So Shrike does.',
    rows: [
      ['Input', 'The Federal Register, every day.'],
      ['Analysis', 'Spots plans to drop or weaken a bird’s protection, or shrink its habitat. Then it checks the clock: there are 45 days to ask.'],
      ['Action', 'Requests a public hearing. Asked in time, the agency has to hold one.'],
      ['Also', 'Comments on state pesticide and wildlife rules, and writes to local officials when habitat is on the agenda.'],
    ],
  },
];

// What a tile opens, over the page, with the page blurred behind it. One of them, filled in for whichever was asked for.
function note() {
  const name = h('h2', { class: 'shrike__note-name', id: 'shrike-note-name' });
  const lead = h('p', { class: 'shrike__note-lead' });
  const rows = h('dl', { class: 'shrike__note-rows' });
  const shut = h('button', { class: 'shrike__note-shut', type: 'button', 'aria-label': 'Close' }, 'esc');
  const dialog = h('dialog', { class: 'shrike__note', 'aria-labelledby': 'shrike-note-name' },
    h('article', { class: 'shrike__note-card' }, shut, name, lead, rows),
  );
  shut.addEventListener('click', () => dialog.close());
  // A click on the blur, not the words, puts it away.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());

  const row = ([does, what]) => h('div', { class: 'shrike__note-row' }, h('dt', {}, does), h('dd', {}, what));

  function open(does, at) {
    name.replaceChildren(h('span', { class: 'shrike__note-number' }, `0${at + 1}`), does.sees);
    lead.textContent = does.lead;
    rows.replaceChildren(...does.rows.map(row));
    dialog.showModal();
  }

  return { dialog, open };
}

// How long it stays on each line when nobody's pointing at one, in milliseconds.
const PATROL = 2800;

// Goes down the lines one at a time, over and over, lighting each and giving its particulars to the readout. A line
// that's pointed at, or tabbed to, holds it there. With motion turned down it stays put until then.
function patrol(lines, tell, busy) {
  let on = -1;
  let held = false;
  function to(at) {
    if (at === on) return;
    lines[on]?.classList.remove('is-on');
    lines[at].classList.add('is-on');
    on = at;
    tell(DOES[at]);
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
  const source = h('span', {});
  const status = h('span', {});

  const lines = DOES.map((does, at) => {
    const line = h('button', { class: 'shrike__order', type: 'button', 'aria-haspopup': 'dialog' },
      h('span', { class: 'shrike__order-sees' }, does.sees),
      h('span', { class: 'shrike__order-arrow', 'aria-hidden': 'true' }),
      h('span', { class: 'shrike__order-acts' }, does.acts),
    );
    line.addEventListener('click', () => card.open(does, at));
    return line;
  });
  patrol(lines, (does) => { source.textContent = does.source; status.textContent = does.status; }, () => card.dialog.open || specs.dialog.open);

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
      h('p', { 'aria-hidden': 'true' }, h('span', { class: 'shrike__key' }, 'source'), source),
      h('p', { 'aria-hidden': 'true' }, h('span', { class: 'shrike__key' }, 'status'), status),
      h('p', {}, h('span', { class: 'shrike__key' }, 'subject'), 'Lanius ludovicianus'),
      h('p', {}, h('span', { class: 'shrike__key' }, 'bearing'), bearing),
    ),
    card.dialog,
    specs.dialog,
  );
}

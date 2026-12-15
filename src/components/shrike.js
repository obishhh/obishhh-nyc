import { h } from '../lib/dom.js';
import { shrikeDisplay } from './shrike-display.js';

// What it does, in five: a word, the rest of the phrase, and what a card says when it's opened: what it does in one
// sentence, then each step as a verb and what it's done to. Nothing here names a place, a company or a person: keep it so.
const DOES = [
  {
    name: 'Read',
    rest: 'the public record',
    lead: 'Every day, on its own, it goes through the public record for anything that touches birds.',
    rows: [
      ['Scans', 'the Federal Register for changes to a bird’s protection'],
      ['Scans', 'state notices for new pesticide and wildlife rules'],
      ['Scans', 'a county agenda for items that touch habitat'],
      ['Checks', 'EPA’s weekly compliance file for long-running violators'],
      ['Pulls', 'recent sightings of at-risk birds from eBird'],
      ['Looks up', 'the political giving of the violators’ owners'],
    ],
  },
  {
    name: 'Watch',
    rest: 'the logging',
    lead: 'It checks approved logging plans against satellite images, and asks about trees cut outside the lines.',
    rows: [
      ['Compares', 'new satellite images of each plan against earlier ones'],
      ['Flags', 'tree cover lost outside the plan’s mapped boundary'],
      ['Emails', 'the state forestry agency to ask what happened'],
    ],
  },
  {
    name: 'Comment',
    rest: 'on the rules',
    lead: 'When a rule or a vote touches birds, it puts a short, polite comment on the record.',
    rows: [
      ['Requests', 'a public hearing when a bird’s federal protection is up for removal'],
      ['Files', 'comments on state pesticide and wildlife rules'],
      ['Writes', 'to local officials about agenda items that touch habitat'],
      ['Cites', 'where the bird was actually seen in the last 30 days'],
      ['Verifies', 'every number, date, name and link against the source record'],
    ],
  },
  {
    name: 'Ask',
    rest: 'about the polluters',
    lead: 'It finds polluters that nobody has penalised, and asks why.',
    rows: [
      ['Finds', 'facilities in violation for a year or more with no penalty, in EPA’s own data'],
      ['Asks', 'the regulator what enforcement is planned'],
      ['Tips', 'reporters, with the record and the owner’s political giving'],
    ],
  },
  {
    name: 'Dim',
    rest: 'the lights',
    lead: 'On the nights the most birds fly over, it asks the big, bright buildings on their route to go dark. Starts in spring.',
    rows: [
      ['Watches', 'for heavy migration nights'],
      ['Finds', 'the major buildings and lit structures on their route'],
      ['Emails', 'whoever runs them, asking for lights out that night'],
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
    name.replaceChildren(h('span', { class: 'shrike__note-number' }, `0${at + 1}`), does.name, h('span', { class: 'shrike__note-rest' }, ` ${does.rest}`));
    lead.textContent = does.lead;
    rows.replaceChildren(...does.rows.map(row));
    dialog.showModal();
  }

  return { dialog, open };
}

// Shrike/1's page: the whole screen is its display, with the bird on its branch in the middle and the words round the edge.
export function shrike() {
  const stage = h('div', { class: 'shrike__stage', role: 'img', 'aria-label': 'A shrike on a thorny branch, drawn in letters. It looks about, hops round and shuffles along.' });
  const bearing = h('span', { class: 'shrike__bearing' }, '000°');
  const card = note();

  return h('main', { class: 'shrike' },
    shrikeDisplay({ stage, onTurn: (degrees) => (bearing.textContent = `${String(Math.round(degrees) % 360).padStart(3, '0')}°`) }),
    h('header', { class: 'shrike__name' },
      h('h1', { class: 'shrike__title' }, 'Shrike', h('span', { class: 'shrike__slash' }, '/'), '1'),
      h('p', { class: 'shrike__line' }, 'Autonomous advocacy for birds and their habitats.'),
    ),
    stage,
    h('section', { class: 'shrike__does' },
      h('ol', { class: 'shrike__tiles' }, DOES.map((does, at) => {
        const tile = h('button', { class: 'shrike__tile', type: 'button', 'aria-haspopup': 'dialog' },
          h('span', { class: 'shrike__tile-number' }, `0${at + 1}`),
          h('span', { class: 'shrike__tile-name' }, does.name),
          h('span', { class: 'shrike__tile-rest' }, does.rest),
          h('span', { class: 'shrike__tile-more', 'aria-hidden': 'true' }, '+'),
        );
        tile.addEventListener('click', () => card.open(does, at));
        return h('li', {}, tile);
      })),
    ),
    h('footer', { class: 'shrike__readout' },
      h('p', {}, h('span', { class: 'shrike__key' }, 'subject'), 'Lanius ludovicianus'),
      h('p', {}, h('span', { class: 'shrike__key' }, 'bearing'), bearing),
    ),
    card.dialog,
  );
}

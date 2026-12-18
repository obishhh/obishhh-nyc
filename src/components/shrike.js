import { h, idle } from '../lib/dom.js';
import { shrikeDisplay } from './shrike-display.js';
import { fetched, prepare, shrikeScene } from './shrike-scenes.js';
import { shrikeSpecs } from './shrike-specs.js';

// What it does, in six: what it watches, the point of it in a line or two, then how it works, from what it looks at to
// what it does about it. Nothing here names a place, a company or a person: keep it so.
const DOES = [
  {
    sees: 'Forests',
    lead: 'Objects to logging in protected bird habitat, and uses satellites to flag cutting outside approved areas.',
    rows: [
      ['Input', 'Logging plans filed with the state, maps of protected bird habitat, and infrared satellite images.'],
      ['Analysis', 'Overlays each plan on the habitat and measures the overlap.'],
      ['Action', 'Files a public comment. The state answers in writing.'],
      ['Then', 'Each season, blends three satellite passes and compares how green the ground is, 10 meters at a time, to catch trees cut outside every permit.'],
    ],
  },
  {
    sees: 'Oceans',
    lead: 'Finds possible oil slicks and untracked ships near seabird waters, and reports them to the marine sanctuary.',
    rows: [
      ['Input', 'Satellite radar, which sees hulls through cloud and dark, and the positions ships broadcast.'],
      ['Analysis', 'Takes the hulls that match no broadcast, over 90 days of passes, and drops buoys, rocks and surf. Screens dark streaks that could be oil.'],
      ['Action', 'Reports what’s left near seabird colonies to the marine sanctuary.'],
    ],
  },
  {
    sees: 'Skies',
    lead: 'Tracks migrating birds on weather radar, and asks buildings to turn off their lights on the busiest nights.',
    rows: [
      ['Input', 'Raw dual-polarization weather radar, every night of migration season, and the winds aloft.'],
      ['Analysis', 'Tells rain from wildlife by how uniform the echoes are. Splits the sky into 15 layers, subtracts the wind from each, and counts only what out-flies it.'],
      ['Action', 'On big nights, asks buildings to go dark and forecasters to spread the word.'],
    ],
  },
  {
    sees: 'Lobbyists',
    lead: 'Tracks who meets with the White House about rules that affect birds, and tips off reporters.',
    rows: [
      ['Input', 'The public log of White House meetings.'],
      ['Analysis', 'Finds the ones about birds, and who asked for them.'],
      ['Action', 'Tips off reporters: the rule, the date, who was there.'],
    ],
  },
  {
    sees: 'Polluters',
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
    lead: 'Watches for plans to weaken protections for birds, and requests public hearings on them.',
    rows: [
      ['Input', 'The Federal Register, every day.'],
      ['Analysis', 'Spots plans to weaken a bird’s protection or shrink its habitat.'],
      ['Action', 'Requests a public hearing. Asked in time, they have to hold one.'],
      ['Also', 'Comments on state wildlife rules, and writes to local officials.'],
    ],
  },
];

// Changes the page so that the bird's frame turns into the picture in the details, or back. The browser does the moving,
// between how it was and how it is; one that can't just changes.
function turn(change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  document.startViewTransition(change);
}

// The six, one after another over the whole page: all of them along the top, and the way on always in the same place.
function details() {
  const marks = DOES.map((does, each) => {
    const played = h('span', { class: 'shrike__mark-played' });
    const button = h('button', { class: 'shrike__mark', type: 'button', 'aria-label': `${each + 1} of ${DOES.length}: ${does.sees}` },
      h('span', { class: 'shrike__mark-track' }, played),
      h('span', { class: 'shrike__mark-number' }, `0${each + 1}`),
      h('span', { class: 'shrike__mark-sees' }, does.sees),
    );
    button.addEventListener('click', () => go(each));
    return { button, played };
  });
  const shut = h('button', { class: 'shrike__shut', type: 'button', 'aria-label': 'Close' }, 'esc');

  // They all sit in the same spot, one showing, so the buttons under them never move.
  const row = ([does, what]) => h('div', { class: 'shrike__row' }, h('dt', {}, does), h('dd', {}, what));
  const steps = DOES.map((does) => h('article', { class: 'shrike__step' },
    h('h2', { class: 'shrike__step-name' }, does.sees),
    h('p', { class: 'shrike__step-lead' }, does.lead),
    h('dl', { class: 'shrike__rows' }, does.rows.map(row)),
  ));

  const again = h('button', { class: 'shrike__button is-again', type: 'button', 'aria-label': 'Replay', title: 'Replay' });
  const back = h('button', { class: 'shrike__button', type: 'button' }, 'Back');
  const next = h('button', { class: 'shrike__button is-main', type: 'button' });
  let shown = 0;
  let ahead = 0;
  const scene = shrikeScene({
    onPlay(part) {
      marks[shown].played.style.transform = `scaleX(${part})`;
      next.classList.toggle('is-ready', part === 1);
      // Once this one has stopped, the one after is worked out too.
      if (part === 1 && shown < DOES.length - 1) prepare(DOES[shown + 1].sees).catch(() => {});
    },
  });

  const dialog = h('dialog', { class: 'shrike__details', 'aria-label': 'Details' },
    h('div', { class: 'shrike__marks-bar' }, h('ol', { class: 'shrike__marks' }, marks.map(({ button }) => h('li', {}, button))), shut),
    h('div', { class: 'shrike__walk' },
      h('div', { class: 'shrike__steps', 'aria-live': 'polite' }, steps),
      h('div', { class: 'shrike__ways' }, again, back, next),
      scene.figure,
    ),
  );

  function go(to) {
    shown = to;
    marks.forEach(({ button, played }, each) => {
      button.classList.toggle('is-on', each === to);
      button.toggleAttribute('aria-current', each === to);
      played.style.transform = `scaleX(${each < to ? 1 : 0})`;
    });
    steps.forEach((step, each) => step.classList.toggle('is-on', each === to));
    const last = to === DOES.length - 1;
    next.replaceChildren(...(last ? ['Done'] : [h('span', { class: 'shrike__button-aside' }, 'Next:'), DOES[to + 1].sees, h('span', { 'aria-hidden': 'true' }, '→')]));
    next.classList.remove('is-ready');
    if (!to && document.activeElement === back) next.focus();
    back.disabled = !to;
    dialog.scrollTop = 0;
    // The one after's files, so they're there by the time it's asked for, but not while this one's coming up.
    clearTimeout(ahead);
    if (!last) ahead = setTimeout(() => fetched(DOES[to + 1].sees).catch(() => {}), 900);
    return scene.show(DOES[to].sees);
  }
  const close = () => turn(() => dialog.close());
  const on = () => (shown < DOES.length - 1 ? go(shown + 1) : close());

  again.addEventListener('click', () => go(shown));
  next.addEventListener('click', on);
  back.addEventListener('click', () => go(shown - 1));
  shut.addEventListener('click', close);
  // The escape key, before it's closed.
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' && shown < DOES.length - 1) go(shown + 1);
    else if (event.key === 'ArrowLeft' && shown) go(shown - 1);
    else return;
    event.preventDefault();
  });
  // It says it's closed a moment after: by then it could be open again.
  dialog.addEventListener('close', () => dialog.open || scene.stop());

  next.autofocus = true;
  const button = h('button', { class: 'shrike__button is-main', type: 'button', 'aria-haspopup': 'dialog' }, 'Details');
  button.addEventListener('click', () => turn(() => {
    dialog.showModal();
    // With its picture in it, unless that's slow to come: nothing on the page moves while this waits.
    return Promise.race([go(0), new Promise((done) => setTimeout(done, 150))]);
  }));
  idle(() => prepare(DOES[0].sees).catch(() => {}), 1500);

  return { button, dialog };
}

// Shrike/1's page: the bird on its branch in a black frame, its name, what it's for, and the two ways in.
export function shrike() {
  const stage = h('div', { class: 'shrike__stage', role: 'img', 'aria-label': 'A shrike on a thorny branch, drawn in letters. It looks about, hops round and shuffles along.' });
  const walk = details();
  const specs = shrikeSpecs();
  return h('main', { class: 'shrike' },
    h('div', { class: 'shrike__frame' }, shrikeDisplay({ stage, covered: () => walk.dialog.open || specs.dialog.open }), stage),
    h('h1', { class: 'shrike__title' }, 'Shrike', h('span', { class: 'shrike__slash' }, '/'), '1'),
    h('p', { class: 'shrike__sub' }, 'Hacktivism for birds and their habitat'),
    h('div', { class: 'shrike__ways is-centred' }, walk.button, specs.button),
    walk.dialog,
    specs.dialog,
  );
}

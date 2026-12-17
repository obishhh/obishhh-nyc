import { h } from '../lib/dom.js';

// What's under the hood: a figure and what it measures, how the thing works, and the kit, for anyone who knows it.
// Every figure is a real one, from the sources or from trying them. As on the rest of the page, no places, companies or
// people. `status` is 'ready' for what's built; take the rest to ready as they're done.
const SPECS = [
  {
    name: 'Tree cover from orbit',
    figure: '10 m',
    of: 'per pixel',
    how: 'Living leaves shine in infrared. Cut them down and they go dark. It compares one summer with the next and maps what’s gone.',
    kit: ['Sentinel-2', 'NDVI', 'half-hectare minimum'],
    status: 'ready',
  },
  {
    name: 'Dark ships',
    figure: '5.4 GHz',
    of: 'radar, through cloud and night',
    how: 'Satellite radar finds the hulls. Ships broadcast their positions. Any hull without a broadcast gets flagged.',
    kit: ['Sentinel-1', 'SAR', 'AIS matching'],
    status: 'in the works',
  },
  {
    name: 'Oil slicks',
    figure: '441→7',
    of: 'a year of detections, filtered',
    how: 'Oil flattens the ripples, so a slick shows up black on radar. Each is scored on its shape and the ships around it.',
    kit: ['Sentinel-1', 'SAR', 'source scoring'],
    status: 'in the works',
  },
  {
    name: 'Birds on radar',
    figure: '360°',
    of: 'every few minutes, all night',
    how: 'Weather radar sees flocks too. Birds scatter the beam differently from rain, which gives up how many, how high and which way.',
    kit: ['NEXRAD Level II', 'dual-pol', 'Doppler'],
    status: 'in the works',
  },
  {
    name: 'City glow',
    figure: '500 m',
    of: 'per pixel, every night',
    how: 'A sensor built for the dark measures how bright each city burns. Years of it, side by side, show who’s dimming and who isn’t.',
    kit: ['VIIRS', 'day/night band', 'monthly composites'],
    status: 'in the works',
  },
  {
    name: 'The paper trail',
    figure: '450 MB',
    of: 'of EPA records, every week',
    how: 'Boiled down to the few polluters that keep breaking the law and never pay for it. Then it follows their political money.',
    kit: ['ECHO', 'FEC', 'Federal Register', 'eBird'],
    status: 'ready',
  },
  {
    name: 'The guest list',
    figure: '12866',
    of: 'the executive order',
    how: 'It makes the White House log who comes to lobby on a rule. Shrike matches the names to the rules that touch birds.',
    kit: ['OIRA', 'EO 12866 meetings'],
    status: 'in the works',
  },
  {
    name: 'Fact check',
    figure: '0',
    of: 'unsourced claims allowed',
    how: 'A model writes. Code checks every number, date, name and link against the record. One miss and the draft is binned.',
    kit: ['local model', 'source matching', 'plain fallback'],
    status: 'ready',
  },
  {
    name: 'The ledger',
    figure: '256-bit',
    of: 'seal on every message',
    how: 'Each entry is signed and locks the one before it. Change a word of the past and the whole chain breaks.',
    kit: ['SHA-256', 'Ed25519', 'append-only'],
    status: 'ready',
  },
];

// The button, and what it opens over the page.
export function shrikeSpecs() {
  const shut = h('button', { class: 'shrike__note-shut', type: 'button', 'aria-label': 'Close' }, 'esc');
  const dialog = h('dialog', { class: 'shrike__note', 'aria-labelledby': 'shrike-specs-name' },
    h('article', { class: 'shrike__specs' },
      shut,
      h('h2', { class: 'shrike__note-name', id: 'shrike-specs-name' }, 'Specs'),
      h('ul', { class: 'shrike__specs-grid' }, SPECS.map((spec) => h('li', { class: 'shrike__spec' },
        h('p', { class: 'shrike__spec-top' },
          h('span', {}, spec.name),
          h('span', { class: spec.status === 'ready' ? 'shrike__spec-status is-ready' : 'shrike__spec-status' }, spec.status),
        ),
        h('p', { class: 'shrike__spec-figure' }, spec.figure),
        h('p', { class: 'shrike__spec-of' }, spec.of),
        h('p', { class: 'shrike__spec-how' }, spec.how),
        h('p', { class: 'shrike__spec-kit' }, spec.kit.join(' / ')),
      ))),
      h('p', { class: 'shrike__specs-from' }, 'Data: Copernicus, NOAA, NASA, EPA, FEC, Global Fishing Watch, SkyTruth, eBird.'),
    ),
  );
  shut.addEventListener('click', () => dialog.close());
  // A click on the blur, not the words, puts it away.
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());

  const button = h('button', { class: 'shrike__specs-open', type: 'button', 'aria-haspopup': 'dialog' }, 'Specs');
  button.addEventListener('click', () => {
    dialog.showModal();
    dialog.scrollTop = 0;
  });

  return { button, dialog };
}

// The switch that keeps the site under wraps. While it's true, every page, the editor's room included, shows only "tbd"
// and loads nothing else; while it's false, this does nothing and the site is the binder. A page runs this first thing,
// as a plain script in its head (the card pages made before it was added get it through early.js). With the switch on,
// add ?binder to an address to see the site anyway.
const TBD = true;

if (TBD && !new URLSearchParams(location.search).has('binder')) {
  // Read as a plain script, the rest of the page after this point is turned into hidden text, so none of it loads.
  if (document.readyState === 'loading') {
    document.write('<meta name="viewport" content="width=device-width, initial-scale=1"><title>obishhh</title></head><body><p>tbd</p><plaintext hidden>');
  } else {
    document.body.replaceChildren(Object.assign(document.createElement('p'), { textContent: 'tbd' }));
    document.title = 'obishhh';
  }
  // Set from here, not written in the page, which its rules don't allow.
  Object.assign(document.body.style, { margin: '0', minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#fff', color: '#0b0c0b', font: '500 15px ui-monospace, Menlo, Consolas, monospace' });
}

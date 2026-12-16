// The switch that gives Shrike/1 the front of the site. While it's true, every other page, the editor's room included,
// sends its visitor to /shrike/1/ before it draws anything; while it's false, this does nothing and the site is the
// binder, with Shrike/1 at its own address for anyone who has it. A page runs this first thing: as a plain script in
// its head, and the card pages made before it was added get it through early.js. With the switch on, add ?binder to an
// address to see the binder anyway.
const SHRIKE_OUT_FRONT = true;

if (SHRIKE_OUT_FRONT && !new URLSearchParams(location.search).has('binder')) location.replace('/shrike/1/');

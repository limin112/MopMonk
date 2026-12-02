// The red shadow (owned by the foe work): his palette per medium, his rig (foe-rig.js) and everything else that is his
// per sheet — the flying shuriken, the clone-dash afterimages, wing feathers, the flame aura, the leaf dissolve
// (foe-fx.js, live: see the API at the top of that file).
// Whatever the medium, the scarf stays red and the eyes glow: the things you follow him by.
import { rig } from './foe-rig.js';
export { foeHands, wingGrow, KO_DIS } from './foe-rig.js';
export { drawShuriken, drawCloneTrail, drawFoeExtras, resetFoeFx } from './foe-fx.js';
export { FOE_PAL } from './foe-pal.js';

// his parts in form `form` (0..5 = the sheet he is drawn in): feet at 0,0, facing right (the game mirrors and places)
export function foe(form, P) {
  const parts = rig(form, P);
  if (form === 5) for (const p of parts) if (p.kind === 'fill' && !p.edgeRole) p.edgeRole = 'line';   // red chalk outlines
  return parts;
}

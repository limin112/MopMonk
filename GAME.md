# MopMonk 对打 — the fight films turned into a playable 2D fighting game

A browser game (Canvas 2D, 60 fps, 1920×1080 logical, scaled to the window). Left vs right: 小和尚 (the monk,
blue side) vs 红影 (the red shadow), 1P vs CPU or 2P on one keyboard / gamepads. It is the third fight film
(films/mopmonk_fight3, safe_monk_fight3_44s.mp4) made playable: the same long map of six torn-paper sheets
(crayon · pencil · woodcut · charcoal · watercolour · chalk), the same rule **left = younger, right = older**
(whoever stands in a sheet is drawn in that sheet's medium and at that sheet's age/form), the same moves, the same qi,
the same 变身 power-ups (level 1 / level 2, super-saiyan style). No company or model names anywhere, no logos.

The films are FINISHED: never touch anything under `films/`. Everything lives in `games/mopmonk_duel/`.
Install nothing (no npm/pip installs, no global tools). If something seems to need a paid service, stop and ask the lead.

## Layout
```
GAME.md                this file (the contract)
index.html             dev entry (needs http: node tools/serve.mjs → http://127.0.0.1:8765/)
src/film.js            the film's world.js, unchanged: ground gy(x), torn edges B / tear(), sheetAt(x), film camera (for baking scenery)
src/world.js           LIVE stand-in for world.js that the rigs import: ACTS_M/ACTS_R, poseM/poseR, XM/XR/YM/YR/AIRM/AIRR/VM/VR,
                       HITS, QI, LIVE {powerM, powerR, beamMeet, beamPush}, T (film beats pushed out of reach). Owned by the lead.
src/monk.js, monkdraw.js            the monk rig + figure drawing (hero)
src/foe.js, foe-rig.js, foe-pal.js, foe-fx.js   the red one (foe)
src/media.js, tex.js, kit/          the six media (shared, read-only unless agreed)
src/scenes.js, scene-kit.js, scene-place.js     scenery of the six sheets (baked by the game as backgrounds; read film.js)
src/qi.js, fightfx.js               the FILM's qi/impact visuals (timeline-driven) — source material for src/gfx.js
src/gfx.js             live effects for the game (fx)
src/sound.js, sfx/     sound (sound)
src/game/actor.js      Actor: one fighter → act list + pose P + history (lead)
src/game/moves.js      move tables MONK / FOE (timing: hero/foe; gameplay numbers: lead)
src/game/*.js          engine, input, AI, HUD, menus (lead)
test/run.mjs           headless Chrome check: node test/run.mjs '<page>?<query>' window.DONE test/out/<you>/x.png
test/gallery.html      contact sheet of one fighter running a scripted sequence (test/seqs.js), rows = 6 forms
tools/serve.mjs        static server; tools/bundle.mjs → dist/ single-file game (lead)
```
Run checks with `cd games/mopmonk_duel && . ../../env.sh && node test/run.mjs ...` (env.sh only sets cache paths and
the Chrome path). Put your images in `test/out/<your name>/`. Add your own sequences to `test/seqs.js` under keys
prefixed with your name (`hero_…`, `foe_…`) — append only, don't edit others' keys.

## Pose contract (what the rigs get each frame) — same fields as the films
`P = { t, act, t0, t1, u, at?, hits?, …extras, dir, v, vf, air, vy, mv, run, ph, sheet, opp, push, power }`
- `t` game clock in seconds (it freezes during hit-stop). Acts are appended to `ACTS_M` / `ACTS_R` as
  `[t0, t1, act, extras]` with ABSOLUTE times, exactly like the film's lists (Actor.start converts relative `at`/`hits`).
- An act the game holds open (stance, run, block, charge, beam, jump, dive in the air, blasted in flight, down when KO'd,
  win) has `t1 = t0 + 1e5` until the game ends it; then `t1` is set to the real end and the next act starts at that
  same time (so the rigs' blend-in from the previous act works). **Acts can be cut short at any moment** (a hit
  interrupts anything), and any act can follow any act. The NEXT act is never known in advance (no pre-roll).
- `u` = (t−t0)/(t1−t0), except: `charge` → u = his qi meter fill 0..1 (aura size); open acts otherwise → u ≈ 0.
- `dir` +1 faces right, −1 faces left. **Both fighters can face either way** (they turn to face each other; they can
  jump over each other). The rigs draw facing right; the game mirrors.
- `v` world px/s (signed), `vf = v·dir` (negative = walking backwards while facing forward), `air` height of the feet
  above the ground (px), `vy` + rising, `mv` 0..1 moving, `run` 0..1 running (|v| > 380), `ph` walk phase.
- `sheet` = form = which sheet he stands in (0 baby … 5 old for the monk; the red one's six forms). A fighter on a
  torn edge is drawn twice (once per sheet, clipped) — form = the sheet being drawn.
- `opp` = the other fighter's feet in this fighter's frame (x along his facing; may be negative = behind him).
- `power` 0..2 continuous (level 1 at 1, level 2 at 2); it builds during the `powerup` act and snaps up at `at`.
- `push` during `beam` (and `powerup` with `beam:true`): −1 losing the beam struggle … +1 winning.
- History: `poseM(t)` / `XM(t)` etc. answer for the last ~1.2 s (the rigs look back for smears/trails).

## The game
- **Map**: world x ≈ 700 … 10900, the six sheets at `B = [2300, 3500, 5000, 6650, 9400]`. A round starts around
  the woodcut|charcoal edge (5000). Fighters may never be more than one zoomed-out screen apart; the camera frames
  both (zoom 1 … 0.7) and follows the fight along the map. Knockbacks and blasts carry the fight across edges.
- **Forms matter**: younger is quicker and lighter, older is slower and hits harder (sheet 0: speed ×1.25 dmg ×0.75 …
  sheet 5: speed ×0.9 dmg ×1.3). Throw him left and he shrinks back to a baby.
- **HP** 1000 each, **qi meter** 0..100 (gained by hitting/being hit, by holding 蓄气 charge). Best of 3 rounds, 99 s.
- **Moves** (src/game/moves.js): light ×3 chain, heavy, crouch-heavy (monk: broom spin that bats qi balls away; red:
  shuriken), air attack (dive / divekick), 气功弹 qi ball, close-range special (monk: qi palm 掌; red: shadow clone
  dash that passes through to behind him), 蓄气 charge (held), 变身 transform (needs a full meter: level 0→1→2; the
  burst is a shockwave that throws the other away), 气功波 beam (level ≥ 1, held; drains qi), guard (held) and
  parry (guard just before a hit). Two beams facing each other lock into a **beam struggle**: mash attack to push the
  meeting point; it reaches the loser → he is blasted (big damage).
- Reactions: hurt (flinch), slide (pushed back on his feet), blasted (thrown; tumble → down → getup), clash (both
  hit at the same moment: both recoil), KO (monk: lies down; red: blown away into leaves), win pose (monk: sweeps
  calmly; red: taunts).
- Controls — 1P: A/D or ←/→ move, W/↑ jump, S/↓ guard (S+heavy = crouch special), J light, K heavy, L qi ball
  (close: special), U hold charge, I transform, O beam. 2P: P1 WASD + F G H (light heavy qi) R T Y (charge transform
  beam); P2 arrows + , . / (light heavy qi) ; ' \ (charge transform beam), or numpad 1-6. Gamepads: A light, B heavy,
  X qi, Y beam, LB charge, RB transform, down = guard.
- Sound effects only (no music), synthesized like the films.

## Who owns what (edit only your own files)
- **lead**: src/world.js, src/film.js, src/game/* (except the TIMING fields in moves.js), index.html, tools/*, test/run.mjs,
  test/gallery.html, GAME.md.
- **hero**: src/monk.js, src/monkdraw.js; timing fields of `MONK` in src/game/moves.js.
- **foe**: src/foe.js, src/foe-rig.js, src/foe-pal.js, src/foe-fx.js; timing fields of `FOE` in src/game/moves.js.
- **fx**: src/gfx.js (new), may copy from src/qi.js / src/fightfx.js into it (don't edit those two).
- **sound**: src/sound.js, sfx/, tools/sfx_game.py (new).
- scenery files (scenes.js, scene-kit.js, scene-place.js, chars.js, extras.js): lead.

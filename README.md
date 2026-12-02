# MopMonk 扫帚对决

by **MinLiBuilds** · Apache License 2.0 (see LICENSE and NOTICE). 使用、转载或二次创作请署名 MinLiBuilds。

The fight films turned into a game: left against right. 小和尚 (the little monk) vs 红影 (the red shadow), fighting
across the same long map of six torn-paper sheets as the films.

## v3 (2026-12-03): phones, and the highlights come early
Play online: https://labs.minlibuilds.com/mopmonk/
- **Phones and tablets.** Touch controls show up on touch devices: a floating stick on the left, attack / qi / 变身 / beam buttons on the right.
  变身 and 气功波 glow when they're ready. Menus work by tapping, and portrait phones show a 「请把手机横过来」 card.
- **First round as a showcase.** In 1P as the monk, round 1 brings the big moments early: 红影 turns demon at about 9 s, your meter fills at about 13 s,
  and the giant demon grabs your throat at about 20 s. If you're still held 2.3 s later, the whale comes. The CPU hits 30% softer in that round.
  See `SHOW` in src/game/fight.js.
- **Tests.** `node test/touch.mjs dev|dist` covers phone, portrait and desktop. `node test/showcase.mjs idle|cpu` runs the round-1 beats.

## v2 (2026-11-30): giant · 锁喉 · whale rescue, gentler
Double-click `dist/MopMonk扫帚对决_v2.html`. The old `dist/MopMonk扫帚对决.html` is v1.
- **巨魔.** 红影's second transformation turns him into the giant demon: twice his size (×2.4 drawn), slower, harder to knock back,
  and an easy target. His qi balls and beam fire down at the monk.
- **锁喉.** As the giant, 红影's close-range qi move (L) is a throat grab. The monk is lifted at arm's length and squeezed.
  To escape: mash attack keys, or, with a full meter, press 变身 (I). The second way bursts out of the grip and blasts the giant away.
  After about 3.6 s the giant throws him.
- **鲸鱼救场.** Once a round, when 小和尚 drops below 38% life, the whale breaches in front of 红影 and head-butts him away
  (it also breaks a choke). 小和尚 gets +60 qi.
- **Gentler start.** Blows do 40% damage at the start of each round, rising to full by about 45 s. Each transformation level adds +18% damage (v1: +25%).
- **Easier 变身.**
  - Qi comes about twice as fast from hitting, from being hit and from holding charge, plus a slow passive regen.
  - The first time a fighter drops below 40% life in a round, the meter fills completely.
  - A big "按 I 变身!" prompt shows when 变身 is ready.
- **Defaults.** CPU difficulty defaults to 简单, and the easy and normal CPUs are a bit softer.
- **Tests.** `node test/v2.mjs giant|choke|held|mash|whale|whalechoke|demo` runs forced scenes (screenshots go in test/out/v2/).
  `node test/v2play.mjs` plays the bundled file with real keys.

## How to play
Double-click `dist/MopMonk扫帚对决_v2.html` (v2) or `dist/MopMonk扫帚对决.html` (v1). It opens in Chrome / Edge / Safari; no install and no internet needed.

| | 1P | 2P left | 2P right |
|---|---|---|---|
| Move | A D / ← → (double-tap to run) | A D | ← → |
| Jump | W / ↑ / Space | W | ↑ |
| Guard (hold; just in time = parry 弹反) | S / ↓ | S | ↓ |
| Light attack (press 3 times for a combo) | J | F | , or numpad 1 |
| Heavy attack (in the air: a diving strike) | K | G | . or numpad 2 |
| Qi ball 气功弹 (point-blank: special move; the giant: 锁喉 grab) | L | H | / or numpad 3 |
| Charge qi 蓄气 (hold) | U | R | ; or numpad 4 |
| Transform 变身 (needs a full qi meter, Lv1 → Lv2) | I | T | ' or numpad 5 |
| Qi beam 气功波 (after transforming) | O | Y | \ or numpad 6 |

- **Crouch special** (down + heavy). 小和尚: broom whirlwind, which bats qi balls back. 红影: throws a shuriken.
- **Point-blank qi move.** 小和尚: qi palm 掌. 红影: shadow-clone dash, passing through to behind the opponent.
- **Beam struggle.** When both fire beams, they clash and lock. Mash the attack keys to push the meeting point
  toward the opponent.
- **The map rule.** Further left = younger (faster but weaker); further right = older (slower but harder-hitting).
  Each sheet is drawn in its own medium: crayon, pencil, woodcut, charcoal, watercolour, chalk.
- **Rounds.** Best of 3, 99 seconds each. The next round starts where the last one ended.
- Esc / P pauses, M mutes. Gamepads: A light · B heavy · X qi · Y beam · LB charge · RB transform.

## Development
- `node tools/serve.mjs`, then open http://127.0.0.1:8765/. `?demo=1` plays CPU vs CPU.
- `node tools/bundle.mjs` rebuilds `dist/`.
- The contract and division of work are in GAME.md.
- The tests drive headless Chrome via puppeteer-core (not included); set `MOODREEL_CHROME` to a Chrome binary.

## License
Apache License 2.0 — see `LICENSE`. Copyright 2026 MinLiBuilds. Keep the `NOTICE` file and credit **MinLiBuilds** when you use or share this work.

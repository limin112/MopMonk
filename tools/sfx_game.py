"""One-shot + loop sound effects for the game, synthesized like the film (numpy/scipy only, no samples, deterministic).

  ../../moodreel/.venv/bin/python -I tools/sfx_game.py        (run from games/mopmonk_duel)
  → sfx/<name>_<k>.wav (mono 16-bit, 24 kHz; long bell/thunder tails 16 kHz; ambience 12-16 kHz) + sfx/manifest.json { name: { files, dur, loop, gain } }

The synthesis functions are copied from films/mopmonk_fight3/tools/sfx_fight.py (that file is read-only) and adapted
for a lower sample rate, plus game-only sounds (parry, block, reflect, ui, loops, ambience beds).
Levels: every file is scaled so its loudness (max 50 ms RMS) hits its mix target, peaks capped at -1 dBFS; when the
cap bites, the shortfall goes into the manifest `gain` (so file × gain always sits at the target). Loops are built
seamless: periodic tones use whole cycles per loop, noise beds are crossfaded across the seam, sparse events wrap.
"""
import json, os, wave, zlib
import numpy as np
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
OUT = os.path.join(GAME, 'sfx')
SR = 24000
rng = np.random.default_rng(7)

def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, min(hi, SR * 0.45)], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * 0.45), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def tt(d): return np.arange(int(round(d * SR))) / SR
def env(d, a=0.003, k=0.1):
    t = tt(d); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / k)
def noise(d): return rng.standard_normal(int(round(d * SR)))
def sweep(f0, f1, d, curve='exp'):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d) if curve == 'exp' else f0 + (f1 - f0) * t / d
    return np.sin(2 * np.pi * np.cumsum(f) / SR)
def db(x): return 10 ** (x / 20)
def mix(n, *parts):
    """sum (offset_seconds, signal) parts into a buffer of n seconds"""
    out = np.zeros(int(round(n * SR)))
    for t0, s in parts:
        i = int(round(t0 * SR)); s = s[:max(0, len(out) - i)]; out[i:i + len(s)] += s
    return out
def pad(x, d): return np.concatenate([x, np.zeros(max(0, int(round(d * SR)) - len(x)))])[:int(round(d * SR))]

# ------------------------------------------------------------------------------------------- film sounds (copied)
def s_clang(s=0.7, f0=None):
    d = 0.9; t = tt(d); f0 = f0 or 820 + 260 * rng.random()
    ring = sum(a * np.sin(2 * np.pi * f0 * m * t + rng.random() * 6) * np.exp(-t / (0.35 / m ** 0.5))
               for m, a in [(1, 1), (2.76, 0.6), (5.4, 0.4), (8.93, 0.25), (13.3, 0.12)] if f0 * m < SR * 0.45)
    knock = bp(noise(d), 900, 4000) * env(d, 0.001, 0.012) * 2.2
    wood = np.sin(2 * np.pi * 320 * t) * env(d, 0.001, 0.03)
    return (0.35 * ring + knock + 0.6 * wood) * (0.6 + 0.5 * s)

def s_bonk(s=0.6):
    d = 0.55; t = tt(d)
    tok = bp(noise(d), 700, 2200) * env(d, 0.001, 0.02) * 2 + np.sin(2 * np.pi * 520 * t) * env(d, 0.001, 0.05)
    f = 260 + 120 * np.sin(2 * np.pi * 9 * t) * np.exp(-t / 0.3) + 160 * t
    boing = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(d, 0.01, 0.2) * 0.5
    return (tok + boing) * (0.7 + 0.4 * s)

def s_hit(s=0.6, d=0.4, f0=150, k=0.09):
    thump = sweep(f0, f0 / 3, d) * env(d, 0.002, k) * 1.4
    slap = lp(noise(d), 3000) * env(d, 0.001, 0.025) * 1.6
    return (thump + slap) * (0.6 + 0.5 * s)

def s_big(s=0.9):
    d = 1.4
    crack = hp(noise(d), 1800) * env(d, 0.0005, 0.02) * 1.6
    boom = sweep(95, 32, d) * env(d, 0.003, 0.28) * 1.8
    body = lp(noise(d), 900) * env(d, 0.002, 0.08) * 1.6
    return (crack + boom + body) * (0.7 + 0.4 * s)

def s_land(s=0.6, d=0.7):
    thud = sweep(90, 40, d) * env(d, 0.002, 0.12) * 1.5
    dust = lp(noise(d), 1200) * env(d, 0.01, 0.18) * 0.6
    return (thud + dust) * (0.5 + 0.6 * s)

def s_whoosh(d=0.35, lo=300, hi=2400, g=1.0):
    x = noise(d); t = tt(d); u = t / d
    c = lo + (hi - lo) * np.sin(np.pi * u) ** 1.5
    out = np.zeros_like(x)
    for b in [250, 450, 800, 1400, 2400, 4000]:
        w = np.exp(-((np.log(c) - np.log(b)) ** 2) / 0.18)
        out += bp(x, b * 0.7, b * 1.4) * w
    return out * np.sin(np.pi * u) ** 1.2 * g

def s_thunder():
    d = 3.2; t = tt(d)
    crack = hp(noise(d), 1500) * env(d, 0.0005, 0.05) * 2.2
    rum = lp(noise(d), 160, 4) * (np.exp(-t / 1.1) * (0.6 + 0.4 * np.sin(2 * np.pi * (2.3 + rng.random()) * t) ** 2)) * 5
    mid = bp(noise(d), 200, 800) * env(d, 0.01, 0.4) * 1.2
    return crack + rum + mid

def s_step(sheet, speed=900):
    d = 0.08
    if sheet == 0: x = lp(noise(d), 1500) * env(d, 0.002, 0.018) * 0.7
    elif sheet == 1: x = bp(noise(d), 1500, 6000) * env(d, 0.001, 0.02) * 0.6
    elif sheet == 2: x = (bp(noise(d), 600, 2500) * env(d, 0.001, 0.012) + np.sin(2 * np.pi * (340 + 80 * rng.random()) * tt(d)) * env(d, 0.001, 0.02) * 0.4) * 0.8
    elif sheet == 3: x = (bp(noise(0.12), 400, 5000) * env(0.12, 0.002, 0.04)) * 0.9
    elif sheet == 4: x = lp(noise(0.12), 900) * env(0.12, 0.003, 0.05) * 0.9
    else: x = bp(noise(d), 800, 4000) * env(d, 0.001, 0.015) * 0.6
    return x * min(1.0, 0.45 + speed / 1600)

def s_poof():
    d = 0.35; return bp(noise(d), 300, 2500) * env(d, 0.004, 0.08) * 1.3 + sweep(600, 200, d) * env(d, 0.002, 0.05) * 0.3

def s_whirr(d=0.35):
    t = tt(d); am = 0.5 + 0.5 * np.sin(2 * np.pi * (38 + 8 * rng.random()) * t)
    return bp(noise(d), 2500, 7000) * am * np.sin(np.pi * t / d) * 0.7

def s_whistle(d, f0, f1):
    return sweep(f0, f1, d) * np.sin(np.pi * tt(d) / d) ** 0.7 * 0.18 + s_whoosh(d, 400, 1800, 0.5)

def s_leaves(d=1.6):
    t = tt(d); out = np.zeros(len(t))
    for k in range(70):
        i = int(rng.random() * (d - 0.06) * SR); x = bp(noise(0.05), 2500, 9000) * env(0.05, 0.002, 0.012) * (0.3 + 0.5 * rng.random())
        out[i:i + len(x)] += x
    return out * np.sin(np.pi * t / d) ** 0.5 + s_whoosh(d, 200, 1400, 0.8) * 0.6

def s_chime():
    d = 2.8; t = tt(d)
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / k) for f, a, k in [(1046.5, 0.5, 1.2), (1568, 0.35, 0.9), (2093, 0.25, 0.7), (2637, 0.15, 0.5)]) * np.minimum(1, t / 0.004)

def s_bell(f0=98, d=4.5):
    t = tt(d)
    return sum(a * np.sin(2 * np.pi * f0 * m * t + 0.3 * m) * np.exp(-t / k) for m, a, k in [(1, 1, 2.4), (2.0, 0.5, 1.8), (2.76, 0.45, 1.3), (5.4, 0.25, 0.7), (8.9, 0.1, 0.4)]) * np.minimum(1, t / 0.01) * 0.6

def s_qi_fire(size=0.8):
    d = 0.6; t = tt(d)
    zap = sweep(280, 1900, d) * np.exp(-t / 0.18) * 0.35
    whoosh = s_whoosh(d, 400, 3000, 1.2)
    thump = sweep(140, 60, d) * env(d, 0.002, 0.08)
    return (zap + whoosh + thump) * (0.6 + 0.5 * size)

def s_qi_hit(s=0.8):
    d = 1.6; t = tt(d)
    boom = sweep(110, 30, d) * env(d, 0.002, 0.35) * 2.0
    crack = hp(noise(d), 1500) * env(d, 0.0005, 0.03) * 1.6
    sizzle = bp(noise(d), 2500, 9000) * (0.5 + 0.5 * np.sin(2 * np.pi * 60 * t)) * env(d, 0.005, 0.35) * 0.8
    zap = sweep(1400, 180, 0.5) * env(0.5, 0.001, 0.15) * 0.3
    out = boom + crack + sizzle; out[:len(zap)] += zap
    return out * (0.6 + 0.5 * s)

def s_qi_clash():
    d = 3.0
    return pad(s_qi_hit(1.0), d) * 1.1 + s_thunder()[:int(d * SR)] * 0.6

def s_powerup_build(d, who):
    t = tt(d); u = t / d
    f0 = 70 if who == 'R' else 110
    f = f0 * (1 + 2.2 * u ** 1.6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.4 * np.sin(3 * ph) + (0.5 * np.sin(1.5 * ph) if who == 'R' else 0.35 * np.sin(4 * ph))) * u ** 1.2
    trem = 0.75 + 0.25 * np.sin(2 * np.pi * (6 + 14 * u) * t)
    rumble = lp(noise(d), 200, 4) * u * 3.0
    crackle = np.zeros(len(t))
    for k in range(int(30 * d)):
        i = int(rng.random() ** 0.6 * (len(t) - 1000)); c = hp(noise(0.02), 2500) * env(0.02, 0.0005, 0.005) * (0.4 + rng.random()); crackle[i:i + len(c)] += c
    if who == 'M':     # a rising shimmer of bell partials (gold)
        shim = sum(a * np.sin(2 * np.pi * fr * t) for fr, a in [(523, 0.3), (784, 0.25), (1046, 0.2), (1568, 0.12)]) * u ** 2.5 * (0.6 + 0.4 * np.sin(2 * np.pi * 11 * t))
    else:              # a growl swelling under it
        g = 48 * (1 + 0.6 * u) * (1 + 0.15 * np.sin(2 * np.pi * 7 * t)); gph = 2 * np.pi * np.cumsum(g) / SR
        shim = lp(np.sign(np.sin(gph)) * 0.5 + np.sin(2 * gph), 700) * u ** 1.5 * 0.8
    return (tone * trem * 0.35 + rumble + crackle * 0.7 + shim * 0.5) * np.minimum(1, t / 0.1)

def s_power_burst(who):
    d = 3.5; t = tt(d)
    boom = sweep(80, 28, d) * env(d, 0.003, 0.6) * 2.4
    crack = hp(noise(d), 1500) * env(d, 0.0005, 0.05) * 2.0
    air = bp(noise(d), 300, 3000) * env(d, 0.01, 0.5) * 1.2
    if who == 'M':
        shim = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / k) for f, a, k in [(523, 0.4, 1.4), (784, 0.3, 1.1), (1046, 0.25, 0.9), (1568, 0.15, 0.7)])
    else:
        g = 55 * (1 + 0.2 * np.sin(2 * np.pi * 7 * t)); ph = 2 * np.pi * np.cumsum(g) / SR
        shim = (np.sign(np.sin(ph)) * 0.5 + np.sin(2 * ph)) * np.exp(-t / 0.9) * 0.6
        shim = lp(shim, 900)
        roar = bp(noise(d), 150, 900) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * t)) * env(d, 0.05, 0.8) * 1.2   # roar
        shim = shim + roar
    return boom + crack + air + shim * (1.0 if who == 'M' else 0.9)

def s_skid(d=0.4):
    t = tt(d); return bp(noise(d), 300, 3000) * (0.6 + 0.4 * np.sin(2 * np.pi * 31 * t)) * np.exp(-t / (d * 0.6)) * 0.9

# ------------------------------------------------------------------------------------------- game-only one-shots
def s_parry():                       # bright ting: a small high bell + a tick
    d = 0.9; t = tt(d); f0 = 2100 + 300 * rng.random()
    ring = sum(a * np.sin(2 * np.pi * f0 * m * t + rng.random()) * np.exp(-t / k) for m, a, k in [(1, 1, 0.35), (1.51, 0.45, 0.22), (2.0, 0.3, 0.15), (2.93, 0.2, 0.08)] if f0 * m < SR * 0.45)
    tick = hp(noise(d), 3000) * env(d, 0.0005, 0.004) * 1.5
    swish = s_whoosh(0.18, 1200, 4000, 0.5)
    return mix(d, (0, ring * 0.6 + tick), (0, swish))

def s_block():                       # dull guard thud: forearm / staff takes it
    d = 0.3; t = tt(d); f = 110 + 40 * rng.random()
    thud = sweep(f, f * 0.55, d) * env(d, 0.002, 0.05) * 1.3
    knock = lp(bp(noise(d), 300, 1800), 1500) * env(d, 0.001, 0.018) * 1.4
    wood = np.sin(2 * np.pi * (230 + 60 * rng.random()) * t) * env(d, 0.001, 0.025) * 0.5
    return lp(thud + knock + wood, 2200)

def s_clash():                       # both land at once: two clangs a hair apart + a body thump + spark
    d = 0.9
    return mix(d, (0, s_clang(1.0)), (0.011 + 0.006 * rng.random(), s_clang(0.8) * 0.8), (0, s_hit(0.8) * 0.7),
               (0.004, hp(noise(0.08), 3500) * env(0.08, 0.0005, 0.01) * 1.2))

def s_reflect():                     # broom bats the ball: wooden thwack + qi zap ricocheting off
    d = 0.7; t = tt(0.45)
    thwack = mix(0.2, (0, bp(noise(0.2), 500, 3000) * env(0.2, 0.0007, 0.015) * 2.0), (0, np.sin(2 * np.pi * 300 * tt(0.2)) * env(0.2, 0.001, 0.04)))
    zap = sweep(500, 2600 + 400 * rng.random(), 0.45) * np.exp(-t / 0.14) * 0.45
    fizz = bp(noise(0.45), 2500, 8000) * (0.5 + 0.5 * np.sin(2 * np.pi * 60 * t)) * env(0.45, 0.003, 0.12) * 0.6
    return mix(d, (0, thwack), (0.01, zap + fizz), (0.02, s_whoosh(0.35, 800, 3200, 0.8)))

def s_shuriken():                    # flick + whirr
    flick = bp(noise(0.05), 2000, 8000) * env(0.05, 0.0005, 0.006) * 1.2
    tink = np.sin(2 * np.pi * (3300 + 400 * rng.random()) * tt(0.12)) * env(0.12, 0.0005, 0.025) * 0.25
    return mix(0.42, (0, flick + pad(tink, 0.05)[:len(flick)]), (0.02, s_whirr(0.38)))

def s_clone():                       # shadow dash: three poofs + a fast whoosh
    return mix(0.6, (0, s_whoosh(0.3, 500, 3200, 1.1)), *[(0.05 + 0.07 * k, s_poof() * (0.9 - 0.15 * k)) for k in range(3)])

def s_jump():
    scuff = bp(noise(0.06), 600, 3000) * env(0.06, 0.001, 0.012) * 0.8
    return mix(0.36, (0, scuff), (0.01, s_whoosh(0.3, 400, 2200, 0.9)))

def s_fall():                        # a body hits the ground
    d = 0.8
    return mix(d, (0, s_land(1.0, 0.8) * 1.1), (0, s_hit(0.7, 0.4, 120, 0.07) * 0.8), (0.07, s_land(0.4, 0.5) * 0.35),
               (0, lp(noise(d), 1500) * env(d, 0.02, 0.25) * 0.5))

def s_tumble():
    return mix(0.6, (0, s_whoosh(0.3, 200, 900, 0.8)), (0.12, s_land(0.3, 0.3) * 0.5), (0.3, s_land(0.25, 0.3) * 0.4))

def s_beam_start():                  # ignition: thump + rising zap + crackle + the roar arriving
    d = 1.0; t = tt(d)
    thump = sweep(150, 45, d) * env(d, 0.002, 0.12) * 1.6
    zap = sweep(200, 1400, 0.5) * np.exp(-tt(0.5) / 0.2) * 0.5
    roar = lp(noise(d), 1800) * np.minimum(1, t / 0.15) * np.exp(-t / 0.45) * 1.2
    crack = hp(noise(d), 1500) * env(d, 0.0005, 0.03) * 1.4
    return mix(d, (0, thump + roar + crack), (0, zap), (0, s_whoosh(0.6, 300, 3000, 1.0)))

def s_beam_win():                    # the loser is engulfed
    d = 2.6; t = tt(d)
    roar = lp(noise(d), 2200) * np.exp(-t / 0.7) * 1.6
    hiss = bp(noise(d), 2500, 8000) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t)) * np.exp(-t / 0.5) * 0.7
    return mix(d, (0, s_big(1.0) * 1.1), (0, s_qi_hit(1.0)), (0, roar + hiss), (0.05, s_whistle(1.2, 1200, 250) * 1.2))

def s_ko():                          # deep impact + temple bell tail
    return mix(4.0, (0, s_big(1.0) * 1.2), (0, s_hit(1.0, 0.5, 120, 0.12)), (0.12, s_bell(98, 4.0) * 1.3))

def s_round_bell():                  # wood block + temple bell
    wb = s_woodblock(760) * 0.9
    return mix(3.2, (0, wb), (0.02, s_bell(147, 3.2) * 1.2), (0.02, lp(noise(0.05), 2000) * env(0.05, 0.001, 0.01) * 0.6))

def s_woodblock(f=900, d=0.3):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) * env(d, 0.0005, 0.045) + 0.35 * np.sin(2 * np.pi * f * 2.57 * t) * env(d, 0.0005, 0.018)
            + bp(noise(d), f * 0.8, min(f * 4, 9000)) * env(d, 0.0005, 0.006) * 1.2)

def s_fight():                       # taiko hit + hand clap, sharp
    d = 0.8; t = tt(d)
    drum = sweep(130, 62, d) * env(d, 0.002, 0.18) * 1.8 + lp(noise(d), 600) * env(d, 0.001, 0.05) * 1.2
    skin = bp(noise(d), 400, 2000) * env(d, 0.0005, 0.015) * 1.2
    clap = mix(d, *[(0.004 + 0.008 * k, bp(noise(0.12), 900, 5000) * env(0.12, 0.0005, 0.012 if k < 2 else 0.04) * (1.1 - 0.15 * k)) for k in range(3)])
    return drum + skin + clap * 1.3

def s_ui_move():
    f = 1250 + 150 * rng.random(); d = 0.09; t = tt(d)
    return np.sin(2 * np.pi * f * t) * env(d, 0.0005, 0.014) * 0.7 + bp(noise(d), 1500, 6000) * env(d, 0.0005, 0.004) * 0.6

def s_ui_ok():
    return mix(0.35, (0, s_woodblock(880, 0.3)), (0.07, s_woodblock(1180, 0.25) * 0.55))

def s_timeout():                     # two falling wood blocks + a low gong
    return mix(2.6, (0, s_woodblock(820)), (0.2, s_woodblock(610)), (0.38, s_bell(82, 2.4) * 1.1))

def s_win_chime():
    return mix(2.8, (0, s_chime()), (0.16, s_chime() * 0.45))

def s_palm():                        # close qi palm: a small qi_fire with a slap
    return mix(0.6, (0, s_qi_fire(0.5)), (0.04, s_hit(0.5, 0.25, 180, 0.05) * 0.6))

# ------------------------------------------------------------------------------------------- loops
def cadd(buf, sig, i):               # add an event, wrapping around the loop
    idx = (i + np.arange(len(sig))) % len(buf); np.add.at(buf, idx, sig)

def seamless(fn, L, X=0.25, pre=0.4):
    """fn(d) → a noise bed d seconds long; returns L seconds whose end flows into its start (equal-power crossfade)"""
    y = fn(pre + L + X)[int(pre * SR):]
    n, x = int(round(L * SR)), int(round(X * SR))
    out = y[:n].copy(); a = np.arange(x) / x * np.pi / 2
    out[:x] = y[:x] * np.sin(a) + y[n:n + x] * np.cos(a)
    return out

def l_charge(L=2.0):                 # qi gathering: hum with tremolo + rushing air + swirl + sparks
    t = tt(L); f = 130
    tone = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 2 * f * t + 0.3) + 0.3 * np.sin(2 * np.pi * 3 * f * t)) * (0.8 + 0.2 * np.sin(2 * np.pi * 9 * t))
    air = seamless(lambda d: bp(noise(d), 600, 5000), L) * (0.65 + 0.35 * np.sin(2 * np.pi * 2 * t))
    swirl = seamless(lambda d: bp(noise(d), 250, 1200), L) * (0.5 + 0.5 * np.sin(2 * np.pi * 1.5 * t + 1))
    sparks = np.zeros(len(t))
    for k in range(10):
        cadd(sparks, hp(noise(0.02), 2500) * env(0.02, 0.0005, 0.005) * (0.3 + 0.5 * rng.random()), int(rng.random() * len(t)))
    return tone * 0.3 + air * 0.45 + swirl * 0.5 + sparks * 0.6

def saw(ph, n=6): return sum(np.sin(k * ph) / k for k in range(1, n + 1))

def l_beam(L=2.0):
    t = tt(L)
    hum = saw(2 * np.pi * 200 * t) * (0.85 + 0.15 * np.sin(2 * np.pi * 6 * t))
    roar = seamless(lambda d: lp(noise(d), 1800), L) * 1.4
    hiss = seamless(lambda d: bp(noise(d), 2500, 8000), L) * 0.5 * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t))
    rum = seamless(lambda d: lp(noise(d), 150, 4), L) * 2.0
    crack = np.zeros(len(t))
    for k in range(24):
        cadd(crack, hp(noise(0.03), 2000) * env(0.03, 0.0005, 0.006) * (0.6 + rng.random()), int(rng.random() * len(t)))
    return hum * 0.32 + roar * 0.5 + hiss + rum * 0.5 + crack * 0.8

def l_beam_clash(L=2.0):             # two beams grinding: two hums beating, throb, grind, more crackle
    t = tt(L)
    hum = saw(2 * np.pi * 200 * t) * 0.5 + saw(2 * np.pi * 150 * t) * 0.5
    throb = 0.7 + 0.3 * np.sin(2 * np.pi * 6 * t)
    roar = seamless(lambda d: lp(noise(d), 2000), L) * 1.5
    grind = seamless(lambda d: bp(noise(d), 700, 2200), L) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * t)) * 1.2
    hiss = seamless(lambda d: bp(noise(d), 2500, 9000), L) * 0.6 * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t))
    rum = seamless(lambda d: lp(noise(d), 120, 4), L) * 2.5
    crack = np.zeros(len(t))
    for k in range(50):
        cadd(crack, hp(noise(0.03), 1800) * env(0.03, 0.0005, 0.007) * (0.6 + rng.random()), int(rng.random() * len(t)))
    return (hum * 0.3 + roar * 0.5 + grind * 0.4 + hiss) * throb + rum * 0.5 + crack * 0.9

# v2: the whale's rescue and the giant demon (from the film's sfx_fight.py)
def s_whale():
    d = 2.6; t = tt(d); f = 150 + 70 * np.sin(np.pi * t / d) + 25 * np.sin(2 * np.pi * 0.8 * t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph)) * np.sin(np.pi * t / d) ** 2
    return lp(x, 1200) * 0.5
def s_splash(g=1.0):
    d = 0.9; return (bp(noise(d), 300, 6000) * env(d, 0.004, 0.18) + lp(noise(d), 300) * env(d, 0.002, 0.1)) * g
def s_roar(d=1.2):                               # a growling low saw + throat noise, wobbling
    n = int(d * SR); x = np.arange(n) / SR
    f = 62 + 14 * np.sin(2 * np.pi * 5.5 * x) + 10 * np.sin(2 * np.pi * 1.3 * x)
    ph = 2 * np.pi * np.cumsum(f) / SR
    saw = 2 * ((ph / (2 * np.pi)) % 1) - 1
    rough = lp(rng.standard_normal(n), 900) * (0.6 + 0.4 * np.sin(2 * np.pi * 31 * x))
    e = np.minimum(1, x / 0.12) * np.minimum(1, (d - x) / 0.35) ** 1.5
    return (lp(saw, 700) * 0.55 + rough * 0.5) * e

def amb(sheet, L=8.0):
    t = tt(L); n = len(t)
    def ev(sig, k):                  # sparse events at random places, wrapping
        buf = np.zeros(n)
        for _ in range(k): cadd(buf, sig(), int(rng.random() * n))
        return buf
    if sheet == 0:     # crayon nursery: soft breeze, little birds
        breeze = seamless(lambda d: lp(noise(d), 500), L) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.25 * t))
        leaves = seamless(lambda d: bp(noise(d), 1500, 5000), L) * 0.08 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.375 * t) ** 2)
        def chirp():
            f0 = 2600 + 1400 * rng.random(); out = []
            for r in range(1 + int(rng.random() * 3)):
                d = 0.05 + 0.05 * rng.random(); out.append(sweep(f0, f0 * (1.25 + 0.4 * rng.random()), d) * np.sin(np.pi * tt(d) / d)); out.append(np.zeros(int(0.06 * SR)))
            return np.concatenate(out) * (0.3 + 0.7 * rng.random())
        return breeze * 1.0 + leaves + ev(chirp, 9) * 0.25
    if sheet == 1:     # pencil: quiet room, pages, a pencil scratching now and then
        room = seamless(lambda d: lp(noise(d), 300), L)
        def page(): d = 0.3; return bp(noise(d), 1200, 6000) * env(d, 0.03, 0.08)
        def scratch(): d = 0.25 + 0.3 * rng.random(); tq = tt(d); return bp(noise(d), 2500, 7000) * (0.5 + 0.5 * np.sin(2 * np.pi * (20 + 15 * rng.random()) * tq)) * np.sin(np.pi * tq / d)
        return room * 1.0 + ev(page, 3) * 0.35 + ev(scratch, 3) * 0.12
    if sheet == 2:     # woodcut: wind through bamboo, hollow knocks, creak
        wind = seamless(lambda d: bp(noise(d), 500, 1400), L) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.375 * t) ** 2)
        low = seamless(lambda d: lp(noise(d), 250), L) * 0.7
        def knock(): f = 380 + 300 * rng.random(); d = 0.2; return np.sin(2 * np.pi * f * tt(d)) * env(d, 0.001, 0.03) + bp(noise(d), f, f * 4) * env(d, 0.0005, 0.006)
        def creak(): d = 0.5; tq = tt(d); return np.sin(2 * np.pi * np.cumsum(140 + 40 * np.sin(2 * np.pi * 3 * tq)) / SR) * np.sin(np.pi * tq / d) ** 2
        return wind * 1.0 + low + ev(knock, 4) * 0.25 + ev(creak, 1) * 0.08
    if sheet == 3:     # charcoal: rain + howling wind + drips
        rain = seamless(lambda d: hp(noise(d), 2500), L) * 1.0
        body = seamless(lambda d: bp(noise(d), 600, 2500), L) * 0.35
        howl = seamless(lambda d: bp(noise(d), 250, 700, 3), L) * (0.4 + 0.6 * np.sin(2 * np.pi * 0.25 * t) ** 2) * 1.2
        rum = seamless(lambda d: lp(noise(d), 120, 4), L) * 1.0
        def drip(): d = 0.03; return hp(noise(d), 1500) * env(d, 0.0005, 0.004)
        return rain * 0.6 + body + howl + rum + ev(drip, 120) * 0.6
    if sheet == 4:     # watercolour: sea of clouds swell, airy hiss, a far whale-ish moan
        swell = seamless(lambda d: lp(noise(d), 600), L) * (0.35 + 0.65 * np.sin(np.pi * 0.125 * t) ** 4)
        air = seamless(lambda d: bp(noise(d), 1500, 6000), L) * 0.12 * (0.4 + 0.6 * np.sin(np.pi * 0.125 * t + 1.0) ** 2)
        def moan():
            d = 2.4; tq = tt(d); f = 160 + 60 * np.sin(np.pi * tq / d) + 18 * np.sin(2 * np.pi * 0.8 * tq); ph = 2 * np.pi * np.cumsum(f) / SR
            return lp((np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph)) * np.sin(np.pi * tq / d) ** 2, 900)
        return swell * 1.2 + air + ev(moan, 1) * 0.12
    # 5 chalk night: crickets + soft wind
    gate = lambda hz, th, ph=0: np.clip((np.sin(2 * np.pi * hz * t + ph) - th) * 3, 0, 1)     # soft gates: pulses without clicks
    c1 = np.sin(2 * np.pi * 4600 * t) * gate(28, 0.3) * gate(1.5, -0.2)
    c2 = np.sin(2 * np.pi * 4150 * t) * gate(22, 0.4) * gate(1.25, 0.1, 2)
    crick = lp(np.concatenate([c1, c1]), 7000)[n:] * 1.0 + lp(np.concatenate([c2, c2]), 7000)[n:] * 0.5    # filtered in steady state = periodic
    wind = seamless(lambda d: lp(noise(d), 350), L) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.125 * t) ** 2)
    return crick * 0.08 + wind * 1.0

# ------------------------------------------------------------------------------------------- the list
# name: (generator, variants, loudness target dB (max 50 ms RMS), max seconds, loop, sample rate)
def V(fn, n, target, maxd=None, loop=False, sr=SR, punch=False): return dict(fn=fn, n=n, target=target + OFFSET, maxd=maxd, loop=loop, sr=sr, punch=punch)
OFFSET = -2          # all targets; leaves headroom so manifest gains stay near 1
SOUNDS = {
    'whoosh_light': V(lambda k: s_whoosh(0.2 + 0.03 * k, 600 + 100 * k, 3400 - 200 * k, 1.0), 3, -21),
    'whoosh_heavy': V(lambda k: s_whoosh(0.34 + 0.03 * k, 250, 1900 - 150 * k, 1.2) + lp(noise(0.34 + 0.03 * k), 300) * np.sin(np.pi * tt(0.34 + 0.03 * k) / (0.34 + 0.03 * k)) ** 2 * 0.5, 3, -17),
    'hit_light': V(lambda k: s_hit(0.5, 0.3, [170, 150, 190, 160][k], 0.06), 4, -14),
    'hit_heavy': V(lambda k: mix(0.55, (0, s_hit(1.0, 0.55, [130, 115, 140][k], 0.11)), (0, s_bonk(0.5)[:int(0.08 * SR)] * 0.4), (0, hp(noise(0.05), 2000) * env(0.05, 0.0005, 0.008))), 3, -11, punch=True),
    'hit_big': V(lambda k: mix(1.2, (0, s_big(1.0)), (0, s_hit(1.0) * 0.7)), 2, -9, 0.95, punch=True),
    'clang': V(lambda k: s_clang(0.8), 3, -13, 0.6, punch=True),
    'clash': V(lambda k: s_clash(), 2, -11, 0.65, punch=True),
    'parry': V(lambda k: s_parry(), 2, -15, 0.6),
    'block': V(lambda k: s_block(), 3, -15),
    'step': V(lambda k: s_step([0, 2, 5, 1][k], 900), 4, -27),
    **{f'step{s}': V((lambda s: lambda k: s_step(s, 900))(s), 2, -27) for s in range(6)},
    'jump': V(lambda k: s_jump(), 2, -21),
    'land': V(lambda k: s_land(0.6, 0.45), 2, -19),
    'fall': V(lambda k: s_fall(), 2, -14),
    'tumble': V(lambda k: s_tumble(), 2, -19),
    'skid': V(lambda k: s_skid(0.4), 2, -21),
    'blasted': V(lambda k: s_whistle(0.9, 1100, 300), 1, -20),
    'dive': V(lambda k: s_whistle(0.5, 500, 1500), 1, -20),
    'qi_fire': V(lambda k: s_qi_fire(0.8), 3, -13),
    'palm': V(lambda k: s_palm(), 2, -13),
    'qi_hit': V(lambda k: s_qi_hit(0.9), 2, -10, 1.1, punch=True),
    'qi_clash': V(lambda k: s_qi_clash(), 1, -9, 2.0, punch=True),
    'reflect': V(lambda k: s_reflect(), 2, -13),
    'shuriken': V(lambda k: s_shuriken(), 2, -19),
    'clone': V(lambda k: s_clone(), 2, -15),
    'leaves': V(lambda k: s_leaves(1.6), 1, -20, 1.3),
    'charge_loop': V(lambda k: l_charge(2.0), 1, -19, loop=True),
    'beam_start': V(lambda k: s_beam_start(), 1, -11, punch=True),
    'beam_loop': V(lambda k: l_beam(2.0), 1, -15, loop=True, punch=True),
    'beam_clash_loop': V(lambda k: l_beam_clash(2.0), 1, -13, loop=True, punch=True),
    'beam_win': V(lambda k: s_beam_win(), 1, -9, 1.8, punch=True),
    'powerup_build_M': V(lambda k: s_powerup_build(1.05, 'M'), 1, -14),
    'powerup_burst_M': V(lambda k: s_power_burst('M'), 1, -9, 2.2, punch=True),
    'powerup_build_R': V(lambda k: s_powerup_build(1.05, 'R'), 1, -14),
    'powerup_burst_R': V(lambda k: s_power_burst('R'), 1, -9, 2.2, punch=True),
    'ko': V(lambda k: s_ko(), 1, -9, 3.5, sr=16000, punch=True),
    'round_bell': V(lambda k: s_round_bell(), 1, -14, 3.0, sr=16000),
    'fight': V(lambda k: s_fight(), 1, -10, 0.7, punch=True),
    'ui_move': V(lambda k: s_ui_move(), 2, -26),
    'ui_ok': V(lambda k: s_ui_ok(), 1, -20),
    'win_chime': V(lambda k: s_win_chime(), 1, -17, 2.4, sr=16000),
    'timeout': V(lambda k: s_timeout(), 1, -14, 2.4, sr=16000),
    'thunder': V(lambda k: s_thunder(), 1, -12, 2.6, sr=16000, punch=True),
    'whale_call': V(lambda k: mix(2.7, (0, s_whale()), (0.25, s_splash(1.6)), (0.6, s_splash(0.9) * 0.4)), 1, -11, 2.7, sr=16000),
    'splash': V(lambda k: s_splash(0.9 + 0.2 * k), 2, -12),
    'roar': V(lambda k: s_roar(1.1 + 0.2 * k), 2, -12, 1.5),
    **{f'ambience_{s}': V((lambda s: lambda k: amb(s, 8.0))(s), 1, -31, loop=True, sr=(16000 if s in (0, 3) else 12000)) for s in range(6)},
}

def loudness(x, sr):
    w = max(1, int(0.05 * sr)); c = np.cumsum(np.concatenate([[0], x ** 2]))
    r = (c[w:] - c[:-w]) / w if len(x) > w else np.array([np.mean(x ** 2)])
    return 10 * np.log10(np.max(r) + 1e-20)

def resample(x, sr_from, sr_to):
    if sr_from == sr_to: return x
    from scipy.signal import resample_poly
    g = np.gcd(sr_from, sr_to); return resample_poly(x, sr_to // g, sr_from // g)

def finish_oneshot(x, maxd):
    x = hp(x, 30)                                        # no DC / sub rumble
    pk = np.max(np.abs(x)); a = np.abs(x) > pk * db(-50)
    i0 = max(0, int(np.argmax(a)) - int(0.002 * SR)); i1 = len(x) - int(np.argmax(a[::-1]))
    x = x[i0:min(len(x), i1 + int(0.02 * SR))]
    if maxd and len(x) > maxd * SR:                      # cut long tails with a smooth fade
        x = x[:int(maxd * SR)]; nf = int(min(0.8, maxd * 0.35) * SR)
        x[-nf:] *= np.cos(np.linspace(0, np.pi / 2, nf)) ** 2
    nf = min(len(x) // 4, int(0.012 * SR)); x[-nf:] *= np.linspace(1, 0, nf)       # never end on a click
    ni = int(0.0007 * SR); x[:ni] *= np.linspace(0, 1, ni)
    return x

def write_wav(path, x, sr):
    pcm = np.round(np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())

def main():
    global rng
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.wav'): os.remove(os.path.join(OUT, f))
    man, stats, total = {}, [], 0
    for name, S in SOUNDS.items():
        files, durs, gains = [], [], []
        for k in range(S['n']):
            rng = np.random.default_rng(zlib.crc32(name.encode()) + 1000 * k)
            x = np.asarray(S['fn'](k), float)
            if S['punch']:                                  # gentle tanh: ~2-3 dB off the transient peaks (memoryless, keeps loops seamless)
                pk = np.max(np.abs(x)); x = np.tanh(1.2 * x / pk) / np.tanh(1.2) * pk
            if S['loop']:
                x = x - np.mean(x)                          # DC off (a constant keeps the seam)
            else:
                x = finish_oneshot(x, S['maxd'])
            if S['sr'] != SR: x = resample(np.concatenate([x, x, x]), SR, S['sr'])[len(x) * S['sr'] // SR:2 * len(x) * S['sr'] // SR] if S['loop'] else resample(x, SR, S['sr'])
            L0 = loudness(x, S['sr']); x = x * db(S['target'] - L0)
            pk = np.max(np.abs(x)); g = 1.0
            if pk > db(-1): g = pk / db(-1); x = x / g      # cap the peak, carry the shortfall in the gain
            fn = f'{name}_{k + 1}.wav'; write_wav(os.path.join(OUT, fn), x, S['sr'])
            files.append(fn); durs.append(len(x) / S['sr']); gains.append(g)
            total += os.path.getsize(os.path.join(OUT, fn))
            q = np.round(np.clip(x, -1, 1) * 32767) / 32767
            seam = 100 * np.mean(np.abs(np.diff(q)) < abs(q[0] - q[-1])) if S['loop'] else None   # percentile of the wrap step
            w = int(0.05 * S['sr'])
            stats.append((fn, len(x) / S['sr'], 20 * np.log10(np.max(np.abs(q)) + 1e-12), 20 * np.log10(np.sqrt(np.mean(q ** 2)) + 1e-12),
                          np.mean(q) * 1e3, int(np.sum(np.abs(q) >= 32766 / 32767)), seam,
                          (20 * np.log10(np.sqrt(np.mean(q[:w] ** 2)) / np.sqrt(np.mean(q[-w:] ** 2)))) if S['loop'] else None))
        # one gain per name: files were levelled individually; gain = mean shortfall (variants differ < 1 dB)
        man[name] = dict(files=files, dur=round(float(np.mean(durs)), 3), loop=S['loop'], gain=round(float(np.mean(gains)), 3))
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    print(f'{"file":26s} {"dur":>6s} {"peak":>6s} {"rms":>6s} {"dc‰":>6s} clip {"seam":>6s} {"edge dB":>7s}')
    for fn, d, pk, rms, dc, clip, seam, edge in stats:
        print(f'{fn:26s} {d:6.2f} {pk:6.1f} {rms:6.1f} {dc:6.2f} {clip:4d} {"" if seam is None else f"{seam:6.2f}":>6s} {"" if edge is None else f"{edge:7.2f}":>7s}')
    print(f'{len(man)} names, {len(stats)} files, {total / 1e6:.2f} MB  (seam = percentile of the wrap step among all sample steps; < 99 = no click)')

if __name__ == '__main__':
    main()

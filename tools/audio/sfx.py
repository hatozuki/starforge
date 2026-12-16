"""効果音を作って1つのファイル（sfx.mp3）にまとめる:  python3 tools/audio/sfx.py
   sfx.json に、それぞれの音の位置（サンプル）を書く。先頭の印（クリック）で、端末の読み込みのずれを測る"""
import os, json, subprocess, wave, numpy as np
from synth import SR, secs, osc, noise, expdec, adsr, svf, lp, hp, bp, sat, mtof, make_ir, rng, shelf, peq
import instruments as I

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'public', 'assets', 'audio')
T = lambda n: np.arange(n) / SR
ROOM = make_ir(0.9, 0.004, 8000, 0.7, early=True, seed=11).mean(0)
HALL = make_ir(2.6, 0.02, 6000, 0.5, seed=12).mean(0)
from scipy import signal
def verb(x, ir, wet):
    k = secs(0.012); x = np.asarray(x, float).copy(); x[-k:] *= np.linspace(1, 0, k)   # 終わりで「プツッ」と鳴らないように
    y = signal.oaconvolve(x, ir)[: len(x) + len(ir) // 2]
    out = np.zeros(len(y)); out[: len(x)] += x; return out + y * wet
def sweep(f0, f1, n, curve=3.0):
    k = np.linspace(0, 1, n); return f0 * (f1 / f0) ** (k ** (1 / curve) if curve < 1 else k)
def ph(f): return 2 * np.pi * np.cumsum(f) / SR
def norm(x, db=-3.0): return x / (np.abs(x).max() + 1e-9) * 10 ** (db / 20)
def fade(x, ms=8):
    k = min(len(x), secs(ms / 1000)); x = x.copy(); x[-k:] *= np.linspace(1, 0, k); return x

S = {}
# ---------- 武器 ----------
def shot_laser():
    n = secs(0.22); t = T(n); f = sweep(2400, 380, n, 0.35)
    x = np.sign(np.sin(ph(f))) * 0.35 + np.sin(ph(f * 0.5)) * 0.6
    x = svf(x, 2500 + 5000 * np.exp(-t / 0.03), 0.3) * expdec(n, 0.07, 0.0008)
    x += hp(noise(n), 5000) * np.exp(-t / 0.004) * 0.5
    return verb(sat(x, 1.6), ROOM, 0.12)
def shot_heavy():
    n = secs(0.6); t = T(n)
    thump = np.sin(ph(45 + 140 * np.exp(-t / 0.03))) * np.exp(-t / 0.16)
    blast = lp(noise(n), 1800) * np.exp(-t / 0.06) * 0.8
    crack = bp(noise(n), 2000, 8000) * np.exp(-t / 0.012) * 0.6
    zap = np.sin(ph(sweep(900, 120, n, 0.4))) * np.exp(-t / 0.05) * 0.4
    return verb(sat(thump * 1.2 + blast + crack + zap, 1.8), ROOM, 0.25)
def shot_enemy():
    n = secs(0.26); t = T(n); f = sweep(1300, 220, n, 0.4)
    x = np.sin(ph(f) + 2.5 * np.sin(ph(f * 1.5)) * np.exp(-t / 0.05))
    x = x * expdec(n, 0.08, 0.001) + bp(noise(n), 1000, 4000) * np.exp(-t / 0.01) * 0.3
    return verb(sat(x, 1.4), ROOM, 0.15)
def missile():
    n = secs(1.1); t = T(n)
    pop = lp(noise(n), 2500) * np.exp(-t / 0.02) * 0.9 + np.sin(ph(90 + 200 * np.exp(-t / 0.02))) * np.exp(-t / 0.08)
    fc = 500 * (1 + 5 * np.minimum(1, t / 0.35)); whoosh = svf(noise(n), fc, 0.5, 'bp') * np.minimum(1, t / 0.05) * np.exp(-t / 0.45)
    rumble = lp(noise(n), 300) * np.exp(-t / 0.4) * 0.6
    return verb(sat(pop + whoosh * 1.2 + rumble, 1.3), ROOM, 0.3)
def mine():
    n = secs(0.6); t = T(n)
    clunk = I.metal(50, 1.0, 0.07)[:n]; clunk = np.pad(clunk, (0, n - len(clunk)))
    beep = np.zeros(n)
    for k, (st, f) in enumerate([(0.12, 1046), (0.26, 1318)]):
        i = secs(st); m = secs(0.09); beep[i:i + m] += np.sign(np.sin(2 * np.pi * f * T(m))) * 0.12 * np.sin(np.linspace(0, np.pi, m))
    return verb(clunk * 1.4 + lp(beep, 4000), ROOM, 0.2)
def emp():
    n = secs(1.6); t = T(n)
    drop = np.sin(ph(sweep(110, 28, n, 0.5))) * np.exp(-t / 0.5)
    whine = np.sin(ph(sweep(3600, 160, n, 0.45)) + 3 * np.sin(ph(sweep(3600, 160, n, 0.45) * 0.51))) * np.exp(-t / 0.35) * 0.4
    crack = np.zeros(n); idx = rng.choice(n // 2, 90); crack[idx] = rng.uniform(-1, 1, 90); crack = hp(crack, 2500) * 2.5 * np.exp(-t / 0.4)
    return verb(sat(drop * 1.1 + whine + crack, 1.5), HALL, 0.25)
def flare():
    n = secs(0.9); t = T(n)
    pop = bp(noise(n), 600, 5000) * np.exp(-t / 0.015)
    fizz = svf(noise(n), 4000 + 3000 * np.sin(2 * np.pi * 13 * t), 0.6, 'bp') * np.minimum(1, t / 0.02) * np.exp(-t / 0.3) * 0.7
    sp = sum(I.bell(96 + k * 3, 0.15, 0.25, 1.0, 1.0)[:n] for k in range(3)); sp = np.pad(sp, (0, n - len(sp)))
    return verb(pop + fizz + sp, ROOM, 0.25)
# ---------- 当たり ----------
def hit():
    n = secs(0.3); t = T(n); f = 620 * (1 + 0.15 * rng.random())
    x = sum(np.sin(2 * np.pi * f * r * t) * g * np.exp(-t / (0.05 / r ** 0.3)) for r, g in ((1, 1), (2.76, 0.6), (5.4, 0.4), (8.93, 0.2)))
    x += bp(noise(n), 2000, 10000) * np.exp(-t / 0.006) * 0.9
    return verb(sat(x, 1.5), ROOM, 0.15)
def hit_me():
    n = secs(0.5); t = T(n)
    thud = np.sin(ph(70 + 120 * np.exp(-t / 0.02))) * np.exp(-t / 0.1)
    crunch = sat(bp(noise(n), 800, 6000) * 3, 3) * np.exp(-t / 0.05) * 0.4
    ring = I.metal(57, 0.7, 0.12)[:n]; ring = np.pad(ring, (0, n - len(ring)))
    return verb(sat(thud * 1.3 + crunch + ring, 1.4), ROOM, 0.2)
def shield():
    n = secs(0.7); t = T(n)
    g = I.bell(88, 0.8, 0.35, 1.41, 2.5, True)[:n]; g = np.pad(g, (0, n - len(g)))
    g2 = I.bell(95, 0.5, 0.25, 2.0, 1.5, True)[:n]; g2 = np.pad(g2, (0, n - len(g2)))
    sw = svf(noise(n), 6000 * np.exp(-t / 0.2) + 800, 0.6, 'bp') * np.exp(-t / 0.12) * 0.4
    return verb(g + g2 + sw, HALL, 0.3)
# ---------- 爆発 ----------
def boom(big=False):
    d = 3.4 if big else 1.6; n = secs(d); t = T(n)
    crack = hp(noise(n), 1500) * np.exp(-t / 0.01) * 1.1
    body = svf(noise(n), 200 + 3500 * np.exp(-t / (0.12 if big else 0.07)), 0.2) * np.exp(-t / (0.55 if big else 0.28)) * 1.2
    subf = (30 if big else 40) + (80 if big else 90) * np.exp(-t / 0.06)
    sub_ = np.sin(ph(subf)) * np.exp(-t / (1.0 if big else 0.45)) * (1.3 if big else 1.0)
    deb = np.zeros(n); k = rng.choice(np.arange(secs(0.1), n - 10), 120 if big else 50); deb[k] = rng.uniform(-1, 1, len(k)) * np.exp(-t[k] / (0.9 if big else 0.4))
    deb = bp(deb, 1500, 9000) * 1.8
    x = crack + body + sub_ + deb
    if big:   # 少し遅れて小さな爆発が続く
        for dt_ in (0.22, 0.47):
            i = secs(dt_); m = n - i; tt = T(m)
            x[i:] += svf(noise(m), 300 + 2500 * np.exp(-tt / 0.05), 0.2) * np.exp(-tt / 0.2) * 0.6
    return verb(sat(x, 2.2 if big else 1.8), HALL, 0.35)
# ---------- 動き ----------
def boost():
    n = secs(0.8); t = T(n)
    fc = 300 * (1 + 12 * np.minimum(1, t / 0.25) ** 1.5); w = svf(noise(n), fc, 0.45, 'bp') * np.minimum(1, t / 0.03) * np.exp(-t / 0.3)
    surge = svf(I.supersaw(55, n, 5, 0.2).mean(0), 200 + 1400 * np.exp(-t / 0.15), 0.3) * np.exp(-t / 0.35)
    return verb(w + surge * 0.7, ROOM, 0.2)
def engine():
    """ループする機体のエンジン音（2秒ちょうどで周期的になるように作る）"""
    n = secs(2.0); t = T(n); x = np.zeros(n)
    for f, g in ((55.0, 0.5), (55.5, 0.4), (110.0, 0.25), (165.0, 0.1), (82.5, 0.15)):
        x += g * (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t + 1))
    X = np.fft.rfft(rng.standard_normal(n)); fr = np.fft.rfftfreq(n, 1 / SR)
    X *= np.exp(-((np.log(fr + 1) - np.log(450)) ** 2) / 0.6); nz = np.fft.irfft(X, n); nz /= np.abs(nz).max()
    x = x * (1 + 0.15 * np.sin(2 * np.pi * 6 * t)) * 0.5 + nz * 0.35
    return x   # 周期的なのでフェードも残響も付けない
# ---------- 画面・知らせ ----------
def ui_click():
    n = secs(0.07); t = T(n)
    return np.sin(2 * np.pi * 1900 * t) * np.exp(-t / 0.008) * 0.6 + lp(noise(n), 6000) * np.exp(-t / 0.002) * 0.3
def ui_open():
    n = secs(0.32); t = T(n)
    w = svf(noise(n), 600 * (1 + 8 * t / 0.32), 0.5, 'bp') * np.sin(np.pi * t / 0.32) * 0.5
    tone = I.bell(81, 0.35, 0.3, 2.0, 1.0)[:n]; tone = np.pad(tone, (0, n - len(tone)))
    return verb(w + np.roll(tone, secs(0.08)), ROOM, 0.2)
def ui_close():
    n = secs(0.28); t = T(n)
    w = svf(noise(n), 5000 * (1 - 0.85 * t / 0.28), 0.5, 'bp') * np.sin(np.pi * t / 0.28) * 0.45
    tone = I.bell(74, 0.3, 0.25, 2.0, 1.0)[:n]; tone = np.pad(tone, (0, n - len(tone)))
    return verb(w + tone, ROOM, 0.2)
def ui_error():
    n = secs(0.36); x = np.zeros(n)
    for st in (0, 0.16):
        i = secs(st); m = secs(0.12); tt = T(m)
        x[i:i + m] += lp(np.sign(np.sin(2 * np.pi * 196 * tt)) + np.sign(np.sin(2 * np.pi * 207 * tt)), 1800) * 0.25 * np.sin(np.pi * tt / 0.12) ** 0.5
    return verb(x, ROOM, 0.12)
def ui_ok():
    n = secs(0.5); x = np.zeros(n)
    for st, m in ((0, 79), (0.08, 86)):
        b = I.bell(m, 0.5, 0.35, 2.0, 1.2, True); i = secs(st); k = min(len(b), n - i); x[i:i + k] += b[:k]
    return verb(x, HALL, 0.2)
def coin():
    n = secs(0.8); x = np.zeros(n)
    for st, m in ((0, 88), (0.06, 91), (0.12, 96)):
        b = I.bell(m, 0.55, 0.45, 3.5, 2.0); i = secs(st); k = min(len(b), n - i); x[i:i + k] += b[:k]
    x += hp(noise(n), 7000) * np.exp(-T(n) / 0.05) * 0.15
    return verb(x, HALL, 0.25)
def pickup():
    n = secs(0.6); x = np.zeros(n)
    for st, m in ((0, 76), (0.07, 83)):
        b = I.bell(m, 0.7, 0.4, 1.0, 1.5, True); i = secs(st); k = min(len(b), n - i); x[i:i + k] += b[:k]
    return verb(x, HALL, 0.25)
def equip():
    n = secs(0.35); t = T(n)
    click = hp(noise(n), 3000) * np.exp(-t / 0.004) * 0.8
    latch = I.metal(64, 0.8, 0.05)[:n]; latch = np.pad(latch, (0, n - len(latch)))
    th = np.sin(ph(90 + 80 * np.exp(-t / 0.02))) * np.exp(-t / 0.06) * 0.6
    return verb(click + np.roll(latch, secs(0.05)) + np.roll(th, secs(0.05)), ROOM, 0.15)
def craft():
    n = secs(1.2); t = T(n); x = np.zeros(n)
    for st in (0.0, 0.18):
        m = I.metal(55, 0.9, 0.06); i = secs(st); x[i:i + len(m)] += m[: n - i]
    servo = svf(osc('saw', sweep(180, 420, n, 0.6), n), 1200, 0.4) * np.where((t > 0.3) & (t < 0.7), np.sin(np.pi * (t - 0.3) / 0.4), 0) * 0.25
    ding = I.bell(84, 0.7, 0.6, 3.5, 2.0); i = secs(0.72); x[i:i + len(ding)] += ding[: n - i]
    return verb(x + servo, HALL, 0.25)
def warn():
    n = secs(0.5); x = np.zeros(n)
    for st, f in ((0, 880), (0.2, 659)):
        i = secs(st); m = secs(0.16); tt = T(m)
        x[i:i + m] += lp(np.sign(np.sin(2 * np.pi * f * tt)), 3000) * 0.3 * np.minimum(1, tt / 0.005) * np.exp(-tt / 0.12)
    return verb(x, ROOM, 0.2)
def discover():
    n = secs(2.6); x = np.zeros(n)
    for k, m in enumerate((74, 78, 81, 85, 88)):
        b = I.bell(m, 0.5, 1.4, 1.0 if k % 2 else 3.5, 1.5, True); i = secs(0.11 * k); x[i:i + len(b)] += b[: n - i]
    pad_ = I.pad(62, 1.2, 2500, a=0.3, r=1.2, voices=5).mean(0)[:n]; x[: len(pad_)] += pad_ * 0.25
    return verb(x, HALL, 0.45)
def warp():
    n = secs(2.0); t = T(n)
    up = svf(I.supersaw(sweep(60, 480, n, 0.6), n, 5, 0.25).mean(0), 200 + 6000 * (t / 2.0) ** 2, 0.4) * np.minimum(1, t / 1.2) * np.where(t < 1.3, 1, np.exp(-(t - 1.3) / 0.15))
    w = svf(noise(n), 300 + 9000 * (t / 1.3) ** 2, 0.6, 'bp') * np.minimum(1, t / 1.0) * np.where(t < 1.3, 1, np.exp(-(t - 1.3) / 0.1)) * 0.6
    x = up * 0.6 + w; b = boom(False)[: n - secs(1.3)]; x[secs(1.3):secs(1.3) + len(b)] += b * 0.7
    return verb(x, HALL, 0.3)
def dock():
    n = secs(1.6); t = T(n); x = np.zeros(n)
    for k, m in enumerate((73, 76, 81)):
        b = I.bell(m, 0.5, 0.9, 2.0, 1.2, True); i = secs(0.12 * k); x[i:i + len(b)] += b[: n - i]
    hiss = bp(noise(n), 2000, 9000) * np.where(t > 0.5, np.exp(-(t - 0.5) / 0.25), 0) * np.minimum(1, np.maximum(0, t - 0.5) / 0.03) * 0.25
    return verb(x + hiss, HALL, 0.3)
def respawn():
    n = secs(1.8); t = T(n)
    sh = sum(svf(I.supersaw(float(mtof(m)), n, 5, 0.15).mean(0), 500 + 5000 * (t / 1.8), 0.2) for m in (62, 69, 74, 78)) * (t / 1.8) ** 1.5 * np.exp(-np.maximum(0, t - 1.4) / 0.1)
    return verb(sh * 0.3, HALL, 0.4)
def kill():
    n = secs(1.0); t = T(n)
    hit_ = np.sin(ph(50 + 120 * np.exp(-t / 0.03))) * np.exp(-t / 0.18)
    st = I.stab([62, 69, 74, 78], 1.0, 0.25).mean(0)[:n]; st = np.pad(st, (0, n - len(st)))
    return verb(sat(hit_ + st * 1.5, 1.4), HALL, 0.3)
def death():
    n = secs(2.8); t = T(n)
    b = boom(True)[:n]; b = np.pad(b, (0, n - len(b)))
    tone = I.supersaw(sweep(220, 55, n, 0.5), n, 5, 0.3).mean(0) * np.exp(-t / 0.8) * 0.3
    return verb(b + lp(tone, 1500), HALL, 0.3)
def chat():
    n = secs(0.18); x = np.zeros(n)
    for st, f in ((0, 1568), (0.07, 2093)):
        i = secs(st); m = secs(0.06); x[i:i + m] += np.sin(2 * np.pi * f * T(m)) * np.exp(-T(m) / 0.02) * 0.4
    return x

LIST = {
    'shot_laser': (shot_laser, -6), 'shot_heavy': (shot_heavy, -3), 'shot_enemy': (shot_enemy, -7), 'missile': (missile, -4), 'mine': (mine, -6),
    'emp': (emp, -3), 'flare': (flare, -5), 'hit': (hit, -6), 'hit_me': (hit_me, -3), 'shield': (shield, -6),
    'boom_s': (lambda: boom(False), -2), 'boom_l': (lambda: boom(True), -1), 'boost': (boost, -7), 'engine': (engine, -10),
    'ui_click': (ui_click, -12), 'ui_open': (ui_open, -11), 'ui_close': (ui_close, -11), 'ui_error': (ui_error, -9), 'ui_ok': (ui_ok, -9),
    'coin': (coin, -8), 'pickup': (pickup, -7), 'equip': (equip, -8), 'craft': (craft, -7), 'warn': (warn, -9), 'discover': (discover, -6),
    'warp': (warp, -4), 'dock': (dock, -7), 'respawn': (respawn, -6), 'kill': (kill, -4), 'death': (death, -2), 'chat': (chat, -12),
}
MARK = 2000          # 先頭の印の位置（サンプル）
if __name__ == '__main__':
    parts = [np.zeros(MARK + 4000)]; parts[0][MARK] = 0.9; parts[0][MARK + 1] = -0.9   # 読み込みのずれを測る印
    pos = sum(len(p) for p in parts); man = {'mark': MARK, 'sr': SR, 'sounds': {}}
    for name, (f, db) in LIST.items():
        x = np.asarray(f(), dtype=np.float64)
        x = x - np.mean(x) if name == 'engine' else hp(x, 30)
        x = norm(x, db)
        if name != 'engine':   # 聞こえないほど小さくなった残りは切る
            loud = np.nonzero(np.abs(x) > 10 ** (-58 / 20))[0]; x = x[: loud[-1] + secs(0.03)] if len(loud) else x
            x = fade(x, 25)
        man['sounds'][name] = [pos, len(x)]
        parts.append(x); gap = np.zeros(secs(0.12)); parts.append(gap); pos += len(x) + len(gap)
    y = np.concatenate(parts)
    os.makedirs(OUT, exist_ok=True); wav = '/tmp/sf_sfx.wav'
    with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    mp3 = os.path.join(OUT, 'sfx.mp3')
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '80k', mp3])
    json.dump(man, open(os.path.join(OUT, 'sfx.json'), 'w'))
    print('sfx', f'{len(y) / SR:.1f}s', f'{os.path.getsize(mp3) / 1024:.0f}KB', len(LIST), 'sounds')

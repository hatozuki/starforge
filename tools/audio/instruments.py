"""楽器（シンセ）の音色。どれもステレオ (2, n) か モノラル (n,) を返す"""
import numpy as np
from synth import SR, secs, mtof, osc, noise, adsr, expdec, svf, lp, hp, bp, pan, sat, rng

def supersaw(f, n, voices=7, detune=0.18, kind='saw', vib=None):
    """広がりのある厚いノコギリ波（左右に散らす）"""
    out = np.zeros((2, n), np.float32)
    for v in range(voices):
        k = (v - (voices - 1) / 2) / ((voices - 1) / 2) if voices > 1 else 0
        cents = k * detune * 100 * (0.6 + 0.4 * rng.random())
        fr = f * 2 ** (cents / 1200)
        if vib is not None: fr = fr * vib
        x = osc(kind, fr, n) * (1.0 if v == voices // 2 else 0.75)
        out += pan(x, k * 0.85)
    return out / np.sqrt(voices)

def pad(note, dur, bright=1400, a=1.2, r=2.5, voices=7, detune=0.16, kind='saw', motion=0.25, res=0.15):
    """ゆっくり立ち上がるパッド。フィルターがゆっくり呼吸する"""
    n = secs(dur + r); f = mtof(note)
    x = supersaw(f, n, voices, detune, kind)
    t = np.arange(n) / SR; lfo = 1 + motion * np.sin(2 * np.pi * (0.07 + 0.05 * rng.random()) * t + rng.random() * 6)
    env = adsr(n, a, 1.5, 0.85, r, dur)
    fc = bright * lfo * (0.55 + 0.45 * env)
    y = np.stack([svf(x[c], fc, res) for c in range(2)]) * env
    return y

def choir(note, dur, vowel='a', a=1.0, r=2.0):
    """声のようなパッド（母音のフォルマントを通す）"""
    n = secs(dur + r); f = mtof(note); t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t / 1.5)
    x = supersaw(f, n, 5, 0.12, 'saw', vib)
    F = {'a': [(800, 1.0), (1150, 0.6), (2900, 0.25)], 'o': [(450, 1.0), (800, 0.5), (2830, 0.15)], 'u': [(325, 1.0), (700, 0.35), (2530, 0.1)]}[vowel]
    y = np.zeros_like(x)
    for fc, g in F:
        for c in range(2): y[c] += svf(x[c], fc, 0.9, 'bp') * g
    return y * adsr(n, a, 1.0, 0.9, r, dur) * 1.6

def sub(note, dur, a=0.02, r=0.4, drive=1.3):
    """低音（サイン＋少し歪ませて倍音を足す）"""
    n = secs(dur + r); f = mtof(note)
    x = osc('sin', f, n) + 0.18 * osc('sin', f * 2, n)
    return sat(x * adsr(n, a, 0.6, 0.9, r, dur), drive) * 0.9

def bass_saw(note, dur, cut=420, env_amt=1800, decay=0.12, res=0.35, drive=2.0):
    """うねるシンセベース（音ごとにフィルターが開いて閉じる）"""
    n = secs(dur + 0.12); f = mtof(note)
    x = osc('saw', f, n) * 0.6 + osc('sq', f * 0.5, n) * 0.35 + osc('saw', f * 1.004, n) * 0.4
    fe = expdec(n, decay, 0.001); fc = cut + env_amt * fe
    y = svf(x, fc, res) * adsr(n, 0.002, 0.25, 0.8, 0.08, dur)
    return sat(y, drive) * 0.6

def pluck(note, vel=1.0, decay=0.35, bright=5200, kind='saw'):
    n = secs(decay * 5 + 0.05); f = mtof(note)
    x = osc(kind, f, n) * 0.7 + osc('sq', f * 1.003, n) * 0.3
    fc = 300 + bright * vel * expdec(n, decay * 0.55, 0.001)
    return svf(x, fc, 0.25) * expdec(n, decay, 0.002) * vel

def bell(note, vel=1.0, decay=2.6, ratio=3.5, index=3.2, glass=False):
    """FM のベル（キラキラした金属的な響き）"""
    n = secs(decay * 2.2); f = mtof(note); t = np.arange(n) / SR
    ie = index * np.exp(-t / (decay * 0.25)) + 0.25
    m = np.sin(2 * np.pi * f * ratio * t) * ie
    x = np.sin(2 * np.pi * f * t + m)
    if glass: x = 0.6 * x + 0.4 * np.sin(2 * np.pi * f * 2.0 * t + m * 0.5) * np.exp(-t / (decay * 0.4))
    return (x * expdec(n, decay, 0.003) * vel).astype(np.float32)

def lead(notes, step, legato=0.95, vib_depth=0.006, cut=2600):
    """なめらかにつながるメロディ。notes: [(拍位置秒, 長さ秒, ノート)]。グライドあり"""
    end = max(s + d for s, d, _ in notes) + 1.5; n = secs(end)
    fr = np.zeros(n); amp = np.zeros(n); prev = None
    for s, d, m in notes:
        i, j = secs(s), secs(s + d * legato); f = float(mtof(m))
        if prev is not None and secs(s) - prev[1] < secs(0.05):   # つながっていればグライド
            g = min(secs(0.07), j - i); fr[i:i + g] = np.linspace(prev[0], f, g); fr[i + g:j] = f
        else: fr[i:j] = f
        amp[i:j] = 1; prev = (f, j)
    # 音のない所は直前の高さのまま（リリースで鳴る）
    idx = np.where(fr > 0, np.arange(n), 0); np.maximum.accumulate(idx, out=idx); fr = fr[idx]
    rel = np.zeros(n, np.float32)
    for s_, d, m in notes:
        i = secs(s_); e = adsr(min(n - i, secs(d * legato + 0.6)), 0.03, 0.8, 0.85, 0.35, d * legato)
        rel[i:i + len(e)] = np.maximum(rel[i:i + len(e)], e)
    t = np.arange(n) / SR
    vib = 1 + vib_depth * np.sin(2 * np.pi * 5.3 * t)
    x = osc('tri', fr * vib, n) * 0.6 + osc('saw', fr * vib * 1.002, n) * 0.25 + osc('sin', fr * vib * 0.5, n) * 0.25
    return svf(x, cut * (0.6 + 0.4 * rel), 0.2) * rel

def stab(notes, vel=1.0, dur=0.32):
    """金管のような和音の一撃"""
    n = secs(dur + 0.3); out = np.zeros((2, n), np.float32)
    for m in notes:
        x = supersaw(mtof(m), n, 5, 0.12)
        fe = expdec(n, 0.12, 0.012); fc = 500 + 4200 * fe * vel
        out += np.stack([svf(x[c], fc, 0.3) for c in range(2)])
    return sat(out * adsr(n, 0.008, 0.18, 0.5, 0.12, dur) * 0.45, 1.6)

def string_stac(note, vel=1.0, dur=0.12):
    n = secs(dur + 0.25); x = supersaw(mtof(note), n, 5, 0.1)
    fc = 1800 + 2200 * vel
    return np.stack([svf(x[c], fc, 0.15) for c in range(2)]) * adsr(n, 0.004, 0.08, 0.5, 0.15, dur) * vel * 0.5

# ---------- 打楽器 ----------
def kick(vel=1.0, punch=1.0, tone=48):
    n = secs(0.55); t = np.arange(n) / SR
    f = tone + 140 * np.exp(-t / 0.035) * punch + 30 * np.exp(-t / 0.006)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.28)
    click = hp(noise(n), 2500) * np.exp(-t / 0.004) * 0.35
    return (sat(body * 1.2 + click, 1.4) * vel).astype(np.float32)

def snare(vel=1.0, tone=190, snap=1.0, length=0.22):
    n = secs(0.6); t = np.arange(n) / SR
    body = (np.sin(2 * np.pi * tone * t) * 0.6 + np.sin(2 * np.pi * tone * 1.72 * t) * 0.3) * np.exp(-t / 0.06)
    nz = bp(noise(n), 1500, 9000) * np.exp(-t / (length * 0.5)) * snap
    crack = hp(noise(n), 4000) * np.exp(-t / 0.008) * 0.5
    return (sat(body + nz * 0.9 + crack, 1.3) * vel * 0.8).astype(np.float32)

def hat(vel=1.0, open_=False):
    n = secs(0.6 if open_ else 0.12); t = np.arange(n) / SR
    m = sum(osc('sq', f, n) for f in (317, 471, 563, 742, 911, 1235)) / 6
    x = hp(m * 0.6 + noise(n) * 0.5, 7000, 4)
    return (x * expdec(n, 0.18 if open_ else 0.028, 0.0008) * vel * 0.55).astype(np.float32)

def crash(vel=1.0, dur=2.6):
    n = secs(dur); t = np.arange(n) / SR
    m = sum(osc('sq', f, n) for f in (317, 471, 563, 742, 911, 1235, 1590)) / 7
    x = hp(m * 0.5 + noise(n), 4000, 2)
    return (x * expdec(n, dur * 0.3, 0.002) * vel * 0.45).astype(np.float32)

def tom(note=45, vel=1.0):
    n = secs(0.7); t = np.arange(n) / SR; f0 = float(mtof(note))
    f = f0 * (1 + 0.6 * np.exp(-t / 0.05))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22) + bp(noise(n), 200, 2500) * np.exp(-t / 0.03) * 0.3
    return (sat(x, 1.3) * vel * 0.8).astype(np.float32)

def metal(note=72, vel=1.0, decay=0.25):
    """機械の打音（無調の金属）"""
    n = secs(decay * 4); t = np.arange(n) / SR; f = float(mtof(note))
    x = sum(np.sin(2 * np.pi * f * r * t + rng.random() * 6) * g for r, g in ((1, 1), (2.76, 0.6), (5.4, 0.4), (8.93, 0.25)))
    x = x * np.exp(-t / decay) + hp(noise(n), 3000) * np.exp(-t / 0.01) * 0.4
    return (x * vel * 0.4).astype(np.float32)

def impact(vel=1.0, dur=3.5):
    """大きな衝撃音（曲の区切り）"""
    n = secs(dur); t = np.arange(n) / SR
    f = 32 + 90 * np.exp(-t / 0.09)
    sub_ = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.9)
    body = lp(noise(n), 900) * np.exp(-t / 0.35) * 0.6
    return (sat(sub_ * 1.1 + body, 1.5) * vel).astype(np.float32)

def riser(dur, start=300, end=9000, vel=1.0):
    n = secs(dur); t = np.arange(n) / SR; k = t / dur
    fc = start * (end / start) ** (k ** 1.6)
    x = svf(noise(n), fc, 0.55, 'bp') * (k ** 1.8)
    tone = osc('saw', 110 * 2 ** (k * 2), n) * 0.12 * k ** 2
    y = x * 0.9 + svf(tone, fc, 0.3)
    return np.stack([y * (1 - 0.3 * np.sin(2 * np.pi * 3 * t)), y * (1 - 0.3 * np.cos(2 * np.pi * 3 * t))]) * vel

def swell(notes, dur, vel=1.0):
    """逆再生のような吸い込む音（次の和音への入り）"""
    n = secs(dur); out = np.zeros((2, n), np.float32)
    for m in notes: out += supersaw(mtof(m), n, 5, 0.1)
    k = np.linspace(0, 1, n) ** 2.5
    out = np.stack([svf(out[c], 400 + 6000 * k, 0.2) for c in range(2)]) * k
    return out * vel * 0.35

def atmos(dur, center=800, width=0.6, vel=1.0, speed=0.05):
    """宇宙の空気（ゆっくり動くノイズ）"""
    n = secs(dur); t = np.arange(n) / SR
    out = []
    for c in range(2):
        fc = center * (1 + width * np.sin(2 * np.pi * speed * t + c * 1.7 + rng.random()))
        out.append(svf(noise(n), fc, 0.75, 'bp') * 0.5)
    return np.stack(out) * vel

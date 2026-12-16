"""STARFORGE の BGM を書き出す:  python3 tools/audio/music.py [safe|hazard|combat|dungeon ...]
   ハザード・ダンジョン・戦闘は同じテンポ・同じ長さ・同じ和音。戦闘は「重ねる層」で、ゲーム中に音量だけ上げ下げする"""
import sys, os, json, subprocess, numpy as np
from synth import SR, secs, Bus, reverb, make_ir, pingpong, comp, limit, hp, lp, peq, shelf, pan, rng, mtof
import instruments as I

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'public', 'assets', 'audio')
TAIL = 7.0

class Song:
    def __init__(s, bpm, bars):
        s.bpm, s.bars = bpm, bars; s.beat = 60 / bpm; s.L = secs(bars * 4 * s.beat); s.bus = Bus(s.L + secs(TAIL))
    def t(s, bar, beat=1.0):          # 小節は1から、拍も1から
        return ((bar - 1) * 4 + (beat - 1)) * s.beat
    def at(s, bar, beat=1.0): return secs(s.t(bar, beat))
    def add(s, x, bar, beat=1.0, **k): s.bus.add(x, s.at(bar, beat), **k)
    def mix(s, ir, dly_sec, dly_fb=0.42, dly_damp=3800, wet=1.0):
        b = s.bus
        d = pingpong(b.dly, dly_sec, dly_fb, 8, dly_damp)
        w = reverb(b.rev + d * 0.35, ir) * wet
        m = b.dry + d + w
        tail = m.shape[1] - s.L
        m[:, :tail] += m[:, s.L:]          # 曲の終わりの響きを頭に重ねる → 継ぎ目なくループする
        return m[:, : s.L]

def master(m, rms_db, ceil=-1.0, low_cut=32, glue=True, low=-3.0, air=5.0, pres=2.0, mud=-2.0):
    m = hp(m, low_cut, 2)
    m = shelf(m, 110, low, high=False)   # 低すぎる音を抑える（スマホのスピーカーでも聞きやすく）
    m = peq(m, 300, mud, 0.9)            # こもりを取る
    m = peq(m, 2600, pres, 0.8)          # 輪郭
    m = shelf(m, 6000, air)              # 空気感
    if glue: m = comp(m, -20, 2.0, 25, 220)
    r = np.sqrt(np.mean(m ** 2)); m = m * (10 ** (rms_db / 20) / (r + 1e-9))
    return limit(m, ceil, 5, 90)

def save(name, m, kbps=112):
    os.makedirs(OUT, exist_ok=True)
    wav = f'/tmp/sf_{name}.wav'; mp3 = os.path.join(OUT, f'{name}.mp3')
    import wave
    x = (np.clip(m.T, -1, 1) * 32767).astype('<i2')
    with wave.open(wav, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(x.tobytes())
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-joint_stereo', '1', mp3])
    print(name, f'{m.shape[1] / SR:.2f}s', f'{os.path.getsize(mp3) / 1024:.0f}KB', 'peak', f'{20 * np.log10(np.abs(m).max()):.1f}dB', 'rms', f'{20 * np.log10(np.sqrt(np.mean(m ** 2))):.1f}dB')
    return m.shape[1]

# ================== 和音 ==================
# (ベース, パッドの音) 2小節ずつ。Dマイナー
DM = {
    'Dm9': (38, [50, 53, 57, 60, 64]), 'Bbmaj7': (34, [46, 53, 57, 62]), 'Gm9': (31, [50, 53, 57, 58, 62]),
    'A7sus': (33, [52, 55, 57, 62]), 'A7': (33, [52, 55, 57, 61]), 'Cadd9': (36, [52, 55, 60, 62]), 'Am7': (33, [52, 55, 57, 60]),
    'Dm': (38, [50, 53, 57, 62]), 'Gm7': (31, [50, 53, 55, 58]), 'Bb': (34, [50, 53, 58, 62]), 'A': (33, [52, 57, 61, 64]),
}
# 1小節ごとの並び（32小節）
PROG = (['Dm9'] * 2 + ['Bbmaj7'] * 2 + ['Gm9'] * 2 + ['A7sus', 'A7']) * 2 + \
       ['Bbmaj7'] * 2 + ['Cadd9'] * 2 + ['Am7'] * 2 + ['Dm'] * 2 + ['Gm7'] * 2 + ['Bb'] * 2 + ['A7sus', 'A7'] + ['A'] * 2
def chords_of(prog):
    """同じ和音が続く所をまとめる → [(開始小節, 小節数, 名前)]"""
    out = []; i = 0
    while i < len(prog):
        j = i
        while j < len(prog) and prog[j] == prog[i]: j += 1
        out.append((i + 1, j - i, prog[i])); i = j
    return out

def kick_times(song, pattern_fn):
    ts = []
    for bar in range(1, song.bars + 1):
        for st in pattern_fn(bar): ts.append(song.t(bar, 1 + st / 4))
    return ts
def duck(n, times, depth=0.55, rel=0.16):
    """キックに合わせて音量を下げる（ポンプ感）"""
    t = np.arange(n) / SR; g = np.ones(n, np.float32)
    for tk in times:
        i = secs(tk); j = min(n, i + secs(rel * 4))
        if i >= n: continue
        g[i:j] = np.minimum(g[i:j], 1 - depth * np.exp(-(t[i:j] - tk) / rel))
    return g

# ================== ハザード（探索） ==================
HAZ_BPM = 100
def hazard():
    s = Song(HAZ_BPM, 32); B = s.bus
    for bar, nb, name in chords_of(PROG):
        bass, notes = DM[name]; dur = nb * 4 * s.beat
        for m in notes: s.add(I.pad(m, dur + 0.2, bright=1500, a=1.4, r=3.0, detune=0.17), bar, rev=0.55, gain=0.085)
        s.add(I.pad(notes[-1] + 12, dur, bright=2200, a=2.0, r=3.0, voices=5, kind='tri', motion=0.4), bar, rev=0.7, gain=0.05)
        s.add(I.sub(bass if bass >= 31 else bass + 12, dur + 0.05, a=0.3, r=0.8), bar, gain=0.16)
    # 脈打つベース（9小節目から）
    for bar in range(9, 33):
        bass = DM[PROG[bar - 1]][0]; r = bass + 12 if bass < 36 else bass
        for k, iv in enumerate([0, 0, 12, 0, 0, 12, 0, 7]):
            v = 0.9 if k % 4 == 0 else 0.65
            s.add(I.bass_saw(r + iv, s.beat * 0.42, cut=230, env_amt=900 * v, decay=0.09, res=0.3), bar, 1 + k / 2, gain=0.2 * v)
    # 時を刻む小さな音
    for bar in range(1, 33):
        for st in range(16):
            v = (0.5 if st % 4 == 2 else 0.25) * (0.6 + 0.4 * rng.random())
            if bar < 5 and st % 2: continue
            s.add(pan(I.hat(v * 0.5), 0.5 if st % 2 else -0.4), bar, 1 + st / 4, rev=0.15)
        if bar % 2 == 0:
            s.add(pan(I.metal(84 + rng.integers(0, 3) * 5, 0.5, 0.4), rng.uniform(-0.7, 0.7)), bar, 4.5, rev=0.6, dly=0.4, gain=0.35)
    # メロディ（17小節目から）
    mel = [(17, 1, 3, 69), (17, 4, 1, 67), (18, 1, 2, 65), (18, 3, 1, 64), (18, 4, 1, 65),
           (19, 1, 3, 67), (19, 4, 1, 64), (20, 1, 2, 64), (20, 3, 2, 67),
           (21, 1, 3, 72), (21, 4, 1, 71), (22, 1, 4, 69),
           (23, 1, 2, 74), (23, 3, 1, 72), (23, 4, 1, 69), (24, 1, 3, 65), (24, 4, 1, 64),
           (25, 1, 2, 62), (25, 3, 1, 65), (25, 4, 1, 67), (26, 1, 3, 70), (26, 4, 1, 69),
           (27, 1, 2, 65), (27, 3, 2, 74), (28, 1, 3, 72), (28, 4, 1, 70),
           (29, 1, 4, 69), (30, 1, 2, 73), (30, 3, 2, 76), (31, 1, 8, 69)]
    t0 = s.t(17)
    notes = [(s.t(b, bt) - t0, d * s.beat, m) for b, bt, d, m in mel]
    s.add(pan(I.lead(notes, s.beat, cut=2400), -0.1), 17, rev=0.5, dly=0.3, gain=0.16)
    # 空気・吸い込み・区切り
    s.add(I.atmos(s.L / SR + 2, 650, 0.6, 1.0, 0.04), 1, rev=0.4, gain=0.07)
    s.add(I.atmos(s.L / SR + 2, 3200, 0.5, 1.0, 0.03), 1, rev=0.5, gain=0.025)
    for bar in (9, 17, 25): s.add(I.swell(DM[PROG[bar - 1]][1], s.beat * 2), bar - 1, 3, rev=0.5, gain=0.6)
    s.add(I.riser(s.beat * 8, 250, 7000, 1.0), 31, rev=0.4, gain=0.12)
    s.add(I.impact(1.0), 1, rev=0.5, gain=0.35); s.add(I.impact(0.7), 17, rev=0.5, gain=0.25)
    return s

def hazard_mix(s): return master(s.mix(make_ir(3.6, 0.025, 6500, 0.5), 0.75 * s.beat, 0.45), -19)

# ================== 戦闘（ハザード・ダンジョンに重ねる層） ==================
def combat():
    s = Song(HAZ_BPM, 32)
    def kpat(bar):
        fill = bar % 4 == 0
        return [0, 7, 8, 10] if not fill else [0, 7, 8]
    kt = kick_times(s, kpat)
    # ドラム
    drums = Bus(s.bus.n)
    for bar in range(1, 33):
        fill = bar % 4 == 0
        for st in kpat(bar): drums.add(I.kick(1.0 if st in (0, 8) else 0.8), s.at(bar, 1 + st / 4))
        for st in (4, 12):
            if fill and st == 12: continue
            drums.add(I.snare(1.0), s.at(bar, 1 + st / 4), rev=0.35)
        for st in range(16):
            if fill and st >= 12: continue
            v = 0.75 if st % 2 == 0 else 0.4 + 0.15 * rng.random()
            o = st == 14 and bar % 2 == 0
            drums.add(pan(I.hat(v, o), 0.35), s.at(bar, 1 + st / 4), rev=0.1)
        if fill:
            for k, (st, nt) in enumerate([(12, 52), (13, 48), (14, 45), (15, 41)]):
                drums.add(pan(I.tom(nt, 0.9), 0.5 - k * 0.33), s.at(bar, 1 + st / 4), rev=0.3)
            if bar % 16 == 0:
                for st in range(12, 16):
                    for h in (0, 0.5): drums.add(I.snare(0.35 + 0.15 * (st - 12)), s.at(bar, 1 + (st + h) / 4), rev=0.3)
        if bar in (1, 9, 17, 25): drums.add(pan(I.crash(0.9), -0.3), s.at(bar), rev=0.4)
    drums.add(I.impact(0.9), s.at(1), rev=0.5); drums.add(I.impact(0.8), s.at(17), rev=0.5)
    # 低音・弦・金管（キックで音量を下げる）
    mel = Bus(s.bus.n)
    for bar in range(1, 33):
        bass = DM[PROG[bar - 1]][0]; r = bass + 12 if bass < 36 else bass
        for st in range(16):
            iv = 12 if st in (6, 14) else (7 if st == 11 else 0)
            v = 1.0 if st % 4 == 0 else 0.7
            mel.add(I.bass_saw(r + iv, s.beat * 0.2, cut=320, env_amt=2400 * v, decay=0.06, res=0.38, drive=2.6), s.at(bar, 1 + st / 4), gain=0.26 * v)
        if bar >= 9:
            notes = DM[PROG[bar - 1]][1]; seq = [notes[i % len(notes)] + 12 for i in (0, 1, 2, 3, 2, 1)]
            for st in range(16):
                m = seq[st % len(seq)] + (12 if st % 8 == 7 else 0)
                mel.add(pan(I.string_stac(m, 0.55 + 0.25 * (st % 4 == 0)), 0.45 if st % 2 else -0.45), s.at(bar, 1 + st / 4), rev=0.25, gain=0.5)
        if bar >= 17:
            notes = [n + 12 for n in DM[PROG[bar - 1]][1]]
            for st in (0, 3, 6, 10):
                mel.add(I.stab(notes, 0.9 if st == 0 else 0.7), s.at(bar, 1 + st / 4), rev=0.3, gain=0.42)
            if bar % 2 == 1:
                for m in DM[PROG[bar - 1]][1][-3:]:
                    mel.add(I.choir(m + 12, 8 * s.beat, 'a', 0.6, 1.5), s.at(bar), rev=0.6, gain=0.09)
    mel.add(I.riser(s.beat * 8, 300, 9000, 1.0), s.at(31), rev=0.4, gain=0.18)
    g = duck(mel.dry.shape[1], kt, 0.6, 0.13)
    for b in (mel,):
        b.dry *= g; b.rev *= g
    s.bus.dry = drums.dry + mel.dry; s.bus.rev = drums.rev + mel.rev; s.bus.dly = drums.dly + mel.dly
    return s

def combat_mix(s):
    m = s.mix(make_ir(2.4, 0.015, 7000, 0.6), 0.75 * s.beat, 0.3)
    return master(m, -19.5, low=-2.0, air=2.0, pres=1.0)

# ================== ダンジョン ==================
def dungeon():
    s = Song(HAZ_BPM, 32)
    full = s.L / SR + 2
    s.add(I.pad(26, full, bright=320, a=0.5, r=1, voices=5, detune=0.1, motion=0.6, res=0.4), 1, rev=0.3, gain=0.12)
    s.add(I.pad(33, full, bright=280, a=0.5, r=1, voices=5, detune=0.1, motion=0.5, res=0.4), 1, rev=0.3, gain=0.07)
    s.add(I.sub(38, full, a=0.5, r=1, drive=1.6), 1, gain=0.1)
    for bar, nb, name in chords_of(PROG):
        bass, notes = DM[name]; dur = nb * 4 * s.beat
        for m in notes[:4]: s.add(I.choir(m, dur, 'u' if bar < 17 else 'o', 1.6, 3.0), bar, rev=0.75, gain=0.06)
        s.add(I.sub(bass if bass >= 31 else bass + 12, dur, a=0.4, r=0.8), bar, gain=0.1)
    # 機械の打音
    pat = [(0, 60, 1.0), (3, 67, 0.5), (6, 60, 0.7), (8, 72, 0.45), (11, 63, 0.6), (14, 70, 0.5)]
    for bar in range(1, 33):
        for st, nt, v in pat:
            if bar < 5 and st not in (0, 8): continue
            s.add(pan(I.metal(nt + (bar % 4 == 0) * 2, v, 0.18), (st / 8 - 1) * 0.7), bar, 1 + st / 4, rev=0.35, dly=0.15, gain=0.55)
        s.add(pan(I.hat(0.3, True), 0.6), bar, 3.5, rev=0.4, gain=0.6)
        if bar % 2 == 1:   # 蒸気
            from synth import bp, noise, expdec
            n = secs(0.9); x = bp(noise(n), 900, 5000) * expdec(n, 0.25, 0.04)
            s.add(pan(x, -0.6 if bar % 4 == 1 else 0.6), bar, 2.5, rev=0.5, gain=0.12)
    # ガラスのアルペジオ（9小節目から）
    for bar in range(9, 33):
        notes = DM[PROG[bar - 1]][1]
        for k in range(8):
            m = notes[[0, 2, 1, 3, 2, 4, 3, 1][k] % len(notes)] + 24
            s.add(pan(I.bell(m, 0.35 + 0.2 * (k % 4 == 0), 1.2, 2.0, 1.4, True), np.sin(k) * 0.7), bar, 1 + k / 2, rev=0.45, dly=0.4, gain=0.18)
    for bar in (9, 17, 25): s.add(I.swell([n + 12 for n in DM[PROG[bar - 1]][1]], s.beat * 4), bar - 1, 1, rev=0.6, gain=0.5)
    for bar in (8, 16, 24, 32): s.add(pan(I.bell(51 + 12, 0.4, 3.0, 1.41, 4), -0.5), bar, 4, rev=0.7, dly=0.3, gain=0.2)   # 不穏な音
    s.add(I.impact(0.8), 1, rev=0.6, gain=0.3)
    s.add(I.atmos(full, 420, 0.5, 1.0, 0.03), 1, rev=0.5, gain=0.07)
    return s

def dungeon_mix(s): return master(s.mix(make_ir(4.2, 0.03, 5000, 0.45, seed=9), 0.75 * s.beat, 0.5, 3000), -19.5, mud=-4.0, air=6.0)

# ================== 拠点（タイトル・セーフティ） ==================
SAFE_BPM = 80
DMAJ = {
    'Dmaj9': (38, [50, 57, 61, 64, 66]), 'Bm11': (35, [50, 54, 57, 59, 64]), 'Gmaj7#11': (31, [50, 54, 59, 61]),
    'Aadd9': (33, [52, 57, 59, 61, 64]), 'Em9': (40, [50, 54, 55, 59, 62]), 'F#m7': (42, [52, 54, 57, 61]),
    'Gmaj9': (43, [50, 54, 57, 59, 62]), 'A13sus': (45, [50, 55, 59, 64, 66]),
}
SAFE_PROG = [c for c in ['Dmaj9', 'Bm11', 'Gmaj7#11', 'Aadd9', 'Em9', 'F#m7', 'Gmaj9', 'A13sus'] for _ in range(2)] * 2
def safe():
    s = Song(SAFE_BPM, 32)
    for bar, nb, name in chords_of(SAFE_PROG):
        bass, notes = DMAJ[name]; dur = nb * 4 * s.beat
        for m in notes: s.add(I.pad(m, dur + 0.3, bright=2400, a=2.2, r=4.0, detune=0.14, motion=0.2), bar, rev=0.6, gain=0.075)
        s.add(I.pad(notes[-1] + 12, dur, bright=3000, a=2.5, r=4, voices=5, kind='tri', motion=0.3), bar, rev=0.8, gain=0.05)
        s.add(I.sub(bass if bass >= 33 else bass + 12, dur + 0.1, a=0.6, r=1.5, drive=1.1), bar, gain=0.15)
        if bar <= 16:   # まばらなベル
            s.add(pan(I.bell(notes[-1] + 12, 0.5, 3.0, 3.5, 2.2), 0.4), bar, 1, rev=0.6, dly=0.35, gain=0.13)
            s.add(pan(I.bell(notes[-2] + 12, 0.35, 3.0, 3.5, 2.2), -0.4), bar + 1, 3.5, rev=0.6, dly=0.35, gain=0.13)
    # アルペジオ（9小節目から）
    for bar in range(9, 33):
        notes = DMAJ[SAFE_PROG[bar - 1]][1]; order = [0, 1, 2, 3, 4, 3, 2, 1]
        for k in range(8):
            m = notes[order[k] % len(notes)] + 12
            s.add(pan(I.pluck(m, 0.45 + 0.15 * (k % 4 == 0), 0.32, 3200), -0.35 + 0.1 * k), bar, 1 + k / 2, rev=0.3, dly=0.45, gain=0.11)
    # メロディ（17小節目から）
    mel = [(17, 1, 2, 69), (17, 3, 1, 71), (17, 4, 1, 73), (18, 1, 3, 76), (18, 4, 1, 74),
           (19, 1, 2, 78), (19, 3, 1, 76), (19, 4, 1, 74), (20, 1, 4, 71),
           (21, 1, 2, 74), (21, 3, 1, 73), (21, 4, 1, 71), (22, 1, 2, 73), (22, 3, 2, 69),
           (23, 1, 3, 71), (23, 4, 1, 69), (24, 1, 4, 64),
           (25, 1, 2, 67), (25, 3, 1, 69), (25, 4, 1, 71), (26, 1, 3, 74), (26, 4, 1, 71),
           (27, 1, 2, 73), (27, 3, 2, 76), (28, 1, 4, 69),
           (29, 1, 2, 71), (29, 3, 1, 74), (29, 4, 1, 78), (30, 1, 4, 76),
           (31, 1, 2, 74), (31, 3, 2, 76), (32, 1, 4, 69)]
    t0 = s.t(17); notes = [(s.t(b, bt) - t0, d * s.beat, m) for b, bt, d, m in mel]
    s.add(pan(I.lead(notes, s.beat, cut=3000, vib_depth=0.005), 0.05), 17, rev=0.55, dly=0.3, gain=0.13)
    for b, bt, d, m in mel:
        if d >= 2: s.add(pan(I.bell(m + 12, 0.25, 2.0, 2.0, 1.2, True), 0.3), b, bt, rev=0.6, dly=0.3, gain=0.1)
    # やわらかい鼓動とシェイカー（17小節目から）
    for bar in range(17, 33):
        for bt in (1, 3): s.add(lp(I.kick(0.5, 0.4, 44), 900), bar, bt, rev=0.15, gain=0.32)
        for st in range(8): s.add(pan(I.hat(0.18 if st % 2 else 0.1), 0.4), bar, 1 + st / 2, rev=0.25)
    s.add(I.swell([n + 12 for n in DMAJ['Dmaj9'][1]], s.beat * 4), 16, 1, rev=0.6, gain=0.4)
    s.add(I.atmos(s.L / SR + 2, 5200, 0.4, 1.0, 0.02), 1, rev=0.6, gain=0.02)
    s.add(I.atmos(s.L / SR + 2, 420, 0.5, 1.0, 0.03), 1, rev=0.5, gain=0.05)
    return s

def safe_mix(s): return master(s.mix(make_ir(4.6, 0.035, 7500, 0.55, seed=5), 0.75 * s.beat, 0.48, 4200, 1.1), -20, air=7.0, pres=3.0)

TRACKS = {'safe': (safe, safe_mix), 'hazard': (hazard, hazard_mix), 'combat': (combat, combat_mix), 'dungeon': (dungeon, dungeon_mix)}
if __name__ == '__main__':
    names = sys.argv[1:] or list(TRACKS)
    info = {}
    man = os.path.join(OUT, 'music.json')
    if os.path.exists(man): info = json.load(open(man))
    for nm in names:
        f, mx = TRACKS[nm]; m = mx(f())
        n = save(nm, m, 112 if nm != 'combat' else 112)
        info[nm] = {'samples': int(n), 'sr': SR, 'bpm': SAFE_BPM if nm == 'safe' else HAZ_BPM}
    json.dump(info, open(man, 'w'), indent=1)

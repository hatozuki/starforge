"""STARFORGE の音を作るための小さなシンセサイザー（オフラインで書き出す）
   波形はすべて計算で作る。重いフィルターなどは dsp.c（ctypes）"""
import ctypes, os, subprocess, numpy as np
from scipy import signal

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
_SO = '/tmp/sf_dsp.so'
if not os.path.exists(_SO) or os.path.getmtime(_SO) < os.path.getmtime(os.path.join(HERE, 'dsp.c')):
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', _SO, os.path.join(HERE, 'dsp.c'), '-lm'])
_lib = ctypes.CDLL(_SO)
_fp = ctypes.POINTER(ctypes.c_float)
_lib.svf.argtypes = [_fp, _fp, ctypes.c_int, _fp, ctypes.c_float, ctypes.c_int, ctypes.c_float]
_lib.comp.argtypes = [_fp, _fp, ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_float]
_lib.limiter.argtypes = [_fp, _fp, ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_int, ctypes.c_float]
P = lambda a: a.ctypes.data_as(_fp)

rng = np.random.default_rng(7)
def mtof(m): return 440.0 * 2 ** ((np.asarray(m, dtype=np.float64) - 69) / 12)
def secs(n): return int(round(n * SR))

# ---------- フィルター ----------
def svf(x, fc, res=0.2, mode='lp'):
    x = np.ascontiguousarray(x, dtype=np.float32)
    fc = np.ascontiguousarray(np.broadcast_to(np.asarray(fc, dtype=np.float32), x.shape), dtype=np.float32)
    y = np.empty_like(x); _lib.svf(P(x), P(y), len(x), P(fc), float(res), {'lp': 0, 'bp': 1, 'hp': 2}[mode], float(SR)); return y
def lp(x, f, order=2):
    sos = signal.butter(order, min(f, SR * 0.45), 'low', fs=SR, output='sos'); return signal.sosfilt(sos, x, axis=-1)
def hp(x, f, order=2):
    sos = signal.butter(order, f, 'high', fs=SR, output='sos'); return signal.sosfilt(sos, x, axis=-1)
def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, min(hi, SR * 0.45)], 'band', fs=SR, output='sos'); return signal.sosfilt(sos, x, axis=-1)
def shelf(x, f, gain_db, high=True, S=0.8):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / S - 1) + 2); sA = 2 * np.sqrt(A) * al
    if high: b = [A * ((A + 1) + (A - 1) * c + sA), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sA)]; a = [(A + 1) - (A - 1) * c + sA, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sA]
    else: b = [A * ((A + 1) - (A - 1) * c + sA), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sA)]; a = [(A + 1) + (A - 1) * c + sA, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sA]
    return signal.lfilter(b, a, x, axis=-1)
def peq(x, f, gain_db, q=1.0):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(b, a, x, axis=-1)

# ---------- 波形（帯域制限したウェーブテーブル。折り返しノイズが出ない） ----------
TN = 4096
_tables = {}
def _table(kind, f0):
    band = int(np.floor(np.log2(max(f0, 20) / 20)))
    key = (kind, band)
    if key not in _tables:
        fmax = 20 * 2 ** (band + 1); nh = max(1, int(19000 / fmax))
        ph = np.arange(TN) / TN; t = np.zeros(TN)
        for h in range(1, nh + 1):
            if kind == 'saw': t += np.sin(2 * np.pi * h * ph) / h
            elif kind == 'sq' and h % 2: t += np.sin(2 * np.pi * h * ph) / h
            elif kind == 'tri' and h % 2: t += ((-1) ** ((h - 1) // 2)) * np.sin(2 * np.pi * h * ph) / (h * h)
        t /= np.max(np.abs(t)); _tables[key] = np.append(t, t[0]).astype(np.float32)
    return _tables[key]
def osc(kind, freq, n, phase=None):
    """freq はスカラーか配列（ビブラート・グライド）"""
    freq = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))
    ph0 = rng.random() if phase is None else phase
    ph = (ph0 + np.cumsum(freq) / SR) % 1.0
    if kind == 'sin': return np.sin(2 * np.pi * ph).astype(np.float32)
    tb = _table(kind, float(np.max(freq))); idx = ph * TN; i0 = idx.astype(np.int32); fr = (idx - i0).astype(np.float32)
    return tb[i0] * (1 - fr) + tb[i0 + 1] * fr
def noise(n): return rng.standard_normal(n).astype(np.float32)

# ---------- エンベロープ ----------
def adsr(n, a, d, s, r, gate):
    """gate: 鳴らしている長さ（秒）。n はリリース込みの長さ"""
    t = np.arange(n) / SR; e = np.zeros(n, np.float32)
    a = max(a, 1e-4)
    e = np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    g = min(gate, n / SR)
    lvl = (g / a) if g < a else s + (1 - s) * np.exp(-(g - a) / max(d, 1e-4))
    rel = t >= g
    e = np.where(rel, lvl * np.exp(-(t - g) / max(r / 4.6, 1e-4)), e)
    return e.astype(np.float32)
def expdec(n, tau, a=0.002):
    t = np.arange(n) / SR; return (np.minimum(1, t / a) * np.exp(-t / tau)).astype(np.float32)

# ---------- 空間 ----------
def pan(x, p):
    """p: -1(左)〜1(右)。等パワー"""
    a = (np.clip(p, -1, 1) + 1) * np.pi / 4
    if x.ndim == 2: return np.stack([x[0] * np.cos(a) * 1.414, x[1] * np.sin(a) * 1.414])   # ステレオは左右のバランスだけ
    return np.stack([x * np.cos(a), x * np.sin(a)])
def make_ir(dur=3.2, predelay=0.02, damp=6000, bright_decay=0.55, early=True, width=1.0, seed=3):
    """ホールのような残響のインパルス応答（高い音ほど早く減る）"""
    r = np.random.default_rng(seed); n = secs(dur); t = np.arange(n) / SR; out = []
    for ch in range(2):
        nz = r.standard_normal(n)
        lo, mid, hi = lp(nz, 500), bp(nz, 500, 3000), hp(nz, 3000)
        T = dur / 6.9
        y = lo * np.exp(-t / (T * 1.15)) + mid * np.exp(-t / T) + hi * np.exp(-t / (T * bright_decay)) * 0.8
        y = lp(y, damp)
        y *= np.minimum(1, t / 0.08)                  # 立ち上がりをなめらかに
        if early:
            for k in range(14):
                d = secs(0.006 + r.random() * 0.07); y[d] += (r.random() * 2 - 1) * 2.2 * (1 - k / 14)
        y = np.concatenate([np.zeros(secs(predelay)), y]); out.append(y)
    ir = np.stack(out); m = ir.mean(0); ir = m + (ir - m) * width
    return (ir / np.sqrt(np.sum(ir ** 2) / 2)).astype(np.float32)
def reverb(x, ir):
    return np.stack([signal.oaconvolve(x[c], ir[c])[: x.shape[1]] for c in range(2)]).astype(np.float32)
def pingpong(x, d_sec, fb=0.45, n=9, damp=4500, mix=1.0):
    d = secs(d_sec); out = np.zeros_like(x); cur = x.copy()
    for k in range(1, n + 1):
        cur = lp(cur, damp, 1) * fb
        sh = np.zeros_like(x); sh[:, k * d:] = cur[:, : x.shape[1] - k * d] if k * d < x.shape[1] else 0
        if k % 2: sh = sh[::-1]                         # 左右に跳ねる
        out += sh
    return out * mix
def comp(x, thr=-18, ratio=3, att=10, rel=120, makeup=0):
    l = np.ascontiguousarray(x[0], np.float32); r = np.ascontiguousarray(x[1], np.float32)
    _lib.comp(P(l), P(r), len(l), SR, thr, ratio, att, rel, makeup); return np.stack([l, r])
def limit(x, ceil_db=-1.0, look_ms=5, rel_ms=80):
    l = np.ascontiguousarray(x[0], np.float32); r = np.ascontiguousarray(x[1], np.float32)
    _lib.limiter(P(l), P(r), len(l), SR, 10 ** (ceil_db / 20), secs(look_ms / 1000), rel_ms)
    y = np.stack([l, r]); c = 10 ** (ceil_db / 20)
    return np.clip(np.tanh(y / c * 0.98) * c, -c, c)
def sat(x, drive=1.5): return np.tanh(x * drive) / np.tanh(drive)

class Bus:
    """曲を組み立てる入れ物。dry と、残響・ディレイへの送り"""
    def __init__(s, n):
        s.n = n; s.dry = np.zeros((2, n), np.float32); s.rev = np.zeros((2, n), np.float32); s.dly = np.zeros((2, n), np.float32)
    def add(s, x, at, rev=0.0, dly=0.0, gain=1.0):
        if x.ndim == 1: x = pan(x, 0)
        i = int(at); j = min(s.n, i + x.shape[1])
        if i >= s.n or j <= 0: return
        seg = x[:, max(0, -i): j - i] * gain; i = max(0, i)
        s.dry[:, i:j] += seg
        if rev: s.rev[:, i:j] += seg * rev
        if dly: s.dly[:, i:j] += seg * dly

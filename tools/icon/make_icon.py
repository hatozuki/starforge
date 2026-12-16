"""ホーム画面に追加したときのアイコンを作る:  python3 tools/icon/make_icon.py
   宇宙の星雲・惑星・光の軌跡と、自機（戦闘機）をベクターで描いて 1024px で作り、各サイズに縮小する"""
import os, math, numpy as np, cv2, cairocffi as cairo

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'public', 'icons')
N = 1024
rng = np.random.default_rng(42)

def surf():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, N, N); return s, cairo.Context(s)
def to_np(s):
    a = np.frombuffer(s.get_data(), np.uint8).reshape(N, N, 4).astype(np.float32) / 255   # BGRA（色はアルファ済み）
    return a[..., [2, 1, 0]], a[..., 3:4]
def over(base, layer):
    rgb, a = layer; return base * (1 - a) + rgb
def add(base, layer, k=1.0): return base + layer[0] * k
def blur(img, sigma):
    small = cv2.resize(img, (N // 4, N // 4), interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), sigma / 4)
    return cv2.resize(small, (N, N), interpolation=cv2.INTER_CUBIC)
def lin(c, x0, y0, x1, y1, stops):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for o, col in stops: g.add_color_stop_rgba(o, *col)
    return g
def rad(cx, cy, r0, r1, stops, fx=None, fy=None):
    g = cairo.RadialGradient(fx if fx is not None else cx, fy if fy is not None else cy, r0, cx, cy, r1)
    for o, col in stops: g.add_color_stop_rgba(o, *col)
    return g
H = lambda h, a=1.0: (int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255, a)

def background():
    img = np.zeros((N, N, 3), np.float32)
    yy, xx = np.mgrid[0:N, 0:N] / N
    base = np.stack([0.01 + 0.03 * yy, 0.02 + 0.03 * yy, 0.06 + 0.10 * (1 - yy)], -1)
    img += base
    # 星雲（いくつもの色の雲を重ねて、ぼかす）
    neb = np.zeros((N // 4, N // 4, 3), np.float32)
    cols = [(0.45, 0.15, 0.85), (0.10, 0.35, 0.95), (0.85, 0.20, 0.60), (0.10, 0.70, 0.90)]
    for i in range(70):
        cx, cy = rng.uniform(0, N // 4), rng.uniform(0, N // 4)
        # 右上から左下へ流れる帯に寄せる
        t = rng.uniform(0, 1); cx = (0.95 - 0.9 * t) * N / 4 + rng.normal(0, 22); cy = (0.05 + 0.75 * t) * N / 4 + rng.normal(0, 22)
        r = rng.uniform(6, 30); c = np.array(cols[rng.integers(0, len(cols))]) * rng.uniform(0.25, 0.7)
        cv2.circle(neb, (int(cx), int(cy)), int(r), c.tolist(), -1, cv2.LINE_AA)
    neb = cv2.GaussianBlur(neb, (0, 0), 14)
    dark = np.zeros((N // 4, N // 4), np.float32)
    for i in range(30): cv2.circle(dark, (int(rng.uniform(0, 256)), int(rng.uniform(0, 256))), int(rng.uniform(5, 22)), 1.0, -1, cv2.LINE_AA)
    dark = cv2.GaussianBlur(dark, (0, 0), 8)
    neb *= (1 - 0.6 * np.clip(dark, 0, 1))[..., None]
    img += cv2.resize(neb, (N, N), interpolation=cv2.INTER_CUBIC) * 0.9
    # 星
    s, c = surf()
    for i in range(420):
        x, y, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0.5, 1.6) ** 2
        c.set_source_rgba(1, 1, 1, rng.uniform(0.3, 0.95)); c.arc(x, y, r, 0, 2 * math.pi); c.fill()
    for x, y, L in [(840, 170, 60), (180, 300, 34), (700, 560, 26), (900, 640, 40), (330, 120, 22)]:
        for ang in (0, math.pi / 2):
            c.set_source(lin(c, x - math.cos(ang) * L, y - math.sin(ang) * L, x + math.cos(ang) * L, y + math.sin(ang) * L, [(0, (1, 1, 1, 0)), (0.5, (1, 1, 1, .95)), (1, (1, 1, 1, 0))]))
            c.set_line_width(2.4); c.move_to(x - math.cos(ang) * L, y - math.sin(ang) * L); c.line_to(x + math.cos(ang) * L, y + math.sin(ang) * L); c.stroke()
        c.set_source(rad(x, y, 0, L * 0.4, [(0, (0.8, .9, 1, .9)), (1, (0.5, .7, 1, 0))])); c.arc(x, y, L * 0.4, 0, 7); c.fill()
    img = add(img, to_np(s))
    return img

def planet(img):
    """左下の大きな惑星（オレンジの大気と、夜の側）"""
    s, c = surf(); cx, cy, R = 120, 1130, 560
    c.set_source(rad(cx, cy, R * 0.98, R * 1.16, [(0, H('#ffb060', .0)), (0.15, H('#ff9a40', .55)), (0.5, H('#ff6a30', .18)), (1, H('#ff6a30', 0))])); c.arc(cx, cy, R * 1.16, 0, 7); c.fill()
    c.set_source(rad(cx, cy, 0, R, [(0, H('#3a1406')), (0.7, H('#6a2a10')), (0.93, H('#c8642a')), (1, H('#ffd29a'))], fx=cx + R * 0.55, fy=cy - R * 0.55)); c.arc(cx, cy, R, 0, 7); c.fill()
    # 縞
    c.save(); c.arc(cx, cy, R, 0, 7); c.clip()
    for k in range(26):
        y = cy - R + rng.uniform(0, 2 * R); h = rng.uniform(4, 34)
        c.save(); c.translate(cx, y); c.rotate(-0.12); c.scale(1, 0.18)
        c.set_source_rgba(*(((1, .75, .45) if rng.random() < .6 else (.35, .12, .05))), rng.uniform(0.04, 0.12)); c.arc(0, 0, R * 1.1, 0, 7); c.restore(); c.rectangle(cx - R, y, 2 * R, h); c.fill()
    c.set_source(lin(c, cx + R * 0.6, cy - R * 0.6, cx - R * 0.2, cy + R * 0.2, [(0, (0, 0, 0, 0)), (0.55, (0, 0, .02, .55)), (1, (0, 0, .03, .92))])); c.paint()
    c.restore()
    return over(img, to_np(s))

def trail(img):
    """左下から機体へ伸びる噴射の光（ぼかして光らせる）"""
    s, c = surf()
    pts = [(-40, 980), (200, 860), (380, 700), (470, 610)]
    for w, a in [(70, .25), (38, .55), (16, .9), (6, 1)]:
        c.set_source(lin(c, -40, 980, 470, 610, [(0, (0.2, .6, 1, 0)), (0.6, (0.35, .8, 1, a * .6)), (1, (0.85, .97, 1, a))]))
        c.set_line_width(w); c.set_line_cap(cairo.LINE_CAP_ROUND)
        c.move_to(*pts[0]); c.curve_to(*pts[1], *pts[2], *pts[3]); c.stroke()
    rgb, a = to_np(s)
    glow = blur(rgb, 40)
    return img + glow * 1.1 + rgb * 0.9

def ship(scale=1.0, cx=560, cy=500, ang=-38):
    """自機（矢じり型の戦闘機）。機首が +x。光は左上から"""
    s, c = surf()
    c.translate(cx, cy); c.rotate(math.radians(ang)); c.scale(scale, scale)
    def path(pts):
        c.move_to(*pts[0])
        for p in pts[1:]: c.line_to(*p)
        c.close_path()
    metal = lambda: lin(c, 0, -200, 0, 200, [(0, H('#e8f0fa')), (0.35, H('#9fb2c8')), (0.55, H('#5a6c84')), (1, H('#1c2432'))])
    # 主翼（後退翼）
    for sgn in (1, -1):
        path([(40, 26 * sgn), (-150, 210 * sgn), (-205, 215 * sgn), (-150, 40 * sgn)])
        c.set_source(lin(c, 0, 0, -120, 200 * sgn, [(0, H('#c8d6e6')), (0.5, H('#6a7c94')), (1, H('#2a3446'))])); c.fill_preserve()
        c.set_source_rgba(0.05, 0.08, 0.12, .8); c.set_line_width(4); c.stroke()
        # 翼の縁の青い発光線
        c.move_to(30, 30 * sgn); c.line_to(-150, 205 * sgn); c.set_source_rgba(0.35, .85, 1, .95); c.set_line_width(5); c.stroke()
        # 翼の上の溝（立体感）
        c.move_to(-20, 60 * sgn); c.line_to(-150, 190 * sgn); c.set_source_rgba(0.05, 0.08, 0.12, .45); c.set_line_width(3); c.stroke()
        # エンジンポッド
        c.save(); c.translate(-150, 120 * sgn)
        c.rectangle(-70, -30, 150, 60); c.set_source(lin(c, 0, -30, 0, 30, [(0, H('#dfe8f4')), (0.4, H('#7c8ea6')), (1, H('#222c3c'))])); c.fill()
        path([(80, -30), (120, -14), (120, 14), (80, 30)]); c.set_source(lin(c, 0, -30, 0, 30, [(0, H('#c8d4e2')), (1, H('#2a3444'))])); c.fill()
        c.rectangle(-86, -26, 18, 52); c.set_source_rgba(0.08, 0.1, 0.14, 1); c.fill()
        c.restore()
    # 胴体
    path([(270, 0), (150, -38), (-40, -52), (-210, -40), (-235, 0), (-210, 40), (-40, 52), (150, 38)])
    c.set_source(metal()); c.fill_preserve(); c.set_source_rgba(0.04, 0.06, 0.1, .9); c.set_line_width(5); c.stroke()
    # 背骨の明るい面
    path([(250, 0), (140, -14), (-180, -14), (-200, 0), (-180, 14), (140, 14)]); c.set_source(lin(c, 0, -14, 0, 14, [(0, H('#ffffff', .55)), (1, H('#ffffff', 0))])); c.fill()
    # 上側の強い光（金属の照り返し）と、下側の影
    path([(240, -4), (150, -34), (-40, -48), (-200, -36), (-215, -20), (-40, -30), (150, -20)]); c.set_source(lin(c, 0, -50, 0, -10, [(0, H('#ffffff', .75)), (1, H('#ffffff', 0))])); c.fill()
    path([(240, 4), (150, 34), (-40, 48), (-200, 36), (-215, 20), (-40, 30), (150, 20)]); c.set_source(lin(c, 0, 10, 0, 50, [(0, H('#000000', 0)), (1, H('#000010', .55))])); c.fill()
    # パネルの線
    c.set_source_rgba(0.05, 0.08, 0.12, .55); c.set_line_width(2.5)
    for x in (-150, -80, 20, 110): c.move_to(x, -44); c.line_to(x + 10, 44); c.stroke()
    # 機首の赤い帯
    path([(205, -20), (225, -15), (225, 15), (205, 20)]); c.set_source_rgba(*H('#ff5a3c')); c.fill()
    # コックピット（光るガラス）
    c.save(); c.translate(95, 0); c.scale(1, 0.42)
    c.set_source(rad(0, 0, 0, 62, [(0, H('#e8ffff')), (0.35, H('#7fe8ff')), (0.8, H('#1a6aa8')), (1, H('#0a2848'))], fx=-12, fy=-25)); c.arc(0, 0, 62, 0, 7); c.fill()
    c.restore()
    # 後ろのエンジンの口
    for y in (-22, 22):
        c.set_source(rad(-232, y, 0, 26, [(0, H('#ffffff')), (0.3, H('#9ff0ff')), (1, H('#2aa8ff', 0))])); c.arc(-232, y, 26, 0, 7); c.fill()
    for sgn in (1, -1):
        c.set_source(rad(-237, 120 * sgn, 0, 30, [(0, H('#ffffff')), (0.3, H('#9ff0ff')), (1, H('#2aa8ff', 0))])); c.arc(-237, 120 * sgn, 30, 0, 7); c.fill()
    return to_np(s)

def engine_flames(scale=1.0, cx=560, cy=500, ang=-38):
    s, c = surf()
    c.translate(cx, cy); c.rotate(math.radians(ang)); c.scale(scale, scale)
    for y, L, w in [(-22, 220, 26), (22, 220, 26), (-120, 260, 30), (120, 260, 30)]:
        g = lin(c, -235, 0, -235 - L, 0, [(0, H('#ffffff', 1)), (0.15, H('#9ff0ff', .95)), (0.5, H('#2a8cff', .5)), (1, H('#2a6cff', 0))])
        c.set_source(g); c.move_to(-230, y - w / 2); c.curve_to(-230 - L * 0.4, y - w * 0.6, -230 - L * 0.8, y - 4, -230 - L, y); c.curve_to(-230 - L * 0.8, y + 4, -230 - L * 0.4, y + w * 0.6, -230, y + w / 2); c.close_path(); c.fill()
    return to_np(s)

def flare(img):
    """右上の恒星の光（レンズフレア）"""
    s, c = surf(); x, y = 870, 150
    c.set_source(rad(x, y, 0, 260, [(0, H('#fff6e0', .9)), (0.08, H('#ffd8a0', .55)), (0.4, H('#ff9a50', .12)), (1, H('#ff9a50', 0))])); c.arc(x, y, 260, 0, 7); c.fill()
    for w, a in [(10, .35), (3, .9)]:
        c.set_source(lin(c, x - 520, y, x + 520, y, [(0, (0.6, .8, 1, 0)), (0.5, (1, .95, .9, a)), (1, (0.6, .8, 1, 0))])); c.rectangle(x - 520, y - w / 2, 1040, w); c.fill()
    for k, (d, r, col) in enumerate([(0.35, 26, '#7fe0ff'), (0.55, 14, '#ffb547'), (0.8, 40, '#c77dff')]):   # 光の玉
        px, py = x + (512 - x) * d * 2, y + (512 - y) * d * 2
        c.set_source(rad(px, py, 0, r, [(0, H(col, .25)), (0.7, H(col, .12)), (1, H(col, 0))])); c.arc(px, py, r, 0, 7); c.fill()
    rgb, a = to_np(s)
    return img + rgb

def finish(img):
    # 全体の光のにじみ（明るい所だけ）
    bright = np.clip(img - 0.65, 0, None)
    img = img + blur(bright, 30) * 0.8
    # 周辺を暗く
    yy, xx = np.mgrid[0:N, 0:N] / N
    v = 1 - 0.55 * np.clip(((xx - 0.52) ** 2 + (yy - 0.48) ** 2) * 2.2, 0, 1) ** 1.4
    img *= v[..., None]
    # トーン（明るい所をなめらかに抑える）
    img = 1 - np.exp(-img * 1.35)
    return np.clip(img, 0, 1)

def build(scale=1.0, cx=560, cy=500):
    img = background(); img = flare(img); img = planet(img); img = trail(img)
    fl = engine_flames(scale, cx, cy); img = img + blur(fl[0], 24) * 1.2 + fl[0] * 0.8
    sh = ship(scale, cx, cy)
    # 機体の影のような暗いにじみ（背景から浮かせる）
    shadow = blur(sh[1].repeat(3, -1), 18)
    img = img * (1 - 0.45 * np.clip(shadow, 0, 1))
    img = over(img, sh)
    # 機体の縁に、背景の光が回り込む感じ
    # 機体の縁に光が回り込む（右上は恒星の白っぽい光、左下は惑星のオレンジの光）
    m = sh[1][..., 0]
    up = np.clip(m - np.roll(np.roll(m, 6, 0), -6, 1), 0, 1)[..., None] * np.array([0.9, 0.95, 1.0], np.float32)
    dn = np.clip(m - np.roll(np.roll(m, -6, 0), 6, 1), 0, 1)[..., None] * np.array([1.0, 0.55, 0.2], np.float32)
    img = img + cv2.GaussianBlur(up, (0, 0), 2) * 0.8 + cv2.GaussianBlur(dn, (0, 0), 2) * 0.9
    return finish(img)

def save(img, name, size):
    os.makedirs(OUT, exist_ok=True)
    bgr = (img[..., ::-1] * 255).astype(np.uint8)
    out = cv2.resize(bgr, (size, size), interpolation=cv2.INTER_AREA) if size != N else bgr
    if size <= 64:   # 小さいアイコンは輪郭を少しくっきり
        out = cv2.addWeighted(out, 1.4, cv2.GaussianBlur(out, (0, 0), 1), -0.4, 0)
    cv2.imwrite(os.path.join(OUT, name), out)

if __name__ == '__main__':
    full = build(1.12, 545, 515)
    save(full, 'icon-512.png', 512); save(full, 'icon-192.png', 192)
    save(full, 'apple-touch-icon.png', 180); save(full, 'favicon-64.png', 64); save(full, 'favicon-32.png', 32)
    rng = np.random.default_rng(42)
    mask = build(0.86, 535, 505)     # 丸く切り抜かれる端末（Android）向け: 機体を内側に寄せる
    save(mask, 'icon-maskable-512.png', 512)
    print('ok', sorted(os.listdir(OUT)))

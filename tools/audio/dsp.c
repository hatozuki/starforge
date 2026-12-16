// 音作りの重い処理（Pythonから ctypes で呼ぶ）。gcc -O3 -shared -fPIC -o dsp.so dsp.c -lm
#include <math.h>
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
/* 状態変数フィルター（TPT）。fc はサンプルごとのカットオフ。mode 0=LP 1=BP 2=HP */
void svf(const float* x, float* y, int n, const float* fc, float res, int mode, float sr) {
  float ic1 = 0, ic2 = 0, k = 2.0f - 2.0f * res;
  for (int i = 0; i < n; i++) {
    float f = fc[i]; if (f > sr * 0.45f) f = sr * 0.45f; if (f < 10) f = 10;
    float g = tanf((float)M_PI * f / sr), a1 = 1.0f / (1.0f + g * (g + k)), a2 = g * a1, a3 = g * a2;
    float v3 = x[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    y[i] = mode == 0 ? v2 : mode == 1 ? v1 : x[i] - k * v1 - v2;
  }
}
/* ステレオのコンプレッサー（ピーク検出・ソフトニー）。in-place */
void comp(float* l, float* r, int n, float sr, float thr_db, float ratio, float att_ms, float rel_ms, float makeup_db) {
  float a = expf(-1.0f / (att_ms * 0.001f * sr)), rl = expf(-1.0f / (rel_ms * 0.001f * sr)), env = 0, mk = powf(10, makeup_db / 20);
  for (int i = 0; i < n; i++) {
    float p = fmaxf(fabsf(l[i]), fabsf(r[i])), db = 20 * log10f(p + 1e-9f);
    float over = db - thr_db, gr = 0;
    if (over > -3) { if (over < 3) gr = (1 - 1 / ratio) * (over + 3) * (over + 3) / 12; else gr = (1 - 1 / ratio) * over; }
    env = gr > env ? a * env + (1 - a) * gr : rl * env + (1 - rl) * gr;
    float g = powf(10, -env / 20) * mk; l[i] *= g; r[i] *= g;
  }
}
/* 先読みリミッター（天井 ceil）。in-place、look サンプルぶん遅れる分は呼び出し側で補正 */
void limiter(float* l, float* r, int n, float sr, float ceil_lin, int look, float rel_ms) {
  float rl = expf(-1.0f / (rel_ms * 0.001f * sr)), g = 1;
  static float bl[1 << 20], br[1 << 20];
  if (look >= (1 << 20)) look = (1 << 20) - 1;
  for (int i = 0; i < n + look; i++) {
    float want = 1;
    if (i < n) { float p = fmaxf(fabsf(l[i]), fabsf(r[i])); if (p > ceil_lin) want = ceil_lin / p; }
    // 先の区間の最小値を追う（簡易: 下がるときは一気に、上がるときはゆっくり）
    if (want < g) g = want; else g = rl * g + (1 - rl) * want;
    int j = i - look; float xl = i < n ? l[i] : 0, xr = i < n ? r[i] : 0;
    int wi = i % (look + 1);
    float ol = bl[wi], orr = br[wi]; bl[wi] = xl; br[wi] = xr;
    if (j >= 0) { l[j] = ol * g; r[j] = orr * g; }
  }
}

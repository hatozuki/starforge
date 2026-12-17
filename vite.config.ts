import { defineConfig } from 'vite';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
/** 作った日時をバージョンにする。画面は version.json を見て、新しい版が出たら読み込み直しを知らせる */
const BUILD = new Date().toISOString();
/**
 * Phaser をソースから組み立てるときの切り替え（Phaser 公式は webpack で同じことをしている）
 * WebGL と Canvas の描画は残し、デバッグ・実験的機能・3D・Facebook用・Phaser の音（音は自前の audio.ts）は外す
 */
const PHASER_FLAGS: Record<string, boolean> = { CANVAS_RENDERER: true, WEBGL_RENDERER: true, WEBGL_DEBUG: false, EXPERIMENTAL: false, PLUGIN_3D: false, PLUGIN_CAMERA3D: false, PLUGIN_FBINSTANT: false, FEATURE_SOUND: false };
const phaserFlags = (): Plugin => ({
  name: 'phaser-flags', enforce: 'pre',
  transform(code, id) {
    if (!id.includes('/node_modules/phaser/src/')) return null;
    let out = code.replace(/typeof (CANVAS_RENDERER|WEBGL_RENDERER|WEBGL_DEBUG|EXPERIMENTAL|PLUGIN_3D|PLUGIN_CAMERA3D|PLUGIN_FBINSTANT|FEATURE_SOUND)\b/g, (_, k) => String(PHASER_FLAGS[k]));
    out = out.replace(/\bglobal\.Phaser\s*=/g, 'globalThis.Phaser =');
    return out === code ? null : { code: out, map: null };
  },
});
// 開発時: client を 5173 で配信し、/ws をゲームサーバー(8080)へ中継する
export default defineConfig({
  root: 'client',
  base: './',                     // GitHub Pages の /リポジトリ名/ の下でも動くように相対パスにする
  define: { __BUILD__: JSON.stringify(BUILD) },
  resolve: { alias: [{ find: /^phaser$/, replacement: resolve(__dirname, 'client/phaser-lite.js') }] },
  plugins: [phaserFlags(), { name: 'version-json', writeBundle(o) { writeFileSync(resolve(o.dir ?? 'dist/public', 'version.json'), JSON.stringify({ v: BUILD })); } }],
  build: {
    outDir: '../dist/public', emptyOutDir: true, chunkSizeWarningLimit: 2000, target: 'es2020',
    // Phaser は別ファイルにする（ゲームを更新しても Phaser は端末に残ったまま使われ、2回目以降の読み込みが軽い）
    rollupOptions: { output: { manualChunks: id => (id.includes('node_modules/phaser') ? 'phaser' : undefined) } },
  },
  server: { host: true, proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } } },
});

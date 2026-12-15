import { defineConfig } from 'vite';
// 開発時: client を 5173 で配信し、/ws をゲームサーバー(8080)へ中継する
export default defineConfig({
  root: 'client',
  base: './',                     // GitHub Pages の /リポジトリ名/ の下でも動くように相対パスにする
  build: {
    outDir: '../dist/public', emptyOutDir: true, chunkSizeWarningLimit: 2000, target: 'es2020',
    // Phaser は別ファイルにする（ゲームを更新しても Phaser は端末に残ったまま使われ、2回目以降の読み込みが軽い）
    rollupOptions: { output: { manualChunks: id => (id.includes('node_modules/phaser') ? 'phaser' : undefined) } },
  },
  server: { host: true, proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } } },
});

// 負荷テスト: node で N 機のボットをつなぎ、ランダムに飛び回って撃つ。
// 使い方: npm run bots -- ws://localhost:8080/ws 30
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../shared/constants';
const url = process.argv[2] ?? 'ws://localhost:8080/ws';
const n = Number(process.argv[3] ?? 10);
let snaps = 0, bytes = 0;
for (let i = 0; i < n; i++) {
  const ws = new WebSocket(url, { headers: { 'x-forwarded-for': `10.0.${i >> 8}.${i & 255}` } });
  let s = 0, mx = 0, my = 0, a = 0;   // ↑ 1つのIPの上限に引っかからないよう、別々の端末のふり（手元の試験用）
  ws.on('error', e => console.log('BOT' + i, e.message));
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: `BOT${i}`, color: 'red' })));
  ws.on('message', d => { bytes += (d as Buffer).length; if (String(d).startsWith('{"t":"snap"')) snaps++; });
  setInterval(() => {
    if (ws.readyState !== 1) return;
    if (Math.random() < 0.03) { mx = Math.random() * 2 - 1; my = Math.random() * 2 - 1; a = Math.random() * 6.28; }
    ws.send(JSON.stringify([0, ++s, Math.round(mx * 100), Math.round(my * 100), Math.round(a * 1000), Math.random() < 0.3 ? 1 : 0, 0]));
  }, 33);
}
setInterval(() => { console.log(`bots=${n} snaps/s=${snaps / 5 | 0} 受信 ${(bytes / 5 / 1024).toFixed(1)}KB/s 合計（1機あたり ${(bytes / 5 / 1024 / n).toFixed(2)}KB/s）`); snaps = 0; bytes = 0; }, 5000);

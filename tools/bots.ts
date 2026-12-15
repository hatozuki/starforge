// 負荷テスト: node で N 機のボットをつなぎ、ランダムに飛び回って撃つ。
// 使い方: npm run bots -- ws://localhost:8080/ws 30
import WebSocket from 'ws';
const url = process.argv[2] ?? 'ws://localhost:8080/ws';
const n = Number(process.argv[3] ?? 10);
let snaps = 0, bytes = 0;
for (let i = 0; i < n; i++) {
  const ws = new WebSocket(url); let s = 0, mx = 0, my = 0, a = 0;
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', v: 2, name: `BOT${i}`, color: 'red', hull: 'heavy' })));
  ws.on('message', d => { bytes += (d as Buffer).length; if (String(d).startsWith('{"t":"snap"')) snaps++; });
  setInterval(() => {
    if (ws.readyState !== 1) return;
    if (Math.random() < 0.03) { mx = Math.random() * 2 - 1; my = Math.random() * 2 - 1; a = Math.random() * 6.28; }
    ws.send(JSON.stringify({ t: 'in', s: ++s, mx, my, a, f: Math.random() < 0.3 ? 1 : 0, f2: 0, u: 0, b: 0 }));
  }, 33);
}
setInterval(() => { console.log(`bots=${n} snaps/s=${snaps / 5 | 0} 受信 ${(bytes / 5 / 1024).toFixed(1)}KB/s 合計（1機あたり ${(bytes / 5 / 1024 / n).toFixed(2)}KB/s）`); snaps = 0; bytes = 0; }, 5000);

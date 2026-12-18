/**
 * 名前・ログインIDに使えない言葉（公序良俗に反する言葉・差別語・性的な言葉・暴力をあおる言葉など）。
 * サーバーと画面の両方で同じ判定を使う。
 *
 * すり抜け対策: 全角/半角・大文字/小文字・カタカナ/ひらがなをそろえ、空白や記号・伸ばし棒を取り、
 * 0→o・1→i・3→e・4→a・5→s・7→t・@→a・$→s のような置き換えも元に戻してから調べる。
 * ふつうの言葉を巻き込まないよう、短くて紛らわしい言葉（例: しね・sex・cock）は「単語としてそれだけ」の時だけ弾く
 * （「よしねこ」「cockpit」「ころすけ」などは通す）。
 */

/** どこに含まれていてもだめな言葉（長くて紛らわしくないもの） */
const ANY = [
  // 性的
  'ちんこ', 'ちんぽ', 'まんこ', 'せっくす', 'ぱいずり', 'ふぇらちお', 'おなにい', 'おなにー',
  'やりまん', 'やりちん', 'れいぷ', 'ばいしゅん', 'ろりこん', 'しょたこん', 'ぺにす', 'にくべんき', 'ぱいぱん', 'くりとりす',
  '強姦', '痴漢', '売春', '援交', '陰毛', '陰茎', '精液', '肉便器', '性器', '膣',
  // 暴力・自傷をあおる
  'しんでしまえ', 'ころしてやる', 'ぶっころす', 'くたばれ', 'じさつしろ',
  '死ね', '殺す', '殺せ', '氏ね', '自殺しろ',
  // 差別・侮辱
  'きちがい', 'きちげえ', 'しなじん', 'ちゃんころ', 'くろんぼ', 'ちょんこ', 'ちょうせんじんしね',
  '気違い', '基地外', '池沼', '支那人', '黒んぼ', '土人', '穢多',
  // 薬物・犯罪
  '覚醒剤', 'かくせいざい', '大麻', '麻薬',
  // 過激思想
  'ひとらあ', 'ひとらー',
  // 英語
  'fuck', 'fuk', 'fck', 'fvck', 'phuck', 'fukk', 'shit', 'bitch', 'cunt', 'pussy', 'penis', 'vagina', 'porn', 'nigger', 'nigga', 'faggot', 'retard', 'rapist', 'whore', 'slut',
  'hitler', 'killyourself', 'motherf', 'asshole', 'bastard', 'dildo', 'hentai', 'pedophile', 'blowjob', 'handjob', 'cumshot', 'boobs', 'titties', 'nazi',
];
/**
 * ひらがなの言葉の中に混ざっていない時だけだめな言葉（前後がひらがなならふつうの言葉の一部とみなす）
 * 例: 「あ、なるほど」「障害じゃない」「傍ら」「びっちり」「ちんちん電車」は通し、それだけ・漢字や英語に挟まれた時は伏せる
 */
const BOUND = [
  'しこしこ', 'ちんちん', 'せいえき', 'ざめん', 'びっち', 'ごうかん', 'ちかん', 'えんこう', 'あなる',
  'がいじ', 'ちしょう', 'めくら', 'つんぼ', 'かたわ', 'まやく', 'なちす',
];
/** 単語としてそれだけの時だけだめな言葉（ほかの言葉の一部になりやすいもの） */
const WORD = [
  'しね', 'しねよ', 'にが', 'にがあ', 'えろ', 'ころす', 'ころせ', 'きえろ', 'えた', 'ひにん', 'ばいた', 'くんに',
  'sex', 'sexy', 'cum', 'anal', 'dick', 'cock', 'tits', 'tit', 'ass', 'fag', 'rape', 'kys', 'nude', 'milf', 'xxx', 'isis', 'kkk', 'pedo',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '|': 'i' };
/** 字の形をそろえる（全角→半角・大文字→小文字・カタカナ→ひらがな） */
function base(s: string) {
  return s.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
/** 空白・記号・伸ばし棒・小さい「っ」を取り、英数字の置き換えを戻した、つながった文字列 */
function compact(s: string, leet: boolean) {
  let t = base(s).replace(/[ー〜~\-_.・･\s]/g, '');
  if (leet) t = t.replace(/[0-9@$!|]/g, c => LEET[c] ?? c);
  return t.replace(/[^\p{L}\p{N}]/gu, '').replace(/っ/g, '');
}
const NANY = [...new Set(ANY.flatMap(w => [compact(w, false)]))];
const NWORD = [...new Set(WORD.map(w => compact(w, false)))];
/** 漢字のすぐ後に来ると送りがなの一部になりやすい言葉（見えた・燃えろ など）。その時は伏せない */
const OKURI = new Set(['えた', 'えろ', 'にが']);
const NBOUND = [...new Set(BOUND.map(w => compact(w, false)))];
const HIRA = /[\u3040-\u309f]/;
/** c の k 文字目から w が、前後をひらがなに挟まれずに出てくるか */
const boundAt = (c: string, k: number, w: string) => !HIRA.test(c[k - 1] ?? '') && !HIRA.test(c[k + w.length] ?? '');

/** 文字の種類（ひらがな・漢字・英字・数字）が変わる所でも区切る */
function tokens(s: string): string[] {
  const t = base(s).replace(/[ー〜~]/g, '');
  const out: string[] = [];
  for (const part of t.split(/[^\p{L}\p{N}]+/u)) {
    if (!part) continue;
    const m = part.match(/[a-z]+|[0-9]+|[\u3040-\u309f]+|[\u4e00-\u9fff\u3400-\u4dbf々]+|[^a-z0-9\u3040-\u309f\u4e00-\u9fff\u3400-\u4dbf々]+/g) ?? [];
    // 漢字のすぐ後のひらがなは送りがなかもしれない（「見えた」の「えた」）。送りがなになりやすい言葉はその時は数えない
    m.forEach((x, i) => { if (!(i > 0 && /^[\u3040-\u309f]/.test(x) && /[\u4e00-\u9fff\u3400-\u4dbf々]$/.test(m[i - 1]) && OKURI.has(x.replace(/っ/g, '')))) out.push(x); });
  }
  return out;
}

/** 使えない言葉が入っていれば、その言葉（画面には出さない）。なければ null */
export function ngWord(text: string): string | null {
  if (!text) return null;
  for (const leet of [false, true]) {
    const c = compact(text, leet);
    for (const w of NANY) if (w && c.includes(w)) return w;
    for (const w of NBOUND) for (let k = c.indexOf(w); k >= 0; k = c.indexOf(w, k + 1)) if (boundAt(c, k, w)) return w;
    for (const w of NWORD) {
      if (c === w) return w;
      if (c.startsWith(w) && /^[0-9]{1,4}$/.test(c.slice(w.length))) return w;   // kys123 など（記号は compact で消えるので しね!! は上で当たる）
    }
    const tk = tokens(leet ? text.replace(/[0-9@$!|]/g, ch => LEET[ch] ?? ch) : text).map(t => t.replace(/っ/g, ''));
    for (const t of tk) if (NWORD.includes(t)) return t;
  }
  return null;
}
export const isNg = (text: string) => ngWord(text) !== null;
export const NG_MSG = 'その言葉は使えません。公序良俗に反する言葉・人を傷つける言葉は名前やIDに使えません';

/** チャット用: 使えない言葉の所だけ「＊」に伏せる（ほかの文字はそのまま） */
export function maskNg(text: string): string {
  if (!text) return text;
  const chars = [...text], hit = new Array<boolean>(chars.length).fill(false);
  const norm = (ch: string, leet: boolean) => { let t = base(ch).replace(/[ー〜~\-_.・･\s]/g, ''); if (leet) t = t.replace(/[0-9@$!|]/g, c => LEET[c] ?? c); return t.replace(/[^\p{L}\p{N}]/gu, '').replace(/っ/g, ''); };
  const cls = (ch: string) => /[a-z]/.test(ch) ? 1 : /[0-9]/.test(ch) ? 2 : /[\u3040-\u309f]/.test(ch) ? 3 : /[\u4e00-\u9fff\u3400-\u4dbf々]/.test(ch) ? 4 : 5;
  for (const leet of [false, true]) {
    // どこに含まれていてもだめな言葉: 記号や空白を飛ばしてつなげた文字で探す
    let c = ''; const map: number[] = [];
    chars.forEach((ch, i) => { for (const u of norm(ch, leet)) { c += u; map.push(i); } });
    for (const w of NANY) { if (!w) continue; for (let k = c.indexOf(w); k >= 0; k = c.indexOf(w, k + 1)) for (let j = k; j < k + w.length; j++) hit[map[j]] = true; }
    for (const w of NBOUND) for (let k = c.indexOf(w); k >= 0; k = c.indexOf(w, k + 1)) if (boundAt(c, k, w)) for (let j = k; j < k + w.length; j++) hit[map[j]] = true;
    // 単語としてそれだけの時だけだめな言葉: 記号・空白・文字の種類の変わり目で区切った1語ずつ
    let seg: number[] = [], segS = '', last = 0, afterKanji = false;
    const flush = () => {
      if (segS && !(afterKanji && OKURI.has(segS)) && (NWORD.includes(segS) || NWORD.some(w => segS.startsWith(w) && /^[0-9]{1,4}$/.test(segS.slice(w.length))))) for (const i of seg) hit[i] = true;
      seg = []; segS = ''; last = 0; afterKanji = false;
    };
    chars.forEach((ch, i) => {
      const t = norm(ch, false).replace(/ー/g, '');
      if (!t) { if (!/[ー〜~]/.test(ch)) flush(); return; }
      const k = cls(t[0]); if (last && k !== last && !(leet && (k === 2 || last === 2))) { const ak = last === 4 && k === 3; flush(); afterKanji = ak; }
      last = k; seg.push(i); segS += norm(ch, leet);
    });
    flush();
  }
  return chars.map((ch, i) => (hit[i] ? '＊' : ch)).join('');
}

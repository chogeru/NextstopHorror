// 文字と人物を先に読み込んでから、ゲーム本体を始める
import './retro.js';
import { loadPeople } from './people.js';
const b = document.getElementById('bNew'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const jp = fetch(new URL('main.js', import.meta.url)).then((r) => r.text()).then((s) => { const t = [...new Set(s + '自動検出日本語圏外文字にカメラを向ける読み取り中翻訳')].filter((c) => c > '\u3000').join(''); return Promise.all(['500', '700'].map((k) => document.fonts.load(`${k} 20px "Zen Kaku Gothic New"`, t))); }); // 画面の中に描く文字も、同じ書体で出す
await Promise.all([Promise.race([Promise.all([jp, document.fonts.load('40px "Noto Sans Glagolitic"', 'ⰀⰁⰂ'), document.fonts.load('700 40px "Zen Kaku Gothic New"', 'N44')]).catch(() => {}), wait(6000)]), loadPeople((k) => (b.textContent = `読み込み中 ${Math.round(k * 100)}%`))]);
await import('./main.js');

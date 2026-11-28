/* Fit check (2026-11-28): in a crowded late round, every card in every
 * expedition shows its corner number, at five screen sizes, in WebKit.
 *
 *     node test/fit-ui.mjs               serves this checkout on a free port
 *     node test/fit-ui.mjs <baseUrl>     checks a running copy instead
 *
 * The crowded round: six colours, piles of 10-11 (three wagers + 8 numbers) on
 * both sides, full hands of 8, stacked discards, 3 cards left. It is loaded as
 * a saved match (venture-lab-match), the way a reload resumes one. Checks:
 * no number or wager icon covered by the next card, no sideways scroll, no
 * console errors, all cards inside the window; and an early round keeps the
 * stock card size (the board only shrinks once a pile is long).
 * Needs Playwright in ~/.claude/tools (like tools/pwa-check.mjs). In --slow.
 */
import http from 'node:http';
import { readFile } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let base = process.argv[2], server = null;
if (!base) {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
              '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
  server = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
    readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + server.address().port + '/';
}
const pw = createRequire(join(homedir(), '.claude', 'tools', 'package.json'))('playwright');

const COLS = ['red', 'green', 'blue', 'white', 'yellow', 'purple'];
function crowdedSave() {
  const all = [];
  for (const c of COLS) { for (let i = 0; i < 3; i++) all.push({ color: c, value: 0, id: c + '_w' + i }); for (let v = 2; v <= 10; v++) all.push({ color: c, value: v, id: c + '_' + v }); }
  const take = id => all.splice(all.findIndex(c => c.id === id), 1)[0];
  const pile = (color, spec) => spec.map(s => take(color + '_' + s));
  const e = () => Object.fromEntries(COLS.map(c => [c, []]));
  const p1 = e(), p2 = e(), disc = e();
  p1.red = pile('red', ['w0', 'w1', 'w2', 2, 3, 4, 5, 6, 7, 8, 9]);
  p1.purple = pile('purple', ['w0', 'w1', 'w2', 2, 3, 4, 5, 7, 8, 9]);
  p1.green = pile('green', [5, 6]);
  p2.white = pile('white', ['w0', 'w1', 'w2', 2, 3, 4, 5, 6, 7, 8]);
  p2.yellow = pile('yellow', ['w0', 'w1', 2, 3, 4, 5, 6, 7, 8, 9]);
  p2.blue = pile('blue', ['w0', 4, 6]);
  disc.red = pile('red', [10]); disc.blue = pile('blue', [2, 3]); disc.green = pile('green', [2]);
  disc.white = pile('white', [9, 10]); disc.yellow = pile('yellow', [10]);
  const h1 = pile('green', [7, 8, 9]).concat(pile('blue', [5, 7]), pile('purple', [10]), pile('yellow', ['w2']), pile('blue', [8]));
  const h2 = pile('green', [10, 'w1']).concat(pile('blue', [9, 10]), pile('purple', [6]));
  while (h2.length < 8) h2.push(all.shift());
  const g = { drawPile: all.splice(0), hands: { player1: h1, player2: h2 }, playPiles: { player1: p1, player2: p2 },
    currentTurn: 'player1', phase: 'play', status: 'playing', lastDiscardTarget: null, moveNumber: 80, discards: disc };
  return JSON.stringify({ v: 1, colors: 6, userSlot: 'player1', ai: 'solid', labPeeked: false,
    play: { rounds: 3, results: [{ my: 34, opp: 21 }], first: 'player1', peeked: false, daily: null, matchSix: true, counted: false, eight: false },
    gameState: g });
}

const SIZES = [[393, 659, true], [320, 568, true], [659, 393, true], [1280, 800, false], [1440, 900, false]];
// stock card heights for an empty-ish early board (unchanged by the fit pass)
const EARLY_CARD_H = { '393x659': 59, '320x568': 50, '659x393': 34, '1280x800': 73, '1440x900': 83 };

const MEASURE = () => {
  const R = el => el.getBoundingClientRect();
  const q = id => document.querySelector(`.card-wrapper[data-card-id="${id}"]`);
  const covered = [];
  let piles = 0;
  for (const slot of ['player1', 'player2']) for (const c of CONFIG.colors) {
    const p = gameState.playPiles[slot][c] || [];
    if (p.length) piles++;
    for (let i = 0; i < p.length - 1; i++) {
      const corner = q(p[i].id).querySelector('.card-corner');
      const rg = document.createRange(); rg.selectNodeContents(corner);
      const g = rg.getBoundingClientRect();
      const icon = !!corner.querySelector('svg');
      const inkBottom = g.top + g.height * (icon ? 0.75 : 0.78);   // digits have no descenders
      const nextTop = R(q(p[i + 1].id).querySelector('.card')).top;
      if (nextTop < inkBottom - 0.5) covered.push(p[i].id + ' by ' + (inkBottom - nextTop).toFixed(1) + 'px');
    }
  }
  let maxBottom = 0, maxRight = 0;
  document.querySelectorAll('#card-pool .card-wrapper .card').forEach(el => { const r = R(el); if (r.top > -500 && r.top < 5000) { maxBottom = Math.max(maxBottom, r.bottom); maxRight = Math.max(maxRight, r.right); } });
  const de = document.documentElement;
  return { covered, piles, maxBottom, maxRight, cardH: parseFloat(getComputedStyle(de).getPropertyValue('--card-h')),
           hOverflow: de.scrollWidth > innerWidth + 1, colors: CONFIG.colors.length };
};

let fails = 0;
const fail = m => { fails++; console.log('FAIL ' + m); };
const browser = await pw.webkit.launch();
try {
  for (const state of ['crowded', 'early']) for (const [w, h, mob] of SIZES) {
    const tag = `${state} ${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mob, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    let init = `localStorage.setItem('coach-offer:venture-first','1');`;
    if (state === 'crowded') init += `localStorage.setItem('venture-lab-match', ${JSON.stringify(crowdedSave())});`;
    await page.addInitScript(`if(!sessionStorage.getItem('_fit')){sessionStorage.setItem('_fit','1');${init}}`);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    const m = await page.evaluate(MEASURE);
    if (errs.length) fail(`${tag}: console errors: ${errs.slice(0, 2).join(' | ')}`);
    if (m.hOverflow) fail(`${tag}: sideways scroll`);
    if (m.maxBottom > h + 0.5 || m.maxRight > w + 0.5) fail(`${tag}: a card runs off the window (${m.maxRight.toFixed(0)}x${m.maxBottom.toFixed(0)})`);
    if (state === 'crowded') {
      if (m.colors !== 6 || m.piles !== 6) fail(`${tag}: crowded round did not load (${m.colors} colours, ${m.piles} piles)`);
      if (m.covered.length) fail(`${tag}: ${m.covered.length} pile cards have their number covered, e.g. ${m.covered.slice(0, 3).join(', ')}`);
    } else if (Math.abs(m.cardH - EARLY_CARD_H[`${w}x${h}`]) > 1) fail(`${tag}: early card height ${m.cardH}, stock ${EARLY_CARD_H[`${w}x${h}`]}`);
    console.log(`${fails ? '·' : 'ok'} ${tag}: card ${m.cardH}px, covered ${m.covered.length}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nfit-ui: all ok');
process.exit(fails ? 1 : 0);

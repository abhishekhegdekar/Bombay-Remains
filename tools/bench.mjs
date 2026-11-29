// Frame-time and draw-call benchmark. Start the dev server first (npm run dev), then:
//   npm run bench                 headless, software GL: draw calls are exact, frame times are not
//   npm run bench -- --gpu        a visible Chrome window on this machine's GPU: real frame times
// It drives a Free Run on each city for a few seconds (at the saved graphics setting, High by default) and prints, per city,
// draw calls, triangles, shader programs and frame times (median and 95th percentile).
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const gpu = process.argv.includes('--gpu');
const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const BUDGET = { calls: 150, programs: 64, p95: 16.7 };

const browser = await chromium.launch(gpu ? { headless: false } : { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => 'pd' in window, null, { timeout: 30000 });
const rows = [];
for (let i = 1; i < 12; i++) {
  await page.goto(url);
  await page.waitForFunction(() => 'pd' in window);
  await page.evaluate(() => {
    const s = window.pd.save;
    s.settings.guideSeen = true;
    s.tips.push('tutorial', 'route', 'drive', 'foot');
    s.runs = 3;
  });
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('btnGuideBack')?.click());
  await page.click('#btnStart');
  await page.waitForTimeout(400);
  // Map buttons after the first; stop when they run out.
  const name = await page.evaluate((i) => {
    const b = document.querySelectorAll('#maps button')[i];
    if (!b) return null;
    b.click();
    return (b.innerText || b.textContent || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 2).reverse().join(' · ');
  }, i);
  if (name === null) break;
  await page.waitForTimeout(3000);
  const r = await page.evaluate(
    () =>
      new Promise((done) => {
        const times = [];
        let calls = 0;
        let tris = 0;
        let last = performance.now();
        const info = window.pd.gl.info;
        const tick = (now) => {
          times.push(now - last);
          last = now;
          calls = Math.max(calls, info.render.calls);
          tris = Math.max(tris, info.render.triangles);
          if (times.length < 240) requestAnimationFrame(tick);
          else {
            times.sort((a, b) => a - b);
            done({ calls, tris, programs: info.programs.length, p50: times[times.length >> 1], p95: times[Math.floor(times.length * 0.95)] });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  rows.push({ city: name.slice(0, 36), ...r });
}
await browser.close();

const fmt = (n) => (typeof n === 'number' ? (Number.isInteger(n) ? String(n) : n.toFixed(1)) : n);
console.log(['city', 'draws', 'triangles', 'programs', 'p50 ms', 'p95 ms'].join('\t'));
let over = false;
for (const r of rows) {
  console.log([r.city, r.calls, r.tris, r.programs, r.p50, r.p95].map(fmt).join('\t'));
  if (r.calls > BUDGET.calls || r.programs > BUDGET.programs || (gpu && r.p95 > BUDGET.p95)) over = true;
}
if (!gpu) console.log('(software GL: frame times are only a rough guide; use --gpu for real ones)');
if (errors.length) console.log('page errors:', errors);
if (over) {
  console.log(`Over budget: ${BUDGET.calls} draws, ${BUDGET.programs} programs${gpu ? `, ${BUDGET.p95} ms p95` : ''}.`);
  process.exitCode = 1;
}

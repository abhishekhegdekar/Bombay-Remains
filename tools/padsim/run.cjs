// Simulated controller run (needs `npx vite --port 5179`). Usage: node tools/padsim/run.cjs <xbox|ps> <desktop|phone> <out-prefix>
// Controller-only run: no mouse, keyboard or page clicks after load. Usage: node run.cjs <xbox|ps> <desktop|phone> <outprefix>
const { chromium, devices } = require('playwright');
const mk = require('./padlib.cjs');
const IDS = { xbox: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', ps: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' };
(async () => {
  const [fam, dev, out] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(dev === 'phone' ? devices['Pixel 7'] : { viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  const pad = mk(p);
  await pad.attach(IDS[fam]);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:5179/');
  await p.waitForTimeout(4500);
  const log = async (label) => console.log(label.padEnd(26), JSON.stringify(await pad.state()));
  const go = async (btn, label) => { await pad.press(btn); await log(label || btn); };
  const focusTo = async (id, max = 30) => {
    for (let i = 0; i < max; i++) {
      const f = await p.evaluate(() => document.activeElement && document.activeElement.id);
      if (f === id) return true;
      await pad.press('down');
    }
    throw new Error('could not reach ' + id);
  };
  await log('loaded (first-run guide)');
  await go('b', 'B closes the guide');
  await focusTo('btnSettings'); await go('a', 'A opens Settings');
  await go('rb', 'RB next tab'); await go('rb', 'RB to Controls tab');
  await p.screenshot({ path: `${out}-settings.png` });
  await focusTo('btnPadGlyphs'); await go('a', 'A cycles prompts');
  await focusTo('volPadDead'); await go('right', 'right nudges dead zone');
  const st = await p.evaluate(() => window.pd.save.settings);
  console.log('settings after pad edits', st.padGlyphs, st.padDead);
  await go('b', 'B back to menu');
  await focusTo('btnStart'); await go('a', 'A on Free Run');
  for (let i = 0; i < 6; i++) {
    const v = (await pad.state()).vis;
    if (!v.includes('maps') && !v.includes('garage') && !v.includes('guide')) break;
    await go('a', 'A to confirm');
  }
  await p.waitForTimeout(4500);
  await log('driving');
  const z0 = await p.evaluate(() => window.pd.world.lane ?? window.pd.world.lanePos);
  await go('right', 'd-pad right: lane');
  const z1 = await p.evaluate(() => window.pd.world.lane ?? window.pd.world.lanePos);
  await pad.stick(-0.95, 0); await p.waitForTimeout(200); await pad.stick(0, 0); await p.waitForTimeout(300);
  await pad.stick(-0.95, 0); await p.waitForTimeout(200); await pad.stick(0, 0); await p.waitForTimeout(300);
  const z2 = await p.evaluate(() => window.pd.world.lane ?? window.pd.world.lanePos);
  console.log('lane start / after d-pad right / after two stick flicks left', z0, z1, z2);
  await pad.trigger('rt', 0.5); await p.waitForTimeout(1200);
  const half = await p.evaluate(() => [window.pd.world.throttle, window.pd.world.throttleMul.toFixed(2)]);
  await pad.trigger('rt', 1); await p.waitForTimeout(1200);
  const full = await p.evaluate(() => [window.pd.world.throttle, window.pd.world.throttleMul.toFixed(2)]);
  await pad.trigger('rt', 0); await pad.trigger('lt', 0.8); await p.waitForTimeout(800);
  const brake = await p.evaluate(() => [window.pd.world.throttle, window.pd.world.throttleMul.toFixed(2)]);
  await pad.trigger('lt', 0);
  console.log('throttle half/full/brake', JSON.stringify({ half, full, brake }));
  await p.screenshot({ path: `${out}-drive.png` });
  await go('start', 'Start pauses');
  await p.screenshot({ path: `${out}-pause.png` });
  await go('a', 'A resumes');
  await p.waitForTimeout(600);
  await go('start', 'Start pauses again');
  console.log('rumbles', JSON.stringify(await p.evaluate(() => window.__pad.rumbles.slice(0, 4))));
  // Unplug the pad mid-drive: the game must pause.
  await go('a', 'A resumes');
  await p.waitForTimeout(3500);
  await p.evaluate(() => { navigator.getGamepads = () => []; });
  await p.waitForTimeout(600);
  await log('pad unplugged');
  console.log('errors', errs.slice(0, 5));
  await b.close();
})();

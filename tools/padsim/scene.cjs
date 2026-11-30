// Plays a story scene and its choice using only a simulated controller (needs the dev server on 5179).
const { chromium } = require('playwright');
const mk = require('./padlib.cjs');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const pad = mk(p);
  await pad.attach('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)');
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:5179/'); await p.waitForTimeout(3000);
  // Setup only: jump to the Dr Meera roadside scene (it ends in a choice). Input from here on is the pad.
  await p.evaluate(() => { const pd = window.pd; pd.save.settings.guideSeen = true; pd.save.prologueSeen = true; Object.assign(pd.save.campaign, { started: true, camp: 'north', node: 0, quests: [], flags: [], crew: [], helpers: 0 }); pd.save.tips = ['tutorial', 'route', 'drive', 'foot']; const n = pd.nodes('north'); pd.story(n.findIndex((x) => x.kind === 'scene' && x.scene && x.scene.lines.some((l) => l.name === 'Dr Meera'))); });
  await p.waitForTimeout(4000);
  const line = () => p.evaluate(() => document.getElementById('sceneLine').textContent.slice(0, 50));
  console.log('line', await line());
  await p.screenshot({ path: 'scene-ps.png' });
  for (let i = 0; i < 6; i++) { await pad.press('a'); await p.waitForTimeout(900); console.log('A ->', await line(), JSON.stringify(await pad.state())); }
  await pad.press('down'); console.log('down', JSON.stringify(await pad.state()));
  await p.screenshot({ path: 'scene-choice.png' });
  await pad.press('a'); await p.waitForTimeout(1200);
  console.log('after choice', await line(), JSON.stringify(await pad.state()));
  console.log('errors', errs);
  await b.close();
})();

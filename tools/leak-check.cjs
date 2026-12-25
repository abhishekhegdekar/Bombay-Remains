// Leak check: goes round the same loop of scenes several times in one page (a story scene, an
// on-foot level, a drive, the camp board, the garage, Free Run) and reads how many geometries and
// textures the GPU holds each time it is back at the start. A scene that leaks shows up as a count
// that keeps climbing from one lap to the next.
//
// Usage: node tools/leak-check.cjs [url] [--laps 6] [--quality high|low]  (at least 5 laps)
//        --each   which scene of the lap it is (--stop 0..6 for only one of them); --films  every cut scene three times, one after another
// Exit 1 if either count keeps growing: the lowest of the last two laps is above the highest of
// laps 2 and 3. Counts wobble by a few from lap to lap (levels roll different numbers of zombies
// and crates), so one lap against another is not enough; a real leak climbs every lap.
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const laps = Math.max(5, args.includes('--laps') ? Number(args[args.indexOf('--laps') + 1]) : 6);
const quality = args.includes('--quality') ? args[args.indexOf('--quality') + 1] : 'high';
const SKIP = ['#btnCineSkip', '#btnSceneSkip', '.sc-choice', '#btnRouteGo'];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url);
  await p.waitForTimeout(2000);
  await p.evaluate((q) => {
    const s = window.pd.save;
    s.settings.guideSeen = true;
    s.settings.graphics = q;
    s.tips = ['tutorial', 'route', 'drive', 'foot'];
    localStorage.setItem('bombay-remains.save', JSON.stringify(s));
  }, quality);
  await p.reload();
  await p.waitForTimeout(2500);

  const memory = () => p.evaluate(() => ({ ...window.pd.gl.info.memory, programs: window.pd.gl.info.programs?.length ?? 0 }));
  const click = (sel) => p.evaluate((ss) => {
    for (const s of ss) {
      const e = document.querySelector(s);
      if (e && !e.disabled && !e.closest('[hidden]')) e.click();
    }
  }, sel);
  const stops = await p.evaluate(() => {
    const list = window.pd.nodes('south');
    const find = (f) => list.findIndex(f);
    return [
      ['scene', find((n) => n.kind === 'scene' && n.scene.bg === 'ghat')],
      ['foot', find((n) => n.kind === 'foot' && n.level.layout === 'temple')],
      ['drive', find((n) => n.kind === 'drive' && n.theme === 'highway')],
      ['foot', find((n) => n.kind === 'foot' && n.level.layout === 'mall')],
      ['hub', find((n) => n.kind === 'hub')],
    ];
  });
  const goTo = async (i) => {
    await p.evaluate((idx) => {
      const pd = window.pd;
      Object.assign(pd.save.campaign, { started: true, camp: 'south', node: 0, quests: [], flags: [], crew: [], helpers: 0 });
      for (const o of document.querySelectorAll('.overlay')) o.hidden = true;
      pd.story(idx);
    }, i);
    for (let k = 0; k < 6; k++) {
      await p.waitForTimeout(450);
      await click(SKIP);
    }
    await p.waitForTimeout(1500);
  };
  if (args.includes('--each')) {
    // Find which scene leaks: each one entered five times, back at the first scene in between.
    const one = args.includes('--stop') ? Number(args[args.indexOf('--stop') + 1]) : null;
    for (const [name, i] of [...stops, ['garage', -1], ['freerun', -2]].filter((_, k) => one === null || k === one)) {
      const counts = [];
      for (let k = 0; k < 5; k++) {
        if (i === -1 || i === -2) {
          await p.evaluate(() => { for (const o of document.querySelectorAll('.overlay')) o.hidden = true; document.getElementById('menu').hidden = false; });
          if (i === -1) { await click(['#btnGarage']); await p.waitForTimeout(2000); await click(['#btnGarageBack']); }
          else { await click(['#btnStart']); await p.waitForTimeout(400); await p.evaluate(() => document.querySelectorAll('#mapList button')[0]?.click()); await p.waitForTimeout(4000); }
        } else await goTo(i);
        await goTo(stops[0][1]);
        counts.push(await memory());
      }
      console.log(`${name} ${i}: geometries ${counts.map((c) => c.geometries).join(' → ')}  textures ${counts.map((c) => c.textures).join(' → ')}`);
    }
    await b.close();
    return;
  }
  if (args.includes('--films')) {
    let grew = false;
    for (const kind of ['prologue', 'opening', 'announce', 'escape', 'arrival', 'gates', 'epilogue', 'dam']) {
      const rows = [];
      for (let k = 0; k < 3; k++) {
        await p.evaluate((x) => window.pd.cine(x), kind);
        await p.waitForTimeout(3500);
        await click(['#btnCineSkip']);
        await p.waitForTimeout(1500);
        rows.push(await memory());
      }
      // (The first time round makes what is kept for good.)
      const more = ['geometries', 'textures'].some((k) => rows[2][k] > rows[1][k]);
      grew ||= more;
      console.log(`${more ? 'FAIL' : 'ok  '} ${kind.padEnd(9)} geometries ${rows.map((r) => r.geometries).join(' → ')}  textures ${rows.map((r) => r.textures).join(' → ')}`);
    }
    if (errs.length) console.log('page errors:', errs.slice(0, 5));
    if (grew || errs.length) process.exitCode = 1;
    await b.close();
    return;
  }
  const rows = [];
  for (let lap = 1; lap <= laps; lap++) {
    for (const [, i] of stops) await goTo(i);
    // The garage and a Free Run, then back to the first scene so every lap ends in the same place.
    await p.evaluate(() => { for (const o of document.querySelectorAll('.overlay')) o.hidden = true; document.getElementById('menu').hidden = false; });
    await click(['#btnGarage']);
    await p.waitForTimeout(2000);
    await click(['#btnGarageBack']);
    await p.waitForTimeout(600);
    await click(['#btnStart']);
    await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelectorAll('#mapList button')[0]?.click());
    await p.waitForTimeout(4000);
    await goTo(stops[0][1]);
    const m = await memory();
    rows.push(m);
    console.log(`lap ${lap}: geometries ${m.geometries}  textures ${m.textures}  programs ${m.programs}`);
  }
  await b.close();
  const early = rows.slice(1, 3);
  const late = rows.slice(-2);
  const most = (k) => Math.max(...early.map((r) => r[k]));
  const least = (k) => Math.min(...late.map((r) => r[k]));
  // A little slack for a pooled thing that is made once on first use.
  const grew = least('geometries') > most('geometries') + 2 || least('textures') > most('textures') + 1;
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  console.log(grew ? 'FAIL: memory keeps growing lap after lap' : 'ok: no growth after the first lap');
  if (grew || errs.length) process.exitCode = 1;
})();

// Scene bench: visits every kind of scene in the game (menu, garage, Free Run, each story drive
// theme, each story set, each on-foot layout, the camp hub) and measures what one frame costs:
// draw calls, triangles, and GPU textures and geometries held. Each is checked against the budget
// in tools/scene-budgets.json; anything over prints FAIL and the run exits 1.
//
// Needs the dev server (npm run dev) and Playwright. Renders with SwiftShader, so it measures work,
// not phone frame rates.
//
// Usage: node tools/scene-bench.cjs [url] [--quality high|low] [--view top|chase|cockpit|third] [--only key,key] [--write]
//   --view   measures with that camera view (driving views for drives, third for on foot); budgets
//            for a view other than top live under "<quality>-<view>".
//   --write  saves the measured numbers (plus 15% headroom) as the new budgets.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5179/';
const quality = args.includes('--quality') ? args[args.indexOf('--quality') + 1] : 'high';
const view = args.includes('--view') ? args[args.indexOf('--view') + 1] : 'top';
const tier = view === 'top' ? quality : `${quality}-${view}`;
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const write = args.includes('--write');
const budgetFile = path.join(__dirname, 'scene-budgets.json');
const budgets = fs.existsSync(budgetFile) ? JSON.parse(fs.readFileSync(budgetFile, 'utf8')) : {};

const SKIP = ['#btnCineSkip', '#btnRouteGo'];

async function fresh(b) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url);
  await p.waitForTimeout(2000);
  await p.evaluate(({ q, view }) => {
    const s = window.pd.save;
    s.settings.guideSeen = true;
    s.settings.graphics = q;
    if (view === 'third') s.settings.footView = 'third';
    else if (view !== 'top') s.settings.driveView = view;
    s.tips = ['tutorial', 'route', 'drive', 'foot'];
    localStorage.setItem('bombay-remains.save', JSON.stringify(s));
  }, { q: quality, view });
  await p.reload();
  await p.waitForTimeout(2500);
  return { p, errs };
}

/** Max over 40 frames of what the renderer reports. */
function measure(p) {
  return p.evaluate(() => new Promise((done) => {
    const info = window.pd.gl.info;
    let calls = 0;
    let tris = 0;
    let n = 0;
    const tick = () => {
      calls = Math.max(calls, info.render.calls);
      tris = Math.max(tris, info.render.triangles);
      if (++n < 40) requestAnimationFrame(tick);
      else done({ calls, tris, textures: info.memory.textures, geometries: info.memory.geometries });
    };
    requestAnimationFrame(tick);
  }));
}

/** One node of each kind of story scene, across the three routes. */
async function storyCases(p) {
  return p.evaluate(() => {
    const out = [];
    const seen = new Set();
    for (const camp of ['north', 'south', 'coast']) {
      window.pd.nodes(camp).forEach((n, i) => {
        let key = null;
        if (n.kind === 'scene') key = `set-${n.scene.bg}`;
        else if (n.kind === 'foot') key = `foot-${n.level.layout}`;
        else if (n.kind === 'drive') key = `drive-${n.theme}-${n.time ?? 'day'}`;
        else if (n.kind === 'hub') key = 'camp-hub';
        if (key && !seen.has(key)) {
          seen.add(key);
          out.push({ key, camp, i });
        }
      });
    }
    return out;
  });
}

async function runStory(p, c) {
  await p.evaluate(({ camp, i }) => {
    const pd = window.pd;
    Object.assign(pd.save.campaign, { started: true, camp, node: 0, quests: [], flags: [], crew: [], helpers: 0 });
    pd.story(i);
  }, c);
  for (let k = 0; k < 8; k++) {
    await p.waitForTimeout(500);
    await p.evaluate((sel) => {
      for (const s of sel) {
        const e = document.querySelector(s);
        if (e && !e.disabled && !e.closest('[hidden]')) e.click();
      }
    }, SKIP);
  }
  await p.waitForTimeout(2000);
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const results = {};
  const record = (key, r, errs) => {
    results[key] = r;
    const bud = budgets[tier]?.[key];
    const over = bud ? Object.keys(bud).filter((k) => r[k] > bud[k]) : [];
    const tag = !bud ? 'NEW ' : over.length ? 'FAIL' : 'ok  ';
    console.log(`${tag} ${key.padEnd(26)} calls ${String(r.calls).padStart(4)}  tris ${String(r.tris).padStart(8)}  tex ${String(r.textures).padStart(3)}  geo ${String(r.geometries).padStart(4)}${over.length ? `  over: ${over.map((k) => `${k} ${r[k]} > ${bud[k]}`).join(', ')}` : ''}${errs.length ? `  errors: ${errs.slice(0, 2).join(' | ')}` : ''}`);
    return over.length === 0;
  };
  let ok = true;
  const want = (k) => !only || only.includes(k);

  // Menu, garage and Free Run.
  {
    const { p, errs } = await fresh(b);
    if (want('menu')) ok = record('menu', await measure(p), errs) && ok;
    if (want('garage')) {
      await p.click('#btnGarage');
      await p.waitForTimeout(2500);
      ok = record('garage', await measure(p), errs) && ok;
      await p.evaluate(() => document.getElementById('btnGarageBack')?.click());
      await p.waitForTimeout(800);
    }
    if (want('freerun')) {
      await p.click('#btnStart');
      await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelectorAll('#mapList button')[0]?.click());
      await p.waitForTimeout(7000);
      ok = record('freerun', await measure(p), errs) && ok;
    }
    await p.close();
  }

  // Story: one of each set, drive theme, on-foot layout and the hub.
  const { p: lister } = await fresh(b);
  const cases = (await storyCases(lister)).filter((c) => want(c.key));
  await lister.close();
  for (const c of cases) {
    const { p, errs } = await fresh(b);
    await runStory(p, c);
    ok = record(c.key, await measure(p), errs) && ok;
    await p.close();
  }
  await b.close();

  if (write) {
    const pad = (n) => Math.ceil(n * 1.15);
    // Read again: a High and a Low run may finish one after the other.
    const latest = fs.existsSync(budgetFile) ? JSON.parse(fs.readFileSync(budgetFile, 'utf8')) : {};
    latest[tier] = latest[tier] ?? {};
    for (const [k, r] of Object.entries(results)) latest[tier][k] = { calls: pad(r.calls), tris: pad(r.tris), textures: r.textures + 4, geometries: pad(r.geometries) };
    fs.writeFileSync(budgetFile, JSON.stringify(latest, null, 2) + '\n');
    console.log(`Budgets written to ${path.relative(process.cwd(), budgetFile)}.`);
  }
  if (!ok) process.exitCode = 1;
})();

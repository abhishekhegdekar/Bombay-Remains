// Story-drive draw calls: max over ~4 s of play, for five drives. Needs the dev server. Usage: node tools/story-bench.cjs http://localhost:5179/
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const cases = [['coast', 'coast', ''], ['north', 'highway', 'night'], ['south', 'ghat', 'dusk'], ['coast', 'city', ''], ['coast', 'last', '']];
  for (const [camp, theme, time] of cases) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.goto(url);
    await p.waitForTimeout(2500);
    await p.evaluate(() => { const s = window.pd.save; s.settings.guideSeen = true; s.settings.graphics = 'high'; localStorage.setItem('bombay-remains.save', JSON.stringify(s)); });
    await p.reload();
    await p.waitForTimeout(2500);
    await p.evaluate(([camp, theme, time]) => { const pd = window.pd; Object.assign(pd.save.campaign, { started: true, camp, node: 0, quests: [], flags: [], crew: [], helpers: 0 }); pd.save.tips = ['tutorial', 'route', 'drive', 'foot']; const n = pd.nodes(camp); let i = -1; if (theme === 'last') n.forEach((x, k) => { if (x.kind === 'drive') i = k; }); else i = n.findIndex((x) => x.kind === 'drive' && x.theme === theme && (!time || x.time === time)); pd.story(i); }, [camp, theme, time]);
    for (let i = 0; i < 12; i++) { await p.waitForTimeout(600); await p.evaluate(() => { for (const s of ['#btnCineSkip', '#btnSceneSkip', '#btnRouteGo']) { const e = document.querySelector(s); if (e && !e.disabled && !e.closest('[hidden]')) e.click(); } }); }
    await p.waitForTimeout(2000);
    const r = await p.evaluate(() => new Promise((done) => { let calls = 0, tris = 0, n = 0; const info = window.pd.gl.info; const tick = () => { calls = Math.max(calls, info.render.calls); tris = Math.max(tris, info.render.triangles); if (++n < 40) requestAnimationFrame(tick); else done({ calls, tris }); }; requestAnimationFrame(tick); }));
    console.log([camp, theme, time].join('/'), r.calls, r.tris);
    await p.close();
  }
  await b.close();
})();

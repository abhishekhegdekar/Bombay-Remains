// What each part of a picture costs the graphics chip: the same frozen moment of a drive, drawn again and again
// with one thing left out, in turns with the whole. Reading one dot back waits for the chip, so the times are real whatever the screen
// does. Runs in about a minute in a build made with VITE_PROBE=1 (see play.mjs, `profile`).
const { pd } = window;
const r = pd.renderer;
const gl = pd.gl;
const ctx = gl.getContext();
const dot = new Uint8Array(4);
const sync = () => {
  gl.setRenderTarget(null);
  ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, dot);
};
const draw = () => r.draw(1, 0, false, 'game');
const once = (n) => {
  const t0 = performance.now();
  for (let i = 0; i < n; i++) draw();
  const cpu = performance.now();
  sync();
  return [(performance.now() - t0) / n, (cpu - t0) / n];
};
const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
/** The chip changes its own speed all the time, so every change is timed in turns with the untouched picture. */
const against = async (name, off, on, n = 5, turns = 5) => {
  const plain = [];
  const less = [];
  for (let i = 0; i < turns; i++) {
    for (const [way, into] of [[on, plain], [off, less]]) {
      way();
      draw();
      draw();
      sync();
      into.push(once(n)[0]);
    }
    await new Promise(requestAnimationFrame);
  }
  on();
  const a = middle(plain);
  const b = middle(less);
  if (name) await say(`  ${name.padEnd(32)} saves ${(a - b).toFixed(1)} of ${a.toFixed(1)} ms`);
  return a - b;
};
/** Every material of the scene with a piece of its shader changed, or put back. */
const shader = (change) => () => {
  const seen = new Set();
  r.scene.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      m.pd0 ??= { compile: m.onBeforeCompile, key: m.customProgramCacheKey };
      const { compile, key } = m.pd0;
      m.onBeforeCompile = change
        ? function (s, g) {
            compile.call(this, s, g);
            s.fragmentShader = change(s.fragmentShader);
          }
        : compile;
      m.customProgramCacheKey = change ? () => `${key.call(m)}|${change}` : key;
      m.needsUpdate = true;
    }
  });
};

press('btnStart');
await wait(1200);
[...document.querySelectorAll('#mapList button')].find((b) => b.offsetParent && !b.disabled).click();
await until(() => driving() && metres() > 30, 60);
await wait(1500);
esc();
await wait(500);
pd.save.settings.res = 100;
if (ASK.profile.pace) {
  // How evenly the screen asks for pictures, from nothing drawn to everything: what a frame costs besides the chip's own work.
  /** The pictures really made a second, beside the turns the screen gave. */
  const made = async () => {
    const was = r.draw;
    let n = 0;
    r.draw = (...a) => {
      n++;
      return was.apply(r, a);
    };
    const turns = await watch(4);
    r.draw = was;
    return `${(n / 4).toFixed(1)} made, ${turns}`;
  };
  const seen = async (name) => {
    const alone = [];
    for (let i = 0; i < 15; i++) {
      alone.push(once(1)[0]);
      await new Promise(requestAnimationFrame);
    }
    await wait(300);
    pd.pacing.ahead = false;
    const before = await made();
    pd.pacing.ahead = true;
    await say(`${name.padEnd(28)} ${before}; drawn ahead ${await made()}; one picture alone ${middle(alone).toFixed(1)} ms`);
  };
  const real = r.draw;
  const kids = r.scene.children;
  r.draw = () => {};
  await seen('nothing drawn');
  r.draw = real;
  r.scene.children = [];
  await seen('empty scene');
  r.scene.children = kids;
  for (const level of ASK.profile.levels) {
    el('segPauseGfx').querySelector(`[data-v="${level}"]`).click();
    await wait(2000);
    for (const part of [1, 0.85, 0.7, 0.5]) {
      r.setRenderScale(part);
      await seen(`${level} ${size().split(' ')[0]}`);
    }
    r.setRenderScale(1);
  }
  return;
}
for (const level of ASK.profile.levels) {
  el('segPauseGfx').querySelector(`[data-v="${level}"]`).click();
  await say(`changing to ${level}: ${await watch(4)}`);
  r.setRenderScale(1);
  once(20);
  const all = [];
  for (let i = 0; i < 9; i++) all.push(once(6));
  await say(`${level} ${size()}: ${middle(all.map((x) => x[0])).toFixed(1)} ms, script ${middle(all.map((x) => x[1])).toFixed(1)}`);
  for (const part of [0.85, 0.7, 0.5]) await against(`drawn at ${part * 100}%`, () => r.setRenderScale(part), () => r.setRenderScale(1), 4, 4);
  const shadows = r.sun.shadow;
  await against('no new shadow map', () => (shadows.autoUpdate = false), () => (shadows.autoUpdate = true));
  // Taken out of the scene, not hidden: the game sets what is visible anew for every picture.
  const kids = r.scene.children;
  const back = () => (r.scene.children = kids);
  const drop = (test) => () => (r.scene.children = kids.filter((o) => !(o.visible && test(o))));
  const see = (o) => o.isMesh || o.isGroup || o.isPoints;
  await against('nothing but the passes', drop(see), back);
  await against('no ground', drop((o) => o === r.ground), back);
  await against('no streets', drop((o) => o.isMesh && o.material.type === 'MeshLambertMaterial' && !o.material.transparent && o !== r.ground), back);
  await against('no wet or shiny water', drop((o) => o.isMesh && o.material.type === 'MeshPhongMaterial'), back);
  await against('no see-through parts', drop((o) => (o.isMesh || o.isPoints) && o.material.transparent), back);
  await against('no people and vehicles', drop((o) => o.isGroup), back);
  if (pd.sheet) {
    const s = pd.sheet.target;
    const to = (n) => () => {
      if (s.samples === n) return;
      s.dispose();
      s.samples = n;
    };
    await against('2 samples for edges', to(2), to(4));
    await against('no samples for edges', to(0), to(4));
  }
  if (pd.post) for (const [i, p] of pd.post.composer.passes.entries()) if (p !== pd.post.scenePass && p.enabled) await against(`no pass ${i}`, () => (p.enabled = false), () => (p.enabled = true));
  if (level === 'high') {
    // One change of shader each, in blocks: making the shaders anew takes longer than the pictures.
    const plain = [];
    const swap = async (change) => {
      shader(change)();
      once(8);
      await wait(700);
      once(8);
      const t = [];
      for (let i = 0; i < 7; i++) t.push(once(5)[0]);
      return middle(t);
    };
    for (const [name, change] of [
      ['no dots left out', (f) => f.replaceAll('discard;', '{}')],
      ['no surface pictures', (f) => f.replace('surfUse = uSurfOn > 0.0', 'surfUse = false')],
      ['all three sides of a surface', (f) => f.replace(/if \(surfW\.[xyz] > 0\.0\)/g, '')],
      ['no shadows on things', (f) => f.replace('#include <shadowmap_pars_fragment>', '#undef USE_SHADOWMAP\n#include <shadowmap_pars_fragment>')],
    ]) {
      plain.push(await swap(null));
      const t = await swap(change);
      await say(`  ${name.padEnd(32)} saves ${(plain.at(-1) - t).toFixed(1)} of ${plain.at(-1).toFixed(1)} ms`);
    }
    shader(null)();
  }
}
check(errors.length === 0, 'no errors in the page', errors.slice(0, 4).join(' / '));

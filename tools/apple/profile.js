// What each part of a picture costs the graphics chip: the same frozen moment of a drive, drawn again and again
// with one thing left out. Reading one dot back waits for the chip, so the times are real whatever the screen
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
const time = async (n = 14) => {
  await new Promise(requestAnimationFrame);
  for (let i = 0; i < 3; i++) draw();
  sync();
  const t0 = performance.now();
  for (let i = 0; i < n; i++) draw();
  const cpu = performance.now();
  sync();
  return { ms: (performance.now() - t0) / n, cpu: (cpu - t0) / n };
};
const row = (name, t, base) => say(`${name.padEnd(34)} ${t.ms.toFixed(1)} ms${base ? `  (${(t.ms - base.ms).toFixed(1)})` : ''}  script ${t.cpu.toFixed(1)}`);
/** Leaves something out, times it, puts it back. */
const without = async (name, base, off, on) => {
  off();
  await row(`  without ${name}`, await time(), base);
  on();
};

press('btnStart');
await wait(1200);
[...document.querySelectorAll('#mapList button')].find((b) => b.offsetParent && !b.disabled).click();
await until(() => driving() && metres() > 30, 60);
await wait(1500);
esc();
await wait(500);
pd.save.settings.res = 100;
await say(`${size()}, ${gl.info.render.calls} calls, ${gl.info.render.triangles} triangles`);
for (const level of ASK.profile.levels) {
  el('segPauseGfx').querySelector(`[data-v="${level}"]`).click();
  await wait(2500);
  r.setRenderScale(1);
  let base = await time();
  await row(`${level} ${size()}`, base);
  for (const part of [0.75, 0.5]) {
    r.setRenderScale(part);
    await row(`  drawn at ${part * 100}%`, await time(), base);
  }
  r.setRenderScale(1);
  const shadows = r.sun.shadow;
  await without('a new shadow map', base, () => (shadows.autoUpdate = false), () => (shadows.autoUpdate = true));
  // Taken out of the scene, not hidden: the game sets what is visible anew for every picture.
  const kids = r.scene.children;
  const parts = kids.filter((o) => o.visible && (o.isMesh || o.isGroup || o.isPoints || o.isInstancedMesh));
  const tris = (o) => {
    let n = 0;
    o.traverseVisible((m) => m.isMesh && (n += ((m.geometry.index?.count ?? m.geometry.attributes.position?.count ?? 0) / 3) * (m.count ?? 1)));
    return n;
  };
  const all = [];
  for (const o of parts) {
    r.scene.children = kids.filter((k) => k !== o);
    const t = await time(6);
    r.scene.children = kids;
    all.push({ o, saved: base.ms - t.ms, tris: tris(o) });
  }
  all.sort((a, b) => b.saved - a.saved);
  for (const { o, saved, tris: n } of all.slice(0, 9)) await say(`  part ${o.name || o.type}#${kids.indexOf(o)} ${o.material?.type ?? ''} ${o.children.length} inside, ${Math.round(n)} triangles: ${saved.toFixed(1)} ms`);
  r.scene.children = kids.filter((k) => !parts.includes(k));
  await row('  nothing but the passes', await time(), base);
  r.scene.children = kids;
  if (pd.sheet) {
    const s = pd.sheet;
    for (const n of [0, 2]) {
      s.target.dispose();
      s.target.samples = n;
      await row(`  with ${n} samples for edges`, await time(), base);
    }
    s.target.dispose();
    s.target.samples = 4;
  }
  if (pd.post) for (const p of pd.post.composer.passes) if (p !== pd.post.scenePass && p.enabled) await without(p.constructor.name, base, () => (p.enabled = false), () => (p.enabled = true));
}
await row('again, to see that it holds', await time());
check(errors.length === 0, 'no errors in the page', errors.slice(0, 4).join(' / '));

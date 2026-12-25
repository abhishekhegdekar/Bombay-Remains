// Played inside the app by tools/apple/play.mjs, as the body of an async function: first the checks, or with
// ASK.measure the frame rate of a long drive.
const ask = (more) => webkit.messageHandlers.bombay.postMessage({ name: 'test', ...more });
const say = (line) => ask({ say: String(line) });
/** The computer outside takes the picture: the web view's own ones leave the 3D out. */
const shot = async (name) => {
  await say(`SHOT ${name}`);
  // A virtual phone on a busy machine takes seconds over a picture.
  await wait(facts().os === 'ios' ? 7000 : 1800);
};
const check = (ok, what, more = '') => say(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${more}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const el = (id) => document.getElementById(id);
const shown = (id) => !el(id).hidden && el(id).getClientRects().length > 0;
const press = (id) => el(id).click();
const esc = () => {
  for (const type of ['keydown', 'keyup']) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
};
const until = async (ok, secs) => {
  const t0 = performance.now();
  while (performance.now() - t0 < secs * 1000) {
    if (ok()) return Math.round((performance.now() - t0) / 100) / 10;
    await wait(200);
  }
  return null;
};
const errors = [];
addEventListener('error', (e) => errors.push(e.message));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const metres = () => parseInt(el('hudDist').textContent, 10);
const driving = () => !el('hud').classList.contains('is-hidden');
const facts = () => JSON.parse(BombayApp.facts());

/** How even the pictures come: from the times the page is given to draw. */
const watch = async (secs) => {
  const gaps = [];
  let last = await new Promise(requestAnimationFrame);
  const end = last + secs * 1000;
  while (last < end) {
    const now = await new Promise(requestAnimationFrame);
    gaps.push(now - last);
    last = now;
  }
  gaps.sort((a, b) => a - b);
  const at = (p) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))].toFixed(1);
  const late = gaps.filter((g) => g > 25).length;
  return `${(gaps.length / secs).toFixed(1)} fps, half under ${at(0.5)} ms, 99% under ${at(0.99)} ms, longest ${at(1)} ms, ${late} late of ${gaps.length}`;
};
const size = () => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.getClientRects().length);
  return `${c.width}x${c.height} on ${Math.round(innerWidth * devicePixelRatio)}x${Math.round(innerHeight * devicePixelRatio)}`;
};

const up = await until(() => el('loading').hidden, 240);
check(up !== null, 'the game starts', `${(performance.now() / 1000).toFixed(1)} s after the page`);
if (shown('guide')) esc();
await wait(1500);

if (ASK.profile) {
  /* PROFILE */
  return;
}
if (ASK.measure) {
  await say(`facts ${BombayApp.facts()}`);
  press('btnShowFps');
  for (const level of ASK.measure.levels) {
    press({ ultra: 'btnGfxUltra', high: 'btnGfxHigh', medium: 'btnGfxMed' }[level]);
    // The first driving lesson waits for a turn of the wheel and guards the ride till then, so this drive never ends.
    press('btnStart');
    await wait(1500);
    [...document.querySelectorAll('#mapList button')].find((b) => b.offsetParent && !b.disabled).click();
    await until(() => driving() && metres() > 20, 90);
    for (let i = 0; i < ASK.measure.rounds; i++) {
      if (shown('paused')) {
        await say('paused by itself: another window came to the front');
        esc();
        await wait(5000);
      }
      await say(`${level} drive ${i + 1}: ${await watch(ASK.measure.secs)} | ${size()} | ${el('fpsMeter').textContent} | heat ${facts().heat}`);
      if (i === 0) await shot(`${level}-drive`);
    }
    if (!shown('paused')) esc();
    await until(() => shown('paused'), 5);
    press('btnQuit');
    if ((await until(() => shown('menu'), 15)) === null) await say(`not at the menu after ${level}`);
    await wait(800);
  }
  press('btnStory');
  await wait(1200);
  press('btnStoryRoad');
  await until(() => driving() && metres() > 20, 90);
  await say(`zombie run: ${await watch(ASK.measure.secs)} | ${size()} | ${el('fpsMeter').textContent}`);
  await shot('zombies');
  check(errors.length === 0, 'no errors in the page', errors.slice(0, 4).join(' / '));
  return;
}

check(!shown('guide'), 'Esc closes the guide');
await shot('1-menu');
const gl = document.createElement('canvas').getContext('webgl2');
const info = gl.getExtension('WEBGL_debug_renderer_info');
await say(`chip: ${gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}, ${gl.getSupportedExtensions().filter((x) => /multi_draw|parallel|astc/.test(x)).join(' ')}`);
await say(`facts: ${BombayApp.facts()}`);
await say(`screen: ${innerWidth}x${innerHeight} @${devicePixelRatio}, ${size()}, secure ${isSecureContext}, ${navigator.userAgent}`);
const room = getComputedStyle(Object.assign(document.body.appendChild(document.createElement('i')), { style: 'position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' })).padding;
await say(`room at the edges: ${room}`);
check(await fetch('https://example.com/', { mode: 'no-cors' }).then(() => false, () => true), 'nothing reaches the internet');
check('getGamepads' in navigator, 'controllers are there');
if (facts().os === 'ios') check(typeof DeviceOrientationEvent !== 'undefined', 'tilt is there');

// Music has to start again from the middle of a piece, and go through the game's own mixer.
const js = await (await fetch(document.querySelector('script[type=module]').src)).text();
const track = new URL(/[\w./-]*motions-[\w-]+\.m4a/.exec(js)[0].replace(/^.*assets/, 'assets'), location.href);
const listen = async (from) => {
  const tune = new Audio(from);
  try {
    const ctx = new AudioContext();
    await ctx.resume();
    const ears = ctx.createAnalyser();
    ctx.createMediaElementSource(tune).connect(ears);
    // Silent, but joined to the way out: nothing is worked out for a part that leads nowhere.
    const mute = ears.connect(ctx.createGain());
    mute.gain.value = 0;
    mute.connect(ctx.destination);
    await new Promise((ok, no) => {
      tune.onloadedmetadata = ok;
      tune.onerror = () => no(new Error(`sound ${tune.error?.code} ${tune.error?.message}`));
      setTimeout(() => no(new Error('the sound never loads')), 15000);
    });
    tune.currentTime = 40;
    await tune.play();
    await wait(2500);
    const wave = new Float32Array(ears.fftSize);
    ears.getFloatTimeDomainData(wave);
    const loud = Math.max(...wave.map(Math.abs));
    const at = tune.currentTime;
    tune.pause();
    void ctx.close();
    return { at, loud, state: ctx.state };
  } catch (e) {
    return { at: 0, loud: 0, state: String(e) };
  }
};
const heard = await listen(URL.createObjectURL(await (await fetch(track)).blob()));
check(heard.at > 40, 'a piece of music can start from the middle', JSON.stringify(heard));
check(heard.loud > 0.0005, 'the music comes through the mixer');
await say(`straight from the app's address: ${JSON.stringify(await listen(track))}`);

press('btnSupport');
await wait(600);
check(!/razorpay|donat|contribut/i.test(el('support').innerText) && el('btnDonate').hidden && el('btnFinaleDonate').hidden, 'no other way of paying is shown');
await shot('2-support');
esc();
await wait(600);
check(shown('menu'), 'Esc goes back to the menu');
check(shown('btnExit') === (facts().os === 'mac'), 'only the Mac has an Exit button');

// Saves are the app's.
BombayApp.putSave('test', 'kept');
check(BombayApp.getSave('test') === 'kept' && BombayApp.getSave('bombay-remains.save') !== null, 'the save is kept by the app');
BombayApp.removeSave('test');

if (facts().os === 'mac') {
  let moves = 0;
  document.addEventListener('pointerlockchange', () => moves++);
  await document.body.requestPointerLock();
  const held = document.pointerLockElement === document.body;
  esc();
  check(held && document.pointerLockElement === null && moves === 2, 'the mouse can be held, and Esc lets go');
}

press('btnStart');
await wait(1500);
await shot('3-roads');
[...document.querySelectorAll('#mapList button')].find((b) => b.offsetParent && !b.disabled).click();
check((await until(() => driving() && metres() >= 25, 150)) !== null, 'the ride drives', `${metres()} m`);
await say(`drive: ${await watch(8)} | ${size()}`);
await shot('4-drive');
for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));
await wait(1500);
await shot('5-steer');
if (shown('paused')) await say('paused by itself: another window came to the front');
else esc();
await wait(700);
check(shown('paused'), 'Esc pauses');
await shot('6-paused');
if (facts().os === 'mac') {
  check(!el('segPauseGfx').querySelector('[data-v="ultra"]').hidden, 'Ultra can be chosen');
  el('segPauseGfx').querySelector('[data-v="ultra"]').click();
  esc();
  await wait(6000);
  await say(`ultra: ${await watch(8)} | ${size()}`);
  await shot('7-ultra');
  esc();
  await wait(700);
}
press('btnQuit');
await wait(1500);
press('btnStory');
await wait(1500);
await shot('8-story');
press('btnStoryGo');
await wait(14000);
await shot('9-opening');
check(errors.length === 0, 'no errors in the page', errors.slice(0, 5).join(' / '));

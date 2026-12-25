/**
 * Plays the Android app on a connected (virtual) phone and checks what only Android can show: that it
 * starts, saves, goes back, sleeps and wakes, minds the heat, and gets up again after a crash.
 *   node tools/android/play.mjs <folder with the builds> <folder for pictures>
 * The debug build lets the page be asked questions (over Chrome's DevTools protocol).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [builds, shots] = process.argv.slice(2);
const APP = 'com.abhishekhegdekar.bombayremains';
const adbBin = process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, 'platform-tools/adb') : 'adb';
const adb = (...a) => execFileSync(adbBin, a, { encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const sh = (cmd) => adb('shell', cmd);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(shots, { recursive: true });

const files = readdirSync(builds, { recursive: true }).map(String);
const find = (r) => join(builds, files.find((f) => r.test(f)) ?? 'missing');
let failed = 0;
const lines = [];
const say = (text) => {
  console.log(text);
  lines.push(text);
};
const check = (ok, what, more = '') => {
  if (!ok) failed++;
  say(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${more}`}`);
};
const shot = (name) => writeFileSync(join(shots, `${name}.png`), execFileSync(adbBin, ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
const start = () => sh(`am start -W -n ${APP}/.MainActivity`);
const front = () => sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"').includes(APP);

/** A line to the page. */
class Page {
  static async open(tries = 60) {
    for (let i = 0; i < tries; i++) {
      await wait(1000);
      try {
        const pid = sh(`pidof ${APP}`).split(' ')[0];
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch('http://127.0.0.1:9222/json')).json();
        const at = list.find((p) => p.url.includes('index.html'));
        if (!at) continue;
        const page = new Page();
        page.ws = new WebSocket(at.webSocketDebuggerUrl);
        await new Promise((ok, no) => {
          page.ws.onopen = ok;
          page.ws.onerror = no;
        });
        page.ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          if (d.method === 'Runtime.exceptionThrown') page.errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
          page.waiting.get(d.id)?.(d);
        };
        await page.send('Runtime.enable');
        return page;
      } catch {
        // Not up yet.
      }
    }
    throw new Error('the page never opened');
  }
  id = 0;
  waiting = new Map();
  errors = [];
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return Promise.race([new Promise((r) => this.waiting.set(id, r)), wait(30000).then(() => ({ error: `no answer to ${method}` }))]);
  }
  async ask(js) {
    const r = await this.send('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.error || r.result.exceptionDetails) throw new Error(`${js.slice(0, 80)}: ${JSON.stringify(r.error ?? r.result.exceptionDetails.exception?.description)}`);
    return r.result.result.value;
  }
  async until(js, secs = 90) {
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      if (await this.ask(`return !!(${js})`).catch(() => false)) return Math.round((Date.now() - t0) / 100) / 10;
      await wait(500);
    }
    return null;
  }
  press(id) {
    return this.ask(`document.getElementById('${id}').click()`);
  }
  shown(id) {
    return this.ask(`const e=document.getElementById('${id}');return !e.hidden&&e.getClientRects().length>0`);
  }
}

const main = async () => {
  const api = Number(sh('getprop ro.build.version.sdk'));
  say(`Android API ${api}, ${sh('wm size')}, web view ${sh('dumpsys webviewupdate | grep -m1 "Current WebView package"')}`);
  // On a busy machine the virtual device's own home screen may stop answering, and its window then takes every Back.
  sh('settings put global hide_error_dialogs 1');
  adb('install', '-r', find(/app-debug\.apk$/));
  adb('logcat', '-c');
  say(start().split('\n').filter((l) => /Time/.test(l)).join(' '));
  await wait(6000);
  const web = Number(/\((?:com\.[\w.]+), (\d+)/.exec(sh('dumpsys webviewupdate | grep -m1 "Current WebView package"'))?.[1] ?? 0);
  if (web < 100) {
    // Too old a web view: the app says so, and what to do.
    shot('update-needed');
    check(sh('uiautomator dump /sdcard/ui.xml > /dev/null; cat /sdcard/ui.xml').includes('One update needed'), 'an old web view gets a clear message');
    return;
  }
  let p = await Page.open();
  const up = await p.until("document.getElementById('loading').hidden", 180);
  check(up !== null, 'the game starts', `${up} s`);
  await wait(3000);
  shot('1-start');
  if (await p.shown('guide')) {
    sh('input keyevent 4');
    await wait(800);
    check(!(await p.shown('guide')), 'Back closes the guide');
  }
  await wait(1500);
  shot('2-menu');
  say(await p.ask("const c=document.createElement('canvas').getContext('webgl2');const i=c.getExtension('WEBGL_debug_renderer_info');return 'chip: '+c.getParameter(i?i.UNMASKED_RENDERER_WEBGL:c.RENDERER)"));
  say(`facts: ${await p.ask('return BombayApp.facts()')}`);
  say(`safe area: ${await p.ask("return document.documentElement.style.cssText+' | '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio")}`);
  check(await p.ask("return !('serviceWorker' in navigator)||!(await navigator.serviceWorker.getRegistration())"), 'no browser copy is kept beside the app');
  check(await p.ask("return fetch('https://example.com/').then(()=>false,()=>true)"), 'nothing reaches the internet');
  check(await p.ask("return isSecureContext&&'getGamepads' in navigator&&typeof navigator.vibrate==='function'"), 'tilt, controllers and vibration are there');
  // Music has to start again from the middle of a piece.
  const seek = await p.ask(`
    const js=await (await fetch(document.querySelector('script[type=module]').src)).text();
    const url=/[\\w./-]*motions-[\\w-]+\\.m4a/.exec(js)[0];
    const a=new Audio(new URL(url.replace(/^.*assets/,'assets'),location.href));a.muted=true;
    await new Promise((ok,no)=>{a.onloadedmetadata=ok;a.onerror=()=>no(new Error('sound '+a.error?.message))});
    a.currentTime=40;await new Promise((ok)=>{a.onseeked=ok;setTimeout(ok,5000)});
    return a.currentTime+' of '+a.duration+' s, seekable to '+(a.seekable.length?a.seekable.end(0):0)`);
  check(Number(seek.split(' ')[0]) >= 39, 'a piece of music can start from the middle', seek);

  await p.press('btnSupport');
  await wait(600);
  const support = await p.ask("return document.getElementById('support').innerText");
  check(!/razorpay|donat|contribut/i.test(support) && (await p.ask("return document.getElementById('btnDonate').hidden&&document.getElementById('btnFinaleDonate').hidden&&!document.documentElement.outerHTML.includes('razorpay.me')")), 'no other way of paying is shown');
  shot('3-support');
  sh('input keyevent 4');
  await wait(800);
  check(await p.shown('menu'), 'Back goes from a page to the menu');
  sh('input keyevent 4');
  await wait(800);
  check(await p.shown('exitAsk'), 'Back on the menu asks before leaving');
  shot('4-leave');
  sh('input keyevent 4');
  await wait(800);
  check((await p.shown('menu')) && front(), 'Back again stays');

  // Heat and Battery Saver.
  const flash = () => p.ask("return document.getElementById('flash').textContent+'|'+document.getElementById('banner').textContent");
  sh('cmd thermalservice override-status 3');
  await wait(1500);
  say(`hot: ${await flash()} ${await p.ask('return BombayApp.facts()')}`);
  check(JSON.parse(await p.ask('return BombayApp.facts()')).heat === 3, 'the game hears of the heat');
  sh('cmd thermalservice reset');

  // A drive.
  await p.press('btnStart');
  await wait(2500);
  shot('5-roads');
  await p.ask("const b=[...document.querySelectorAll('#mapList button')].find(b=>b.offsetParent&&!b.disabled);(b??document.querySelector('#maps .btn')).click()");
  await p.until("!document.getElementById('hud').classList.contains('is-hidden')", 60);
  await wait(9000);
  shot('6-drive');
  // Without a graphics chip a virtual phone draws a frame every few seconds, so the drive takes its time.
  const metres = "parseInt(document.getElementById('hudDist').textContent,10)";
  const drove = await p.until(`${metres}>=25`, 150);
  check(drove !== null, 'the ride drives', `${await p.ask(`return ${metres}`)} m`);
  const [w, h] = /(\d+)x(\d+)/.exec(sh('wm size').split('\n').at(-1)).slice(1).map(Number);
  sh(`input swipe ${w * 0.5} ${h * 0.6} ${w * 0.8} ${h * 0.6} 120`);
  await wait(1500);
  shot('7-steer');
  sh('input keyevent 3');
  await wait(3000);
  check(!front(), 'the home screen is up');
  const saved = api >= 24 ? sh(`run-as ${APP} cat shared_prefs/saves.xml | head -c 300`) : '';
  check(saved.includes('bombay-remains.save'), 'the save is kept by the app');
  start();
  await wait(2500);
  check(await p.shown('paused'), 'coming back finds the game paused');
  shot('8-paused');
  sh('input keyevent 4');
  check((await p.until("document.getElementById('paused').hidden", 20)) !== null, 'Back goes on with the drive');

  // On its side.
  sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1');
  await wait(3500);
  const fits = "(()=>{const c=[...document.querySelectorAll('canvas')].find((c)=>c.getClientRects().length);return Math.abs(c.width/c.height-innerWidth/innerHeight)<0.05})()";
  const drawn = await p.until(`${fits}&&await new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))`, 60);
  await wait(3000);
  shot('9-turned');
  check(drawn !== null, 'the picture fits the turned screen');
  check(await p.ask('return innerWidth>innerHeight') !== (w > h), 'the game turns with the phone');
  say(`safe area turned: ${await p.ask('return document.documentElement.style.cssText')}`);
  sh('settings put system user_rotation 0');
  await wait(1500);
  say(sh(`dumpsys meminfo ${APP} | grep -E "TOTAL PSS|TOTAL:|Graphics:" | head -3`));
  check(p.errors.length === 0, 'no errors in the page', p.errors.slice(0, 5).join(' / '));

  // Android closes the page behind the game's back.
  p.send('Page.crash');
  await wait(4000);
  p = await Page.open();
  check((await p.until("document.getElementById('loading').hidden", 180)) !== null && JSON.parse(await p.ask('return BombayApp.facts()')).crashed, 'the game gets up again after its page was closed');
  shot('10-again');

  // Closed and opened again: the story from here.
  sh(`am force-stop ${APP}`);
  start();
  p = await Page.open();
  await p.until("document.getElementById('loading').hidden", 180);
  await wait(2000);
  check(!(await p.shown('guide')), 'the save is there after a restart');
  await p.press('btnStory');
  await wait(9000);
  shot('11-story');
  check(p.errors.length === 0, 'no errors in the story', p.errors.slice(0, 5).join(' / '));

  const log = adb('logcat', '-d');
  writeFileSync(join(shots, 'logcat.txt'), log);
  const bad = log.split('\n').filter((l) => /FATAL EXCEPTION|ANR in com\.abhishek/.test(l));
  check(bad.length === 0, 'Android reports no crash of the app', bad.slice(0, 3).join(' / '));
};

const store = async () => {
  // The Play Store build, smaller and renamed inside: signed with a throwaway key, only to see it start.
  const apk = find(/release.*\.apk$/);
  const tools = join(process.env.ANDROID_HOME, 'build-tools');
  const latest = readdirSync(tools).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  const key = join(shots, 'throwaway.jks');
  execFileSync('keytool', ['-genkeypair', '-keystore', key, '-storepass', 'throwaway', '-alias', 'a', '-keyalg', 'RSA', '-validity', '2', '-dname', 'CN=Test'], { stdio: 'ignore' });
  execFileSync(join(tools, latest, 'apksigner'), ['sign', '--ks', key, '--ks-pass', 'pass:throwaway', '--out', '/tmp/release.apk', apk]);
  sh(`pm uninstall ${APP}`);
  adb('install', '/tmp/release.apk');
  start();
  await wait(45000);
  shot('12-release');
  check(front(), 'the Play Store build starts and stays up');
};

try {
  await main();
  await store();
} catch (e) {
  check(false, 'the run', String(e?.stack ?? e));
  try {
    shot('stopped-here');
    writeFileSync(join(shots, 'logcat.txt'), adb('logcat', '-d'));
  } catch {
    // The phone is gone.
  }
}
writeFileSync(join(shots, 'result.txt'), lines.join('\n'));
process.exit(failed ? 1 : 0);

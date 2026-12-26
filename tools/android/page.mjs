/** What the tests of the Android app share: the line to the phone (adb) and the one to the game's page. */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const adbBin = process.env.ADB ?? (process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, 'platform-tools/adb') : 'adb');
export const adb = (...a) => execFileSync(adbBin, a, { encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
export const sh = (cmd) => adb('shell', cmd);
export const screen = () => execFileSync(adbBin, ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 });
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * On a busy machine another app of the virtual device (its home screen, mostly) may stop answering, and
 * the system's window about it then lies over the game and takes every press. That app is closed.
 */
export const calm = (app) => {
  for (const [, other] of sh('dumpsys window windows | grep "Application Not Responding" || true').matchAll(/Application Not Responding: ([\w.]+)/g)) {
    if (other.startsWith(app)) continue;
    console.log(`(${other} had stopped answering and is closed)`);
    sh(`am force-stop ${other}`);
  }
};

/** A line to the page. */
export class Page {
  static async open(app, tries = 60) {
    for (let i = 0; i < tries; i++) {
      await wait(1000);
      try {
        const pid = sh(`pidof ${app}`).split(' ')[0];
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch('http://127.0.0.1:9222/json')).json();
        const at = list.find((p) => p.url.includes('index.html'));
        if (!at) continue;
        const page = new Page();
        page.app = app;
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
        // A page that Android has just closed is still in the list for a while, and never answers.
        const { error } = await page.send('Runtime.enable');
        if (!error) return page;
        page.ws.close();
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
  /** With a finger, not by script: whatever lies over the button gets the touch, as it would from the player. */
  async tap(id) {
    calm(this.app);
    const at = await this.middle(id);
    const dots = await this.ask('return devicePixelRatio');
    sh(`input tap ${Math.round(at.x * dots)} ${Math.round(at.y * dots)}`);
    await wait(700);
  }
  /** (Web views before Chromium 128 give the place without the zoom that panels have on tablets: src/core/where.ts.) */
  middle(id) {
    return this.ask(`const e=document.getElementById('${id}');const r=e.getBoundingClientRect();let k=1;if(!('currentCSSZoom' in e))for(let p=e;p;p=p.parentElement)k*=parseFloat(getComputedStyle(p).zoom)||1;return{x:(r.x+r.width/2)*k,y:(r.y+r.height/2)*k}`);
  }
  /** The same while another finger rests on the screen at `held`. */
  async tapBeside(id, held) {
    const at = { ...(await this.middle(id)), id: 2 };
    const thumb = { ...held, id: 1 };
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
    await wait(200);
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, at] });
    await wait(80);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [at] });
    await wait(500);
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(300);
  }
  shown(id) {
    return this.ask(`const e=document.getElementById('${id}');return !e.hidden&&e.getClientRects().length>0`);
  }
}

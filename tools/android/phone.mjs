/**
 * Plays a test copy of the game on a real phone, beside the game that is on it: finger on every button that
 * is needed in play, Story Mode on its side, and how smoothly each part runs. It changes no setting of the
 * phone and touches no other app.
 *   VITE_PROBE=1 npm run build:android && (cd android && ./gradlew assembleDebug -PbesideTheGame)
 *   ADB=<adb> node tools/android/phone.mjs <the debug apk> <folder for pictures> [touch,speed,films]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Page, adb, screen, sh, wait } from './page.mjs';

const [apk, shots, parts = 'films,touch,speed'] = process.argv.slice(2);
const APP = 'com.abhishekhegdekar.bombayremains.test';
mkdirSync(shots, { recursive: true });
const lines = [];
const say = (text) => {
  console.log(text);
  lines.push(text);
};
const check = (ok, what, more = '') => say(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${more}`}`);
const shot = (name) => writeFileSync(join(shots, `${name}.png`), screen());
const warm = () => sh('dumpsys battery | grep temperature').replace(/\D+/g, '') / 10;

adb('install', '-r', apk);
sh(`am start -W -n ${APP}/com.abhishekhegdekar.bombayremains.MainActivity`);
const p = await Page.open(APP);
say(`started in ${await p.until("document.getElementById('loading').hidden", 120)} s after the page opened`);
await p.ask("const s=pd.save;s.settings.guideSeen=true;s.tips=['tutorial','route','drive','foot'];document.getElementById('guide').hidden=true;document.getElementById('menu').hidden=false");
await wait(1500);
shot('menu');
say(await p.ask("const g=pd.gl.getContext();const i=g.getExtension('WEBGL_debug_renderer_info');return `${g.getParameter(i.UNMASKED_RENDERER_WEBGL)}, page ${innerWidth}x${innerHeight} @${devicePixelRatio}, safe area ${document.documentElement.style.cssText}`"));
say(await p.ask('return BombayApp.facts()'));

/** Past the films, cards and questions, to where the player has the controls. */
const intoPlay = async () => {
  for (let i = 0; i < 14; i++) {
    await wait(700);
    await p.ask("for(const s of ['#btnCineSkip','#btnRouteGo','#btnGuideGo']){const e=document.querySelector(s);if(e&&!e.closest('[hidden]'))e.click()}for(const e of document.querySelectorAll('button'))if(/^(Begin|Got it)$/.test(e.textContent.trim())&&e.offsetParent)e.click()");
  }
  await wait(3500);
};
const road = async (n) => {
  await p.ask("document.getElementById('btnStart').click()");
  await wait(800);
  await p.ask(`document.querySelectorAll('#mapList button')[${n}].click()`);
  await wait(9000);
};
const story = async (kind, layout = '') => {
  await p.ask(`for(const camp of ['north','south','coast']){const i=pd.nodes(camp).findIndex(n=>n.kind==='${kind}'&&(!'${layout}'||n.level?.layout==='${layout}'));if(i<0)continue;Object.assign(pd.save.campaign,{started:true,camp,node:0,quests:[],flags:[],crew:[],helpers:0});pd.story(i);return}`);
  await intoPlay();
};
const menu = async () => {
  await p.ask("document.getElementById('btnQuit').click()");
  await wait(2500);
};

/** Nobody steers, so the drive may be over by now: then a new one is started. */
const onTheRoad = async () => {
  if (!(await p.shown('over'))) return;
  await p.press('btnAgain');
  await wait(6000);
};
const buttons = async (where, view, thumb) => {
  for (const how of ['', ' with another finger held']) {
    const press = async (id) => { await onTheRoad(); return how ? p.tapBeside(id, await thumb()) : p.tap(id); };
    const was = await p.ask(`return pd.save.settings.${view}`);
    await press('btnView');
    check((await p.ask(`return pd.save.settings.${view}`)) !== was, `${where}: camera${how}`);
    await press('btnBook');
    check(await p.shown('book'), `${where}: quest book${how}`);
    if (await p.shown('book')) await p.tap('btnBookClose');
    await wait(3800);
    await press('btnPause');
    check(await p.shown('paused'), `${where}: pause${how}`);
    if (await p.shown('paused')) await p.tap('btnResume');
    await wait(3800);
  }
};

/** What keeps the player waiting: the page's own work, and each shader the graphics driver makes. */
const waits = async (what, go, done) => {
  await p.ask(`
    const gl=pd.gl.getContext();const ext=gl.getExtension('KHR_parallel_shader_compile');const w=window.__wait={t0:performance.now(),long:[],links:[],gaps:[]};
    if(!window.__link){window.__link=gl.linkProgram.bind(gl);new PerformanceObserver((l)=>{for(const e of l.getEntries())__wait.long.push([e.startTime,e.duration])}).observe({type:'longtask'})}
    gl.linkProgram=(pr)=>{const t=performance.now();const sizes=gl.getAttachedShaders(pr).map((s)=>gl.getShaderSource(s).length);const r=__link(pr);const me={at:t,call:performance.now()-t,sizes,ready:null};__wait.links.push(me);const look=()=>{if(!gl.isProgram(pr))return;if(gl.getProgramParameter(pr,ext?ext.COMPLETION_STATUS_KHR:gl.LINK_STATUS))me.ready=performance.now()-t;else setTimeout(look,20)};setTimeout(look,0);return r};
    let last=performance.now();const beat=()=>{const n=performance.now();if(n-last>250)w.gaps.push([Math.round(last-w.t0),Math.round(n-last)]);last=n;if(window.__wait===w)requestAnimationFrame(beat)};requestAnimationFrame(beat);${go}`);
  const secs = await p.until(done, 90);
  await wait(1500);
  const r = await p.ask("const w=__wait;const R=Math.round;return {long:w.long.filter((x)=>x[1]>150).map((x)=>[R(x[0]-w.t0),R(x[1])]),gaps:w.gaps,links:w.links.map((l)=>[R(l.at-w.t0),R(l.call),l.ready===null?null:R(l.ready),l.sizes.join('+')])}");
  const made = r.links.map((l) => l[2] ?? 1e9);
  say(`wait ${what}: ${secs} s; page busy ${JSON.stringify(r.long)}; no picture ${JSON.stringify(r.gaps)}; ${r.links.length} shaders, the slowest ready after ${made.length ? Math.max(...made) : 0} ms`);
  for (const l of [...r.links].sort((a, b) => (b[2] ?? 1e9) - (a[2] ?? 1e9)).slice(0, 6)) say(`     shader sent at ${l[0]} ms, call ${l[1]} ms, ready after ${l[2]} ms, letters ${l[3]}`);
};
if (parts.includes('films')) {
  const on = (kind) => `pd.film&&pd.film.current==='${kind}'&&pd.film.time>0.3&&!document.getElementById('cine').hidden`;
  await waits('New Game to the first film', "Object.assign(pd.save.campaign,{started:false,camp:null,node:0});pd.story(0)", on('prologue'));
  // Watched to its end, not skipped.
  await wait(3000);
  shot('film-1');
  await p.until('pd.film&&pd.film.current===\'prologue\'&&pd.film.time>pd.film.len-2', 90);
  await waits('from the end of the first film to the second', '', on('opening'));
  shot('film-2');
  await waits('from the second film to the bedroom', "document.getElementById('btnCineSkip').click()", "!document.getElementById('scene').hidden&&!pd.film");
  shot('bedroom');
  await menu();
}

if (parts.includes('touch')) {
  await road(0);
  shot('drive');
  await buttons('drive', 'driveView', () => p.middle('pedalGas'));
  await menu();
  await story('foot', 'flat');
  check(await p.ask('return innerWidth>innerHeight'), 'Story Mode is on its side');
  shot('foot');
  await buttons('on foot', 'footView', () => p.ask('return{x:innerWidth*0.18,y:innerHeight*0.7}'));
  // The stick: a real drag has to move him.
  const from = await p.ask('return{x:pd.foot.x,y:pd.foot.y}');
  const [x, y] = await p.ask('return[innerWidth*0.2*devicePixelRatio,innerHeight*0.6*devicePixelRatio].map(Math.round)');
  sh(`input swipe ${x} ${y} ${x + 160} ${y} 900`);
  const to = await p.ask('return{x:pd.foot.x,y:pd.foot.y}');
  check(Math.hypot(to.x - from.x, to.y - from.y) > 0.3, 'the stick walks him', `${Math.hypot(to.x - from.x, to.y - from.y).toFixed(1)} m`);
  shot('foot-after');
  await story('foot', 'pump');
  shot('pump');
  await story('scene');
  shot('scene');
  await story('drive');
  shot('story-drive');
  await menu();
  check((await p.ask('return innerWidth>innerHeight')) === false, 'the menu goes back to how the phone is held');
}

if (parts.includes('speed')) {
  const measure = async (what) => {
    const r = await p.ask(`
      const t=[];const js=[];await new Promise((done)=>{let n=0;const t0=performance.now();const f=(now)=>{t.push(now);if(performance.now()-t0<12000)requestAnimationFrame(f);else done()};requestAnimationFrame(f)});
      const d=t.slice(1).map((x,i)=>x-t[i]).sort((a,b)=>a-b);const at=(q)=>d[Math.floor(d.length*q)].toFixed(1);
      const c=pd.gl.domElement;
      return {fps:(1000*d.length/d.reduce((a,b)=>a+b,0)).toFixed(1),mid:at(0.5),p95:at(0.95),worst:at(0.999),slow:d.filter((x)=>x>25).length,size:c.width+'x'+c.height,calls:pd.gl.info.render.calls,tris:pd.gl.info.render.triangles,level:pd.save.settings.graphics+(pd.save.settings.ultra?'+ultra':'')}`);
    say(`speed ${what}: ${r.fps} fps, frame ${r.mid} ms, 95 % ${r.p95}, worst ${r.worst}, ${r.slow} slow, drawn ${r.size}, battery ${warm()} C`);
  };
  for (const level of ['Auto', 'Med', 'High']) {
    await p.ask(`document.getElementById('btnGfx${level}').click()`);
    await wait(1500);
    await road(0);
    await measure(`${level} drive in Mumbai`);
    shot(`speed-${level}-drive`);
    await menu();
    await story('foot', 'pump');
    await measure(`${level} on foot at the pump`);
    shot(`speed-${level}-pump`);
    await story('drive');
    await measure(`${level} story drive`);
    await menu();
  }
  await p.ask("document.getElementById('btnGfxAuto').click()");
}
check(p.errors.length === 0, 'no errors in the page', p.errors.slice(0, 5).join(' / '));
sh(`am force-stop ${APP}`);
writeFileSync(join(shots, 'result.txt'), lines.join('\n'));
process.exit(0);

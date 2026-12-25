/**
 * Draws the app's icon and the Play Store pictures from the game itself, so they never show anything the
 * game does not have. Needs the dev server (npm run dev) and Playwright's Chromium.
 *   node tools/android/store-art.mjs [http://localhost:5173/ [icons]]
 * Writes the icon layers into android/, the icon into apple/ (tools/apple/mac-icons.py makes the Mac's sizes from it), and the store's icon and banner into docs/play-store/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173/';
const RES = 'android/app/src/main/res/drawable-nodpi';
const STORE = 'docs/play-store';
mkdirSync(RES, { recursive: true });
mkdirSync(STORE, { recursive: true });
const put = (file, dataUrl) => writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await page.goto(url);
await page.waitForFunction(() => 'pd' in window && document.getElementById('loading').hidden, null, { timeout: 60000 });

// The icon: the family's SUV before the evening sun, and Mumbai's towers behind it.
const icon = await page.evaluate(async () => {
  const from = '/src/render3d/sceneRide.ts';
  const { SceneRide } = await import(/* @vite-ignore */ from);
  const three = /from "([^"]*three[^"]*)"/.exec(await (await fetch(from)).text())[1];
  const T = await import(/* @vite-ignore */ three);
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.setSize(1536, 1536, false);
  gl.setClearColor(0, 0);
  gl.toneMapping = T.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.25;
  const scene = new T.Scene();
  const ride = new SceneRide('rig', '#6b7440', new T.MeshLambertMaterial({ vertexColors: true }), { top: '#ffcf9a', low: '#ff9a5a', ground: '#3a2a2a' });
  ride.lamps(1);
  scene.add(ride.group, new T.HemisphereLight('#ffe0c0', '#5a3a4a', 2.3));
  const key = new T.DirectionalLight('#ffe8c8', 3.4);
  key.position.set(-4, 6, -7);
  const back = new T.DirectionalLight('#ffb27a', 1.6);
  back.position.set(6, 4, 4);
  scene.add(key, back);
  const mid = new T.Box3().setFromObject(ride.group).getCenter(new T.Vector3());
  const cam = new T.PerspectiveCamera(13.5, 1, 0.1, 100);
  const a = Math.PI + 0.42;
  cam.position.set(mid.x + Math.sin(a) * 17, mid.y + 1.7, mid.z + Math.cos(a) * 17);
  cam.lookAt(mid);
  gl.render(scene, cam);

  const S = 1024;
  const canvas = () => Object.assign(document.createElement('canvas'), { width: S, height: S });
  // Android shows the middle two thirds of a layer, cut to the phone's own shape.
  const backdrop = (c) => {
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#3b2358');
    sky.addColorStop(0.3, '#a8456a');
    sky.addColorStop(0.55, '#ff8a4a');
    sky.addColorStop(0.7, '#ffc46a');
    x.fillStyle = sky;
    x.fillRect(0, 0, S, S);
    const glow = x.createRadialGradient(512, 440, 120, 512, 440, 420);
    glow.addColorStop(0, 'rgba(255,236,170,0.95)');
    glow.addColorStop(1, 'rgba(255,200,110,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, S, S);
    x.fillStyle = '#ffeeb4';
    x.beginPath();
    x.arc(512, 440, 236, 0, 7);
    x.fill();
    x.fillStyle = '#6a3a6c';
    let at = 0;
    for (const [w, h] of [[70, 150], [46, 250], [64, 190], [38, 300], [72, 210], [40, 130], [54, 270], [44, 180], [80, 120], [60, 140], [48, 290], [66, 200], [36, 330], [58, 230], [70, 160], [50, 260], [62, 180], [66, 220]]) {
      x.fillRect(at, 690 - h, w, h);
      at += w + 1;
    }
    const road = x.createLinearGradient(0, 680, 0, S);
    road.addColorStop(0, '#4a2a4e');
    road.addColorStop(1, '#1a1020');
    x.fillStyle = road;
    x.fillRect(0, 680, S, S);
    return c;
  };
  const car = (c, size, cy) => {
    const x = c.getContext('2d');
    const shade = x.createRadialGradient(512, 0, 10, 512, 0, 290);
    shade.addColorStop(0, 'rgba(14,6,18,0.75)');
    shade.addColorStop(1, 'rgba(14,6,18,0)');
    x.save();
    x.translate(0, cy + size * 0.33);
    x.scale(1, 0.2);
    x.fillStyle = shade;
    x.fillRect(150, -300, 724, 600);
    x.restore();
    x.imageSmoothingQuality = 'high';
    x.drawImage(gl.domElement, 512 - size / 2, cy - size / 2, size, size);
    return c;
  };
  const shape = (c) => {
    const x = car(c, 650, 520).getContext('2d');
    const d = x.getImageData(0, 0, S, S);
    // One colour: the body solid, its dark parts let through, so grille, glass and wheels can be told apart.
    for (let i = 0; i < d.data.length; i += 4) {
      const light = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      d.data[i + 3] = d.data[i + 3] > 200 && light > 62 ? 255 : 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
    }
    x.putImageData(d, 0, 0);
    return c;
  };
  const sized = (c, n, cut = 0) => {
    const o = Object.assign(document.createElement('canvas'), { width: n, height: n });
    const x = o.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, cut, cut, S - 2 * cut, S - 2 * cut, 0, 0, n, n);
    return o.toDataURL('image/png');
  };
  return {
    back: sized(backdrop(canvas()), 432),
    front: sized(car(canvas(), 650, 520), 432),
    mono: sized(shape(canvas()), 432),
    store: sized(car(backdrop(canvas()), 650, 520), 512, 160),
    apple: sized(car(backdrop(canvas()), 650, 520), 1024, 160),
  };
});
put(`${RES}/ic_background.png`, icon.back);
put(`${RES}/ic_foreground.png`, icon.front);
put(`${RES}/ic_monochrome.png`, icon.mono);
put(`${STORE}/icon-512.png`, icon.store);
put('apple/App/Assets.xcassets/AppIcon.appiconset/icon-1024.png', icon.apple);
if (process.argv[3] === 'icons') process.exit(0);

// The banner (1024 x 500): the lookout from the main menu, with the name and nothing else over it.
await page.evaluate(() => {
  const s = window.pd.save.settings;
  s.gfxAuto = false;
  s.res = 100;
  window.pd.renderer.setQuality('high');
  document.getElementById('menu').hidden = false;
  document.getElementById('guide').hidden = true;
});
await page.addStyleTag({
  content: `.menu>*:not(.menu-panel),.menu-panel>*:not(.menu-title){display:none!important}
    .menu{background:linear-gradient(90deg,rgba(22,13,32,.62),rgba(22,13,32,.3) 36%,rgba(22,13,32,0) 56%)!important;grid-template-rows:1fr!important}
    .menu-panel{align-self:start!important;padding-top:54px!important;width:480px!important}
    .menu-title .mt-a{font-size:96px!important}.menu-title .mt-b{font-size:66px!important}`,
});
await page.waitForTimeout(9000);
await page.screenshot({ path: `${STORE}/feature-graphic-1024x500.png` });
await browser.close();

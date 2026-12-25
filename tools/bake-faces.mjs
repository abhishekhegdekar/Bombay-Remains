#!/usr/bin/env node
/**
 * Takes the pictures shown beside the words when somebody speaks: each person's own 3D body,
 * photographed from the chest up on a clear ground. Run it again after changing a named person's
 * look, their hair or the bodies, so the picture stays the person who stands in the scene.
 *
 * Writes src/assets/faces/<key>.webp, keys from portraitKey (src/ui/portraitKey.ts).
 * Run: npx vite --port 5180 & node tools/bake-faces.mjs [http://localhost:5180/]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'src/assets/faces');
const url = process.argv[2] ?? 'http://localhost:5180/';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.route('**/bake-faces.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>faces</title>' }));
await page.goto(new URL('bake-faces.html', url).href);

const shots = await page.evaluate(async () => {
  // Everyone holds the same pose, so the same looks give the same files.
  Math.random = () => 0;
  // The same three.js the game's own files get from the dev server.
  const src = await (await fetch('/src/render3d/rig.ts')).text();
  const THREE = await import(/from "([^"]*\/three\.js[^"]*)"/.exec(src)[1]);
  const { Figure } = await import('/src/render3d/rig.ts');
  const { Dog } = await import('/src/render3d/dogRig.ts');
  const { LOOKS } = await import('/src/render3d/familyLooks.ts');
  const { NAMED } = await import('/src/render3d/namedLooks.ts');
  const { portraitKey } = await import('/src/ui/portraitKey.ts');
  Figure.contactShadows = false;

  const SIZE = 192;
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.setSize(SIZE * 2, SIZE * 2, false);
  gl.setClearColor(0, 0);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff4e6', '#8a7a6c', 2.1));
  const key = new THREE.DirectionalLight('#ffe6c4', 2.6);
  key.position.set(-1.4, 1.6, 2.4);
  const rim = new THREE.DirectionalLight('#bcd4ff', 1.6);
  rim.position.set(1.8, 1.4, -1.6);
  scene.add(key, rim);
  const cam = new THREE.PerspectiveCamera(20, 1, 0.05, 20);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

  /** The picture of `root`, its frame `tall` metres high round a point `up` over the head joint. */
  const shoot = (root, head, tall, up, turn) => {
    scene.add(root);
    root.rotation.y = turn;
    root.updateMatrixWorld(true);
    const at = head.getWorldPosition(new THREE.Vector3());
    at.y += up;
    const far = tall / 2 / Math.tan((cam.fov * Math.PI) / 360);
    cam.position.set(at.x, at.y + tall * 0.05, at.z + far);
    cam.lookAt(at);
    gl.render(scene, cam);
    scene.remove(root);
    const small = document.createElement('canvas');
    small.width = small.height = SIZE;
    const g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(gl.domElement, 0, 0, SIZE, SIZE);
    return small.toDataURL('image/webp', 0.82).split(',')[1];
  };

  /** Joshi uncle speaks from behind his door and has no body in the game; this is how he looks. */
  const joshi = { skin: '#b07a54', hair: '#c8c4bc', hairStyle: 'side', top: '#e8e4da', topStyle: 'vest', legs: '#6a6a72', shoes: '#4a3322', extras: ['glasses', 'moustache'] };
  const people = { raj: LOOKS.raj, tanvi: LOOKS.tanvi, lara: LOOKS.lara, joshi };
  for (const [name, look] of Object.entries(NAMED)) people[portraitKey(name)] = look;
  const out = {};
  for (const [k, look] of Object.entries(people)) {
    const f = new Figure(look, mat, glow);
    f.setExpression('neutral', true);
    f.pose({ phase: 0, stride: 0, time: 0.6 });
    f.setBlink(0);
    const size = (look.height ?? 1) * (look.headScale ?? 1);
    out[k] = shoot(f.root, f.head, 0.44 * size, 0.045 * size, 0.08);
  }
  const dog = new Dog(mat);
  dog.pose(0, 0, 0.6, 0, 0, 1);
  out.sheru = shoot(dog.root, dog.head, 0.5, 0, 0.35);
  return out;
});
await browser.close();

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [k, b64] of Object.entries(shots)) {
  const buf = Buffer.from(b64, 'base64');
  total += buf.length;
  fs.writeFileSync(path.join(OUT, `${k}.webp`), buf);
}
console.log(`${Object.keys(shots).length} faces, ${(total / 1024).toFixed(0)} KB`);

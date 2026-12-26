/**
 * Plays the app for Mac, iPhone and iPad through a script and says what works. Needs a Mac, and a debug build.
 *   node tools/apple/play.mjs mac "<path>/Bombay Remains.app" <folder for pictures> [measure]
 *   node tools/apple/play.mjs "iPhone 17 Pro" "<path>/Bombay Remains.app" <folder for pictures>
 * With `profile` (and a game built with VITE_PROBE=1) it times each part of the picture in about a minute.
 * `pace` (same build) says how evenly pictures come, from nothing drawn to everything, in about a minute.
 * With `measure` it drives for minutes on High and Ultra and prints the frame rate instead.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , on = 'mac', app, shotsAt = 'shots', how] = process.argv;
const shots = resolve(shotsAt);
mkdirSync(shots, { recursive: true });
const script = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const ask = how === 'profile' || how === 'pace' ? { profile: { levels: ['high', 'ultra'], pace: how === 'pace' } } : how === 'measure' ? { measure: { levels: ['high', 'ultra'], rounds: Number(process.env.ROUNDS ?? 4), secs: Number(process.env.SECS ?? 60) } } : {};
const env = {
  BOMBAY_TEST: Buffer.from(`const ASK = ${JSON.stringify(ask)};\n${script('page.js').replace('/* PROFILE */', () => (ask.profile ? script('profile.js') : ''))}`).toString('base64'),
  ...(how ? { BOMBAY_FULL: '1' } : {}),
};
const id = 'com.abhishekhegdekar.bombayremains';
let run;
let udid;
if (on === 'mac') run = spawn(join(resolve(app), 'Contents/MacOS/Bombay Remains'), [], { env: { ...process.env, ...env } });
else {
  const sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8' });
  const all = Object.values(JSON.parse(sim('list', 'devices', 'available', '-j')).devices).flat();
  udid = all.filter((d) => d.name === on).at(-1)?.udid;
  if (!udid) throw new Error(`no ${on} here, only: ${[...new Set(all.map((d) => d.name))].join(', ')}`);
  try {
    sim('boot', udid);
  } catch {
    // Already on.
  }
  sim('bootstatus', udid, '-b');
  sim('install', udid, resolve(app));
  run = spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', udid, id], { env: { ...process.env, ...Object.fromEntries(Object.entries(env).map(([k, v]) => [`SIMCTL_CHILD_${k}`, v])) } });
}
let text = '';
let failed = 0;
let ended = false;
/** Pictures a busy simulator would not give. After two it is not asked again: each asking holds everything up for 20 seconds. */
let missed = 0;
const hear = (d) => {
  text += d;
  const lines = text.split(/\r?\n/);
  text = lines.pop();
  for (const line of lines) {
    if (!line.startsWith('BR> ')) continue;
    const shot = /^BR> SHOT (\S+)/.exec(line)?.[1];
    if (shot) {
      const file = join(shots, `${shot}.jpg`);
      if (on === 'mac') spawn('screencapture', ['-x', '-t', 'jpg', file]);
      else if (missed < 2) {
        try {
          execFileSync('xcrun', ['simctl', 'io', udid, 'screenshot', '--type=jpeg', file], { stdio: 'ignore', timeout: 20000 });
        } catch {
          missed++;
          console.log(`no picture of ${shot}`);
        }
      }
      continue;
    }
    console.log(line.slice(4));
    if (line.startsWith('BR> FAIL')) failed++;
    if (line.includes('THE END')) ended = true;
  }
};
run.stdout.on('data', hear);
run.stderr.on('data', (d) => /error|fault/i.test(d) && process.stderr.write(d.toString().slice(0, 400)));
const limit = setTimeout(() => run.kill(), (how === 'measure' ? 25 : 12) * 60000);
// (Not 'exit': its last lines may still be on their way then.)
run.on('close', () => {
  clearTimeout(limit);
  if (!ended) console.log('FAIL the test never came to its end');
  process.exit(failed || !ended ? 1 : 0);
});

/**
 * Makes the recorded sounds and spoken lines with ElevenLabs (development only; the game ships the
 * finished files in src/assets/audio and never talks to ElevenLabs).
 *
 *   NODE_USE_ENV_PROXY=1 node tools/audio-gen.mjs sfx|voice [--max <credits>] [--dry]
 *
 * The key comes from ELEVENLABS_API_KEY, or is added by the cloud environment's network secret.
 * Raw takes are kept in tools/.cache/audio, so a second run only makes what is missing or whose
 * words, direction or voice changed. Needs ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { DIRECTION, SOUNDS, VOICE } from './audio-script.mjs';

const API = 'https://api.elevenlabs.io/v1';
const RAW = 'tools/.cache/audio';
const OUT = 'src/assets/audio';
const what = process.argv[2];
const arg = (n) => (process.argv.includes(n) ? Number(process.argv[process.argv.indexOf(n) + 1]) : undefined);
const dry = process.argv.includes('--dry');
const max = arg('--max') ?? Infinity;
let spent = 0;

async function take(route, body) {
  const id = createHash('sha1').update(route + JSON.stringify(body)).digest('hex').slice(0, 16);
  const file = path.join(RAW, `${id}.mp3`);
  if (fs.existsSync(file)) return file;
  const res = await fetch(`${API}/${route}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY ?? 'network-secret', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  spent += Number(res.headers.get('character-cost') ?? 0);
  fs.mkdirSync(RAW, { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

const ff = (from, to, filters, rate, channels) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', from, '-af', filters, '-ac', String(channels), '-ar', '44100', '-b:a', rate, '-map_metadata', '-1', '-id3v2_version', '0', to]);
};
/** Cuts silence off both ends, keeping a breath. */
const TRIM = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.12,areverse';

async function sounds() {
  for (const [name, s] of Object.entries(SOUNDS)) {
    if (dry) { spent += s.sec * 20; continue; }
    if (spent >= max) break;
    const raw = await take('sound-generation', { text: s.text, duration_seconds: s.sec, prompt_influence: 0.5, loop: !!s.loop });
    // Loops keep every sample: their ends are made to meet.
    ff(raw, `${OUT}/${s.loop ? 'bed' : 'sfx'}/${name}.mp3`, s.loop ? 'loudnorm=I=-24:TP=-3' : `${TRIM},loudnorm=I=-17:TP=-2,afade=t=in:d=0.005`, s.loop ? '80k' : '64k', s.loop ? 2 : 1);
    console.log(name, spent);
  }
}

async function voices() {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  const { storyLines } = await vite.ssrLoadModule('/tools/audio-lines.ts');
  const { clipId, clipVoice } = await vite.ssrLoadModule('/src/audio/clipId.ts');
  const { moodOf } = await vite.ssrLoadModule('/src/systems/staging.ts');
  const lines = storyLines().filter((l) => VOICE[clipVoice(l)]);
  await vite.close();
  let made = 0;
  let i = 0;
  const work = async () => {
    while (i < lines.length && spent < max) {
      const l = lines[i++];
      const v = VOICE[clipVoice(l)];
      const how = DIRECTION[l.text] ?? v.mood?.[moodOf(l)] ?? '';
      // A direction either leads the line or is the whole line with its tags in place.
      const said = how.includes('|') ? how.replace('|', '') : `${how} ${l.text}`;
      const text = `${v.accent} ${said}`.trim();
      if (dry) { spent += text.length * 0.78; made++; continue; }
      const raw = await take(`text-to-speech/${v.id}`, { text, model_id: 'eleven_v3', voice_settings: { stability: v.stability ?? 0.5 } });
      ff(raw, `${OUT}/voice/${clipId(l)}.mp3`, `${v.filter ? `${v.filter},` : ''}${TRIM},loudnorm=I=-17:TP=-2`, '56k', 1);
      made++;
    }
  };
  // The free and Starter plans take two requests at a time.
  await Promise.all([work(), work()]);
  console.log(`${made} of ${lines.length} lines`);
}

try {
  await (what === 'sfx' ? sounds() : voices());
} finally {
  console.log(`credits this run: ${Math.round(spent)}`);
}

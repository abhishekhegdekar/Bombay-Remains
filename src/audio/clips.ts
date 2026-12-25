/**
 * Recorded sounds: the music, the effects and the background beds, made ready ahead of time by
 * tools/audio-library. Files load when they are first wanted, and an effect that is missing simply plays the sound made in code instead.
 */
const files = import.meta.glob('../assets/audio/**/*.{mp3,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urls = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/audio\//, '').replace(/\.(mp3|m4a)$/, ''), url]));

/** Names of every recording: `voice/raj-1a2b3c4d`, `sfx/zombie-groan-1`, `bed/camp`. */
export const clipNames = (): string[] => [...urls.keys()];
/** Whether any spoken lines are recorded; without them the story is read, over music and sounds. */
export const hasSpeech = clipNames().some((n) => n.startsWith('voice/'));
export const hasClip = (name: string): boolean => urls.has(name);

/** The one-file build carries its sounds inside the page, where fetch may be refused (file://). */
async function bytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.arrayBuffer();
  }
  return unpack(url);
}

function unpack(url: string): ArrayBuffer {
  // Newer browsers do this natively, at once; the loop costs a frame or two on a piece of music.
  const native = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (native) return native.call(Uint8Array, url.slice(url.indexOf(',') + 1)).buffer;
  const raw = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

const blobs = new Map<string, string>();
/**
 * An address an <audio> element can stream a recording from. In the one-file build that is a blob made
 * from the page's own copy, once: an element given the data itself would hold it all as text again.
 */
export function clipSource(name: string): string | null {
  const url = urls.get(name);
  if (!url?.startsWith('data:')) return url ?? null;
  let blob = blobs.get(name);
  if (!blob) {
    blob = URL.createObjectURL(new Blob([unpack(url)], { type: url.startsWith('data:audio/mpeg') ? 'audio/mpeg' : 'audio/mp4' }));
    blobs.set(name, blob);
  }
  return blob;
}

/** Spoken lines kept decoded; a line is about 0.5 MB in memory and is rarely heard twice. */
const KEEP_VOICES = 10;

export class Clips {
  private readonly got = new Map<string, AudioBuffer>();
  private readonly coming = new Map<string, Promise<AudioBuffer | null>>();

  /** The recording if it is ready to play this instant. */
  ready(name: string): AudioBuffer | null {
    return this.got.get(name) ?? null;
  }

  /** Fetches and decodes a recording once; null when there is none or it can't be read. */
  load(c: BaseAudioContext, name: string): Promise<AudioBuffer | null> {
    const have = this.got.get(name);
    if (have) return Promise.resolve(have);
    const url = urls.get(name);
    if (!url) return Promise.resolve(null);
    let p = this.coming.get(name);
    if (!p) {
      p = bytes(url)
        .then((b) => c.decodeAudioData(b))
        .then((buf) => {
          this.got.set(name, buf);
          this.trim();
          return buf;
        })
        .catch(() => null)
        .finally(() => this.coming.delete(name));
      this.coming.set(name, p);
    }
    return p;
  }

  private trim(): void {
    const voices = [...this.got.keys()].filter((k) => k.startsWith('voice/'));
    for (const k of voices.slice(0, Math.max(0, voices.length - KEEP_VOICES))) this.got.delete(k);
  }
}

/** A copy of `buf` whose end melts into its start over `sec` seconds, so it repeats without a seam. */
export function seamless(c: BaseAudioContext, buf: AudioBuffer, sec = 0.8): AudioBuffer {
  const x = Math.min(Math.floor(sec * buf.sampleRate), buf.length >> 2);
  const n = buf.length - x;
  const out = c.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const from = buf.getChannelData(ch);
    const to = out.getChannelData(ch);
    to.set(from.subarray(0, n));
    for (let i = 0; i < x; i++) {
      const k = (i / x) * (Math.PI / 2);
      to[i] = from[i]! * Math.sin(k) + from[n + i]! * Math.cos(k);
    }
  }
  return out;
}

"""Cuts and levels the recorded music and sound effects in src/assets/audio.

Everything comes from two public domain (CC0) collections on Hugging Face:
  music    Youmiel/FreePD-Data (the FreePD.com archive); music.json: file name -> [title, artist]
  effects  Fhrozen/FSD50k (FSD50K, clips from Freesound; only its CC0 ones are used);
           sounds.json: file name -> [[Freesound id, how to cut it], ...], one entry per take
           cut: start and len in seconds, or hits: take the nth separate sounds in the clip (footsteps)
           pitch: played at this speed (under 1 is lower and slower); dirt: driven this hard, for the dead
  beds     beds.json: file name -> seconds long, and its layers: [Freesound id, dB, {start, len, at}].
           A layer is repeated, its ends melted into each other, for the whole bed (or heard once, `at`
           some second), and the bed's own end melts into its beginning.

  python3 -I tools/audio-library/build.py LIBRARY [music|sfx|bed] [name ...]

LIBRARY holds the downloads, music/<title>.mp3 and clips/<Freesound id>.wav; what is missing is
fetched into it. Needs numpy, soundfile and ffmpeg.
"""
import json
import subprocess
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src/assets/audio'
RATE = 44100
LONGEST = 130  # seconds of one piece of music
FREEPD = 'https://huggingface.co/datasets/Youmiel/FreePD-Data/resolve/main'
LOUD = -20  # LUFS, every piece alike


def ffmpeg(*args, data=None):
    p = subprocess.run(['ffmpeg', '-nostdin' if data is None else '-hide_banner', '-v', 'info', '-y', *args],
                       input=data, stdin=subprocess.DEVNULL if data is None else None, capture_output=True, timeout=120)
    if p.returncode:
        raise RuntimeError(p.stderr.decode()[-400:])
    return p


def music(lib, name, title):
    src = lib / 'music' / f'{title}.mp3'
    said = ffmpeg('-i', str(src), '-t', str(LONGEST), '-af', 'loudnorm=print_format=json', '-f', 'null', '-').stderr.decode()
    m = json.loads(said[said.rindex('{'):said.rindex('}') + 1])
    # One steady change of level (never past -1.5 dB), so the playing keeps its louds and softs.
    gain = min(LOUD - float(m['input_i']), -1.5 - float(m['input_tp']))
    raw = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(src), '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], capture_output=True).stdout
    db = envelope(np.frombuffer(raw, np.float32), 800)
    # Skip a silent or barely heard start, so the music is there when the scene is.
    start = max(0, np.nonzero(db > -46 - gain)[0][0] / 10 - 0.3)
    length = np.nonzero(db > -60 - gain)[0][-1] / 10 + 0.5 - start
    end = min(length, LONGEST)
    fade = 6 if length > LONGEST else 1.5
    ffmpeg('-ss', str(start), '-i', str(src), '-t', str(end), '-af', f'volume={gain:.2f}dB,afade=t=in:d=0.3,afade=t=out:st={end - fade}:d={fade}', '-map', '0:a', '-map_metadata', '-1',
           '-ar', '44100', '-c:a', 'aac', '-b:a', '72k', '-movflags', '+faststart', str(OUT / 'music' / f'{name}.m4a'))
    return f'{name}: {end:.0f}s from {start:.1f}s {gain:+.1f} dB'


def envelope(s, n):
    k = len(s) // n
    return 20 * np.log10(np.sqrt((s[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-7)


def cuts(s, how):
    """The parts of a clip that are wanted, each starting just before its sound does."""
    n = RATE // 100
    db = envelope(s, n)
    top = db.max()
    length = int(how.get('len', 6) * RATE)
    if 'hits' in how:
        found, last = [], -99
        for i in range(1, len(db)):
            if db[i] > top - 16 and db[i] - db[max(0, i - 4)] > 7 and i - last > 18:
                found.append(i)
                last = i
        for h in how['hits']:
            if h < len(found):
                at = max(0, (found[h] - 2) * n)
                # Stop before the next one starts.
                end = (found[h + 1] - 3) * n if h + 1 < len(found) else len(s)
                yield s[at:min(at + length, max(end, at + n * 12))]
        return
    at = int(how.get('start', 0) * RATE)
    db = envelope(s[at:], n)
    loud = np.nonzero(db > db.max() - 32)[0]
    at += max(0, loud[0] - 1) * n
    tail = np.nonzero(db > db.max() - 48)[0]
    yield s[at:min(at + length, at + (tail[-1] + 3) * n)]


def sung(s, how):
    """A throat made bigger (pitch) and rougher (dirt)."""
    p = how.get('pitch', 1)
    if p != 1:
        s = np.interp(np.arange(int(len(s) / p)) * p, np.arange(len(s)), s)
    d = how.get('dirt', 0)
    if d:
        s = np.tanh(s / (abs(s).max() + 1e-6) * d)
    return s


def level(s):
    """Same loudness for every take: its loudest 50 ms at -15 dB, peaks kept under -1 dB."""
    s = s - s.mean()
    loud = envelope(s, RATE // 20).max() if len(s) > RATE // 10 else 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-7)
    s = s * 10 ** ((-15 - loud) / 20)
    s = np.where(abs(s) > 0.6, np.sign(s) * (0.6 + 0.29 * np.tanh((abs(s) - 0.6) / 0.29)), s)
    i, o = RATE // 500, min(len(s) // 4, int(RATE * (0.35 if len(s) > RATE * 2 else 0.05)))
    s[:i] *= np.linspace(0, 1, i)
    s[-o:] *= np.linspace(1, 0, o)
    return s


def clip(lib, name):
    """One Freesound recording, mono, from the library or fetched into it."""
    import soundfile as sf
    f = lib / f'clips/{name}.wav'
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        for part in ('dev', 'eval'):
            try:
                urllib.request.urlretrieve(f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{part}/{name}.wav', f)
                break
            except OSError:
                continue
    s, r = sf.read(f, dtype='float32', always_2d=True)
    s = s.mean(1)
    if r != RATE:
        s = np.interp(np.arange(int(len(s) * RATE / r)) / RATE, np.arange(len(s)) / r, s)
    return s


def save(s, out, rate):
    """Writes an mp3 whose decoded peaks stay under full scale: the encoder itself adds a little."""
    import soundfile as sf
    out.parent.mkdir(parents=True, exist_ok=True)
    for _ in range(5):
        ffmpeg('-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', str(out),
               data=s.astype('<f4').tobytes())
        top = abs(sf.read(out)[0]).max()
        if top < 0.97:
            return
        s = s * (0.95 / top)


def effects(lib, names):
    table = {k: v for k, v in json.loads((HERE / 'sounds.json').read_text()).items() if not names or k in names}

    def make(name):
        takes = []
        for src, *how in table[name]:
            how = how[0] if how else {}
            takes += [level(sung(c, how)) for c in cuts(clip(lib, src), how)]
        for i, s in enumerate(takes, 1):
            save(s, OUT / 'sfx' / f'{name}-{i}.mp3', '80k')
        return f'{name}: ' + ' '.join(f'{len(s) / RATE:.2f}s' for s in takes)

    with ThreadPoolExecutor(4) as pool:
        yield from pool.map(make, table)


def melt(s, n):
    """A loop: the last n samples melted into the first n (equal power)."""
    k = np.linspace(0, np.pi / 2, n)
    body = s[:-n].copy()
    body[:n] = body[:n] * np.sin(k) + s[-n:] * np.cos(k)
    return body


def beds(lib, names):
    for name, bed in json.loads((HERE / 'beds.json').read_text()).items():
        if names and name not in names:
            continue
        tail = RATE * 3
        total = bed['seconds'] * RATE + tail
        mix = np.zeros(total)
        for src, db, *how in bed['layers']:
            how = how[0] if how else {}
            s = clip(lib, src)
            a = int(how.get('start', 0) * RATE)
            s = s[a:a + int(how.get('len', 60) * RATE)]
            s = s - s.mean()
            loud = envelope(s, RATE // 10)
            s = s * 10 ** ((db - np.percentile(loud, 85)) / 20)
            # Bangs and knocks in a background would be heard coming round again: hold them down.
            s = np.where(abs(s) > 0.3, np.sign(s) * (0.3 + 0.1 * np.tanh((abs(s) - 0.3) / 0.1)), s)
            if 'at' in how:
                e = min(RATE // 2, len(s) // 3)
                s[:e] *= np.linspace(0, 1, e)
                s[-e:] *= np.linspace(1, 0, e)
                at = int(how['at'] * RATE)
                s = s[:total - at]
                mix[at:at + len(s)] += s
                continue
            one = melt(s, min(RATE * 2, len(s) // 4))
            mix += np.tile(one, total // len(one) + 1)[:total]
        out = melt(mix, tail)
        out *= 10 ** ((-24 - 20 * np.log10(np.sqrt((out ** 2).mean()))) / 20)
        save(np.clip(out, -0.9, 0.9), OUT / 'bed' / f'{name}.mp3', '64k')
        yield f'{name}: {len(out) / RATE:.0f}s'


def main():
    lib, what, names = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else 'all', set(sys.argv[3:])
    if what in ('all', 'music'):
        tracks = json.loads((HERE / 'music.json').read_text())
        archive = {}
        for kind in json.loads(urllib.request.urlopen(FREEPD.replace('/resolve/main', '/tree/main/music').replace('/datasets/', '/api/datasets/')).read()):
            for f in json.loads(urllib.request.urlopen(FREEPD.replace('/resolve/main', '/tree/main/').replace('/datasets/', '/api/datasets/') + kind['path']).read()):
                archive.setdefault(Path(f['path']).name, f['path'])
        (lib / 'music').mkdir(parents=True, exist_ok=True)
        for name, (title, _) in tracks.items():
            f = lib / 'music' / f'{title}.mp3'
            if (not names or name in names) and not f.exists():
                urllib.request.urlretrieve(f'{FREEPD}/{urllib.parse.quote(archive[f.name])}', f)
        with ThreadPoolExecutor(4) as pool:
            print('\n'.join(pool.map(lambda kv: music(lib, kv[0], kv[1][0]), [kv for kv in tracks.items() if not names or kv[0] in names])))
    if what in ('all', 'sfx'):
        for said in effects(lib, names):
            print(said)
    if what in ('all', 'bed'):
        for said in beds(lib, names):
            print(said)


if __name__ == '__main__':
    main()

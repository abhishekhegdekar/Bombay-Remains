"""Cuts and levels the recorded music and sound effects in src/assets/audio.

Everything comes from two public domain (CC0) collections on Hugging Face:
  music    Youmiel/FreePD-Data (the FreePD.com archive); music.json: file name -> [title, artist]
  effects  Atotti/fsd50k-cc0-Qwen3-Omni-captioned (FSD50K's CC0 clips, from Freesound);
           sounds.json: file name -> [[Freesound id, how to cut it], ...], one entry per take
           cut: start and len in seconds, or hits: take the nth separate sounds in the clip (footsteps)

  python3 -I tools/audio-library/build.py LIBRARY [music|sfx] [name ...]

LIBRARY holds the downloads: music/<title>.mp3, fsd/<n>.parquet, and fsd/index.json, a list of
[parquet number, row group, row, Freesound id]. Needs numpy, soundfile, pyarrow and ffmpeg.
"""
import io
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src/assets/audio'
RATE = 44100
LONGEST = 175  # seconds of one piece of music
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
           '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', str(OUT / 'music' / f'{name}.mp3'))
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


def effects(lib, names):
    import pyarrow.parquet as pq
    import soundfile as sf
    table = {k: v for k, v in json.loads((HERE / 'sounds.json').read_text()).items() if not names or k in names}
    where = {x[3]: x[:3] for x in json.loads((lib / 'fsd/index.json').read_text())}

    def clip(name):
        takes = []
        for src, *how in table[name]:
            f, group, row = where[src]
            b = pq.ParquetFile(lib / f'fsd/{f}.parquet').read_row_group(group, columns=['audio']).column(0)[row].as_py()
            s, r = sf.read(io.BytesIO(b['bytes'] if isinstance(b, dict) else b), dtype='float32', always_2d=True)
            s = s.mean(1)
            if r != RATE:
                s = np.interp(np.arange(int(len(s) * RATE / r)) / RATE, np.arange(len(s)) / r, s)
            takes += [level(c) for c in cuts(s, how[0] if how else {})]
        for i, s in enumerate(takes, 1):
            out = OUT / 'sfx' / f'{name}-{i}.mp3'
            out.parent.mkdir(parents=True, exist_ok=True)
            ffmpeg('-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', str(out),
                   data=s.astype('<f4').tobytes())
        return f'{name}: ' + ' '.join(f'{len(s) / RATE:.2f}s' for s in takes)

    with ThreadPoolExecutor(4) as pool:
        yield from pool.map(clip, table)


def main():
    lib, what, names = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else 'all', set(sys.argv[3:])
    if what in ('all', 'music'):
        tracks = json.loads((HERE / 'music.json').read_text())
        with ThreadPoolExecutor(4) as pool:
            print('\n'.join(pool.map(lambda kv: music(lib, kv[0], kv[1][0]), [kv for kv in tracks.items() if not names or kv[0] in names])))
    if what in ('all', 'sfx'):
        for said in effects(lib, names):
            print(said)


if __name__ == '__main__':
    main()

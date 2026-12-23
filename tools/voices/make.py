"""
Records the story's spoken lines into src/assets/audio/voice, free and on this machine. Run from the
project's root; only lines that are new, reworded or recast are made again (made.json remembers).

    pip install kokoro-onnx soundfile      # and ffmpeg
    # kokoro-v1.0.onnx and voices-v1.0.bin from the model-files-v1.0 release of thewh1teagle/kokoro-onnx
    python tools/voices/make.py --model <folder with both> [--only raj,lara] [--list]
"""
import argparse
import hashlib
import json
import subprocess
from multiprocessing import Pool
from pathlib import Path

from cast import CARE, CAST, MOOD
from speak import RATE, Speaker

OUT = Path('src/assets/audio/voice')
MADE = Path('tools/voices/made.json')
speaker = None


def start(model):
    global speaker
    speaker = Speaker(f'{model}/kokoro-v1.0.onnx', f'{model}/voices-v1.0.bin')


def plan(line):
    c = CAST[line['who']]
    quick, lift = MOOD[line['mood']]
    care = line['text'] in CARE
    if care:
        quick *= 0.86
    return {'text': line['text'], 'sounds': speaker.sounds(line['text'], 'light' if care and c['accent'] == 'full' else c['accent']), 'mix': c['mix'], 'size': round(c['size'] * lift, 3), 'pace': round(c['pace'] * quick, 3)}


def record(line):
    p = plan(line)
    mark = hashlib.sha1(json.dumps(p, sort_keys=True).encode()).hexdigest()[:12]
    to = OUT / f"{line['id']}.mp3"
    if line.get('mark') == mark and to.exists():
        return line['id'], mark, False
    s, _ = speaker.k.create(p['sounds'], voice=speaker.voice(p['mix']), speed=p['pace'], is_phonemes=True)
    # Size: played faster or slower, which moves pitch and throat together, then put back to its own pace.
    size = p['size']
    steps = f'asetrate={round(RATE * size)},atempo={1 / size:.4f},aresample={RATE},' if abs(size - 1) > 0.005 else ''
    trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-af', f'{steps}{trim},loudnorm=I=-17:TP=-2', '-ar', str(RATE), '-ac', '1', '-b:a', '40k', '-map_metadata', '-1', '-id3v2_version', '0', str(to)],
                   input=s.astype('<f4').tobytes(), check=True)
    return line['id'], mark, True


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--model', required=True)
    a.add_argument('--only', default='')
    a.add_argument('--jobs', type=int, default=4)
    a.add_argument('--list', action='store_true')
    a = a.parse_args()
    lines = json.loads(subprocess.run(['node', 'tools/voices/lines.mjs'], capture_output=True, check=True, text=True).stdout)
    missing = sorted({x['who'] for x in lines} - set(CAST))
    if missing:
        raise SystemExit(f'No voice in cast.py for: {", ".join(missing)}')
    made = json.loads(MADE.read_text()) if MADE.exists() else {}
    if a.list:
        return print(sum(x['id'] not in made for x in lines), 'of', len(lines), 'lines to record')
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(filter(None, a.only.split(',')))
    todo = [{**x, 'mark': made.get(x['id'])} for x in lines if not only or x['who'] in only]
    # A line from everyone first, so the cast can be heard early.
    nth = {}
    for x in todo:
        x['nth'] = nth[x['who']] = nth.get(x['who'], 0) + 1
    todo.sort(key=lambda x: x['nth'] > 1)
    new = 0
    with Pool(a.jobs, start, (a.model,)) as pool:
        for i, (key, mark, fresh) in enumerate(pool.imap_unordered(record, todo, 4), 1):
            made[key] = mark
            new += fresh
            if i % 10 == 0:
                MADE.write_text(json.dumps(made, indent=0, sort_keys=True) + '\n')
                print(i, 'of', len(todo), flush=True)
    # Lines no longer in the story take their recordings with them.
    wanted = {x['id'] for x in lines}
    for f in OUT.glob('*.mp3'):
        if f.stem not in wanted:
            f.unlink()
    MADE.write_text(json.dumps({k: m for k, m in sorted(made.items()) if k in wanted}, indent=0) + '\n')
    print(new, 'recorded,', len(todo) - new, 'kept')


if __name__ == '__main__':
    main()

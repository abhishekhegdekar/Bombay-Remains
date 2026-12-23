"""
Listens to the recorded lines with a local speech recogniser and lists those it did not hear as
written, worst first. Names come back spelt oddly, so a line is only suspect when much of it is off.

    pip install sherpa-onnx soundfile
    # sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 from the asr-models release of k2-fsa/sherpa-onnx
    python tools/voices/check.py --asr <its folder> [--only raj,lara] [--below 0.8]
"""
import argparse
import difflib
import json
import re
import subprocess
from multiprocessing import Pool

import numpy as np

ears = None


def start(d):
    import sherpa_onnx
    global ears
    ears = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f'{d}/encoder.int8.onnx', decoder=f'{d}/decoder.int8.onnx', joiner=f'{d}/joiner.int8.onnx',
                                                         tokens=f'{d}/tokens.txt', model_type='nemo_transducer', num_threads=1)


def plain(s):
    return re.sub(r'[^a-z0-9]', '', s.lower().replace('’', "'"))


def hear(line):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f"src/assets/audio/voice/{line['id']}.mp3", '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
    s = np.frombuffer(raw, np.float32)
    st = ears.create_stream()
    st.accept_waveform(16000, np.concatenate([np.zeros(4000, np.float32), s, np.zeros(8000, np.float32)]))
    ears.decode_stream(st)
    got = st.result.text.strip()
    # Letters, not words: "ghat" heard as "got" is the recogniser's trouble, a dropped word is ours.
    return {**line, 'got': got, 'match': round(difflib.SequenceMatcher(None, plain(line['text']), plain(got), False).ratio(), 2), 'seconds': round(len(s) / 16000, 2)}


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--asr', required=True)
    a.add_argument('--only', default='')
    a.add_argument('--below', type=float, default=0.8)
    a.add_argument('--jobs', type=int, default=4)
    a.add_argument('--text', default='', help='only lines matching this pattern')
    a.add_argument('--json')
    a = a.parse_args()
    lines = json.loads(subprocess.run(['node', 'tools/voices/lines.mjs'], capture_output=True, check=True, text=True).stdout)
    made = json.load(open('tools/voices/made.json'))
    only = set(filter(None, a.only.split(',')))
    lines = [x for x in lines if x['id'] in made and (not only or x['who'] in only) and re.search(a.text, x['text'])]
    with Pool(a.jobs, start, (a.asr,)) as pool:
        heard = sorted(pool.imap_unordered(hear, lines, 4), key=lambda x: x['match'])
    if a.json:
        json.dump(heard, open(a.json, 'w'), ensure_ascii=False, indent=1)
    for x in heard:
        if x['match'] < a.below:
            print(x['match'], x['who'], '|', x['text'], '|', x['got'])
    print(sum(x['match'] < a.below for x in heard), 'suspect of', len(heard), '·', round(sum(x['seconds'] for x in heard) / 60, 1), 'minutes')


if __name__ == '__main__':
    main()

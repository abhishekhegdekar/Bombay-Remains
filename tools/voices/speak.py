"""
Words to sound for the story's lines, with Kokoro-82M (Apache 2.0) running on this machine: free, no
account, no key. The model is trained on Indian speakers as well as English ones, so the lines are
turned into sounds the way an Indian speaker of English says them (see `accent`), names are read in
their own language (see lexicon.py), and an Indian voice reads the result.
"""
import re

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

from lexicon import SAY, WORDS

RATE = 24000

# Long pure vowels for the English glides, one sound for V, and (unless `light`) T and D with the tongue
# further back. W and TH stay English: changed too, they turned words into others ("watch", "botch").
VOWELS = [('əʊ', 'oː'), ('oʊ', 'oː'), ('eɪ', 'eː'), ('eə', 'eː'), ('v', 'ʋ')]
FULL = [('tʃ', 'ʧ'), ('dʒ', 'ʤ'), ('t', 'ʈ'), ('d', 'ɖ')]


class Speaker:
    def __init__(self, model: str, voices: str):
        # One thread each: make.py runs a speaker on every core, which is quicker than sharing them.
        o = ort.SessionOptions()
        o.intra_op_num_threads = 1
        self.k = Kokoro.from_session(ort.InferenceSession(model, o, providers=['CPUExecutionProvider']), voices)

    def voice(self, mix: dict) -> np.ndarray:
        total = sum(mix.values())
        return sum(self.k.voices[n] * (w / total) for n, w in mix.items()).astype(np.float32)

    def sounds(self, text: str, accent: str = 'full') -> str:
        """The line as phonemes: names through Hindi, the rest through English with the accent laid on."""
        for a, b in SAY:
            text = re.sub(a, b, text)
        text = text.replace('’', "'").replace('…', '... ').replace('“', '').replace('”', '').replace('"', '').replace(' ', ' ')
        out = []
        for part in re.split(r"([A-Za-z]+(?:'s)?)", text):
            base = part[:-2] if part.endswith("'s") else part
            hindi = WORDS.get(base) or WORDS.get(base.lower()) if part.isascii() else None
            if hindi:
                p = hindi.strip('/') if hindi[0] == '/' else self.k.tokenizer.phonemize(hindi, 'hi').strip()
                out.append(('hi', p + ('z' if base != part else '')))
            elif out and out[-1][0] == 'en':
                out[-1] = ('en', out[-1][1] + part)
            else:
                out.append(('en', part))
        done = ''
        for lang, p in out:
            if lang == 'en':
                # Spaces at the seams matter: phonemize() trims them.
                lead, tail = p[:1].isspace(), p[-1:].isspace()
                q = self.k.tokenizer.phonemize(p, 'en-gb').strip() if re.search(r'[A-Za-z0-9]', p) else p.strip()
                for a, b in {'none': [], 'light': VOWELS, 'full': VOWELS + FULL}[accent]:
                    q = q.replace(a, b)
                p = (' ' if lead else '') + q + (' ' if tail else '')
            done += p
        done = done.replace('tʃ', 'ʧ').replace('dʒ', 'ʤ')
        return re.sub(r'\s+', ' ', re.sub(r'\s+([,.!?;:])', r'\1', done)).strip()

    def say(self, text: str, mix: dict, speed: float, accent: str = 'full') -> np.ndarray:
        s, rate = self.k.create(self.sounds(text, accent), voice=self.voice(mix), speed=speed, is_phonemes=True)
        assert rate == RATE
        return s

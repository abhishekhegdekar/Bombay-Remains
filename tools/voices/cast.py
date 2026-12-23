"""
Who speaks with which voice. Each is a blend of Kokoro's speakers (mostly its four Indian ones, so
the accent holds), `size` makes the speaker larger (below 1) or smaller, as a child is (above 1),
and `pace` is how fast they talk. `accent`: full, light or none (see speak.py).
"""


def v(mix, size=1.0, pace=1.0, accent='full'):
    return {'mix': mix, 'size': size, 'pace': pace, 'accent': accent}


CAST = {
    'raj': v({'hm_omega': 1}, 0.97, 1.05),
    'tanvi': v({'hf_beta': 3, 'af_heart': 1}, 1.0, 0.98),
    'lara': v({'hf_alpha': 2, 'af_sky': 1}, 1.17, 1.02),
    'narrator': v({'hm_psi': 2, 'bm_george': 1}, 0.92, 0.95, 'light'),
    'kavita': v({'hf_beta': 1, 'bf_emma': 1}, 0.94, 1.04, 'light'),
    'alert': v({'bf_isabella': 1}, 1.0, 0.95, 'none'),
    'radio-voice': v({'hm_omega': 1, 'bm_daniel': 1}, 1.0, 1.05),
    # Men of the road and the camp.
    'anwar': v({'hm_psi': 2, 'am_michael': 1}, 0.95, 1.05),
    'vikram-kale': v({'hm_omega': 2, 'am_onyx': 2}, 0.89, 0.92),
    'conductor-kamble': v({'hm_psi': 2, 'am_puck': 1}, 1.02, 1.08),
    'sakharam': v({'hm_omega': 2, 'bm_lewis': 1}, 0.93, 0.88),
    'patil-kaka': v({'hm_psi': 2, 'am_santa': 1}, 0.91, 0.88),
    'mr-pinto': v({'hm_psi': 1, 'bm_fable': 1}, 0.97, 0.93, 'light'),
    'sergeant-bhosale': v({'hm_omega': 2, 'am_fenrir': 1}, 0.93, 1.05),
    'pujari-kulkarni': v({'hm_omega': 1, 'pm_santa': 1}, 0.96, 0.88),
    'subedar-rathod': v({'hm_psi': 1, 'bm_lewis': 1}, 0.88, 0.9),
    'ramdas': v({'hm_omega': 2, 'am_liam': 1}, 1.04, 1.02),
    'vastad-mane': v({'hm_omega': 1, 'am_adam': 1}, 0.79, 0.88),
    'ganpat-the-fisherman': v({'hm_psi': 2, 'im_nicola': 1}, 0.94, 0.95),
    'nair': v({'hm_psi': 2, 'am_echo': 1}, 0.93, 1.0),
    'keeper-d-souza': v({'hm_psi': 1, 'em_alex': 1}, 0.88, 0.85, 'light'),
    'joseph': v({'hm_omega': 1, 'am_eric': 1}, 1.0, 1.0, 'light'),
    'havaldar-more': v({'hm_psi': 2, 'am_fenrir': 1}, 0.9, 1.04),
    'naik-pawar': v({'hm_omega': 2, 'am_puck': 1}, 1.05, 1.08),
    'bhau': v({'hm_omega': 2, 'im_nicola': 1}, 1.0, 1.0),
    'joshi-uncle': v({'hm_psi': 1, 'bm_lewis': 1}, 0.95, 0.88),
    'nana': v({'hm_omega': 1, 'am_santa': 1}, 0.96, 0.82),
    'imran': v({'hm_omega': 2, 'am_liam': 1}, 1.08, 1.06),
    'kabir': v({'hm_psi': 2, 'am_liam': 1}, 1.03, 1.0),
    'baban-kaka': v({'hm_omega': 2, 'im_nicola': 1}, 0.87, 0.86),
    'khalil-chacha': v({'hm_psi': 2, 'pm_alex': 1}, 0.93, 0.92),
    # Women.
    'latha': v({'hf_alpha': 2, 'af_kore': 1}, 0.96, 0.98),
    'dr-meera': v({'hf_beta': 2, 'bf_emma': 1}, 1.0, 1.05, 'light'),
    'dr-farah': v({'hf_alpha': 2, 'bf_isabella': 1}, 0.95, 1.0, 'light'),
    'priya': v({'hf_beta': 2, 'af_nova': 1}, 1.08, 1.08),
    'sonali': v({'hf_alpha': 2, 'af_bella': 1}, 1.03, 1.05),
    'aaji': v({'hf_beta': 2, 'bf_lily': 1}, 0.92, 0.82),
    'shalini': v({'hf_alpha': 3, 'af_sarah': 1}, 0.99, 0.98),
    'sister-agnes': v({'hf_beta': 1, 'bf_alice': 1}, 0.95, 0.9, 'light'),
    'dona-philomena': v({'hf_alpha': 1, 'pf_dora': 1}, 0.9, 0.82, 'light'),
    'desai-aunty': v({'hf_beta': 2, 'if_sara': 1}, 0.94, 0.86),
    'rekha': v({'hf_beta': 3, 'af_aoede': 1}, 0.96, 1.04),
    'sana': v({'hf_alpha': 2, 'af_jessica': 1}, 1.06, 1.05),
    'patil-kaki': v({'hf_alpha': 2, 'ef_dora': 1}, 0.91, 0.85),
    'kashibai': v({'hf_beta': 2, 'ef_dora': 1}, 0.9, 0.8),
    'nalini-miss': v({'hf_beta': 2, 'bf_alice': 1}, 1.03, 0.96),
    'asmita': v({'hf_alpha': 2, 'af_nova': 1}, 1.1, 1.03),
    'sunita': v({'hf_beta': 2, 'ff_siwis': 1}, 1.0, 1.0),
    'their-mother': v({'hf_alpha': 3, 'ff_siwis': 1}, 0.97, 0.94),
    # Children.
    'om': v({'hf_beta': 2, 'am_liam': 1}, 1.36, 1.02),
    'rohan': v({'hf_beta': 2, 'af_sky': 1}, 1.3, 0.96),
    'veer': v({'hf_beta': 2, 'af_nicole': 0.4, 'am_puck': 0.6}, 1.38, 0.98),
    'mohit': v({'hf_alpha': 1, 'am_liam': 1}, 1.45, 1.02),
    'meenu': v({'hf_alpha': 2, 'af_jessica': 1}, 1.28, 1.0),
    'nandu': v({'hf_beta': 1, 'am_puck': 1}, 1.52, 1.0),
    'tara': v({'hf_alpha': 3, 'af_nova': 1}, 1.32, 0.96),
    'chotu': v({'hf_beta': 3, 'am_echo': 1}, 1.32, 1.04),
    'aarav': v({'hf_alpha': 2, 'am_puck': 1}, 1.24, 1.0),
}

# How the moment changes pace and pitch: faster and a shade higher when tense, slower and lower when sad.
# The Indian speakers read quickly, so calm is a little under their own pace.
MOOD = {'calm': (0.93, 1.0), 'tense': (1.03, 1.03), 'sad': (0.82, 0.98), 'warm': (0.89, 1.01)}

# Lines the recogniser misheard at the usual pace (check.py): said a little slower and plainer.
CARE = {
    'Front is shut!',
    'SUPPER!',
    'That jeep last ran in 1999.',
    'Shut! It is shut!',
    'They got off, beta.',
    '…thirteen. Fourteen. They want to know who was up there. They have been calling you “the Light”.',
    'Papa, stop it!',
    'The sea is safe?',
    'One more! Behind you, by the weights!',
    'One. My knees thank you.',
    'You know the coast?',
    'Is my mother in your car?',
    'Ten.',
    'Is Desai aunty going to be all right?',
    'A flare. That is the camp. Raj, that is Camp Tapi!',
    'The horn stopped. Raj, the horn stopped!',
    'She sang that for us at the club in 1955. I wore green.',
    'Raj, they are on the steps!',
}

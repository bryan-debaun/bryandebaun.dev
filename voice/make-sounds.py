"""Makes the two sounds eSpeak NG has no recording of: the click (ǀ) and the g with the breath drawn in (ʄ).

Run: python3 make-sounds.py <folder>  ->  click.wav and ingressive.wav, 22,050 Hz, 16-bit mono
"""
import math, random, struct, sys, wave

RATE = 22050
random.seed(1)


def resonate(samples, freq, width):
    """One resonance of the mouth: a two-pole filter at `freq` Hz, `width` Hz wide."""
    r = math.exp(-math.pi * width / RATE)
    a, b = 2 * r * math.cos(2 * math.pi * freq / RATE), -r * r
    y1 = y2 = 0.0
    out = []
    for x in samples:
        y = x + a * y1 + b * y2
        out.append(y)
        y1, y2 = y, y1
    top = max(abs(v) for v in out)
    return [v / top for v in out]


def save(path, samples, peak):
    top = max(abs(v) for v in samples)
    with wave.open(path, 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
        f.writeframes(b''.join(struct.pack('<h', round(v / top * peak * 32767)) for v in samples))


def click():
    """The "tsk" of disapproval: suction lets go behind the teeth, so a sharp pop, then a short hiss."""
    n = int(0.060 * RATE)
    hiss = [random.uniform(-1, 1) * (1.0 if i < 40 else 0.5 * math.exp(-(i - 40) / (0.011 * RATE))) for i in range(n)]
    low, mid, high = resonate(hiss, 2100, 500), resonate(hiss, 4300, 900), resonate(hiss, 7200, 1600)
    return [0.35 * a + 0.8 * b + 0.6 * c for a, b, c in zip(low, mid, high)]


def ingressive():
    """Voicing that swells behind a closed mouth while the throat drops, then a soft release with almost no burst."""
    n, release = int(0.095 * RATE), int(0.085 * RATE)
    phase, out = 0.0, []
    for i in range(n):
        t = i / release
        phase += 2 * math.pi * (118 - 18 * min(t, 1)) / RATE
        swell = math.exp(2.6 * (min(t, 1) - 1)) * (1 if i < release else 1 - (i - release) / (n - release) * 0.6)
        out.append(swell * sum(math.sin(k * phase) / k ** 1.7 for k in range(1, 9)))
    body, palate = resonate(out, 260, 120), resonate(out, 2200, 300)
    return [a + (0.02 if i < release else 0.12) * b for i, (a, b) in enumerate(zip(body, palate))]


save(sys.argv[1] + '/click.wav', click(), 0.85)
save(sys.argv[1] + '/ingressive.wav', ingressive(), 0.35)

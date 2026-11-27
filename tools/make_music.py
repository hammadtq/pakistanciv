"""Original 30 s music bed for the trailer, synthesised from scratch (no samples, nothing licensed).
Usage: python tools/make_music.py out.wav"""
import sys, wave
import numpy as np
SR, DUR = 48000, 30.0
n = int(SR * DUR); t = np.arange(n) / SR
rng = np.random.default_rng(7)
f = lambda m: 440.0 * 2 ** ((m - 69) / 12)
BEAT = 0.75                                    # 80 bpm
CHORDS = [(50, [62, 65, 69, 72]), (46, [62, 65, 70, 74]), (53, [60, 65, 69, 72]), (48, [60, 64, 67, 72]), (50, [62, 65, 69, 74])]  # Dm7 Bb F C Dm
L = np.zeros(n); R = np.zeros(n)

def env(start, dur, a, r):
    e = np.zeros(n); i0 = int(start * SR); i1 = min(n, int((start + dur) * SR)); j0 = max(0, i0); x = (np.arange(j0, i1) - i0) / SR
    e[j0:i1] = np.minimum(1, x / a) * np.minimum(1, (dur - x) / r); return np.clip(e, 0, 1)

def pad(freq, start, dur, amp, pan):
    global L, R
    e = env(start, dur, 1.6, 2.2) * amp; s = np.zeros(n)
    for det in (-0.0035, 0, 0.004):
        for h, a in ((1, 1), (2, 0.42), (3, 0.2), (4, 0.09), (5, 0.04)):
            s += a * np.sin(2 * np.pi * freq * h * (1 + det) * t + rng.uniform(0, 6.28))
    s *= e * (1 + 0.12 * np.sin(2 * np.pi * 0.23 * t + pan * 3))
    L += s * (0.5 - pan * 0.35); R += s * (0.5 + pan * 0.35)

def pluck(freq, start, amp, pan):
    global L, R
    i0 = int(start * SR); m = min(n - i0, int(1.6 * SR))
    if m <= 0: return
    x = np.arange(m) / SR
    s = (np.sin(2 * np.pi * freq * x) + 0.35 * np.sin(2 * np.pi * freq * 2 * x) * np.exp(-x * 9) + 0.15 * np.sin(2 * np.pi * freq * 3 * x) * np.exp(-x * 14)) * np.exp(-x * 3.4) * np.minimum(1, x / 0.004) * amp
    L[i0:i0 + m] += s * (0.5 - pan * 0.4); R[i0:i0 + m] += s * (0.5 + pan * 0.4)

def drum(start, amp):
    global L, R
    i0 = int(start * SR); m = min(n - i0, int(0.7 * SR))
    if m <= 0: return
    x = np.arange(m) / SR; ph = 2 * np.pi * (46 * x + (95 - 46) * (1 - np.exp(-x * 22)) / 22)
    s = np.sin(ph) * np.exp(-x * 6.5) * amp + rng.normal(0, 1, m) * np.exp(-x * 60) * amp * 0.08
    L[i0:i0 + m] += s; R[i0:i0 + m] += s

for ci, (root, notes) in enumerate(CHORDS):
    st = ci * 6.0
    pad(f(root - 12), st - 0.4, 7.2, 0.20, 0)                        # bass drone
    pad(f(root), st - 0.4, 7.2, 0.10, 0)
    for j, m in enumerate(notes):
        pad(f(m), st - 0.6, 7.6, 0.055, (j - 1.5) / 1.5)
    if st >= 0:                                                    # arpeggio and pulse enter with the first map shot
        pat = [0, 2, 1, 3, 2, 1, 3, 2]
        for k in range(16):
            ts = st + k * BEAT / 2
            if ts < 3.6 or ts > 27.9: continue
            pluck(f(notes[pat[k % 8]] + (12 if k % 8 in (3, 6) else 0)), ts, 0.16 if k % 2 == 0 else 0.11, ((k % 4) - 1.5) / 2)
        for k in range(8):
            ts = st + k * BEAT
            if 3.6 <= ts <= 27.5 and k % 4 in (0, 2): drum(ts, 0.5 if k % 4 == 0 else 0.3)
for ts in (0.0, 3.6, 28.35): drum(ts, 0.62)                           # hits on the title, first shot and end card
pluck(f(86), 28.35, 0.2, 0); pluck(f(81), 28.35, 0.16, -0.5); pluck(f(74), 28.35, 0.16, 0.5)

def reverb(x):
    y = x.copy()
    for d, g in ((0.0297, 0.5), (0.0371, 0.46), (0.0411, 0.42), (0.0437, 0.4)):
        k = int(d * SR); c = np.zeros(n)
        for i in range(k, n, k):                                     # feedback comb, block by block
            c[i:i + k] = x[i - k:i][:len(c[i:i + k])] + g * c[i - k:i][:len(c[i:i + k])]
        y += 0.22 * c
    return y
L, R = reverb(L), reverb(R)
master = np.minimum(1, t / 0.15) * np.minimum(1, (DUR - t) / 1.6)
pk = max(np.abs(L).max(), np.abs(R).max())
out = np.stack([L, R], 1) / pk * 0.82 * master[:, None]
out = np.tanh(out * 1.25) / np.tanh(1.25)
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((out * 32767 * 0.9).astype("<i2").tobytes()); w.close()
print("wrote", sys.argv[1])

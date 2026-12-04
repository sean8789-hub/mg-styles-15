# EP01 short-form soundtrack: comedy pulse (synth bass + ticks), cabin hum, babble voice synced to
# cues.json syllables, and machine / jelly SFX on the same cues. The music drops for the eye-contact
# hold, cuts out for the aim, and stays silent for the 0.8 s hold after the bang.
# Deterministic: seeded noise only. Output: out/audio.wav (48 kHz stereo).
import json, os, sys
import numpy as np
from scipy import signal
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
cues = json.load(open(os.path.join(HERE, 'cues.json')))
T = cues['T']
SR = 48000
DUR = cues['duration']
N = int(SR * DUR)
rng = np.random.default_rng(1204)
L = np.zeros(N); Rr = np.zeros(N)

def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N or i < 0: return
    sig = sig[: N - i] * gain
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * l * 1.414; Rr[i:i + len(sig)] += sig * r * 1.414

def tt(d): return np.arange(int(d * SR)) / SR
def env(d, a=0.005, r=0.05):
    n = int(d * SR); e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, min(n, int(r * SR)))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def bp(x, lo, hi, order=2): return signal.sosfilt(signal.butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, 'highpass', fs=SR, output='sos'), x)
def midi(m): return 440.0 * 2 ** ((m - 69) / 12)
def sweep(f, d):  # f: array of instantaneous freq
    return np.sin(2 * np.pi * np.cumsum(f) / SR)
def smoothstep(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

# ---------- music: "science documentary" pulse ----------
BPM = 96; BEAT = 60 / BPM
tline = np.arange(N) / SR
music = np.zeros(N)
def madd(sig, t, g):
    i = int(t * SR)
    if 0 <= i < N: music[i:i + len(sig[: N - i])] += sig[: N - i] * g
def pad(ms, d):
    st = tt(d); s = sum(np.sin(2 * np.pi * midi(m) * st * (1 + 0.003 * k)) for k, m in enumerate(ms))
    return lp(s, 1800) * env(d, 0.4, 0.6)
PROG = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]]
BAR = BEAT * 4
for b in range(int(DUR / BAR) + 1):
    ch = PROG[b % 4]; t0 = b * BAR
    madd(pad([m + 12 for m in ch], BAR + 0.5), t0, 0.05)
    for e8 in range(8):  # pulsing 8th-note bass
        st = tt(BEAT / 2 * 0.9); f = midi(ch[0] - 12 + (12 if e8 % 4 == 3 else 0))
        sig = (np.sin(2 * np.pi * f * st) + 0.3 * np.sin(2 * np.pi * 2 * f * st)) * np.exp(-st * 6)
        madd(lp(sig, 900), t0 + e8 * BEAT / 2, 0.16)
    for q in range(4):  # clock-like ticks
        st = tt(0.04); madd(bp(rng.standard_normal(len(st)), 3000, 6000) * np.exp(-st * 120), t0 + q * BEAT, 0.05)
for i, m in enumerate([81, 84, 88, 86]):  # little "lab" bell motif under the title
    st = tt(1.0); madd((np.sin(2 * np.pi * midi(m) * st) + 0.3 * np.sin(2 * np.pi * midi(m) * 2.76 * st)) * np.exp(-st * 5), 0.4 + i * BEAT / 2, 0.06)
g = np.ones(N)
g *= 1 - 0.7 * smoothstep((tline - (T['eye'] - 0.1)) / 0.3) * (1 - smoothstep((tline - T['hold1']) / 0.4))
g *= 1 - smoothstep((tline - (T['aim'] - 0.2)) / 0.5) * (1 - smoothstep((tline - (T['hit'] + T['freeze'] + 0.3)) / 0.6))
g *= 1 - 0.75 * smoothstep((tline - (T['eye2'] - 0.1)) / 0.2) * (1 - smoothstep((tline - (T['eye2'] + 0.9)) / 0.5))
add(music * g * 0.9, 0, 1.0, 0)

# ---------- cabin hum + corridor (hum dies with the power cut) ----------
hum = lp(rng.standard_normal(N), 180) * 0.6 + 0.25 * np.sin(2 * np.pi * 50 * tline) + 0.1 * np.sin(2 * np.pi * 100 * tline)
hg = 0.02 * (1 - 0.6 * smoothstep((tline - T['hit']) / 0.05)) * (1 - 0.6 * smoothstep((tline - T['collapse']) / 0.3))
add(hum * hg, 0, 1.0, 0)

# ---------- voices ----------
VOICE = {'orange': dict(f=290, pan=0.35, form=(800, 1250)), 'teal': dict(f=250, pan=0.0, form=(650, 1100)), 'purple': dict(f=420, pan=-0.35, form=(900, 1500))}
def syllable(f0, d, rise, form):
    n = int(d * SR); st = np.arange(n) / SR
    f = f0 * (1 + rise * st / d) * (1 + 0.015 * np.sin(2 * np.pi * 6 * st))
    ph = 2 * np.pi * np.cumsum(f) / SR
    src = sum(np.sin(k * ph) / k for k in range(1, 12))
    v = bp(src, form[0] * 0.7, form[0] * 1.3) * 1.2 + bp(src, form[1] * 0.75, form[1] * 1.25) * 0.8 + np.sin(ph) * 0.5
    return v * env(d, 0.012, min(0.06, d * 0.4))
for line in cues['lines']:
    V = VOICE[line['who']]; text = line['text']; question = text.endswith('?'); sigh = text.startswith('…')
    for i, (s, d) in enumerate(line['syl']):
        last = i == len(line['syl']) - 1
        contour = 1 + 0.05 * np.sin(i * 1.9) - (0.08 if sigh else 0)
        rise = 0.35 if (last and question) else (-0.3 if (last and sigh) else (-0.12 if last else 0.04))
        add(syllable(V['f'] * contour, d * 1.05, rise, V['form']), s, 0.22, V['pan'])

# ---------- sfx ----------
def pop(t, pan=0.0, g=0.14):
    d = 0.09; st = tt(d); f = 1100 * np.exp(-st * 18) + 380
    add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-st * 35), t, g, pan)
for line in cues['lines']: pop(line['t0'] + 0.05, VOICE[line['who']]['pan'])
def squish(t, g=0.3, pan=0.0, f0=140):
    d = 0.22; st = tt(d); f = f0 * np.exp(-st * 8) + 60
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-st * 16)
    wet = bp(rng.standard_normal(len(st)), 300, 1400) * np.exp(-st * 30) * 0.3
    add(body + wet, t, g, pan)
def whoosh(t, d=0.3, g=0.12, lo=500, hi=3000, pan=0.0):
    st = tt(d); add(bp(rng.standard_normal(len(st)), lo, hi) * np.sin(np.pi * st / d) ** 2, t, g, pan)
def chime(t, f, g=0.1, d=1.6, pan=0.4):
    st = tt(d); s = sum(np.sin(2 * np.pi * f * k * st) * a * np.exp(-st * (2.5 + k)) for k, a in [(1, 1), (2.01, 0.35), (3.02, 0.12)])
    add(s * env(d, 0.002, 0.2), t, g, pan)
def ding(t, g=0.12): chime(t, 1318.5, g); chime(t + 0.28, 1046.5, g)
def tick(t, g=0.08, f=1800, pan=0.0):
    st = tt(0.05); add(bp(rng.standard_normal(len(st)), f * 0.8, f * 1.2) * np.exp(-st * 90) + 0.4 * np.sin(2 * np.pi * f * st) * np.exp(-st * 60), t, g, pan)

ding(0.3, 0.1)
# the colleague's footsteps down the corridor (getting closer and louder, slowing down)
z0, z1 = -7.4, -1.17
def runz(t): x = np.clip(t / T['arrive'], 0, 1); e = 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2; return z0 + (z1 - z0) * e
ph_prev = 0
for i in range(1, int(T['arrive'] * 200)):
    t = i / 200; ph = (runz(t) - z0) * 3.0
    if int(ph) != int(ph_prev):
        dist = abs(runz(t) - 0.0) + 0.5
        st = tt(0.06); add(bp(rng.standard_normal(len(st)), 300, 2000) * np.exp(-st * 70) + 0.5 * np.sin(2 * np.pi * 180 * st) * np.exp(-st * 50), t, 0.12 / dist ** 0.8, -0.15)
    ph_prev = ph
# notice + eye contact
for k, off in enumerate((0, 0.15)): whoosh(T['notice'] + off, 0.18, 0.03, 1500, 5000, (-0.3, 0.3)[k])
for k, off in enumerate((0, 0.08)): tick(T['eye'] + 0.25 + off, 0.07, 1200 + 250 * k, (-0.3, 0.3)[k])
st = tt(0.16); add(sweep(220 + 380 * st / 0.16, 0.16) * np.sin(np.pi * st / 0.16) ** 2, T['hold0'] + 0.3, 0.12, 0)
# turn, deploy, clank, raise
squish(T['turn'] + 0.1, 0.1, -0.3)
squish(T['deploy'], 0.16, -0.3, 110)
whoosh(T['deploy'] + 0.2, 0.32, 0.12, 400, 2500, -0.3)
st = tt(0.35); add(hp(rng.standard_normal(len(st)), 2500) * np.exp(-st * 8) * 0.5, T['clank'] - 0.15, 0.06, -0.3)
def clank(t, g=0.2, pan=-0.3, base=420):
    d = 0.6; st = tt(d)
    s = sum(np.sin(2 * np.pi * base * r * st) * a * np.exp(-st * dec) for r, a, dec in [(1, 1, 9), (2.76, 0.6, 12), (5.4, 0.4, 16), (8.93, 0.25, 22)])
    s += bp(rng.standard_normal(len(st)), 1500, 7000) * np.exp(-st * 60) * 0.8
    add(s, t, g, pan)
clank(T['clank'], 0.14)
whoosh(T['raise'] + 0.15, 0.25, 0.06, 600, 3000, -0.3)
# charging: LED beeps speeding up + rising whine
t = T['charge']; k = 0
while t < T['fire']:
    st = tt(0.05); add(np.sin(2 * np.pi * 2400 * st) * env(0.05, 0.002, 0.02), t, 0.05, -0.3)
    frac = (t - T['charge']) / (T['fire'] - T['charge']); t += 1 / (8 + 32 * frac) * 2
d = T['fire'] - T['charge']; st = tt(d); f = 220 * (1700 / 220) ** (st / d)
add(sweep(f, d) * (st / d) ** 1.6 * 0.5 + sweep(f * 1.5, d) * (st / d) ** 2.2 * 0.2, T['charge'], 0.1, -0.3)
# servo aim + laser
d = T['aimHold'] - T['aim']; st = tt(d); f = 900 + 500 * np.sin(np.pi * st / d)
add(sweep(f, d) * 0.3 * np.sin(np.pi * st / d), T['aim'], 0.06, -0.3)
# wind-up suck, fire hiss
st = tt(0.12); add(bp(rng.standard_normal(len(st)), 300, 1500) * np.linspace(0, 1, len(st)) ** 2, T['windup'], 0.12, -0.3)
st = tt(0.12); add(hp(rng.standard_normal(len(st)), 1200) * np.linspace(0.3, 1, len(st)), T['fire'], 0.14, -0.3)
# BANG
h = T['hit']
st = tt(0.45); f = 35 + 70 * np.exp(-st * 18); add(sweep(f, 0.45) * np.exp(-st * 9) * env(0.45, 0.001, 0.15), h, 0.75, -0.3)  # short: the 0.7 s after it stays silent
clank(h, 0.35, -0.5, 330)
st = tt(0.03); add(bp(rng.standard_normal(len(st)), 2000, 9000) * np.exp(-st * 200), h, 0.35, -0.5)
st = tt(0.25); add(bp(rng.standard_normal(len(st)), 3000, 9000) * np.exp(-st * 16) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 37 * st))), h + 0.02, 0.05, -0.5)  # sparks crackle
k = T['hit'] + T['freeze']  # delayed recoil after the frozen beat
st = tt(0.5); add(sweep(60 + 50 * np.exp(-st * 12), 0.5) * np.exp(-st * 7), k, 0.55, 0)
clank(k, 0.18, -0.3, 300)
squish(k + 0.02, 0.4, -0.1, 120)
whoosh(k + 0.05, 0.4, 0.14, 400, 3000, 0.3)
squish(k + 0.45, 0.34, 0.2, 100)   # landing
# 0.8 s of silence ... then the panel gives way
c = T['collapse']
d = 0.5; st = tt(d); add(sweep(180 + 60 * np.sin(2 * np.pi * 3 * st), d) * env(d, 0.05, 0.1) * 0.4 + bp(rng.standard_normal(len(st)), 400, 1200) * 0.3 * env(d, 0.05, 0.1), c - 0.05, 0.1, -0.6)  # creak
clank(c + 0.05, 0.2, -0.6, 260)
for i in range(9):  # screws and chips tinkling
    st = tt(0.2); f = rng.uniform(2500, 5500); add(np.sin(2 * np.pi * f * st) * np.exp(-st * 30), c + 0.25 + i * rng.uniform(0.04, 0.12), 0.04, -0.5)
d = 0.9; st = tt(d); add(sweep(400 * (1 - 0.8 * st / d), d) * env(d, 0.01, 0.3) * 0.5, c + 0.1, 0.1, 0)  # power-down
for i in range(3):  # error buzzer
    st = tt(0.22); add(np.sign(np.sin(2 * np.pi * 180 * st)) * 0.3 * env(0.22, 0.005, 0.02), c + 0.5 + i * 0.32, 0.05, 0)
# doors try to close and jam
d = 0.5; st = tt(d); add(sweep(120 + 80 * st / d, d) * env(d, 0.05, 0.1) * 0.4, T['doors'], 0.08, 0)
for k in range(2): clank(T['doors'] + 0.45 + k * 0.15, 0.08, 0, 160)
whoosh(T['doors'] + 0.75, 0.4, 0.05, 200, 1200, 0)
# the colleague arrives: skid + squish, then the silent stare
d = 0.3; st = tt(d); add(sweep(1800 - 900 * st / d, d) * env(d, 0.02, 0.08) * 0.3, T['arrive'] - 0.3, 0.06, -0.15)
squish(T['arrive'] - 0.05, 0.25, -0.15)
st = tt(0.16); add(sweep(260 + 300 * st / 0.16, 0.16) * np.sin(np.pi * st / 0.16) ** 2, T['eye2'] + 0.4, 0.1, 0)
# the deadpan sip
d = 0.6; st = tt(d); s = bp(rng.standard_normal(len(st)), 500, 2500) * (0.5 + 0.5 * np.sin(2 * np.pi * 22 * st) ** 2) * np.sin(np.pi * st / d)
add(s, T['sip'] + 0.5, 0.16, 0.3)
add(s, 0.75, 0.08, 0.3)
chime(DUR - 1.2, 1046.5, 0.06, 1.2, 0)

# ---------- master ----------
mix = np.stack([L, Rr], 1)
fade = np.ones(N); nf = int(0.3 * SR); fade[:nf] = np.linspace(0, 1, nf); nf2 = int(0.6 * SR); fade[-nf2:] = np.linspace(1, 0, nf2)
mix *= fade[:, None]
mix -= mix.mean(0)
rms = np.sqrt(np.mean(mix ** 2)); mix *= 10 ** (-15 / 20) / rms
mix = np.tanh(mix * 1.1) / 1.1
mix *= min(1.0, 10 ** (-1 / 20) / np.abs(mix).max())
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out', 'audio.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print('wrote out/audio.wav', mix.shape, 'peak', np.abs(mix).max())

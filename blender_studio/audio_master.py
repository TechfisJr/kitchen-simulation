"""
Bespoke 86 BPM Sunset Cinema Score + Spatial Vortex Swirl Whooshes + Synced Lock-In Foley
+ FFmpeg BT.709 Master & Clean Luxury Title Overlay Engine for Blender Kinetic Cinema Studio.
"""
import math
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 48000
SEMITONES = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def hz(note):
    return 440.0 * (2.0 ** (((int(note[-1]) + 1) * 12 + SEMITONES[note[:-1]] - 69) / 12.0))


def lowpass(x, cutoff, order=2):
    b, a = signal.butter(order, min(0.95, cutoff / (SR * 0.5)), btype="low")
    return signal.lfilter(b, a, x)


def bandpass(x, lo, hi, order=2):
    b, a = signal.butter(order, [max(0.001, lo / (SR * 0.5)), min(0.95, hi / (SR * 0.5))], btype="band")
    return signal.lfilter(b, a, x)


def add_st(bl, br, mono, t0, gain=1.0, pan=0.0):
    i0 = int(round(t0 * SR))
    if i0 >= len(bl) or i0 < 0:
        return
    i1 = min(len(bl), i0 + len(mono))
    if i1 <= i0:
        return
    ang = (pan + 1.0) * (math.pi / 4.0)
    seg = mono[:i1 - i0] * gain
    bl[i0:i1] += seg * math.cos(ang)
    br[i0:i1] += seg * math.sin(ang)


def add_panning_st(bl, br, mono, t0, gain=1.0, pan0=-0.75, pan1=0.75):
    i0 = int(round(t0 * SR))
    if i0 >= len(bl) or i0 < 0:
        return
    i1 = min(len(bl), i0 + len(mono))
    ln = i1 - i0
    if ln <= 0:
        return
    angs = (np.linspace(pan0, pan1, ln) + 1.0) * (math.pi / 4.0)
    seg = mono[:ln] * gain
    bl[i0:i1] += seg * np.cos(angs)
    br[i0:i1] += seg * np.sin(angs)


def synth_piano(freq, dur=3.8, vel=0.54, bright=1.08):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.009)) * (0.64 * np.exp(-t / 0.60) + 0.36 * np.exp(-t / 2.15))
    y = np.zeros(n)
    for k, amp, dec in [(1, 1.0, 2.0), (2, 0.36 * bright, 1.15), (3, 0.16 * bright, 0.72), (4, 0.06 * bright, 0.42)]:
        fk = freq * k
        if fk < 9400.0:
            y += amp * np.sin(2.0 * math.pi * fk * t) * np.exp(-t / dec)
            y += (amp * 0.24) * np.sin(2.0 * math.pi * (fk * 1.0012) * t + 0.35) * np.exp(-t / dec)
    rng = np.random.default_rng(int(freq * 100) % 99991)
    y += bandpass(rng.normal(0, 1, n), 480.0, 2600.0, 2) * np.exp(-t / 0.015) * 0.10 * vel
    return lowpass(y * env, min(7000.0, (1800.0 + freq * 4.2) * bright), 2) * (vel * 0.33)


def synth_harp(freq, dur=2.2, vel=0.44):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.005)) * np.exp(-t / 0.90)
    y = np.sin(2.0 * math.pi * freq * t) + 0.38 * np.sin(4.0 * math.pi * freq * t) * np.exp(-t / 0.48) + 0.14 * np.sin(6.0 * math.pi * freq * t) * np.exp(-t / 0.26)
    return lowpass(y * env, 5800.0, 2) * (vel * 0.27)


def synth_strings(notes, dur, gain=0.70, bright_hz=1850.0, seed=101):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    att = np.minimum(1.0, t / 0.95) ** 1.4
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 1.35)) ** 1.4
    breath = 0.88 + 0.12 * np.sin(2.0 * math.pi * 0.30 * t - 0.7)
    env = att * rel * breath
    L, R = np.zeros(n), np.zeros(n)
    rng = np.random.default_rng(seed)
    for note in notes:
        f = hz(note)
        for _ in range(2):
            fv = f * (2.0 ** (rng.uniform(-5.5, 5.5) / 1200.0))
            vib = 1.0 + 0.0025 * np.sin(2.0 * math.pi * rng.uniform(4.5, 5.4) * t + rng.uniform(0, 6.28))
            ph = 2.0 * math.pi * np.cumsum(np.full(n, fv) * vib) / SR
            sig = np.sin(ph) + 0.44 * np.sin(2 * ph + 0.2) + 0.20 * np.sin(3 * ph + 0.5) + 0.07 * np.sin(4 * ph)
            ang = (rng.uniform(-0.70, 0.70) + 1.0) * (math.pi / 4.0)
            L += sig * math.cos(ang)
            R += sig * math.sin(ang)
    return lowpass(L, bright_hz, 2) * env * (gain * 0.058), lowpass(R, bright_hz, 2) * env * (gain * 0.058)


def synth_sub(note, dur, gain=0.22):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f = hz(note)
    att = np.minimum(1.0, t / 0.38)
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.95))
    return lowpass((np.sin(2.0 * math.pi * f * t) + 0.28 * np.sin(4.0 * math.pi * f * t)) * att * rel, 220.0, 2) * gain


def foley_vortex_swirl(dur=2.4, lo=150.0, hi=1100.0, seed=71):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    env = (np.sin(math.pi * t / dur) ** 1.65) * (0.76 + 0.24 * np.sin(2.0 * math.pi * 1.7 * t))
    return bandpass(rng.normal(0, 1, n), lo, hi, 2) * env * 0.58


def foley_concrete(seed=1):
    n = int(round(0.36 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    f_sw = 68.0 * np.exp(-t / 0.070) + 34.0
    body = np.sin(2.0 * math.pi * np.cumsum(f_sw) / SR) * (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.095)
    grit = bandpass(rng.normal(0, 1, n), 120.0, 440.0, 2) * np.exp(-t / 0.025) * 0.50
    return lowpass(body * 0.88 + grit * 0.42, 480.0, 2)


def foley_timber(seed=2):
    """Crisp Burma teak marimba-like click for the 58-louver domino cascade!"""
    n = int(round(0.14 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    scale = [329.63, 392.00, 440.00, 493.88, 587.33, 659.25]  # E-minor / G-major sunset pentatonic
    f0 = scale[seed % len(scale)]
    tone = (np.sin(2.0 * math.pi * f0 * t) + 0.38 * np.sin(2.0 * math.pi * f0 * 2.02 * t)) * np.exp(-t / 0.026)
    click = bandpass(rng.normal(0, 1, n), 520.0, 2200.0, 2) * np.exp(-t / 0.008) * 0.45
    return lowpass((tone * 0.62 + click * 0.48) * (1.0 - np.exp(-t / 0.0018)), 2800.0, 2)


def foley_glass(seed=3):
    n = int(round(0.30 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f0 = 1318.51 * (1.0 + ((seed % 4) - 1.5) * 0.04)
    y = (np.sin(2.0 * math.pi * f0 * t) * np.exp(-t / 0.09) + 0.45 * np.sin(2.0 * math.pi * f0 * 1.5 * t) * np.exp(-t / 0.06))
    return lowpass(y * (1.0 - np.exp(-t / 0.003)), 5500.0, 2) * 0.42


def foley_water_rush(seed=4):
    n = int(round(1.40 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    env = (np.sin(math.pi * t / 1.40) ** 1.4)
    return bandpass(rng.normal(0, 1, n), 240.0, 1800.0, 2) * env * 0.42


def foley_furn(seed=5):
    n = int(round(0.22 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    f_sw = (115.0 + (seed % 5) * 8.0) * np.exp(-t / 0.045) + 58.0
    body = np.sin(2.0 * math.pi * np.cumsum(f_sw) / SR) * (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.055)
    tap = bandpass(rng.normal(0, 1, n), 280.0, 1100.0, 2) * np.exp(-t / 0.012) * 0.55
    return lowpass(body * 0.78 + tap * 0.48, 1300.0, 2)


def foley_chime(seed=6):
    n = int(round(1.90 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    notes = [("E6", 0.0), ("G6", 0.045), ("B6", 0.095), ("E7", 0.16)]
    y = np.zeros(n)
    for idx, (nt, dt0) in enumerate(notes):
        f = hz(nt)
        tt = np.maximum(0.0, t - dt0)
        mask = (t >= dt0).astype(np.float64)
        env = (1.0 - np.exp(-tt / 0.006)) * np.exp(-tt / (0.70 - idx * 0.07)) * mask
        y += (0.72 * np.sin(2.0 * math.pi * f * tt) + 0.28 * np.sin(2.0 * math.pi * f * 2.003 * tt) * np.exp(-tt / 0.25)) * env
    return lowpass(y, 7600.0, 2) * 0.30


def make_hall_ir(dur=2.5, seed=3011):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    L, R = np.zeros(n), np.zeros(n)
    for dt_s, g, pan in [(0.017, 0.34, -0.45), (0.028, 0.27, 0.52), (0.042, 0.22, -0.35), (0.060, 0.18, 0.40), (0.082, 0.14, -0.58)]:
        idx = int(dt_s * SR)
        ang = (pan + 1.0) * (math.pi / 4.0)
        L[idx] += g * math.cos(ang)
        R[idx] += g * math.sin(ang)
    pre = np.clip((t - 0.024) / 0.06, 0.0, 1.0)
    tl, tr = rng.normal(0, 1, n), rng.normal(0, 1, n)
    L += lowpass(tl, 1150.0, 2) * pre * np.exp(-t / 0.85) * 0.22 + bandpass(tl, 1150.0, 4400.0, 2) * pre * np.exp(-t / 0.34) * 0.09
    R += lowpass(tr, 1150.0, 2) * pre * np.exp(-t / 0.85) * 0.22 + bandpass(tr, 1150.0, 4400.0, 2) * pre * np.exp(-t / 0.34) * 0.09
    en = math.sqrt(np.mean(L ** 2 + R ** 2)) + 1e-9
    return L / (en * 24.0), R / (en * 24.0)


def build_episode_soundtrack(wav_path: Path, total_dur: float, foley_events: list):
    N = int(round(total_dur * SR))
    dry_l, dry_r = np.zeros(N), np.zeros(N)
    wet_l, wet_r = np.zeros(N), np.zeros(N)

    # 86 BPM Epic Sunset Architectural Score in E-Minor -> G-Major Uplift (18 bars ~= 50.2s)
    beat = 60.0 / 86.0
    bar = beat * 4.0  # 2.791s per bar
    progression = [
        # Act I: Golden Cliff & Vortex Swirl (0 -> 11.2s)
        ( 0.0, 2.0, "E1", ["E2", "B2", "F#3", "G3", "D4"],  ["E3", "B3", "F#4", "G4", "B4", "G4", "F#4", "B3"], [(0.5, "B4", 0.54), (3.0, "G4", 0.50), (5.5, "F#4", 0.52)], 0.54, 1650.0),
        ( 2.0, 2.0, "C2", ["C3", "G3", "B3", "D4", "E4"],   ["C3", "G3", "D4", "E4", "G4", "E4", "D4", "G3"],   [(0.0, "G4", 0.56), (2.5, "F#4", 0.54), (5.0, "E4", 0.54)], 0.62, 1850.0),
        # Act II: Magnetic Convergence Crescendo (11.2 -> 25.1s)
        ( 4.0, 2.0, "G1", ["G2", "D3", "A3", "B3", "F#4"],  ["G2", "D3", "A3", "B3", "D4", "F#4", "D4", "B3"],  [(0.0, "B4", 0.60), (2.5, "A4", 0.58), (5.0, "G4", 0.58)], 0.72, 2050.0),
        ( 6.0, 2.0, "D2", ["D2", "A2", "E3", "F#3", "A3"],  ["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"], [(0.0, "A4", 0.64), (2.0, "B4", 0.66), (4.5, "D5", 0.70)], 0.84, 2300.0),
        # Act III Climax -> 5 Hollywood Shots (25.1 -> 48.0s!)
        ( 8.0, 2.0, "E1", ["E2", "B2", "G3", "B3", "D4", "F#4"], ["E3", "B3", "G4", "F#4", "B4", "G4", "E4", "B3"], [(0.0, "E5", 0.74), (2.5, "D5", 0.68), (5.0, "B4", 0.66)], 0.90, 2450.0),
        (10.0, 2.0, "C2", ["C2", "G2", "D3", "E3", "G3", "B3"],  ["C3", "G3", "D4", "E4", "G4", "E4", "D4", "G3"],  [(0.0, "B4", 0.66), (2.5, "A4", 0.62), (5.0, "G4", 0.60)], 0.84, 2300.0),
        (12.0, 2.0, "G1", ["G2", "D3", "A3", "B3", "F#4"],       ["G2", "D3", "A3", "B3", "D4", "F#4", "A4", "B4"], [(0.0, "D5", 0.70), (2.5, "B4", 0.66), (5.0, "A4", 0.64)], 0.88, 2400.0),
        (14.0, 1.5, "D2", ["D2", "A2", "D3", "F#3", "A3", "E4"], ["D3", "A3", "E4", "F#4", "A4", "D5"], [(0.0, "C#5", 0.72), (2.5, "B4", 0.68), (4.5, "A4", 0.66)], 0.92, 2480.0),
        (15.5, 2.2, "G1", ["G1", "D2", "G2", "B2", "D3", "F#3", "A3", "D4"], ["G2", "D3", "A3", "B3", "D4", "G4"], [(0.0, "G4", 0.76), (2.5, "B4", 0.56), (4.2, "D5", 0.48)], 0.96, 2550.0),
    ]

    for s_idx, (b0, blen, bass_n, pad_ns, arp, mel, swell_g, bright) in enumerate(progression):
        t0 = b0 * bar
        dur_s = blen * bar + 1.4
        st_l, st_r = synth_strings(pad_ns, dur_s, swell_g, bright_hz=bright, seed=720 + s_idx)
        i0 = int(round(t0 * SR))
        i1 = min(N, i0 + len(st_l))
        ln = i1 - i0
        if ln > 0:
            dry_l[i0:i1] += st_l[:ln] * 0.21
            dry_r[i0:i1] += st_r[:ln] * 0.21
            wet_l[i0:i1] += st_l[:ln] * 0.46
            wet_r[i0:i1] += st_r[:ln] * 0.46

        sub = synth_sub(bass_n, dur_s, gain=0.20 * swell_g + 0.05)
        add_st(dry_l, dry_r, sub, t0, gain=0.86, pan=0.0)
        add_st(wet_l, wet_r, sub, t0, gain=0.18, pan=0.0)

        n_steps = int(round(blen * 8))
        for step in range(n_steps):
            if s_idx == len(progression) - 1 and step >= len(arp):
                break
            note = arp[step % len(arp)]
            nt = t0 + step * (beat * 0.5)
            if nt > total_dur - 2.0:
                break
            vel = (0.45 if step % 4 == 0 else 0.29) * (0.88 + 0.18 * swell_g)
            f = hz(note)
            pan = np.clip((math.log2(f / 261.6) - 0.3) * 0.28, -0.50, 0.50)
            v = synth_piano(f, dur=3.6, vel=vel, bright=1.10)
            add_st(dry_l, dry_r, v, nt, gain=0.29, pan=pan)
            add_st(wet_l, wet_r, v, nt, gain=0.50, pan=pan)
            if step % 4 == 2 or (s_idx <= 3 and step % 4 == 3):
                hp = synth_harp(f * (2.0 if f < 240 else 1.0), dur=2.2, vel=vel * 0.65)
                add_st(dry_l, dry_r, hp, nt + 0.010, gain=0.20, pan=-pan * 0.85)
                add_st(wet_l, wet_r, hp, nt + 0.010, gain=0.44, pan=-pan * 0.85)

        for mb, mn, mv in mel:
            nt = t0 + mb * beat
            if nt > total_dur - 2.0:
                continue
            v = synth_piano(hz(mn), dur=4.4, vel=mv, bright=1.12)
            add_st(dry_l, dry_r, v, nt, gain=0.38, pan=0.14)
            add_st(wet_l, wet_r, v, nt, gain=0.62, pan=0.14)

    # Spatial Vortex Swirl Whooshes
    for idx, (ts, d, lo, hi, p0, p1, g) in enumerate([
        ( 0.65, 2.7, 150.0,  950.0, -0.75,  0.75, 0.15),
        ( 3.90, 2.5, 190.0, 1150.0,  0.70, -0.70, 0.12),
        ( 7.40, 2.6, 170.0, 1080.0, -0.70,  0.70, 0.12),
        (11.20, 2.3, 210.0, 1250.0,  0.65, -0.55, 0.11),
        (15.60, 2.2, 240.0, 1400.0, -0.60,  0.60, 0.11),
        (19.80, 2.1, 260.0, 1550.0,  0.65, -0.65, 0.10),
    ]):
        sw = foley_vortex_swirl(dur=d, lo=lo, hi=hi, seed=900 + idx)
        add_panning_st(dry_l, dry_r, sw, ts, gain=g * 0.55, pan0=p0, pan1=p1)
        add_panning_st(wet_l, wet_r, sw, ts, gain=g * 1.15, pan0=p0, pan1=p1)

    # Exact Frame-Synced Lock-In Foley (Concrete, 58-Louver Marimba Domino, Glass, Water Rush, Halo Chime)
    min_gap = {"concrete": 0.14, "timber": 0.055, "glass": 0.12, "water": 0.70, "furn": 0.10, "chair": 0.052, "chime": 0.50}
    gains = {
        "concrete": (0.17, 0.15), "timber": (0.075, 0.09), "glass": (0.10, 0.16),
        "water": (0.13, 0.22), "furn": (0.12, 0.11), "chair": (0.070, 0.085), "chime": (0.15, 0.28),
    }
    last_t = {}
    used = 0
    for idx, ev in enumerate(foley_events):
        t_ev = float(ev["t"])
        kind = ev["foley"]
        pan = float(ev.get("pan", 0.0))
        if t_ev < 0.2 or t_ev > 25.9:
            continue
        if t_ev - last_t.get(kind, -99.0) < min_gap.get(kind, 0.08):
            continue
        last_t[kind] = t_ev
        used += 1
        if kind == "concrete":
            snd = foley_concrete(100 + idx)
        elif kind in ("timber", "chair"):
            snd = foley_timber(200 + idx)
        elif kind == "glass":
            snd = foley_glass(300 + idx)
        elif kind == "water":
            snd = foley_water_rush(400 + idx)
        elif kind == "furn":
            snd = foley_furn(500 + idx)
        else:
            snd = foley_chime(600 + idx)
        gd, gw = gains.get(kind, (0.10, 0.10))
        add_st(dry_l, dry_r, snd, t_ev, gain=gd, pan=pan)
        add_st(wet_l, wet_r, snd, t_ev, gain=gw, pan=pan)

    # Subtle cinematic whoosh transitions right on the 5 Hollywood cut points (26.0, 30.2, 34.6, 39.0, 43.2s)
    for idx, ct in enumerate([26.0, 30.2, 34.6, 39.0, 43.2]):
        sw = foley_vortex_swirl(dur=0.65, lo=200.0, hi=950.0, seed=980 + idx)
        add_st(dry_l, dry_r, sw, ct - 0.22, gain=0.06, pan=0.0)
        add_st(wet_l, wet_r, sw, ct - 0.22, gain=0.14, pan=0.0)

    # Subtle coastal ocean air bed throughout Act III
    rng = np.random.default_rng(791)
    ocean_air = bandpass(rng.normal(0, 1, N), 110.0, 580.0, 2) * 0.0085
    dry_l += ocean_air
    dry_r += ocean_air

    ir_l, ir_r = make_hall_ir(dur=2.4, seed=3011)
    rev_l = signal.oaconvolve(wet_l, ir_l, mode="full")[:N]
    rev_r = signal.oaconvolve(wet_r, ir_r, mode="full")[:N]
    ml = dry_l + rev_l * 0.84 + rev_r * 0.16
    mr = dry_r + rev_r * 0.84 + rev_l * 0.16

    fi, fo = int(0.40 * SR), int(2.20 * SR)
    ml[:fi] *= np.linspace(0, 1, fi) ** 1.5
    mr[:fi] *= np.linspace(0, 1, fi) ** 1.5
    ml[-fo:] *= np.linspace(1, 0, fo) ** 1.8
    mr[-fo:] *= np.linspace(1, 0, fo) ** 1.8

    pk = max(np.max(np.abs(ml)), np.max(np.abs(mr)), 1e-9)
    ml = np.tanh((ml / pk) * 1.15) * 0.84
    mr = np.tanh((mr / pk) * 1.15) * 0.84

    inter = np.empty(N * 2, dtype=np.int16)
    inter[0::2] = np.clip(ml * 32767.0, -32768, 32767).astype(np.int16)
    inter[1::2] = np.clip(mr * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(inter.tobytes())
    print(f"[audio_master] Mixed {used} synced Foley hits -> {wav_path.name} ({wav_path.stat().st_size / 1e6:.2f} MB)", flush=True)
    return wav_path


def master_episode_mp4(frames_dir: Path, wav_path: Path, out_mp4: Path, fps: int = 30, total_dur: float = 48.0):
    """Master raw Blender 1080p frames + synced audio into broadcast BT.709 H.264 High MP4 with Hollywood titles & fades."""
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    # Subtle Hollywood warm golden-hour grade + smooth fade-in (0.7s) & fade-out (1.3s) + clean minimalist opening/closing titles
    font = "C\\:/Windows/Fonts/segoeuil.ttf"
    font_b = "C\\:/Windows/Fonts/seguisb.ttf"
    vf = (
        f"format=rgb24,"
        f"eq=contrast=1.04:brightness=0.008:saturation=1.08:gamma=1.02,"
        f"unsharp=5:5:0.35:3:3:0.0,"
        f"drawtext=fontfile='{font_b}':text='A E T H E R I A':fontcolor=0xFAF5EC:fontsize=78:"
        f"x=(w-text_w)/2:y=(h-text_h)/2-18:shadowcolor=0x000000@0.65:shadowx=0:shadowy=4:"
        f"alpha='if(lt(t,0.3),0,if(lt(t,1.1),(t-0.3)/0.8,if(lt(t,2.7),1,if(lt(t,3.5),(3.5-t)/0.8,0))))',"
        f"drawtext=fontfile='{font}':text='CANTILEVER CLIFF VILLA  ·  KINETIC ARCHITECTURAL CINEMA':fontcolor=0xE5C384:fontsize=18:"
        f"x=(w-text_w)/2:y=(h-text_h)/2+48:shadowcolor=0x000000@0.75:shadowx=0:shadowy=2:"
        f"alpha='if(lt(t,0.45),0,if(lt(t,1.25),(t-0.45)/0.8,if(lt(t,2.65),1,if(lt(t,3.45),(3.45-t)/0.8,0))))',"
        f"drawtext=fontfile='{font_b}':text='A E T H E R I A':fontcolor=0xFAF5EC:fontsize=72:"
        f"x=(w-text_w)/2:y=(h-text_h)/2-16:shadowcolor=0x000000@0.65:shadowx=0:shadowy=4:"
        f"alpha='if(lt(t,{total_dur-4.2:.2f}),0,if(lt(t,{total_dur-3.3:.2f}),(t-{total_dur-4.2:.2f})/0.9,if(lt(t,{total_dur-1.2:.2f}),1,if(lt(t,{total_dur-0.4:.2f}),({total_dur-0.4:.2f}-t)/0.8,0))))',"
        f"drawtext=fontfile='{font}':text='EPISODE 01  ·  CANTILEVER CLIFF PAVILION':fontcolor=0xE5C384:fontsize=17:"
        f"x=(w-text_w)/2:y=(h-text_h)/2+44:shadowcolor=0x000000@0.75:shadowx=0:shadowy=2:"
        f"alpha='if(lt(t,{total_dur-4.0:.2f}),0,if(lt(t,{total_dur-3.1:.2f}),(t-{total_dur-4.0:.2f})/0.9,if(lt(t,{total_dur-1.2:.2f}),1,if(lt(t,{total_dur-0.4:.2f}),({total_dur-0.4:.2f}-t)/0.8,0))))',"
        f"fade=t=in:st=0:d=0.70,fade=t=out:st={total_dur-1.25:.2f}:d=1.25,"
        f"scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"
    )
    af = "highpass=f=28,equalizer=f=3200:t=q:w=1.2:g=1.4,loudnorm=I=-14:TP=-1.0:LRA=9"
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(fps), "-i", str(frames_dir / "frame_%05d.jpg"),
        "-i", str(wav_path),
        "-vf", vf, "-af", af,
        "-c:v", "libx264", "-profile:v", "high", "-level", "4.2",
        "-pix_fmt", "yuv420p",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
        "-preset", "medium", "-crf", "17",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-shortest", "-movflags", "+faststart",
        str(out_mp4),
    ]
    print(f"[audio_master] Running FFmpeg 16:9 30fps BT.709 master -> {out_mp4}", flush=True)
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print("[audio_master] FFMPEG ERROR:", res.stderr[-2500:], flush=True)
        sys.exit(res.returncode)
    print(f"[audio_master] SUCCESS -> {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)

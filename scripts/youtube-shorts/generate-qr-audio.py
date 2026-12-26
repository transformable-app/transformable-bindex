#!/usr/bin/env python3
"""
Generate an upbeat, festive 24.0s stereo Christmas soundtrack with prominent
sleigh bells, glockenspiel melody, and holiday chime bells for the Bindex
Christmas QR video (48 kHz, 16-bit PCM WAV).

Tempo: 140 BPM -> exactly 56 beats (14 bars of 4/4) in 24.000s, aligning
naturally with the 7-shot pacing (0s, 3s, 7s, 10s, 13s, 17s, 20s, 24s).
"""

from pathlib import Path
import argparse
import math
import wave
import numpy as np

SR = 48000
DURATION = 24.0
N = int(SR * DURATION)
BPM = 140.0
BEAT = 60.0 / BPM  # 0.4285714s -> 56 beats = 14 bars = 24.000s


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_stereo(buf: np.ndarray, start_s: float, sig: np.ndarray, pan: float = 0.0, gain: float = 1.0):
    """Mix mono or stereo signal into stereo buffer buf[2, N]. pan in [-1, 1]."""
    idx = int(round(start_s * SR))
    if idx >= N or idx < 0:
        return
    if sig.ndim == 1:
        length = min(len(sig), N - idx)
        if length <= 0:
            return
        angle = (pan + 1.0) * (math.pi / 4.0)
        gl = math.cos(angle) * gain
        gr = math.sin(angle) * gain
        buf[0, idx : idx + length] += sig[:length] * gl
        buf[1, idx : idx + length] += sig[:length] * gr
    else:
        length = min(sig.shape[1], N - idx)
        if length <= 0:
            return
        buf[0, idx : idx + length] += sig[0, :length] * gain
        buf[1, idx : idx + length] += sig[1, :length] * gain


def glockenspiel_note(freq: float, dur: float = 0.65, vel: float = 1.0) -> np.ndarray:
    """Bright, crystalline steel-bar glockenspiel / orchestra bells."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Authentic metal bar partials (1, 2.756, 5.404) + subtle harmonic warmth
    env1 = (1.0 - np.exp(-t / 0.0012)) * np.exp(-t / (dur * 0.42))
    env2 = (1.0 - np.exp(-t / 0.0010)) * np.exp(-t / 0.095)
    env3 = (1.0 - np.exp(-t / 0.0008)) * np.exp(-t / 0.032)
    mallet = np.sin(2.0 * math.pi * min(freq * 4.2, 14000.0) * t) * np.exp(-t / 0.004) * 0.22

    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t) * env1
        + 0.24 * np.sin(2.0 * math.pi * (freq * 2.0) * t) * np.exp(-t / 0.16)
        + 0.16 * np.sin(2.0 * math.pi * min(freq * 2.756, 17500.0) * t) * env2
        + 0.08 * np.sin(2.0 * math.pi * min(freq * 5.404, 19000.0) * t) * env3
        + mallet
    )
    return sig * vel


def tubular_bell(freq: float, dur: float = 1.6, vel: float = 1.0) -> np.ndarray:
    """Festive tubular / holiday chime bell for downbeat & finale accents."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / (dur * 0.48))
    partials = [
        (1.00, 1.00, 0.50),
        (2.00, 0.48, 0.34),
        (2.76, 0.26, 0.20),
        (3.00, 0.22, 0.18),
        (4.07, 0.14, 0.10),
    ]
    sig = np.zeros(n)
    for ratio, amp, decay_frac in partials:
        f = freq * ratio
        if f < 18000.0:
            sig += amp * np.sin(2.0 * math.pi * f * t) * np.exp(-t / (dur * decay_frac))
    # Crisp metallic strike
    strike = np.sin(2.0 * math.pi * min(freq * 5.2, 12000.0) * t) * np.exp(-t / 0.006) * 0.22
    return (sig * env + strike) * vel


def sleigh_bell_hit(rng: np.random.Generator, accent: float = 1.0, dur: float = 0.16) -> np.ndarray:
    """Lively, realistic metallic sleigh-bell jingle shake."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Dense cluster of bright brass jingle-bell partials (3.1 kHz to 11.8 kHz)
    freqs = [3135.0, 3729.0, 4186.0, 4698.0, 5274.0, 6271.0, 7040.0, 8372.0, 9956.0, 11400.0]
    sig = np.zeros(n)
    for i, base_f in enumerate(freqs):
        f = base_f * rng.uniform(0.985, 1.015)
        ph = rng.uniform(0.0, 2.0 * math.pi)
        # Slight individual decay per little bell
        d_s = 0.032 + 0.025 * (1.0 - i / len(freqs))
        sig += np.sin(2.0 * math.pi * f * t + ph) * np.exp(-t / d_s) * (0.28 / (1.0 + 0.14 * i))

    # Crisp metallic rattle noise (double-differenced high-pass burst)
    noise = rng.standard_normal(n)
    hp = np.diff(np.diff(noise, prepend=0.0), prepend=0.0) * 0.16
    rattle_env = (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.036)

    # Shaking micro-flutter (double-jingle sensation)
    flutter = 0.68 + 0.32 * np.sin(2.0 * math.pi * 44.0 * t + rng.uniform(0, math.pi))
    env = (1.0 - np.exp(-t / 0.005)) * np.exp(-t / (0.048 * (0.75 + 0.35 * accent)))
    return (sig * flutter + hp * rattle_env * 0.55) * env * accent * 0.62


def sleigh_bell_roll(rng: np.random.Generator, dur: float = 0.55) -> np.ndarray:
    """Excited multi-shake sleigh-bell flourish for transitions and finale."""
    n = int(SR * dur)
    out = np.zeros(n)
    step = 0.055
    pos = 0.0
    k = 0
    while pos < dur - 0.06:
        prog = pos / dur
        acc = 0.55 + 0.65 * math.sin(math.pi * prog)
        hit = sleigh_bell_hit(rng, accent=acc, dur=0.14)
        idx = int(pos * SR)
        L = min(len(hit), n - idx)
        out[idx : idx + L] += hit[:L]
        pos += step
        k += 1
    return out


def bright_piano_note(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Upbeat, percussive holiday pop acoustic piano tone."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    attack = 1.0 - np.exp(-t / 0.0035)
    decay = np.exp(-t / (dur * 0.52 + 0.08))
    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t)
        + 0.42 * np.sin(2.0 * math.pi * 2.0 * freq * t) * np.exp(-t / 0.28)
        + 0.18 * np.sin(2.0 * math.pi * 3.0 * freq * t) * np.exp(-t / 0.16)
        + 0.08 * np.sin(2.0 * math.pi * 4.0 * freq * t) * np.exp(-t / 0.09)
        + 0.04 * np.sin(2.0 * math.pi * 5.0 * freq * t) * np.exp(-t / 0.05)
    )
    fade_out = np.ones(n)
    fo = min(int(0.025 * SR), n)
    fade_out[-fo:] = np.linspace(1.0, 0.0, fo)
    return sig * attack * decay * fade_out * vel


def pop_bass_note(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Bouncy, punchy upright/electric holiday pop bass."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.004)) * np.exp(-t / (dur * 0.58 + 0.05))
    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t)
        + 0.46 * np.sin(2.0 * math.pi * 2.0 * freq * t) * np.exp(-t / 0.14)
        + 0.14 * np.sin(2.0 * math.pi * 3.0 * freq * t) * np.exp(-t / 0.07)
    )
    fade_out = np.ones(n)
    fo = min(int(0.015 * SR), n)
    fade_out[-fo:] = np.linspace(1.0, 0.0, fo)
    return sig * env * fade_out * vel


def punchy_kick() -> np.ndarray:
    """Tight, energetic pop kick drum."""
    dur = 0.16
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    f = 52.0 + 115.0 * np.exp(-t / 0.018)
    phase = 2.0 * math.pi * np.cumsum(f) / SR
    env = (1.0 - np.exp(-t / 0.0018)) * np.exp(-t / 0.052)
    click = np.exp(-t / 0.003) * np.sin(2.0 * math.pi * 1500.0 * t) * 0.22
    return (np.sin(phase) * env + click) * 0.92


def crisp_snare_clap(rng: np.random.Generator) -> np.ndarray:
    """Upbeat pop snare + festive handclap layer."""
    dur = 0.14
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Snare body
    body = np.sin(2.0 * math.pi * (210.0 * np.exp(-t / 0.02) + 140.0) * t) * np.exp(-t / 0.028) * 0.42
    # Layered micro-claps (3 rapid transients)
    noise = rng.standard_normal(n)
    clap_env = (
        np.exp(-t / 0.009) * 0.5
        + np.where(t >= 0.011, np.exp(-(t - 0.011) / 0.011) * 0.55, 0.0)
        + np.where(t >= 0.021, np.exp(-(t - 0.021) / 0.026) * 0.85, 0.0)
    )
    # Band-emphasize around 1.5-5 kHz
    hp = np.diff(noise, prepend=0.0) * 0.75
    k = np.hanning(7)
    k /= k.sum()
    bp = np.convolve(hp, k, mode="same")
    return (body + bp * clap_env * 0.85) * 0.72


def add_ambience(buf: np.ndarray, delay_s: float = 0.214, feedback: float = 0.22, wet: float = 0.16) -> np.ndarray:
    """Crisp stereo ping-pong delay + short bright holiday room shimmer."""
    d1 = int(delay_s * SR)
    d2 = int(delay_s * 1.5 * SR)
    out = buf.copy()
    if d1 < N:
        out[0, d1:] += buf[1, :-d1] * wet
        out[1, d1:] += buf[0, :-d1] * wet
    if d2 < N:
        out[0, d2:] += buf[0, :-d2] * (wet * 0.55)
        out[1, d2:] += buf[1, :-d2] * (wet * 0.55)
    if 2 * d1 < N:
        out[0, 2 * d1 :] += buf[0, : -2 * d1] * (wet * feedback)
        out[1, 2 * d1 :] += buf[1, : -2 * d1] * (wet * feedback)
    return out


def build_track(out_path: Path):
    rng = np.random.default_rng(20261224)
    music = np.zeros((2, N), dtype=np.float64)
    bells = np.zeros((2, N), dtype=np.float64)

    # 14 bars in bright G Major (4 beats/bar = 56 beats = 24.000s exact!)
    # Format per bar: (bass_midi, [piano_chord_midis], chime_midi_or_None)
    bars = [
        # Bars 1-2 (0.00s - 3.43s): Shot 0 hook - instant upbeat festive bounce!
        (43, [55, 59, 62, 67], 79),   # Bar 1: G
        (40, [52, 55, 59, 64], None), # Bar 2: Em7
        # Bars 3-4 (3.43s - 6.86s): Shot 1 app view - full groove kicks in
        (48, [55, 60, 64, 67], 72),   # Bar 3: Cmaj7
        (50, [54, 57, 60, 66], None), # Bar 4: D7
        # Bars 5-6 (6.86s - 10.29s): Shot 2 QR label on bin - bright chorus lift
        (43, [55, 59, 62, 67], 79),   # Bar 5: G
        (47, [54, 59, 62, 66], None), # Bar 6: Bm7
        # Bars 7-8 (10.29s - 13.71s): Shot 3 scan viewfinder - playful sparkle
        (48, [55, 60, 64, 67], 76),   # Bar 7: Cmaj7
        (50, [55, 57, 60, 66], 74),   # Bar 8: D7sus4 -> D7
        # Bars 9-10 (13.71s - 17.14s): Shot 4 items screen - energetic chorus
        (43, [55, 59, 62, 67], 79),   # Bar 9: G
        (40, [52, 55, 59, 64], None), # Bar 10: Em7
        # Bars 11-12 (17.14s - 20.57s): Shot 5 "There they are." - triumphant!
        (45, [52, 57, 60, 64], 81),   # Bar 11: Am7
        (50, [54, 57, 60, 66], 78),   # Bar 12: D7
        # Bars 13-14 (20.57s - 24.00s): Shot 6 finale - joyful holiday resolution!
        (48, [55, 60, 64, 67], 84),   # Bar 13: Cmaj7 (first 2 beats) -> D7 (beats 2-3)
        (43, [55, 59, 62, 66, 69], 79),  # Bar 14: Gmaj9 final ring-out!
    ]

    for bar_idx, (bass_m, chord_midis, chime_m) in enumerate(bars):
        bar_t = bar_idx * 4.0 * BEAT
        is_finale_hold = bar_idx == 13
        is_chorus = bar_idx >= 4 and bar_idx <= 12
        energy = 0.88 if bar_idx < 2 else (1.0 if bar_idx < 13 else 0.96)

        # Festive tubular bell accent on key bar downbeats
        if chime_m is not None:
            bell_dur = 2.6 if is_finale_hold else 1.25
            add_stereo(
                bells,
                bar_t,
                tubular_bell(midi_to_hz(chime_m), dur=bell_dur, vel=0.22 if is_finale_hold else 0.16),
                pan=-0.22 if bar_idx % 2 == 0 else 0.22,
            )

        if is_finale_hold:
            # Big celebratory Gmaj9 piano + bass + chime finale hit on beat 0
            add_stereo(music, bar_t, pop_bass_note(midi_to_hz(43), BEAT * 3.6, vel=0.44), pan=0.0)
            add_stereo(music, bar_t, punchy_kick(), pan=0.0, gain=0.46)
            for j, m in enumerate(chord_midis):
                pan = -0.45 + 0.9 * (j / max(1, len(chord_midis) - 1))
                add_stereo(music, bar_t + j * 0.015, bright_piano_note(midi_to_hz(m), BEAT * 3.6, vel=0.20), pan=pan)
            # Sparkling final sleigh-bell flourish
            add_stereo(bells, bar_t, sleigh_bell_roll(rng, dur=0.72), pan=0.0, gain=0.62)
            # Ascending final glockenspiel Christmas tag (G5 - B5 - D6 - G6!)
            for k, m in enumerate([79, 83, 86, 91]):
                add_stereo(
                    bells,
                    bar_t + k * (BEAT * 0.35),
                    glockenspiel_note(midi_to_hz(m), dur=1.4 if k == 3 else 0.7, vel=0.28 + 0.03 * k),
                    pan=-0.3 + 0.2 * k,
                )
            continue

        # Handle split bar 13 (Cmaj7 on beats 0-1, D7 on beats 2-3)
        for beat in range(4):
            t_s = bar_t + beat * BEAT
            cur_bass = 50 if (bar_idx == 12 and beat >= 2) else bass_m
            cur_chord = [54, 57, 60, 66] if (bar_idx == 12 and beat >= 2) else chord_midis

            # Bouncy upbeat holiday piano comping (punchy quarter notes + syncopated '&' of 2)
            chord_vel = (0.16 if beat in (0, 2) else 0.12) * energy
            chord_dur = BEAT * (0.72 if beat in (0, 2) else 0.55)
            for j, m in enumerate(cur_chord):
                pan = -0.38 + 0.76 * (j / max(1, len(cur_chord) - 1))
                add_stereo(
                    music,
                    t_s + j * 0.005,
                    bright_piano_note(midi_to_hz(m), chord_dur, vel=chord_vel),
                    pan=pan,
                )
            if beat == 2 and bar_idx >= 2:
                # Bouncy syncopated push on the '&' of beat 3
                for j, m in enumerate(cur_chord[1:]):
                    pan = -0.25 + 0.5 * (j / max(1, len(cur_chord) - 2))
                    add_stereo(
                        music,
                        t_s + BEAT * 0.5 + j * 0.005,
                        bright_piano_note(midi_to_hz(m), BEAT * 0.48, vel=0.10 * energy),
                        pan=pan,
                    )

            # Bouncy walking / octave pop bass
            if beat == 0:
                add_stereo(music, t_s, pop_bass_note(midi_to_hz(cur_bass), BEAT * 0.9, vel=0.40 * energy), pan=0.0)
            elif beat == 1:
                add_stereo(music, t_s, pop_bass_note(midi_to_hz(cur_bass + 12), BEAT * 0.65, vel=0.26 * energy), pan=0.0)
            elif beat == 2:
                add_stereo(music, t_s, pop_bass_note(midi_to_hz(cur_bass + 7), BEAT * 0.85, vel=0.34 * energy), pan=0.0)
            elif beat == 3:
                walk_m = cur_bass + (5 if bar_idx % 2 == 0 else 4)
                add_stereo(music, t_s, pop_bass_note(midi_to_hz(walk_m), BEAT * 0.75, vel=0.28 * energy), pan=0.0)

            # Driving upbeat holiday drums (kick on 1, 2&, 3; crisp snare/clap on 2 & 4)
            if beat in (0, 2):
                add_stereo(music, t_s, punchy_kick(), pan=0.0, gain=0.44 * energy)
            if beat == 1 and bar_idx >= 2:
                add_stereo(music, t_s + BEAT * 0.5, punchy_kick(), pan=0.0, gain=0.28 * energy)
            if beat in (1, 3):
                add_stereo(
                    music,
                    t_s,
                    crisp_snare_clap(rng),
                    pan=0.08 if beat == 1 else -0.08,
                    gain=(0.34 if bar_idx < 2 else 0.46) * energy,
                )

            # Prominent, lively driving sleigh bells on every 8th note (with 16th-note pickup!)
            # Pattern: CHING (beat) - chicka (&) - CHING (accent on 2 & 4)
            main_acc = 1.05 if beat in (1, 3) else 0.72
            if is_chorus:
                main_acc *= 1.12
            pan_s = -0.34 if beat % 2 == 0 else 0.34
            add_stereo(bells, t_s, sleigh_bell_hit(rng, accent=main_acc, dur=0.15), pan=pan_s, gain=0.48 * energy)
            add_stereo(
                bells,
                t_s + BEAT * 0.5,
                sleigh_bell_hit(rng, accent=0.58 * (1.1 if is_chorus else 1.0), dur=0.11),
                pan=-pan_s * 0.7,
                gain=0.40 * energy,
            )
            # Playful 16th-note jingle grace-shake leading into beats 2 & 4
            if beat in (0, 2):
                add_stereo(
                    bells,
                    t_s + BEAT * 0.75,
                    sleigh_bell_hit(rng, accent=0.42, dur=0.08),
                    pan=pan_s * 0.5,
                    gain=0.34 * energy,
                )

        # Sleigh-bell flourish transitions into Shot 2 (bar 5) and Shot 5 (bar 11)
        if bar_idx in (3, 9, 12):
            add_stereo(bells, bar_t + BEAT * 3.0, sleigh_bell_roll(rng, dur=0.42), pan=0.0, gain=0.44)

    # Catchy, bouncy, original upbeat Christmas glockenspiel melody across all 13 bars
    # Tuples of (beat_index_from_0, midi_note, dur_beats, velocity)
    melody = [
        # Bar 1-2 (G -> Em7): Bright skipping holiday hook
        (0.0, 79, 0.75, 0.30), (0.5, 83, 0.75, 0.28), (1.0, 86, 1.0, 0.32), (2.0, 83, 0.75, 0.28),
        (2.5, 86, 0.75, 0.30), (3.0, 88, 1.0, 0.32), (3.5, 86, 0.75, 0.28),
        (4.0, 83, 1.0, 0.30), (5.0, 79, 0.75, 0.27), (5.5, 83, 0.75, 0.28), (6.0, 81, 1.0, 0.29),
        (7.0, 79, 0.9, 0.27),
        # Bar 3-4 (Cmaj7 -> D7): Playful answer phrase
        (8.0, 76, 0.75, 0.28), (8.5, 79, 0.75, 0.28), (9.0, 84, 1.0, 0.32), (10.0, 83, 0.75, 0.29),
        (10.5, 81, 0.75, 0.28), (11.0, 79, 1.0, 0.29),
        (12.0, 81, 0.75, 0.30), (12.5, 83, 0.75, 0.30), (13.0, 86, 1.2, 0.33), (14.5, 83, 0.75, 0.28),
        (15.0, 81, 0.9, 0.28),
        # Bar 5-6 (G -> Bm7): Chorus lift - higher sparkling bells!
        (16.0, 86, 0.75, 0.32), (16.5, 88, 0.75, 0.31), (17.0, 91, 1.2, 0.35), (18.5, 88, 0.75, 0.30),
        (19.0, 86, 1.0, 0.31),
        (20.0, 83, 0.75, 0.30), (20.5, 86, 0.75, 0.30), (21.0, 90, 1.0, 0.33), (22.0, 86, 0.75, 0.29),
        (22.5, 83, 0.75, 0.28), (23.0, 86, 1.0, 0.30),
        # Bar 7-8 (Cmaj7 -> D7): Twinkling scan motif
        (24.0, 88, 0.75, 0.32), (24.5, 86, 0.75, 0.30), (25.0, 84, 0.75, 0.30), (25.5, 83, 0.75, 0.29),
        (26.0, 84, 1.0, 0.31), (27.0, 88, 1.0, 0.32),
        (28.0, 86, 1.0, 0.32), (29.0, 83, 0.75, 0.29), (29.5, 81, 0.75, 0.28), (30.0, 83, 0.75, 0.30),
        (30.5, 86, 0.75, 0.31), (31.0, 88, 0.9, 0.32),
        # Bar 9-10 (G -> Em7): Energetic repeat with extra bounce
        (32.0, 91, 0.75, 0.34), (32.5, 88, 0.75, 0.31), (33.0, 86, 1.0, 0.32), (34.0, 83, 0.75, 0.30),
        (34.5, 86, 0.75, 0.31), (35.0, 88, 1.0, 0.33),
        (36.0, 86, 0.75, 0.31), (36.5, 83, 0.75, 0.30), (37.0, 79, 1.0, 0.30), (38.0, 83, 0.75, 0.30),
        (38.5, 86, 0.75, 0.31), (39.0, 83, 1.0, 0.30),
        # Bar 11-12 (Am7 -> D7): "There they are!" triumphant climb
        (40.0, 84, 0.75, 0.32), (40.5, 88, 0.75, 0.32), (41.0, 91, 1.0, 0.35), (42.0, 88, 0.75, 0.31),
        (42.5, 84, 0.75, 0.30), (43.0, 88, 1.0, 0.32),
        (44.0, 86, 0.75, 0.32), (44.5, 88, 0.75, 0.32), (45.0, 90, 1.0, 0.34), (46.0, 88, 0.75, 0.32),
        (46.5, 86, 0.75, 0.31), (47.0, 83, 1.0, 0.31),
        # Bar 13 (Cmaj7 -> D7): Big lead-in to Gmaj9 finale
        (48.0, 88, 0.75, 0.33), (48.5, 86, 0.75, 0.32), (49.0, 84, 1.0, 0.32),
        (50.0, 86, 0.75, 0.33), (50.5, 88, 0.75, 0.33), (51.0, 90, 1.0, 0.35),
    ]

    for beat_pos, m, dur_b, vel in melody:
        t_s = beat_pos * BEAT
        pan = 0.28 * math.sin(beat_pos * 0.65)
        add_stereo(
            bells,
            t_s,
            glockenspiel_note(midi_to_hz(m), dur=max(0.45, dur_b * BEAT * 1.15), vel=vel),
            pan=pan,
        )
        # Subtle lower-octave bell doubling during the chorus for extra fullness
        if 16.0 <= beat_pos < 52.0 and beat_pos % 2.0 == 0.0:
            add_stereo(
                bells,
                t_s,
                glockenspiel_note(midi_to_hz(m - 12), dur=0.55, vel=vel * 0.38),
                pan=-pan * 0.6,
            )

    # Add bright holiday shimmer delay to bells & subtle ambience to music
    bells = add_ambience(bells, delay_s=BEAT * 0.5, feedback=0.24, wet=0.20)
    music = add_ambience(music, delay_s=BEAT * 0.75, feedback=0.16, wet=0.10)

    mix = music * 0.82 + bells * 0.96

    # Clean short fade-in (0.04s) and smooth tail fade-out (0.65s)
    fi = int(0.04 * SR)
    fo = int(0.65 * SR)
    mix[:, :fi] *= np.linspace(0.0, 1.0, fi)
    mix[:, -fo:] *= np.linspace(1.0, 0.0, fo)

    # Warm mastering limiter
    peak = np.max(np.abs(mix)) + 1e-9
    mix = mix / peak * 0.93
    mix = np.tanh(mix * 1.25) / np.tanh(1.25) * 0.93

    # Interleave stereo 16-bit PCM
    pcm = np.clip(mix * 32767.0, -32768, 32767).astype(np.int16)
    interleaved = np.empty((N * 2,), dtype=np.int16)
    interleaved[0::2] = pcm[0]
    interleaved[1::2] = pcm[1]

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())

    print(f"Wrote {out_path} ({DURATION:.1f}s @ {BPM:.0f} BPM, {SR}Hz stereo)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate upbeat 24s Christmas bell soundtrack for QR video.")
    root = Path(__file__).resolve().parents[2]
    parser.add_argument(
        "--out",
        type=Path,
        default=root / "marketing" / "qr" / "upbeat-christmas-bells-24s.wav",
        help="Output WAV path",
    )
    args = parser.parse_args()
    build_track(args.out)

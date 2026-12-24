#!/usr/bin/env python3
"""
Generate a warm, festive, modern 28.0s stereo soundtrack + synchronized UI SFX
for the Bindex Christmas Decorations YouTube Short (48 kHz, 16-bit PCM WAV).
"""

from pathlib import Path
import math
import wave
import numpy as np

SR = 48000
DURATION = 28.0
N = int(SR * DURATION)
BPM = 116.0
BEAT = 60.0 / BPM  # ~0.51724s


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_stereo(buf: np.ndarray, start_s: float, sig: np.ndarray, pan: float = 0.0, gain: float = 1.0):
    """Mix mono or stereo signal into stereo buffer buf[2, N]. pan in [-1, 1]."""
    idx = int(round(start_s * SR))
    if idx >= N:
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


def rhodes_note(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Warm electric-piano / Rhodes tone with gentle tine attack and smooth decay."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Fundamental + warm harmonics + delicate bell tine
    env = (1.0 - np.exp(-t / 0.008)) * np.exp(-t / (dur * 0.65))
    tine_env = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / 0.09)
    # Subtle warm tremolo
    trem = 1.0 + 0.03 * np.sin(2.0 * math.pi * 4.2 * t)
    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t)
        + 0.24 * np.sin(2.0 * math.pi * 2.0 * freq * t) * np.exp(-t / 0.5)
        + 0.08 * np.sin(2.0 * math.pi * 3.0 * freq * t) * np.exp(-t / 0.28)
        + 0.14 * np.sin(2.0 * math.pi * 7.0 * freq * t) * tine_env
    )
    fade_out = np.ones(n)
    fo = min(int(0.04 * SR), n)
    fade_out[-fo:] = np.linspace(1.0, 0.0, fo)
    return sig * env * trem * fade_out * vel


def celesta_note(freq: float, dur: float = 0.75, vel: float = 1.0) -> np.ndarray:
    """Sparkling winter celesta / glockenspiel chime."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.0025)) * np.exp(-t / 0.24)
    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t)
        + 0.30 * np.sin(2.0 * math.pi * 2.0 * freq * t) * np.exp(-t / 0.12)
        + 0.15 * np.sin(2.0 * math.pi * 4.02 * freq * t) * np.exp(-t / 0.055)
    )
    return sig * env * vel


def bass_note(freq: float, dur: float, vel: float = 1.0) -> np.ndarray:
    """Warm plucked muted upright/synth bass."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.006)) * np.exp(-t / (dur * 0.55))
    sig = (
        1.00 * np.sin(2.0 * math.pi * freq * t)
        + 0.35 * np.sin(2.0 * math.pi * 2.0 * freq * t) * np.exp(-t / 0.18)
        + 0.08 * np.sin(2.0 * math.pi * 3.0 * freq * t) * np.exp(-t / 0.08)
    )
    return sig * env * vel


def soft_kick() -> np.ndarray:
    """Tight, cozy lo-fi kick drum."""
    dur = 0.19
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    f = 48.0 + 95.0 * np.exp(-t / 0.022)
    phase = 2.0 * math.pi * np.cumsum(f) / SR
    env = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / 0.065)
    click = np.exp(-t / 0.004) * np.sin(2.0 * math.pi * 1200.0 * t) * 0.18
    return (np.sin(phase) * env + click) * 0.9


def finger_snap(rng: np.random.Generator) -> np.ndarray:
    """Crisp soft rimshot / finger-snap."""
    dur = 0.09
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Simple 2-pole resonant bandpass around 1850 Hz via damped sinusoid modulation
    body = np.sin(2.0 * math.pi * 1950.0 * t) * np.exp(-t / 0.011) * 0.6
    burst = noise * np.exp(-t / 0.016)
    # High-pass feel using diff
    hp = np.diff(burst, prepend=0.0) * 1.4
    env = np.exp(-t / 0.022)
    return (body + hp * 0.35) * env


def sleigh_shimmer(rng: np.random.Generator, dur: float = 0.14) -> np.ndarray:
    """Tasteful, delicate metallic sleigh-bell jingle shimmer."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    # Cluster of high inharmonic bell partials
    freqs = [4186.0, 5274.0, 6320.0, 7458.0, 8860.0]
    sig = np.zeros(n)
    for i, f in enumerate(freqs):
        ph = rng.uniform(0, 2 * math.pi)
        sig += np.sin(2.0 * math.pi * f * t + ph) * (0.35 / (1 + 0.3 * i))
    # Subtle amplitude flutter like tiny bells shaking
    flutter = 0.7 + 0.3 * np.sin(2.0 * math.pi * 38.0 * t)
    env = (1.0 - np.exp(-t / 0.012)) * np.exp(-t / 0.045)
    return sig * flutter * env * 0.28


def sfx_whoosh(rng: np.random.Generator, dur: float = 0.32) -> np.ndarray:
    """Smooth filtered air whoosh for scene transitions."""
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Moving average lowpass smoothing to keep it silky, not harsh
    kernel = np.hanning(35)
    kernel /= kernel.sum()
    smooth = np.convolve(noise, kernel, mode="same")
    # Sweeping tone layer for musicality
    f = 220.0 + 480.0 * np.sin(math.pi * t / dur)
    phase = 2.0 * math.pi * np.cumsum(f) / SR
    env = np.sin(math.pi * t / dur) ** 1.6
    return (smooth * 0.65 + np.sin(phase) * 0.12) * env


def sfx_pop(pitch: float = 520.0) -> np.ndarray:
    """Tactile UI bubble pop."""
    dur = 0.085
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    f = pitch * (1.0 + 0.65 * np.exp(-t / 0.016))
    phase = 2.0 * math.pi * np.cumsum(f) / SR
    env = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / 0.022)
    return np.sin(phase) * env


def sfx_chime(notes: list[float], step: float = 0.07) -> np.ndarray:
    """Bright dual/tri-tone UI confirmation chime."""
    dur = step * len(notes) + 0.45
    n = int(SR * dur)
    out = np.zeros(n)
    for i, f in enumerate(notes):
        tone = celesta_note(f, dur=0.42, vel=0.9)
        s = int(i * step * SR)
        L = min(len(tone), n - s)
        out[s : s + L] += tone[:L]
    return out


def sfx_sticker_seal(rng: np.random.Generator) -> np.ndarray:
    """Satisfying tactile peel/press 'thwip' + soft thud when QR label sticks."""
    dur = 0.16
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    thud = np.sin(2.0 * math.pi * (140.0 * np.exp(-t / 0.03) + 65.0) * t) * np.exp(-t / 0.03)
    zip_noise = rng.standard_normal(n) * np.exp(-t / 0.022)
    k = np.hanning(15)
    k /= k.sum()
    zip_s = np.convolve(zip_noise, k, mode="same")
    return thud * 0.65 + zip_s * 0.35


def sfx_type_click(rng: np.random.Generator) -> np.ndarray:
    """Soft crisp keystroke click."""
    dur = 0.025
    n = int(SR * dur)
    t = np.arange(n, dtype=np.float64) / SR
    click = np.sin(2.0 * math.pi * 2400.0 * t) * np.exp(-t / 0.004)
    n_burst = rng.standard_normal(n) * np.exp(-t / 0.003) * 0.25
    return (click + n_burst) * 0.45


def add_stereo_delay(buf: np.ndarray, delay_s: float = 0.26, feedback: float = 0.22, wet: float = 0.18):
    """Add gentle stereo ping-pong ambience so chimes feel lush."""
    d = int(delay_s * SR)
    out = buf.copy()
    # 2 taps of stereo cross-delay
    if d < N:
        out[0, d:] += buf[1, :-d] * wet
        out[1, d:] += buf[0, :-d] * wet
    if 2 * d < N:
        out[0, 2 * d :] += buf[0, : -2 * d] * (wet * feedback)
        out[1, 2 * d :] += buf[1, : -2 * d] * (wet * feedback)
    return out


def build_track(out_path: Path):
    rng = np.random.default_rng(20261225)
    music = np.zeros((2, N), dtype=np.float64)
    sfx = np.zeros((2, N), dtype=np.float64)

    # Chord progression in F Major: Fmaj7 -> Dm7 -> Bbmaj7 -> C9sus4 (2 bars each = 4 beats/chord)
    # 4 chords * 4 beats = 16 beats (~8.28s) per cycle -> ~3.4 cycles over 28s
    chords = [
        # (bass_midi, [chord_midis])
        (41, [53, 57, 60, 64, 67]),  # Fmaj9
        (38, [50, 53, 57, 60, 64]),  # Dm9
        (46, [50, 53, 57, 62, 65]),  # Bbmaj7
        (48, [53, 55, 60, 62, 67]),  # C9sus4
    ]

    # Cheerful, cozy winter celesta motif (offsets in beats within a 16-beat cycle, midi note)
    melody = [
        (0.0, 77), (0.5, 81), (1.0, 84), (2.0, 81), (3.0, 79), (3.5, 77),
        (4.0, 74), (4.5, 77), (5.0, 81), (6.0, 79), (7.0, 77),
        (8.0, 74), (8.5, 77), (9.0, 82), (10.0, 81), (11.0, 77), (11.5, 79),
        (12.0, 81), (13.0, 79), (14.0, 76), (15.0, 79),
    ]

    total_beats = int(math.ceil(DURATION / BEAT))
    for b in range(total_beats):
        t_s = b * BEAT
        if t_s >= DURATION - 0.15:
            break
        cycle_beat = b % 16
        chord_idx = cycle_beat // 4
        beat_in_bar = cycle_beat % 4
        bass_m, notes = chords[chord_idx]

        # Slightly gentler intro on scene 1, fuller groove from scene 2 onward, warm swell at finale
        groove_gain = 0.72 if t_s < 4.0 else (1.0 if t_s < 23.6 else 0.92)

        # Rhodes chord on beat 0 and soft syncopated re-voicing on beat 2.5
        if beat_in_bar == 0:
            for j, m in enumerate(notes):
                pan = -0.35 + 0.7 * (j / max(1, len(notes) - 1))
                n_sig = rhodes_note(midi_to_hz(m), dur=BEAT * 3.8, vel=0.22 * groove_gain)
                add_stereo(music, t_s + j * 0.012, n_sig, pan=pan)
        elif beat_in_bar == 2 and t_s >= 4.0 and t_s < 23.6:
            for j, m in enumerate(notes[1:4]):
                pan = -0.25 + 0.5 * (j / 2.0)
                n_sig = rhodes_note(midi_to_hz(m), dur=BEAT * 1.4, vel=0.13 * groove_gain)
                add_stereo(music, t_s + BEAT * 0.5 + j * 0.01, n_sig, pan=pan)

        # Warm bass pulse
        if beat_in_bar == 0:
            add_stereo(music, t_s, bass_note(midi_to_hz(bass_m), BEAT * 1.9, vel=0.40 * groove_gain), pan=0.0)
        elif beat_in_bar == 2 and t_s < 25.5:
            add_stereo(music, t_s, bass_note(midi_to_hz(bass_m + 7), BEAT * 1.2, vel=0.26 * groove_gain), pan=0.0)
        elif beat_in_bar == 3 and t_s >= 4.0 and t_s < 23.4:
            add_stereo(music, t_s + BEAT * 0.5, bass_note(midi_to_hz(bass_m + 5), BEAT * 0.5, vel=0.20 * groove_gain), pan=0.0)

        # Rhythm section (modern crisp cozy pulse)
        if t_s < 24.0:
            if beat_in_bar in (0, 2):
                add_stereo(music, t_s, soft_kick(), pan=0.0, gain=0.38 * groove_gain)
            if beat_in_bar == 2 and t_s >= 4.2:
                # Subtle extra upbeat kick before beat 4
                add_stereo(music, t_s + BEAT * 0.75, soft_kick(), pan=0.0, gain=0.20 * groove_gain)
            if beat_in_bar in (1, 3) and t_s >= 2.0:
                add_stereo(music, t_s, finger_snap(rng), pan=0.12 if beat_in_bar == 1 else -0.12, gain=0.34 * groove_gain)
            # Subtle sleigh bell shimmer on 8th-note offbeats (very light & festive!)
            if t_s >= 4.0:
                add_stereo(music, t_s + BEAT * 0.5, sleigh_shimmer(rng), pan=-0.22 if beat_in_bar % 2 == 0 else 0.22, gain=0.22 * groove_gain)

    # Celesta festive melody across cycles
    for cycle in range(4):
        base_s = cycle * 16 * BEAT
        for offset_b, m in melody:
            t_s = base_s + offset_b * BEAT
            if t_s > 24.8:
                break
            pan = 0.25 * math.sin(offset_b * 0.9)
            vel = 0.20 if t_s < 4.0 else 0.24
            add_stereo(music, t_s, celesta_note(midi_to_hz(m), dur=0.72, vel=vel), pan=pan)

    # Final warm resolved Fmaj9 chord ring-out at 24.0s
    final_notes = [41, 53, 57, 60, 64, 67, 72, 77]
    for j, m in enumerate(final_notes):
        pan = -0.4 + 0.8 * (j / (len(final_notes) - 1))
        sig = rhodes_note(midi_to_hz(m), dur=3.8, vel=0.19)
        add_stereo(music, 23.85 + j * 0.025, sig, pan=pan)
    add_stereo(music, 24.05, celesta_note(midi_to_hz(84), dur=1.8, vel=0.28), pan=0.2)
    add_stereo(music, 24.22, celesta_note(midi_to_hz(89), dur=2.2, vel=0.30), pan=-0.2)

    # Add lush ambience to music bed
    music = add_stereo_delay(music, delay_s=BEAT * 0.75, feedback=0.24, wet=0.18)

    # --- Synchronized UI & Motion SFX ---
    # Scene 1: mystery bins bounce pops
    for t_pop, p in [(0.35, 420), (0.95, 380), (1.35, 460), (1.75, 410)]:
        add_stereo(sfx, t_pop, sfx_pop(p), pan=0.0, gain=0.24)

    # Transitions
    for t_tr in [4.15, 9.75, 14.95, 19.75, 23.55]:
        add_stereo(sfx, t_tr, sfx_whoosh(rng, 0.30), pan=0.0, gain=0.34)

    # Scene 2: adding Christmas items + Add bin confirm
    for i, t_item in enumerate([6.05, 6.55, 7.05, 7.55]):
        add_stereo(sfx, t_item, sfx_pop(520 + i * 65), pan=-0.15 + i * 0.1, gain=0.30)
    add_stereo(sfx, 8.35, sfx_chime([midi_to_hz(72), midi_to_hz(77), midi_to_hz(81)], 0.055), pan=0.0, gain=0.36)

    # Scene 3: QR label prints + sticks onto bin lid
    add_stereo(sfx, 10.6, sfx_pop(640), pan=0.0, gain=0.26)
    add_stereo(sfx, 12.65, sfx_sticker_seal(rng), pan=0.0, gain=0.45)
    add_stereo(sfx, 12.78, sfx_chime([midi_to_hz(77), midi_to_hz(84)], 0.05), pan=0.1, gain=0.30)

    # Scene 4: JAN -> DEC flip + search typing + match highlight
    add_stereo(sfx, 15.25, sfx_chime([midi_to_hz(74), midi_to_hz(77), midi_to_hz(81), midi_to_hz(86)], 0.045), pan=0.0, gain=0.28)
    for k in range(11):
        add_stereo(sfx, 16.05 + k * 0.11, sfx_type_click(rng), pan=-0.05 + 0.01 * k, gain=0.24)
    add_stereo(sfx, 17.65, sfx_chime([midi_to_hz(77), midi_to_hz(81), midi_to_hz(89)], 0.06), pan=0.0, gain=0.38)

    # Scene 5: warm camera tap + cozy card pop (soft acoustic double-chime)
    add_stereo(sfx, 21.15, sfx_chime([midi_to_hz(77), midi_to_hz(81)], 0.08), pan=0.0, gain=0.30)
    add_stereo(sfx, 21.55, sfx_pop(580), pan=0.0, gain=0.22)

    # Scene 6: Brand CTA sparkle
    add_stereo(sfx, 24.45, sfx_chime([midi_to_hz(77), midi_to_hz(81), midi_to_hz(84), midi_to_hz(89)], 0.07), pan=0.0, gain=0.30)

    # Mix music + SFX
    mix = music * 0.85 + sfx * 0.90

    # Gentle fade in (0.12s) and clean fade out (0.9s) for smooth Shorts loop
    fi = int(0.12 * SR)
    fo = int(0.95 * SR)
    mix[:, :fi] *= np.linspace(0.0, 1.0, fi)
    mix[:, -fo:] *= np.linspace(1.0, 0.0, fo)

    # Soft mastering limiter (tanh saturation on peaks only)
    peak = np.max(np.abs(mix)) + 1e-9
    mix = mix / peak * 0.92
    mix = np.tanh(mix * 1.15) / np.tanh(1.15) * 0.92

    # Interleave stereo int16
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

    print(f"Wrote {out_path} ({DURATION:.1f}s, {SR}Hz stereo)")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    build_track(root / "marketing" / ".tmp" / "soundtrack.wav")

"""
Compose the SOLAVITA building film from recorded clips (film.mjs): dissolves, titles and lower thirds in the
style of the Indochine assembly film, a synced score, and a BT.709 H.264 master.
    python scripts/film/compose.py <outDir> <out.mp4> [--no-audio] [--draft] [--follow [--consume]]
--follow composes while walk.mjs is still recording: a frame not yet written is waited for. --consume then deletes
each clip's frames once the film is past it, so that the whole film never has to sit on the disk as frames.
"""
import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "blender_studio"))

FONT_SB = "C:/Windows/Fonts/seguisb.ttf"
FONT_B = "C:/Windows/Fonts/segoeuib.ttf"
FONT_L = "C:/Windows/Fonts/segoeui.ttf"
GOLD = (229, 195, 132)
IVORY = (250, 245, 236)
W, H = 1920, 1080
STOREY_NAMES = {"b1": "B1", "f1": "01", "f2": "02", "f3": "03", "f4": "04", "f5": "05", "f6": "06", "f7": "07", "f8": "08",
                "f9": "09", "f10": "10", "f11": "11", "f12": "12", "roof": "R"}
ORDER = ["b1", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12", "roof"]


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- typography
_fonts = {}


def font(path, size):
    k = (path, size)
    if k not in _fonts:
        _fonts[k] = ImageFont.truetype(path, size)
    return _fonts[k]


def tracked(draw, xy, text, fnt, fill, tracking, anchor="l"):
    """Letter-spaced text; anchor l (left edge), m (centre) or r (right edge) at xy."""
    widths = [draw.textlength(ch, font=fnt) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x, y = xy
    if anchor == "m":
        x -= total / 2
    elif anchor == "r":
        x -= total
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += w + tracking
    return total


def with_alpha(c, a):
    return c + (int(255 * clamp(a)),)


# ---------------------------------------------------------------- overlays
_gradient = None


def bottom_gradient():
    global _gradient
    if _gradient is None:
        g = np.zeros((H, W, 4), np.uint8)
        ys = np.arange(H)
        a = np.clip((ys - (H - 230)) / 230.0, 0, 1) ** 1.6 * 170
        g[..., 3] = a[:, None].astype(np.uint8)
        _gradient = Image.fromarray(g, "RGBA")
    return _gradient


def lower_third(layer, label, alpha, level_text, progress, right_text):
    if alpha <= 0.01:
        return
    d = ImageDraw.Draw(layer)
    y = H - 64
    # left: gold rule + ACT · NN · TEXT
    d.line([(56, y + 12), (98, y + 12)], fill=with_alpha(GOLD, alpha), width=2)
    txt = f"ACT {label['act']} · {label['n']:02d} · {label['text']}" if label.get('act') else f"{label['n']:02d} · {label['text']}"
    tracked(d, (116, y), txt, font(FONT_SB, 17), with_alpha(IVORY, alpha), 2.2)
    # right: level + progress bar + identity
    rx = W - 56
    tw = tracked(d, (rx, y), right_text, font(FONT_SB, 15), with_alpha(GOLD, alpha * 0.95), 2.6, anchor="r")
    bx1 = rx - tw - 34
    bx0 = bx1 - 150
    d.line([(bx0, y + 11), (bx1, y + 11)], fill=with_alpha((255, 255, 255), alpha * 0.25), width=2)
    d.line([(bx0, y + 11), (bx0 + (bx1 - bx0) * clamp(progress), y + 11)], fill=with_alpha(GOLD, alpha), width=2)
    tracked(d, (bx0 - 16, y), level_text, font(FONT_SB, 15), with_alpha(IVORY, alpha * 0.92), 2.4, anchor="r")


def floor_card(layer, card, t):
    """Floor name over the first seconds of a walkthrough floor: small gold line, big name, purpose."""
    a = smooth((t - 0.5) / 0.8) * (1 - smooth((t - 4.2) / 0.9))
    if a <= 0.01:
        return
    d = ImageDraw.Draw(layer)
    cy = H // 2 - 40
    from PIL import ImageFilter
    halo = Image.new("L", (W, H), 0)
    ImageDraw.Draw(halo).ellipse([W / 2 - 560, cy - 110, W / 2 + 560, cy + 170], fill=int(110 * a))
    dark = Image.new("RGBA", (W, H), (12, 10, 8, 0))
    dark.putalpha(halo.filter(ImageFilter.GaussianBlur(80)))
    layer.alpha_composite(dark)
    d = ImageDraw.Draw(layer)
    tracked(d, (W / 2, cy - 34), card.get("sub", ""), font(FONT_SB, 18), with_alpha(GOLD, a), 5.0, anchor="m")
    big = font(FONT_B, 64)
    tracked(d, (W / 2 + 2, cy + 6), card["big"], big, (0, 0, 0, int(140 * a)), 22, anchor="m")
    tracked(d, (W / 2, cy + 3), card["big"], big, with_alpha(IVORY, a), 22, anchor="m")
    rule = 170 * smooth((t - 0.9) / 0.8)
    d.line([(W / 2 - rule, cy + 100), (W / 2 + rule, cy + 100)], fill=with_alpha(GOLD, a * 0.9), width=2)
    tracked(d, (W / 2, cy + 116), card.get("line2", ""), font(FONT_SB, 16), with_alpha(IVORY, a * 0.85), 3.6, anchor="m")


def title_card(layer, kind, t, dur):
    if isinstance(kind, dict):
        return floor_card(layer, kind, t)
    d = ImageDraw.Draw(layer)
    if kind == "open":
        a_sub = smooth((t - 0.35) / 0.6) * (1 - smooth((t - (dur - 0.9)) / 0.6))
        a_big = smooth((t - 0.6) / 0.7) * (1 - smooth((t - (dur - 0.8)) / 0.6))
        sub, line2 = "WARM INDOCHINE HERITAGE · TOÀN CẢNH TÒA NHÀ", "B1 → SÂN THƯỢNG · 14 TẦNG · OM 11.14"
        cy = H // 2 - 70
    else:
        a_sub = smooth((t - 0.9) / 0.7)
        a_big = smooth((t - 1.1) / 0.8)
        sub, line2 = "SOLAVITA DIGITAL TWIN · WARM INDOCHINE HERITAGE", "14 TẦNG · +46.80 M · BẢN VẼ OM 11.14"
        cy = H // 2 - 70
    if a_big <= 0.01 and a_sub <= 0.01:
        return
    # soft dark halo behind the title for legibility
    halo = Image.new("L", (W, H), 0)
    hd = ImageDraw.Draw(halo)
    hd.ellipse([W / 2 - 620, cy - 120, W / 2 + 620, cy + 250], fill=int(120 * max(a_big, a_sub)))
    from PIL import ImageFilter
    halo = halo.filter(ImageFilter.GaussianBlur(90))
    dark = Image.new("RGBA", (W, H), (12, 10, 8, 0))
    dark.putalpha(halo)
    layer.alpha_composite(dark)
    d = ImageDraw.Draw(layer)
    tracked(d, (W / 2, cy - 40), sub, font(FONT_SB, 19), with_alpha(GOLD, a_sub), 5.2, anchor="m")
    # shadow + title
    big = font(FONT_B, 92)
    tracked(d, (W / 2 + 2, cy + 8), "SOLAVITA", big, (0, 0, 0, int(150 * a_big)), 38, anchor="m")
    tracked(d, (W / 2, cy + 4), "SOLAVITA", big, with_alpha(IVORY, a_big), 38, anchor="m")
    rule = 230 * smooth((t - (0.9 if kind == "open" else 1.4)) / 0.8)
    d.line([(W / 2 - rule, cy + 142), (W / 2 + rule, cy + 142)], fill=with_alpha(GOLD, a_big * 0.9), width=2)
    tracked(d, (W / 2, cy + 160), line2, font(FONT_SB, 16), with_alpha(IVORY, a_sub * 0.85), 4.0, anchor="m")


# ---------------------------------------------------------------- timeline
def load(out_dir, sub="frames"):
    tl = json.loads((out_dir / "timeline.json").read_text(encoding="utf-8"))
    fps = tl["fps"]
    t = 0.0
    clips = []
    for c in tl["clips"]:
        start = max(0.0, t - c.get("xfade", 0))
        c["start"] = start
        c["dur"] = c["frames"] / fps
        c["end"] = start + c["dur"]
        c["dir"] = out_dir / sub / c["id"]
        clips.append(c)
        t = c["end"]
    return tl, clips, t


def progress_of(c, u, elev):
    """Ascent through the tower, 0 at the basement, 1 on the roof."""
    lo, hi = elev["b1"], elev["roof"]
    if c.get("progress") == "build":
        return smooth((u * c["dur"] - 0.25) / 4.1)
    if c.get("progress") == "floor":
        to = elev[c["floor"]]
        if c["id"].startswith("rise-"):
            to = elev[c["from"]] + (to - elev[c["from"]]) * smooth(u)
        return (to - lo) / (hi - lo)
    return 0.0


def level_of(c, u, elev):
    if c.get("progress") == "build":
        n = int(clamp((u * c["dur"] - 0.25) / 0.27, 0, 13.99)) + 1
        return f"BUILD · {n:02d}/14"
    f = c.get("floor")
    if not f:
        return ""
    if c["id"].startswith("rise-"):
        i0, i1 = ORDER.index(c["from"]), ORDER.index(f)
        f = ORDER[int(round(i0 + (i1 - i0) * smooth(u)))]
    return f"LEVEL · {STOREY_NAMES[f]}"


def right_of(c, u, elev):
    f = c.get("floor")
    if c.get("progress") == "build":
        return "SOLAVITA · WARM INDOCHINE · 14 TẦNG"
    if c["id"].startswith("rise-"):
        i0, i1 = ORDER.index(c["from"]), ORDER.index(f)
        f = ORDER[int(round(i0 + (i1 - i0) * smooth(u)))]
    e = elev[f]
    return f"SOLAVITA · WARM INDOCHINE · {'+' if e >= 0 else '−'}{abs(e):.2f} M"


_cache = {}


_avail = {}


FOLLOW = {"on": False, "wait": 1800.0}


def written(p):
    """Wait for a frame the recorder has not written yet (and for its file to be complete)."""
    t0 = time.time()
    while True:
        if p.exists():
            s = p.stat().st_size
            time.sleep(0.15)
            if s > 0 and p.stat().st_size == s:
                return
        if time.time() - t0 > FOLLOW["wait"]:
            sys.exit(f"[compose] gave up waiting for {p}")
        time.sleep(1.0)


def frame_of(c, i):
    i = int(clamp(i, 0, c["frames"] - 1))
    p = c["dir"] / f"{i + 1:05d}.jpg"
    if FOLLOW["on"] and c.get("floor"):  # title cards have no recorded frames
        written(p)
    if not p.exists():
        # animatic from preview frames: nearest recorded frame
        d = str(c["dir"])
        if d not in _avail:
            _avail[d] = sorted(int(x.stem) - 1 for x in c["dir"].glob("*.jpg"))
        have = _avail[d]
        if not have:
            return np.zeros((H, W, 3), np.float32)
        i = min(have, key=lambda k: abs(k - i))
        p = c["dir"] / f"{i + 1:05d}.jpg"
    k = str(p)
    if k not in _cache:
        if len(_cache) > 12:
            _cache.pop(next(iter(_cache)))
        _cache[k] = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
    return _cache[k]


def render(out_dir, out_mp4, audio=True, draft=False, consume=False):
    tl, clips, total = load(out_dir, "preview" if draft else "frames")
    fps, elev = tl["fps"], tl["elev"]
    n = int(round(total * fps))
    print(f"[compose] {len(clips)} clips · {total:.2f}s · {n} frames", flush=True)
    wav = out_dir / "score.wav"
    if audio:
        build_score(wav, total, clips, tl.get("bpm", 92.0))
    vf = ("eq=contrast=1.05:brightness=0.004:saturation=1.07:gamma=1.01,"
          "colorbalance=rs=0.02:gs=0.005:bs=-0.03:rh=0.03:bh=-0.03,"
          "vignette=angle=PI/5.2:mode=forward,"
          "noise=alls=3:allf=t,"
          f"fade=t=in:st=0:d=0.6,fade=t=out:st={total - 1.3:.2f}:d=1.3,"
          "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p")
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-"]
    if audio:
        cmd += ["-i", str(wav)]
    cmd += ["-vf", vf, "-c:v", "libx264", "-profile:v", "high", "-preset", "veryfast" if draft else "slow", "-crf", "24" if draft else "16",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    if audio:
        cmd += ["-af", "loudnorm=I=-15:TP=-1.0:LRA=9", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest"]
    cmd += ["-movflags", "+faststart", str(out_mp4)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(n):
        t = f / fps
        live = [c for c in clips if c["start"] - 1e-6 <= t < c["end"] + 1e-6]
        img = None
        for c in live:
            i = (t - c["start"]) * fps
            fr = frame_of(c, round(i))
            if img is None:
                img = fr.copy()
            else:
                a = smooth((t - c["start"]) / max(1e-3, c.get("xfade", 0)))
                img = img * (1 - a) + fr * a
        if img is None:
            img = np.zeros((H, W, 3), np.float32)
        base = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # lower third: the newest labelled clip, fading with its dissolve and out on the last 0.25 s
        lab = [c for c in live if c.get("label")]
        any_lower = False
        for c in lab:
            u = clamp((t - c["start"]) / c["dur"])
            a = smooth((t - c["start"] - c.get("xfade", 0) * 0.5) / 0.35) * (1 - smooth((t - (c["end"] - 0.3)) / 0.3))
            nxt = [d for d in lab if d is not c and d["start"] > c["start"]]
            if nxt and nxt[0]["label"] == c["label"]:
                a = 1.0 if t >= c["start"] + 0.2 else a
            prev_same = [d for d in lab if d is not c and d["start"] < c["start"] and d["label"] == c["label"]]
            if prev_same:
                continue
            if a > 0.01:
                any_lower = True
                lower_third(layer, c["label"], a, level_of(c, u, elev), progress_of(c, u, elev), right_of(c, u, elev))
        if any_lower or True:
            base.alpha_composite(bottom_gradient())
        for c in live:
            if c.get("title"):
                title_card(layer, c["title"], t - c["start"], c["dur"])
        base.alpha_composite(layer)
        proc.stdin.write(base.convert("RGB").tobytes())
        if consume:
            for c in clips:
                if not c.get("gone") and c["end"] + 2.0 / fps < t and c["dir"].exists():
                    for k in [k for k in _cache if k.startswith(str(c["dir"]))]:
                        _cache.pop(k)
                    shutil.rmtree(c["dir"], ignore_errors=True)
                    c["gone"] = True
        if f % 150 == 0:
            print(f"[compose] {f}/{n}", flush=True)
    proc.stdin.close()
    proc.wait()
    if proc.returncode:
        sys.exit(proc.returncode)
    print(f"[compose] -> {out_mp4} ({Path(out_mp4).stat().st_size / 2**20:.1f} MB)")


# ---------------------------------------------------------------- score
def build_score(wav_path, total, clips, bpm=92.0):
    import wave
    from scipy import signal
    import audio_master as am
    SR = am.SR
    N = int(total * SR) + SR
    dl, dr, wl, wr = (np.zeros(N) for _ in range(4))
    beat = 60.0 / bpm
    bar = beat * 4
    # E minor -> C -> G -> D loop, swelling as the camera climbs; resolves on G for the end title.
    chords = [("E1", ["E2", "B2", "F#3", "G3", "D4"], ["E3", "B3", "F#4", "G4", "B4", "G4", "F#4", "B3"]),
              ("C2", ["C3", "G3", "B3", "D4", "E4"], ["C3", "G3", "D4", "E4", "G4", "E4", "D4", "G3"]),
              ("G1", ["G2", "D3", "A3", "B3", "F#4"], ["G2", "D3", "A3", "B3", "D4", "F#4", "D4", "B3"]),
              ("D2", ["D2", "A2", "E3", "F#3", "A3"], ["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"])]
    melody = [["B4", "G4", "F#4"], ["G4", "F#4", "E4"], ["B4", "A4", "G4"], ["A4", "B4", "D5"]]
    n_bars = int(math.ceil((total - 3.0) / bar))
    for b in range(n_bars + 1):
        t0 = b * bar
        last = b == n_bars
        bass, pad, arp = ("G1", ["G1", "D2", "G2", "B2", "D3", "F#3", "A3", "D4"], ["G2", "D3", "A3", "B3", "D4", "G4"]) if last else chords[b % 4]
        swell = 0.5 + 0.45 * clamp(t0 / (total * 0.8))
        dur_s = bar * (2.4 if last else 1.0) + 1.2
        sl, sr_ = am.synth_strings(pad, dur_s, swell, bright_hz=1500 + 1100 * swell, seed=720 + b)
        i0 = int(t0 * SR)
        i1 = min(N, i0 + len(sl))
        dl[i0:i1] += sl[:i1 - i0] * 0.2
        dr[i0:i1] += sr_[:i1 - i0] * 0.2
        wl[i0:i1] += sl[:i1 - i0] * 0.45
        wr[i0:i1] += sr_[:i1 - i0] * 0.45
        sub = am.synth_sub(bass, dur_s, gain=0.2 * swell + 0.05)
        am.add_st(dl, dr, sub, t0, gain=0.85)
        am.add_st(wl, wr, sub, t0, gain=0.18)
        steps = len(arp) if last else 8
        for s in range(steps):
            nt = t0 + s * beat * 0.5
            if nt > total - 1.6:
                break
            f = am.hz(arp[s % len(arp)])
            vel = (0.44 if s % 4 == 0 else 0.28) * (0.85 + 0.25 * swell)
            pan = float(np.clip((math.log2(f / 261.6) - 0.3) * 0.28, -0.5, 0.5))
            v = am.synth_piano(f, dur=3.4, vel=vel, bright=1.1)
            am.add_st(dl, dr, v, nt, gain=0.28, pan=pan)
            am.add_st(wl, wr, v, nt, gain=0.5, pan=pan)
            if s % 4 == 2:
                hp = am.synth_harp(f * (2.0 if f < 240 else 1.0), dur=2.0, vel=vel * 0.6)
                am.add_st(wl, wr, hp, nt + 0.01, gain=0.4, pan=-pan)
        if not last and b % 2 == 1 or b >= n_bars - 4:
            for k, note in enumerate(melody[b % 4] if not last else ["G4", "B4", "D5"]):
                nt = t0 + k * beat * (1.5 if not last else 1.0)
                if nt < total - 1.8:
                    v = am.synth_piano(am.hz(note), dur=4.0, vel=0.5 + 0.2 * swell, bright=1.12)
                    am.add_st(dl, dr, v, nt, gain=0.34, pan=0.12)
                    am.add_st(wl, wr, v, nt, gain=0.58, pan=0.12)
    # sound design synced to the picture
    for k, c in enumerate(clips):
        if c["id"].startswith("rise-") or c["id"] in ("dive", "pullout"):
            sw = am.foley_vortex_swirl(dur=min(2.2, c["dur"] + 0.4), lo=180.0, hi=1200.0, seed=900 + k)
            am.add_panning_st(dl, dr, sw, c["start"] - 0.1, gain=0.08, pan0=-0.6 if k % 2 else 0.6, pan1=0.6 if k % 2 else -0.6)
            am.add_panning_st(wl, wr, sw, c["start"] - 0.1, gain=0.16, pan0=-0.6 if k % 2 else 0.6, pan1=0.6 if k % 2 else -0.6)
        if c["id"].startswith("rise-"):
            a, b = ORDER.index(c["from"]), ORDER.index(c["floor"])
            n = b - a
            for m in range(n):
                t0 = 0.04 + 0.5 * m / max(1, n)
                tl = c["start"] + (t0 + 0.42 * 0.85) * c["dur"]
                snd = am.foley_concrete(100 + k * 10 + m)
                am.add_st(dl, dr, snd, tl, gain=0.12, pan=0.0)
                am.add_st(wl, wr, snd, tl, gain=0.1)
        if c["id"] == "assembly":
            for i in range(14):
                tl = c["start"] + 0.25 + i * 0.27 + 0.5
                snd = am.foley_concrete(40 + i) if i % 3 else am.foley_timber(60 + i)
                am.add_st(dl, dr, snd, tl, gain=0.13, pan=(i - 6.5) / 14)
                am.add_st(wl, wr, snd, tl, gain=0.1, pan=(i - 6.5) / 14)
            sw = am.foley_vortex_swirl(dur=2.0, lo=150.0, hi=900.0, seed=77)
            am.add_st(wl, wr, sw, c["start"] + 4.5, gain=0.16)
        if c.get("title"):
            ch = am.foley_chime(600 + k)
            at = c["start"] + (0.6 if c["title"] == "open" else 1.1)
            am.add_st(dl, dr, ch, at, gain=0.14)
            am.add_st(wl, wr, ch, at, gain=0.3)
    ir_l, ir_r = am.make_hall_ir(dur=2.4, seed=3011)
    rl = signal.oaconvolve(wl, ir_l, mode="full")[:N]
    rr = signal.oaconvolve(wr, ir_r, mode="full")[:N]
    ml = dl + rl * 0.84 + rr * 0.16
    mr = dr + rr * 0.84 + rl * 0.16
    N2 = int(total * SR)
    ml, mr = ml[:N2], mr[:N2]
    fi, fo = int(0.4 * SR), int(2.0 * SR)
    for m in (ml, mr):
        m[:fi] *= np.linspace(0, 1, fi) ** 1.5
        m[-fo:] *= np.linspace(1, 0, fo) ** 1.8
    pk = max(np.abs(ml).max(), np.abs(mr).max(), 1e-9)
    ml = np.tanh(ml / pk * 1.15) * 0.84
    mr = np.tanh(mr / pk * 1.15) * 0.84
    inter = np.empty(N2 * 2, dtype=np.int16)
    inter[0::2] = np.clip(ml * 32767, -32768, 32767).astype(np.int16)
    inter[1::2] = np.clip(mr * 32767, -32768, 32767).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(inter.tobytes())
    print(f"[compose] score -> {wav_path.name}", flush=True)


if __name__ == "__main__":
    out_dir = Path(sys.argv[1])
    FOLLOW["on"] = "--follow" in sys.argv
    render(out_dir, Path(sys.argv[2]), audio="--no-audio" not in sys.argv, draft="--draft" in sys.argv,
           consume=FOLLOW["on"] and "--consume" in sys.argv)

"""
Live Architectural Assembly Reveal v3 (2-Act Cinema · Daylight) Producer for SOLAVITA Floor 03 (3.20 m).
Built on the v2 format with full compatibility for all post-v2 scene upgrades:
  - 26 Cycles-audited FOH GLBs (B01–F03) + Gói A Physical Realism materials
  - HeroDecorGLB (Pachira trees, potted plants, ceramic vases, walnut bowls, throw pillows)
  - WallFixtures (brass swan-arm wall sconces, carved lotus medallions, arc floor lamps)
  - D02 GLB Pleated Silk Dining Pendants & CofferedCeiling (Act 2)
  - Fixed enclosed Women's WC partition w_29 & walnut floor alignment
  - Synced N8AO camera alignment (zero ghost AO) + Day ('light') lighting mode
  - Preserves solavita-theme-indochine-3m2-assembly-v2.mp4 untouched -> outputs v3 MP4!
"""
import argparse
import base64
import json
import math
import shutil
import subprocess
import sys
import time
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy import signal
from playwright.sync_api import sync_playwright

# .agents/skills/solavita-cinema-video/scripts/record_assembly_reveal.py -> repo root is 4 parents up
REPO_ROOT = Path(__file__).resolve().parents[4]
SCRATCH_DIR = Path(tempfile.gettempdir()) / "solavita_assembly_reveal"
REPORTS_DIR = REPO_ROOT / "reports"
FLOOR_JSON = REPO_ROOT / "src" / "data" / "floor3-v11.14.json"
APP_URL = "http://localhost:5173/?fx=1&light=light"

FPS = 30
WIDTH = 1920
HEIGHT = 1080

ACT1_DUR = 26.50
ACT2_DUR = 31.10
XFADE_DUR = 0.90
TOTAL_DUR = round(ACT1_DUR + ACT2_DUR - XFADE_DUR, 2)  # 56.70s

EYE_Y = 1.60

THEME_META = {
    "indochine": {
        "out_mp4": REPORTS_DIR / "solavita-theme-indochine-3m2-assembly-v3.mp4",
        "title_kicker_in": "WARM INDOCHINE HERITAGE · ARCHITECTURAL ASSEMBLY",
        "title_sub_in": "FLOOR 03 · 3.20 M LIVE SPATIAL CONSTRUCTION",
        "title_kicker_out": "SOLAVITA DIGITAL TWIN · WARM INDOCHINE HERITAGE",
        "title_sub_out": "FLOOR 03 · 3.20 M REALISTIC INTERIOR · OM 11.14",
        "bug": "SOLAVITA · WARM INDOCHINE · 3.20 M",
        "accent": "#e5c384",
        "accent_soft": "rgba(229, 195, 132, 0.24)",
        # Subtle photographic BT.709 finishing (Gói A + AgX Daylight already calibrated cleanly)
        "grade": (
            "eq=contrast=1.03:brightness=0.004:saturation=1.04:gamma=1.01,"
            "colorbalance=rs=-0.006:gs=0.00:bs=0.006:rm=0.008:gm=0.003:bm=-0.008:rh=0.014:gh=0.007:bh=-0.010,"
            "unsharp=5:5:0.35:3:3:0.0,"
            "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"
        ),
        "lighting": "light",
    },
    "zen": {
        "out_mp4": REPORTS_DIR / "solavita-theme-dark-zen-3m2-assembly-v3.mp4",
        "title_kicker_in": "DARK ORIENTAL ZEN · ARCHITECTURAL ASSEMBLY",
        "title_sub_in": "FLOOR 03 · 3.20 M LIVE SPATIAL CONSTRUCTION · 2700K",
        "title_kicker_out": "SOLAVITA DIGITAL TWIN · DARK ORIENTAL ZEN",
        "title_sub_out": "FLOOR 03 · 3.20 M REALISTIC INTERIOR · OM 11.14",
        "bug": "SOLAVITA · DARK ORIENTAL ZEN · 3.20 M",
        "accent": "#d6b372",
        "accent_soft": "rgba(214, 179, 114, 0.24)",
        "grade": (
            "eq=contrast=1.05:brightness=0.015:saturation=1.04:gamma=1.02,"
            "colorbalance=rs=-0.01:gs=-0.004:bs=0.015:rm=0.008:gm=0.00:bm=-0.008:rh=0.025:gh=0.012:bh=-0.016,"
            "unsharp=5:5:0.38:3:3:0.0,"
            "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p"
        ),
        "lighting": "dark",
    },
}


def load_catalog_map():
    """Return {item_id: catalogKey} from floor3-v11.14.json plus PDF extras."""
    data = json.loads(FLOOR_JSON.read_text(encoding="utf-8"))
    cmap = {it["id"]: it["catalogKey"] for it in data["items"]}
    cmap["pdf_flower_table"] = "round_decor_table"
    return cmap


# ===================== SMOOTH KINEMATICS & CAMERA TRACKS =====================
def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def ease_trap(u, r=0.22):
    u = max(0.0, min(1.0, u))
    if u <= r:
        return (0.5 * u - (r / (2.0 * math.pi)) * math.sin(math.pi * u / r)) / (1.0 - r)
    elif u >= 1.0 - r:
        v = 1.0 - u
        return 1.0 - (0.5 * v - (r / (2.0 * math.pi)) * math.sin(math.pi * v / r)) / (1.0 - r)
    else:
        return (u - 0.5 * r) / (1.0 - r)


def catmull_rom(p0, p1, p2, p3, u):
    u2, u3 = u * u, u * u * u
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * u
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
    )


def eval_timed_spline(keyframes, t):
    if t <= keyframes[0][0]:
        _, p, l, f = keyframes[0]
        return list(p), list(l), float(f)
    if t >= keyframes[-1][0]:
        _, p, l, f = keyframes[-1]
        return list(p), list(l), float(f)

    idx = 0
    for i in range(len(keyframes) - 1):
        if keyframes[i][0] <= t <= keyframes[i + 1][0]:
            idx = i
            break

    t1, t2 = keyframes[idx][0], keyframes[idx + 1][0]
    u = (t - t1) / max(1e-6, t2 - t1)
    if idx == 0:
        u = u * u * (2.0 - u) if u < 0.5 else u
    elif idx == len(keyframes) - 2:
        u = 1.0 - (1.0 - u) * (1.0 - u) * (1.0 + u) if u > 0.5 else u

    k0 = keyframes[max(0, idx - 1)]
    k1 = keyframes[idx]
    k2 = keyframes[idx + 1]
    k3 = keyframes[min(len(keyframes) - 1, idx + 2)]

    pos = [catmull_rom(k0[1][a], k1[1][a], k2[1][a], k3[1][a], u) for a in range(3)]
    look = [catmull_rom(k0[2][a], k1[2][a], k2[2][a], k3[2][a], u) for a in range(3)]
    fov = catmull_rom(k0[3], k1[3], k2[3], k3[3], u)
    return pos, look, fov


# ACT 1: Elevated 3/4 Open-Roof Sweeping Crane following the Live Build Wavefront!
ACT1_KEYFRAMES = [
    # (time_s, pos[x,y,z], look[x,y,z], fov)
    ( 0.0, [14.8,  9.2, 14.6], [ 7.0, 1.15,  6.2], 46.0),  # Empty floorplan + Opening Title
    ( 3.2, [15.0,  8.9, 13.6], [ 7.6, 1.20,  5.3], 46.0),  # Wave 1: Lobby & Core dropping
    ( 6.8, [16.6,  8.6, 12.2], [ 9.5, 1.20,  4.4], 46.0),  # Wave 1->2: Open & Back Kitchen assembling
    (11.4, [23.6,  8.6, 12.2], [15.8, 1.10,  5.8], 46.0),  # Wave 2: Main Dining Hall & Domino Chairs!
    (15.6, [16.4,  9.3, 18.8], [10.3, 1.35,  9.4], 47.0),  # Wave 3: Display Island, Bar & Crystal Chandelier
    (19.6, [15.0,  8.5, 22.8], [ 9.2, 1.25, 13.4], 48.0),  # Wave 4: West Painting & Royal Carpets blooming!
    (22.8, [14.2,  8.8, 24.4], [11.6, 1.15, 15.2], 48.0),  # Wave 5: Walnut Lounge & VIP Curved Booth landing!
    (26.5, [19.4, 10.8, 24.0], [11.0, 1.15,  9.8], 49.0),  # Hero 100% Assembled Floor 03 Diorama Panorama!
]

ACT1_CHAPTERS = [
    ( 0.0, "ACT I  ·  01  ·  ARRIVAL LOBBY & OPEN KITCHEN ASSEMBLY"),
    ( 6.4, "ACT I  ·  02  ·  MAIN DINING HALL  —  DOMINO SEATING"),
    (11.4, "ACT I  ·  03  ·  CENTERPIECE, CURIO ISLAND & WELCOME BAR"),
    (15.6, "ACT I  ·  04  ·  WEST GALLERY, ROYAL CARPETS & VIP LOUNGE"),
    (22.8, "ACT I  ·  05  ·  FLOOR 03  —  3.20 M ARCHITECTURE COMPLETE"),
]


def pose_to_yp(pos, look):
    dx, dy, dz = look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]
    yaw = math.atan2(dx, dz)
    pitch = math.atan2(dy, math.hypot(dx, dz) + 1e-9)
    return yaw, pitch


_ARC_CACHE = {}


def eval_pos_arclength(pts, s):
    n = len(pts)
    if n == 2:
        p0, p1 = pts[0][0], pts[1][0]
        return [p0[a] + (p1[a] - p0[a]) * s for a in range(3)]
    key = tuple(tuple(p[0]) for p in pts)
    if key not in _ARC_CACHE:
        M = 200
        samples = []
        cum = [0.0]
        for k in range(M + 1):
            t = k / M
            seg_f = t * (n - 1)
            idx = min(n - 2, int(seg_f))
            lu = seg_f - idx
            k0, k1, k2, k3 = pts[max(0, idx - 1)][0], pts[idx][0], pts[idx + 1][0], pts[min(n - 1, idx + 2)][0]
            pt = [catmull_rom(k0[a], k1[a], k2[a], k3[a], lu) for a in range(3)]
            samples.append(pt)
            if k > 0:
                prev = samples[-2]
                cum.append(cum[-1] + math.sqrt(sum((pt[a] - prev[a]) ** 2 for a in range(3))))
        tot = max(1e-9, cum[-1])
        _ARC_CACHE[key] = ([c / tot for c in cum], samples)
    cum, samples = _ARC_CACHE[key]
    if s <= 0.0:
        return samples[0][:]
    if s >= 1.0:
        return samples[-1][:]
    lo, hi = 0, len(cum) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if cum[mid] < s:
            lo = mid
        else:
            hi = mid
    frac = (s - cum[lo]) / max(1e-9, cum[hi] - cum[lo])
    return [samples[lo][a] + (samples[hi][a] - samples[lo][a]) * frac for a in range(3)]


def eval_glide(pts, u, turn=0, ramp=0.14):
    s = ease_trap(u, r=ramp)
    pos = eval_pos_arclength(pts, s)
    p0, l0, f0 = pts[0]
    p1, l1, f1 = pts[-1]
    y0, pi0 = pose_to_yp(p0, l0)
    y1, pi1 = pose_to_yp(p1, l1)
    diff = (y1 - y0 + math.pi) % (2.0 * math.pi) - math.pi
    if turn > 0 and diff > 0.05:
        diff -= 2.0 * math.pi
    elif turn < 0 and diff < -0.05:
        diff += 2.0 * math.pi
    yaw = y0 + diff * s
    pitch = pi0 + (pi1 - pi0) * s
    fov = f0 + (f1 - f0) * s
    cp = math.cos(pitch)
    look = [pos[0] + cp * math.sin(yaw) * 4.0, pos[1] + math.sin(pitch) * 4.0, pos[2] + cp * math.cos(yaw) * 4.0]
    return pos, look, fov


# ACT 2: Unbroken Eye-Level (y = 1.60 m) Victory Walkthrough through the Completed 3.20 m Space!
ACT2_POSES = {
    "lobby_in":    ([ 4.25, EYE_Y,  9.30], [ 5.85, 1.56,  8.15], 57.0),
    "center":      ([ 6.30, EYE_Y,  8.18], [ 8.92, 1.84,  7.95], 58.0),
    "dining_teal": ([14.90, EYE_Y,  4.65], [17.35, 1.56,  2.35], 55.0),
    "display":     ([13.25, EYE_Y,  8.62], [12.36, 1.52, 11.35], 54.0),
    "bar":         ([ 9.55, EYE_Y,  8.60], [ 8.05, 1.24, 10.16], 53.0),
    "painting":    ([ 7.25, EYE_Y, 14.65], [ 6.60, 1.64, 11.65], 54.0),
    "booth":       ([11.85, EYE_Y, 17.92], [13.41, 1.20, 16.42], 59.0),
    "finale":      ([13.15, EYE_Y, 18.08], [13.15, 1.62, 15.35], 58.0),
}

ACT2_SEGMENTS = [
    # 0.0 -> 5.0s: Step through door_main into the Grand Centerpiece (Peony Urn + Cut-Crystal Chandelier)
    {"dur": 5.0, "pts": [
        ACT2_POSES["lobby_in"],
        ([ 5.45, EYE_Y, 8.28], [ 7.95, 1.68, 7.88], 58.0),
        ACT2_POSES["center"],
    ], "turn": 0, "ramp": 0.14, "chapter": "ACT II  ·  01  ·  GRAND CENTERPIECE  —  CRYSTAL CHANDELIER & PEONY URN"},

    # 5.0 -> 9.8s: Glide past Open Kitchen Pass into Main Dining Hall -> North Banquette & Teal Silk Panel
    {"dur": 4.8, "pts": [
        ACT2_POSES["center"],
        ([10.40, EYE_Y, 6.85], [14.20, 1.48, 4.10], 55.0),
        ACT2_POSES["dining_teal"],
    ], "turn": 0, "ramp": 0.10, "chapter": "ACT II  ·  02  ·  NORTH BANQUETTE & TEAL CHINOISERIE SILK PANEL"},

    # 9.8 -> 14.8s: Silky clockwise curve past Hand-Painted Chinoiserie Columns to Curio Display Island 3.41 m
    {"dur": 5.0, "pts": [
        ACT2_POSES["dining_teal"],
        ([15.65, EYE_Y, 6.75], [13.50, 1.46, 9.80], 54.0),
        ACT2_POSES["display"],
    ], "turn": +1, "ramp": 0.10, "chapter": "ACT II  ·  03  ·  CURIO DISPLAY ISLAND & CHINOISERIE COLUMNS"},

    # 14.8 -> 18.4s: Calm glide west to Bespoke Fluted Walnut Welcome Bar & Stools
    {"dur": 3.6, "pts": [
        ACT2_POSES["display"],
        ([11.35, EYE_Y, 8.60], [10.10, 1.34, 10.75], 54.0),
        ACT2_POSES["bar"],
    ], "turn": 0, "ramp": 0.12, "chapter": "ACT II  ·  04  ·  WELCOME BAR & INDOCHINE HERITAGE FINISHES"},

    # 18.4 -> 23.6s: Stroll cleanly past col_3b potted plant through archway into West Gallery & Landscape Painting
    {"dur": 5.2, "pts": [
        ACT2_POSES["bar"],
        ([10.22, EYE_Y, 11.48], [ 7.15, 1.54, 11.65], 54.0),
        ([ 8.55, EYE_Y, 13.70], [ 6.75, 1.60, 11.65], 54.0),
        ACT2_POSES["painting"],
    ], "turn": +1, "ramp": 0.10, "chapter": "ACT II  ·  05  ·  KHUNG TRANH LỚN  —  VIETNAMESE LANDSCAPE GALLERY"},

    # 23.6 -> 28.2s: Stroll past Bird-and-Vine Lounge Rug & Brass Floor Lamps into VIP Curved Booth
    {"dur": 4.6, "pts": [
        ACT2_POSES["painting"],
        ([ 9.15, EYE_Y, 13.55], [11.75, 1.12, 14.85], 56.0),
        ([ 9.85, EYE_Y, 16.95], [13.20, 1.16, 16.25], 58.0),
        ACT2_POSES["booth"],
    ], "turn": +1, "ramp": 0.10, "chapter": "ACT II  ·  06  ·  ROYAL LOUNGE CARPETS & VIP CURVED BOOTH"},

    # 28.2 -> 31.1s: Calm closing eye-level glance + Closing SOLAVITA Brand Card & fade-out
    {"dur": 2.9, "pts": [
        ACT2_POSES["booth"],
        ACT2_POSES["finale"],
    ], "turn": 0, "ramp": 0.22, "chapter": "SOLAVITA FLOOR 03  ·  3.20 M REALISTIC INTERIOR"},
]
assert abs(sum(s["dur"] for s in ACT2_SEGMENTS) - ACT2_DUR) < 1e-6


def sample_act1(t):
    pos, look, fov = eval_timed_spline(ACT1_KEYFRAMES, t)
    chapter = ACT1_CHAPTERS[0][1]
    for tc, ch in ACT1_CHAPTERS:
        if t >= tc:
            chapter = ch

    title_alpha, title_kind = 0.0, "in"
    if 0.25 <= t <= 2.95:
        title_alpha = min(smoothstep(0.25, 0.90, t), 1.0 - smoothstep(2.20, 2.95, t))

    fade = 0.0
    if t < 0.75:
        fade = 1.0 - smoothstep(0.0, 0.75, t)

    return {
        "act": 1,
        "t": t,
        "pos": pos, "look": look, "fov": fov,
        "chapter": chapter,
        "titleAlpha": title_alpha, "titleKind": title_kind,
        "fade": fade,
    }


def sample_act2(t):
    cur = 0.0
    pos, look, fov, chapter = ACT2_POSES["finale"][0], ACT2_POSES["finale"][1], ACT2_POSES["finale"][2], ACT2_SEGMENTS[-1]["chapter"]
    for idx, seg in enumerate(ACT2_SEGMENTS):
        dur = seg["dur"]
        if t <= cur + dur + 1e-6 or idx == len(ACT2_SEGMENTS) - 1:
            lt = max(0.0, min(dur, t - cur))
            pos, look, fov = eval_glide(seg["pts"], lt / max(1e-6, dur), turn=seg.get("turn", 0), ramp=seg.get("ramp", 0.14))
            chapter = seg["chapter"]
            break
        cur += dur

    title_alpha, title_kind = 0.0, "out"
    a, b = ACT2_DUR - 3.60, ACT2_DUR - 0.45
    if a <= t <= b:
        title_alpha = min(smoothstep(a, a + 0.80, t), 1.0 - smoothstep(b - 0.55, b, t))

    fade = 0.0
    if t > ACT2_DUR - 1.15:
        fade = smoothstep(ACT2_DUR - 1.15, ACT2_DUR, t)

    return {
        "act": 2,
        "t": t,
        "pos": pos, "look": look, "fov": fov,
        "chapter": chapter,
        "titleAlpha": title_alpha, "titleKind": title_kind,
        "fade": fade,
    }


# ===================== BROWSER INJECTION: ZERO-SRC UNBATCHING & WAVEFRONT ENGINE (v3) =====================
INJECT_JS = r"""
(cfg) => {
  const m = cfg.meta;
  const catalogMap = cfg.catalogMap || {};

  // 1. Hide all app HUD, Realism pill & Day/Night pill while keeping RealismFX 100% active
  const style = document.createElement('style');
  style.id = 'assembly-reveal-style';
  style.textContent = `
    .top-bar, .breadcrumb, .left-rail, .rail-panel, .rail-reopen, .tool-bar,
    .map-dock, .camera-dock, .status-line, .inspector, .shift-panel,
    .station-card, .layout-editor, .action-hud, .action-timeline,
    .crosshair, .aim-hint, .look-prompt, .station-badge, .content-error,
    .popover, .popover-scrim, .guide-overlay, .plan-overlay, .loading,
    button[title*="ảnh thật"], button[title*="Ảnh thật"],
    button[title*="ánh sáng"], button[title*="Ban ngày"] {
      display: none !important; opacity: 0 !important; visibility: hidden !important;
    }
    .vignette {
      background: radial-gradient(92% 84% at 50% 50%, transparent 60%, rgba(4, 4, 4, 0.34) 100%) !important;
      z-index: 30 !important;
    }
    #cinema-stage {
      position: fixed; inset: 0; pointer-events: none; z-index: 900; overflow: hidden;
      font-family: 'DM Sans', system-ui, sans-serif;
    }
    #cinema-hud-bottom {
      position: absolute; left: 0; right: 0; bottom: 0; height: 92px; z-index: 920;
      display: flex; align-items: flex-end; justify-content: space-between;
      padding: 0 54px 28px;
      background: linear-gradient(180deg, transparent 0%, rgba(6, 5, 4, 0.54) 100%);
    }
    #cinema-chapter {
      display: flex; align-items: center; gap: 14px;
      color: rgba(248, 244, 236, 0.93);
      font-family: 'Manrope', sans-serif; font-size: 13px; font-weight: 600;
      letter-spacing: 0.22em; text-transform: uppercase;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.78);
    }
    #cinema-chapter::before {
      content: ''; width: 26px; height: 1.5px;
      background: linear-gradient(90deg, ${m.accent}, ${m.accent_soft}); display: inline-block;
    }
    #cinema-right-cluster {
      display: flex; align-items: center; gap: 22px;
    }
    #assembly-meter {
      display: flex; align-items: center; gap: 10px;
      opacity: 1; transition: opacity 0.2s linear;
    }
    #assembly-meter-label {
      color: rgba(248, 244, 236, 0.78);
      font-family: 'Manrope', sans-serif; font-size: 10.5px; font-weight: 700;
      letter-spacing: 0.22em; text-transform: uppercase;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.82);
      min-width: 112px; text-align: right;
    }
    #assembly-meter-track {
      width: 120px; height: 3px; border-radius: 2px;
      background: rgba(255, 255, 255, 0.18); overflow: hidden;
    }
    #assembly-meter-fill {
      width: 0%; height: 100%; border-radius: 2px;
      background: linear-gradient(90deg, ${m.accent_soft}, ${m.accent});
    }
    #cinema-brand-bug {
      color: ${m.accent}; opacity: 0.88;
      font-family: 'Manrope', sans-serif; font-size: 11.5px; font-weight: 700;
      letter-spacing: 0.28em; text-transform: uppercase;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.82);
    }
    #cinema-title-wrap {
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; z-index: 915; opacity: 0; text-align: center;
      background: radial-gradient(50% 36% at 50% 50%, rgba(6, 5, 4, 0.78) 0%, rgba(6, 5, 4, 0.28) 58%, transparent 100%);
    }
    #cinema-title-kicker {
      font-family: 'DM Sans', sans-serif; font-size: 12.5px; font-weight: 600;
      letter-spacing: 0.42em; color: ${m.accent}; text-transform: uppercase;
      margin-bottom: 16px; text-shadow: 0 2px 18px rgba(0,0,0,0.88);
    }
    #cinema-title-main {
      font-family: 'Manrope', sans-serif; font-size: 80px; font-weight: 800;
      letter-spacing: 0.36em; padding-left: 0.36em; color: #faf6ed; line-height: 1.05;
      text-shadow: 0 10px 44px rgba(0, 0, 0, 0.88), 0 2px 12px rgba(0, 0, 0, 0.72);
    }
    #cinema-title-rule {
      height: 1.5px; width: 220px; margin: 22px auto 18px;
      background: linear-gradient(90deg, transparent, ${m.accent}, transparent);
    }
    #cinema-title-sub {
      font-family: 'DM Sans', sans-serif; font-size: 14px; font-weight: 500;
      letter-spacing: 0.34em; padding-left: 0.34em; color: rgba(244, 240, 232, 0.94);
      text-transform: uppercase; text-shadow: 0 2px 16px rgba(0,0,0,0.92);
    }
    #cinema-fade { position: fixed; inset: 0; background: #050505; opacity: 0; z-index: 950; pointer-events: none; }
  `;
  document.head.appendChild(style);

  const stage = document.createElement('div');
  stage.id = 'cinema-stage';
  stage.innerHTML = `
    <div id="cinema-title-wrap">
      <div id="cinema-title-kicker">${m.title_kicker_in}</div>
      <div id="cinema-title-main">SOLAVITA</div>
      <div id="cinema-title-rule"></div>
      <div id="cinema-title-sub">${m.title_sub_in}</div>
    </div>
    <div id="cinema-hud-bottom">
      <div id="cinema-chapter">ACT I · ARCHITECTURAL ASSEMBLY</div>
      <div id="cinema-right-cluster">
        <div id="assembly-meter">
          <div id="assembly-meter-label">BUILD · 0%</div>
          <div id="assembly-meter-track"><div id="assembly-meter-fill"></div></div>
        </div>
        <div id="cinema-brand-bug">${m.bug}</div>
      </div>
    </div>
    <div id="cinema-fade"></div>
  `;
  document.body.appendChild(stage);

  const k = window.__kitchen;
  const renderer = k.renderer;
  const scene = k.scene;

  renderer.setPixelRatio(1.0);
  if (renderer.shadowMap) {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
  }

  if (k.shift && k.shift.useShift) k.shift.useShift.getState().stop();
  k.game.getState().setQuality('high');
  k.game.getState().setCamera('isometric');
  k.game.setState({ selected: null, pending: null });

  // 2. Helper: hide characters, path lines & selection rings without touching Bar StaffRiser, carpet rings or chandelier!
  function hideCharactersAndRings(sc) {
    sc.traverse((obj) => {
      if (!obj) return;
      if (obj.isSkinnedMesh) {
        obj.visible = false;
        if (obj.parent) obj.parent.visible = false;
      } else if (obj.isMesh && obj.geometry) {
        const gt = obj.geometry.type;
        if (gt === 'OctahedronGeometry') {
          const rad = obj.geometry.parameters && obj.geometry.parameters.radius;
          if (rad && rad < 0.5) obj.visible = false;
        } else if (gt === 'RingGeometry') {
          const outerR = obj.geometry.parameters && obj.geometry.parameters.outerRadius;
          if (outerR && outerR < 0.75) obj.visible = false;
        }
      } else if (obj.isLine) {
        obj.visible = false;
      }
      const nm = (obj.name || '').toLowerCase();
      // NOTE: Do NOT match 'staff' because B05 bar_counter_indochine.glb contains 'StaffRiser'!
      if (
        nm.includes('chef') || nm.includes('character') || nm.includes('agent') ||
        nm.includes('avatar') || nm.includes('guest') || nm.includes('server') ||
        nm.includes('steward')
      ) {
        obj.visible = false;
      }
    });
  }

  function hash01(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 1000) / 1000;
  }

  function classifyItem(id, catKey, wx, wz) {
    const kLow = (catKey || '').toLowerCase();
    const idLow = (id || '').toLowerCase();

    if (kLow === 'floor_drain') return null;
    if (kLow === 'heating_lamp_ceiling') return null;

    // Tier 0: Structural interior walls, columns, doors, elevator doors, fire stairs
    if (
      kLow === 'partition_wall' || kLow === 'column_square' ||
      kLow.startsWith('door_') || kLow === 'elevator_door_bank' || kLow === 'staircase_fire_exit'
    ) {
      return { tier: 0, kind: 'drop', offset: 0.00, dur: 0.84, dropH: 3.60, bounce: 0.012, foley: 'heavy_wall' };
    }
    // Tier 1: Floor carpets & radial medallion
    if (kLow === '__rug__' || kLow === '__medallion__') {
      return { tier: 1, kind: 'bloom', offset: 0.14, dur: 0.72, dropH: 0.0, bounce: 0.0, foley: 'soft_whoosh' };
    }
    // Tier 4: Domino chairs, bar stools & small tabletop/sofa props
    if (kLow === 'dining_chair' || idLow.includes('chair') || kLow === 'bar_stool' || idLow.includes('stool') || kLow === '__prop__') {
      return { tier: 4, kind: 'drop', offset: 0.62, dur: 0.68, dropH: 3.85, bounce: 0.036, foley: 'chair_tap' };
    }
    // Tier 3: Tables, service trolleys, potted floor plants & arc floor lamps
    if (
      kLow === 'dining_table_2' || kLow === 'neutral_table' ||
      kLow === 'clean_landing_table' || kLow === 'soiled_dish_table' ||
      kLow === 'service_trolley' || idLow.includes('trolley') ||
      kLow === '__plant__' || kLow === '__floorlamp__'
    ) {
      return { tier: 3, kind: 'drop', offset: 0.44, dur: 0.78, dropH: 4.15, bounce: 0.030, foley: 'wood_settle' };
    }
    // Tier 5: Hero lighting & wall artwork (Chandelier, KHUNG TRANH LON, Pendants, Wall Sconces, Lotus Medallions)
    if (kLow === '__chandelier__' || kLow === '__painting__' || kLow === '__pendant__' || kLow === '__sconce__') {
      return { tier: 5, kind: 'drop', offset: kLow === '__sconce__' ? 0.38 : 0.80, dur: 0.96, dropH: 2.85, bounce: 0.018, foley: 'crystal_chime' };
    }
    // Tier 2: All heavy fixtures, kitchen line, islands, counters, booths, sofas, flower urn, WC fixtures
    return { tier: 2, kind: 'drop', offset: 0.25, dur: 0.86, dropH: 3.95, bounce: 0.024, foley: 'timber_thud' };
  }

  function computeWaveTime(wx, wz, id, catKey) {
    const jitter = hash01(id) * 0.22;
    if (catKey === '__chandelier__') return 14.15;
    if (catKey === '__medallion__')  return 13.05;
    if (id === 'pdf_flower_table')   return 13.40;
    if (catKey === '__painting__')   return 16.45;
    if (catKey === '__rug__') {
      return wz > 15.4 ? 19.35 : 18.10;
    }

    // Wave 1: Arrival Lobby, Elevators & Back/Open Kitchen (1.35s -> 6.30s)
    if ((wx < 6.3 && wz < 11.4) || (wx < 13.5 && wz < 6.35)) {
      const u = Math.max(0, Math.min(1, (wx / 13.5) * 0.68 + (1.0 - Math.min(wz, 11.4) / 11.4) * 0.32));
      return 1.35 + u * 4.75 + jitter * 0.6;
    }
    // Wave 2: Main Dining Hall, North Banquette & East Glass Facade (6.20s -> 11.40s)
    if (wx >= 13.5 && wz < 12.2) {
      const u = Math.max(0, Math.min(1, (wz / 12.2) * 0.60 + ((wx - 13.5) / 8.0) * 0.40));
      return 6.20 + u * 4.95 + jitter;
    }
    // Wave 3: Grand Centerpiece, Curio Display Island & Welcome Bar (11.15s -> 15.55s)
    if (wx >= 6.3 && wx < 14.2 && wz >= 6.35 && wz < 11.85) {
      const u = Math.max(0, Math.min(1, 1.0 - (wx - 6.3) / 7.9));
      return 11.15 + u * 4.20 + jitter * 0.8;
    }
    // Wave 4: West Feature Gallery, West Sofa & Washroom Core (15.40s -> 18.45s)
    if (wx < 9.55 && wz >= 11.4) {
      const u = Math.max(0, Math.min(1, (wz - 11.4) / 7.2));
      return 15.40 + u * 2.85 + jitter * 0.7;
    }
    // Wave 5: Walnut Lounge & VIP Curved Booth South Bay (17.85s -> 21.75s)
    const u = Math.max(0, Math.min(1, ((wx - 9.55) / 9.5) * 0.45 + ((wz - 11.85) / 6.8) * 0.55));
    return 17.85 + u * 3.65 + jitter * 0.8;
  }

  // 4. Discover, Unbatch & Register All Animatable Assets for Act 1 (including v3 GLB pendants, HeroDecorGLB & WallFixtures!)
  const assemblyState = {
    initialized: false,
    active: false,
    bakedGroups: [],
    groundShadows: null,
    sheerMats: [],
    items: [],
  };

  function setupAssemblyOnce() {
    if (assemblyState.initialized) return;
    scene.updateMatrixWorld(true);

    const seen = new Set();

    // A) Hide GroundShadows InstancedMesh during Act 1 & locate sheer perimeter curtains so Act 1 crane sees crystal-clear inside!
    const sheerSeen = new Set();
    scene.traverse((obj) => {
      if (obj.isInstancedMesh && obj.userData && typeof obj.userData.fixtures === 'number') {
        assemblyState.groundShadows = obj;
      }
      if (obj.isMesh && obj.material && !obj.userData.entityId) {
        const mat = obj.material;
        // Curtains.tsx sheerMat: transparent DoubleSide linen voile without glass transmission (opacity ~0.40-0.65, >= 2000 verts)
        const vCount = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position ? obj.geometry.attributes.position.count : 0;
        if (mat.transparent && !mat.transmission && mat.side === 2 && mat.opacity >= 0.30 && mat.opacity <= 0.85 && vCount > 1500 && !sheerSeen.has(mat)) {
          sheerSeen.add(mat);
          assemblyState.sheerMats.push({ mat, origOpacity: mat.opacity });
        }
      }
    });

    // B) Find StaticBatch baked groups
    const bakedSet = new Set();
    scene.traverse((obj) => {
      if (obj.isGroup && obj.userData && obj.userData.batchSkip === true) {
        const hasPickRanges = obj.children.some((c) => c.isMesh && c.userData && c.userData.pickRanges);
        if (hasPickRanges) {
          bakedSet.add(obj);
          assemblyState.bakedGroups.push(obj);
        }
      }
    });

    function registerAnimItem(obj, id, catKey) {
      if (!obj || seen.has(obj)) return;
      if (obj.userData && obj.userData.overhead) return;
      seen.add(obj);

      const wp = new obj.position.constructor();
      obj.getWorldPosition(wp);
      const wx = wp.x, wz = wp.z;

      const cls = classifyItem(id, catKey, wx, wz);
      if (!cls) return;

      const lights = [];
      obj.traverse((c) => {
        if (c.isPointLight) {
          lights.push({ light: c, baseIntensity: c.intensity });
        }
        if (c.isMesh) {
          if (c.geometry && c.geometry.type === 'RingGeometry') {
            const oR = c.geometry.parameters && c.geometry.parameters.outerRadius;
            if (oR && oR < 0.75) return;
          }
          c.visible = true;
          if (catKey !== '__chandelier__' && catKey !== '__rug__' && catKey !== '__medallion__' && catKey !== '__pendant__') {
            const mat = c.material;
            if (mat && !mat.transparent && !(mat.transmission > 0.1) && !(c.userData && c.userData.noShadow)) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          }
        }
      });

      const baseWave = computeWaveTime(wx, wz, id, catKey);
      let extraStagger = 0.0;
      if (cls.tier === 4) {
        extraStagger = (hash01(id + '_domino') * 0.42);
      }

      assemblyState.items.push({
        obj,
        id,
        catKey,
        tier: cls.tier,
        kind: cls.kind,
        tStart: baseWave + cls.offset + extraStagger,
        dur: cls.dur,
        dropH: cls.dropH,
        bounce: cls.bounce,
        foley: cls.foley,
        basePos: obj.position.clone(),
        baseScale: obj.scale.clone(),
        lights,
        wx,
        wz,
      });
    }

    // Walk every StaticBatch parent to restore & register all Furniture and Equipment items
    for (const baked of bakedSet) {
      const batchRoot = baked.parent;
      if (!batchRoot) continue;
      baked.visible = false;

      for (const ch of batchRoot.children) {
        if (ch === baked) continue;
        if (ch.name && (catalogMap[ch.name] || ch.userData.entityId)) {
          const id = ch.name || ch.userData.entityId;
          registerAnimItem(ch, id, catalogMap[id] || '');
        } else if (ch.children && ch.children.length > 0) {
          for (const sub of ch.children) {
            const id = sub.name || (sub.userData && sub.userData.entityId);
            if (id) {
              const cat = catalogMap[id] || (id.includes('chair') ? 'dining_chair' : id.includes('trolley') ? 'service_trolley' : '');
              registerAnimItem(sub, id, cat);
            }
          }
        }
      }
    }

    // C) Register ALL unbatched EquipmentModels, ConfiguredObjects & RuntimeTray
    scene.traverse((obj) => {
      if (seen.has(obj)) return;
      const eid = (obj.userData && obj.userData.entityId) || (obj.name && catalogMap[obj.name] ? obj.name : '');
      if (eid) {
        let p = obj.parent, dup = false;
        while (p) { if (seen.has(p)) { dup = true; break; } p = p.parent; }
        if (!dup) {
          const cat = catalogMap[eid] || (eid.includes('chair') ? 'dining_chair' : eid.includes('trolley') ? 'service_trolley' : '__prop__');
          registerAnimItem(obj, eid, cat);
        }
      }
    });

    // C2) Register EquipmentContents / Effects
    let fxIdx = 0;
    scene.traverse((obj) => {
      if (seen.has(obj) || bakedSet.has(obj) || !obj.isGroup) return;
      if (obj.userData && obj.userData.batchSkip === true && obj.children.some((c) => c.isMesh)) {
        let p = obj.parent, dup = false;
        while (p) { if (seen.has(p) || bakedSet.has(p)) { dup = true; break; } p = p.parent; }
        if (!dup) {
          fxIdx++;
          registerAnimItem(obj, 'equip_fx_' + fxIdx, '__prop__');
        }
      }
    });

    // D) Register ThemeDecor items: Medallion, CrystalChandelier, Painting, RoyalCarpets, HeroDecorGLB & WallFixtures!
    let pendIdx = 0, rugIdx = 0, heroIdx = 0, fixIdx = 0;
    for (const topChild of scene.children) {
      if (!topChild.isGroup) continue;
      // Identify ThemeDecor's root group: contains the radial Medallion mesh OR CrystalChandelier
      const isThemeDecor = topChild.children.some((c) =>
        (c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry' && Math.abs(c.position.y - 0.012) < 0.05) ||
        (c.isGroup && c.children.length > 0 && c.children.some((g) => g.isPointLight))
      );

      for (const ch of topChild.children) {
        if (seen.has(ch)) continue;
        const wp = new ch.position.constructor();
        ch.getWorldPosition(wp);

        // 1. Medallion
        if (ch.isMesh && ch.geometry && ch.geometry.type === 'CircleGeometry' && Math.abs(wp.y - 0.012) < 0.05 && wp.x > 6 && wp.x < 12) {
          registerAnimItem(ch, 'decor_medallion', '__medallion__');
          continue;
        }
        if (!ch.isGroup) continue;

        let hasPL = false, hasPlaneArt = false, meshCount = 0, maxY = -999, minY = 999;
        ch.traverse((c) => {
          if (c.isPointLight) hasPL = true;
          if (c.isMesh) {
            meshCount++;
            if (c.geometry && c.geometry.type === 'PlaneGeometry' && c.position.y > 1.3 && c.position.y < 2.4) {
              hasPlaneArt = true;
            }
            const p2 = new c.position.constructor();
            c.getWorldPosition(p2);
            if (p2.y > maxY) maxY = p2.y;
            if (p2.y < minY) minY = p2.y;
          }
        });

        // 2. CrystalChandelier
        if (hasPL && meshCount >= 3 && Math.hypot(wp.x - 8.92, wp.z - 7.95) < 1.5) {
          registerAnimItem(ch, 'decor_chandelier', '__chandelier__');
          continue;
        }
        // 3. KHUNG TRANH LON Painting
        if (hasPlaneArt && wp.z > 10.2 && wp.z < 12.8 && wp.x > 4.0 && wp.x < 10.5) {
          registerAnimItem(ch, 'decor_painting', '__painting__');
          continue;
        }
        // 4. RoyalCarpet / Rug
        if (meshCount >= 1 && maxY < 0.15 && minY > -0.05 && wp.z > 12.5 && wp.x > 8.5) {
          rugIdx++;
          registerAnimItem(ch, 'decor_rug_' + rugIdx, '__rug__');
          continue;
        }
        // 5. v3 NEW: HeroDecorGLB (root at 0,0,0 with individual plant/tree/vase/bowl/pillow GLB children)
        //    and WallFixtures (root at 0,0,0 with individual sconce/medallion/floorLamp children)!
        if (isThemeDecor && Math.hypot(wp.x, wp.z) < 0.25 && ch.children.length >= 2) {
          for (const sub of ch.children) {
            if (seen.has(sub)) continue;
            const swp = new sub.position.constructor();
            sub.getWorldPosition(swp);
            if (swp.x < 0.1 && swp.z < 0.1) continue;
            // Classify by elevation & mesh count:
            //   - Sconces & lotus medallions sit at y > 1.2 m
            //   - Coffee table vases/bowls & sofa pillows sit at 0.30 < y < 0.80 m
            //   - Floor plants, Pachira trees & arc floor lamps sit at y <= 0.15 m
            if (swp.y > 1.2) {
              fixIdx++;
              registerAnimItem(sub, 'wall_fixture_' + fixIdx, '__sconce__');
            } else if (swp.y > 0.25) {
              heroIdx++;
              registerAnimItem(sub, 'hero_prop_' + heroIdx, '__prop__');
            } else {
              // Distinguish floor lamp (has Pleated_Silk_Shade) from potted plant / Pachira tree
              let isLamp = false;
              sub.traverse((cc) => {
                if (cc.isMesh && cc.material && (cc.material.name || '').includes('Pleated_Silk_Shade')) isLamp = true;
              });
              if (isLamp) {
                fixIdx++;
                registerAnimItem(sub, 'floor_lamp_' + fixIdx, '__floorlamp__');
              } else {
                heroIdx++;
                registerAnimItem(sub, 'hero_plant_' + heroIdx, '__plant__');
              }
            }
          }
        }
      }
    }

    // E) Register DiningPendants inside Architecture (v3 GLB 1-child OR legacy 7-mesh, anchored at y ~ 2.50)
    scene.traverse((obj) => {
      if (seen.has(obj) || !obj.isGroup) return;
      if (Math.abs(obj.position.y - 2.50) < 0.08 && obj.position.x > 1.0 && obj.position.z > 1.0) {
        let isPendant = (obj.children.length === 7 && obj.children.every((c) => c.isMesh));
        if (!isPendant && obj.children.length === 1) {
          obj.traverse((c) => {
            if (c.isMesh && c.material && ((c.material.name || '').includes('Pleated_Silk_Shade') || (c.material.name || '').includes('Opal_Ribbed'))) {
              isPendant = true;
            }
          });
        }
        if (isPendant) {
          pendIdx++;
          registerAnimItem(obj, 'decor_pendant_' + pendIdx, '__pendant__');
        }
      }
    });

    assemblyState.items.sort((a, b) => (a.tStart + 0.80 * a.dur) - (b.tStart + 0.80 * b.dur));
    assemblyState.initialized = true;
    assemblyState.active = true;
    if (assemblyState.groundShadows) assemblyState.groundShadows.visible = false;
  }

  function applyAssemblyAtTime(t) {
    setupAssemblyOnce();
    assemblyState.active = true;
    if (assemblyState.groundShadows) assemblyState.groundShadows.visible = false;
    for (const b of assemblyState.bakedGroups) b.visible = false;
    for (const s of assemblyState.sheerMats) {
      if (Math.abs(s.mat.opacity - 0.14) > 0.005) {
        s.mat.opacity = 0.14;
        s.mat.needsUpdate = true;
      }
    }

    let landedCount = 0;
    const total = Math.max(1, assemblyState.items.length);

    for (const it of assemblyState.items) {
      const p = (t - it.tStart) / it.dur;
      if (p <= 0.0) {
        it.obj.visible = false;
        for (const l of it.lights) l.light.intensity = 0;
      } else if (p >= 1.0) {
        it.obj.visible = true;
        it.obj.position.copy(it.basePos);
        it.obj.scale.copy(it.baseScale);
        for (const l of it.lights) l.light.intensity = l.baseIntensity;
        landedCount++;
      } else {
        it.obj.visible = true;
        if (p >= 0.80) landedCount++;
        if (it.kind === 'bloom') {
          const e = 1.0 - Math.pow(1.0 - p, 3.0);
          const sc = Math.max(0.001, e);
          it.obj.position.copy(it.basePos);
          it.obj.scale.set(it.baseScale.x * sc, it.baseScale.y, it.baseScale.z * sc);
        } else {
          let dy = 0.0;
          let syMult = 1.0;
          let sFade = 1.0;

          if (p < 0.18) {
            const u = p / 0.18;
            const sm = u * u * (3.0 - 2.0 * u);
            sFade = 0.45 + 0.55 * sm;
          }

          if (p < 0.80) {
            const u = p / 0.80;
            dy = it.dropH * Math.pow(1.0 - u, 2.35);
          } else {
            const v = (p - 0.80) / 0.20;
            dy = it.bounce * Math.sin(v * Math.PI) * Math.pow(1.0 - v, 1.4);
            if (it.tier >= 2 && it.tier <= 4) {
              syMult = 1.0 - 0.024 * Math.sin(v * Math.PI) * (1.0 - v);
            }
          }

          it.obj.position.set(it.basePos.x, it.basePos.y + dy, it.basePos.z);
          it.obj.scale.set(it.baseScale.x * sFade, it.baseScale.y * sFade * syMult, it.baseScale.z * sFade);

          if (it.lights.length > 0) {
            const lAlpha = Math.max(0, Math.min(1, (p - 0.55) / 0.45));
            const ls = lAlpha * lAlpha * (3 - 2 * lAlpha);
            for (const l of it.lights) l.light.intensity = l.baseIntensity * ls;
          }
        }
      }
    }

    return Math.round((landedCount / total) * 100);
  }

  function restoreFullSceneForAct2() {
    assemblyState.active = false;
    for (const it of assemblyState.items) {
      it.obj.visible = true;
      it.obj.position.copy(it.basePos);
      it.obj.scale.copy(it.baseScale);
      for (const l of it.lights) l.light.intensity = l.baseIntensity;
    }
    for (const b of assemblyState.bakedGroups) b.visible = true;
    for (const s of assemblyState.sheerMats) {
      s.mat.opacity = s.origOpacity;
      s.mat.needsUpdate = true;
    }
    if (assemblyState.groundShadows) assemblyState.groundShadows.visible = true;
    k.game.getState().setCamera('third'); // Closes lit 3.20 m ceiling + CofferedCeiling + re-bakes StaticBatch!
    window.__cinemaForceShadow = true;
  }

  // 5. Drive the live scene camera directly (via __camPose + exact FOV sync) so N8AO, Bloom & GlassLod stay 100% pixel-aligned!
  const origRender = renderer.render.bind(renderer);
  window.__cinemaForceShadow = true;
  window.__assemblyCurrentTime = 0.0;
  window.__cinemaDesiredFov = 46.0;

  renderer.render = function (sc, camera) {
    if (Math.abs(renderer.getPixelRatio() - 1.0) > 0.01) renderer.setPixelRatio(1.0);
    if (sc === scene) {
      hideCharactersAndRings(sc);
      if (assemblyState.active) {
        applyAssemblyAtTime(window.__assemblyCurrentTime);
      }
      if (camera && camera.isPerspectiveCamera && window.__camPose) {
        const pose = window.__camPose;
        camera.fov = window.__cinemaDesiredFov;
        camera.aspect = 1920 / 1080;
        camera.near = 0.08;
        camera.far = 160;
        camera.up.set(0, 1, 0);
        camera.position.set(pose.p[0], pose.p[1], pose.p[2]);
        camera.lookAt(pose.t[0], pose.t[1], pose.t[2]);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
      }
      if (renderer.shadowMap && ((assemblyState.active && window.__cinemaShadowFrame) || window.__cinemaForceShadow)) {
        renderer.shadowMap.needsUpdate = true;
        window.__cinemaForceShadow = false;
        window.__cinemaShadowFrame = false;
      }
    }
    return origRender(sc, camera);
  };

  const chapterEl = document.getElementById('cinema-chapter');
  const meterEl = document.getElementById('assembly-meter');
  const meterLabel = document.getElementById('assembly-meter-label');
  const meterFill = document.getElementById('assembly-meter-fill');
  const titleWrap = document.getElementById('cinema-title-wrap');
  const titleKicker = document.getElementById('cinema-title-kicker');
  const titleSub = document.getElementById('cinema-title-sub');
  const titleRule = document.getElementById('cinema-title-rule');
  const fadeEl = document.getElementById('cinema-fade');

  window.__cinemaPrepareAct2 = () => {
    restoreFullSceneForAct2();
    return { ok: true };
  };

  window.__cinemaGetFoleyLog = () => {
    setupAssemblyOnce();
    return {
      totalItems: assemblyState.items.length,
      byTier: assemblyState.items.reduce((acc, x) => { acc[x.tier] = (acc[x.tier] || 0) + 1; return acc; }, {}),
      events: assemblyState.items.map((x) => ({
        t: Number((x.tStart + (x.kind === 'bloom' ? 0.15 * x.dur : 0.80 * x.dur)).toFixed(3)),
        foley: x.foley,
        pan: Number(Math.max(-0.72, Math.min(0.72, ((x.wx - 10.7) / 11.0))).toFixed(3)),
      })),
    };
  };

  window.__cinemaApplyFrame = (f) => {
    if (f.act === 1) {
      window.__assemblyCurrentTime = f.t;
      window.__cinemaShadowFrame = f.updateShadow !== false;
      const pct = applyAssemblyAtTime(f.t);
      meterEl.style.opacity = '1';
      meterLabel.textContent = pct >= 100 ? 'BUILD · 100%' : `BUILD · ${pct}%`;
      meterFill.style.width = `${pct}%`;
    } else {
      if (assemblyState.active || k.game.getState().camera !== 'third') {
        restoreFullSceneForAct2();
      }
      meterEl.style.opacity = '0';
    }

    window.__camPose = { p: f.pos, t: f.look };
    window.__cinemaDesiredFov = f.fov;
    const cam = k.getCamera();
    if (cam && cam.isPerspectiveCamera) {
      cam.fov = f.fov;
      cam.aspect = 1920 / 1080;
      cam.near = 0.08;
      cam.far = 160;
      cam.up.set(0, 1, 0);
      cam.position.set(f.pos[0], f.pos[1], f.pos[2]);
      cam.lookAt(f.look[0], f.look[1], f.look[2]);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
    }

    chapterEl.textContent = f.chapter;
    if (f.titleAlpha > 0.001) {
      titleKicker.textContent = f.titleKind === 'out' ? m.title_kicker_out : m.title_kicker_in;
      titleSub.textContent = f.titleKind === 'out' ? m.title_sub_out : m.title_sub_in;
      titleWrap.style.opacity = f.titleAlpha.toFixed(4);
      const sc = 0.96 + 0.04 * f.titleAlpha;
      titleWrap.style.transform = `scale(${sc.toFixed(4)})`;
      titleRule.style.width = `${Math.round(80 + 185 * f.titleAlpha)}px`;
    } else {
      titleWrap.style.opacity = '0';
    }
    fadeEl.style.opacity = (f.fade || 0).toFixed(4);
  };

  setupAssemblyOnce();
  const tierCounts = assemblyState.items.reduce((acc, x) => { acc[x.tier] = (acc[x.tier] || 0) + 1; return acc; }, {});
  const catCounts = assemblyState.items.reduce((acc, x) => { acc[x.catKey] = (acc[x.catKey] || 0) + 1; return acc; }, {});
  return {
    ready: true,
    activeTheme: k.theme,
    totalAnimatedItems: assemblyState.items.length,
    bakedHidden: assemblyState.bakedGroups.length,
    groundShadowsHidden: !!assemblyState.groundShadows,
    tierCounts,
    newDecorCounts: {
      pendants: catCounts['__pendant__'] || 0,
      plants: catCounts['__plant__'] || 0,
      sconces: catCounts['__sconce__'] || 0,
      floorLamps: catCounts['__floorlamp__'] || 0,
      props: catCounts['__prop__'] || 0,
    },
  };
}
"""


def launch_theme_page(p, theme_id):
    meta = THEME_META[theme_id]
    light_mode = meta.get("lighting", "light")
    browser = p.chromium.launch(
        channel="msedge",
        headless=True,
        args=[
            "--headless=new",
            "--use-gl=angle",
            "--use-angle=d3d11",
            "--force_high_performance_gpu",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
            "--no-sandbox",
        ],
    )
    context = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1)
    context.add_init_script(f"""
      try {{
        localStorage.setItem('solavita.plan.version', 'v11.14');
        localStorage.setItem('solavita.theme', '{theme_id}');
        localStorage.setItem('solavita.realism', '1');
        localStorage.setItem('solavita.lighting.{theme_id}', '{light_mode}');
        localStorage.setItem('solavita.space.mode', 'drawing');
        localStorage.setItem('solavita.realview', JSON.stringify({{ full: true, ceiling: false }}));
      }} catch (e) {{}}
    """)
    page = context.new_page()
    page.on("pageerror", lambda err: print(f"[{theme_id}] PAGEERROR:", err, flush=True))
    url = f"http://localhost:5173/?fx=1&light={light_mode}"
    page.goto(url, wait_until="domcontentloaded", timeout=45000)
    page.wait_for_function("() => !!window.__kitchen && !!window.__kitchen.renderer", timeout=60000)
    page.wait_for_function("() => !document.querySelector('.loading')", timeout=60000)
    # Give all 26 FOH GLBs, HeroDecorGLB, WallFixtures, Pendants, HDRI & 2K PBR maps time to settle cleanly!
    page.wait_for_timeout(3200)
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))")

    cmap = load_catalog_map()
    info = page.evaluate(INJECT_JS, {"meta": meta, "catalogMap": cmap})
    print(f"[{theme_id}] Assembly Reveal v3 engine ready:", info, flush=True)
    assert info["activeTheme"] == theme_id, f"Expected theme {theme_id}, got {info['activeTheme']}"
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))")
    return browser, page


def capture_previews(themes):
    act1_previews = [
        ("01_act1_empty_0s5.jpg",        0.5),
        ("02_act1_lobby_kitchen_4s2.jpg", 4.2),
        ("03_act1_dining_domino_9s2.jpg", 9.2),
        ("04_act1_display_chandelier_14s9.jpg", 14.9),
        ("05_act1_painting_carpets_18s4.jpg", 18.4),
        ("06_act1_vip_booth_drop_20s8.jpg", 20.8),
        ("07_act1_complete_25s5.jpg",   25.5),
    ]
    act2_previews = [
        ("08_act2_eye_centerpiece_4s8.jpg",   4.8),
        ("09_act2_eye_teal_panel_9s8.jpg",    9.8),
        ("10_act2_eye_curio_display_14s8.jpg", 14.8),
        ("11_act2_eye_painting_23s4.jpg",    23.4),
        ("12_act2_eye_vip_booth_28s2.jpg",   28.2),
    ]

    with sync_playwright() as p:
        for tid in themes:
            out_dir = SCRATCH_DIR / f"preview_{tid}_v3"
            if out_dir.exists():
                shutil.rmtree(out_dir)
            out_dir.mkdir(parents=True, exist_ok=True)
            browser, page = launch_theme_page(p, tid)
            cdp = page.context.new_cdp_session(page)
            try:
                foley_log = page.evaluate("() => window.__cinemaGetFoleyLog()")
                (out_dir / "foley_log.json").write_text(json.dumps(foley_log, indent=2), encoding="utf-8")
                print(f"[{tid}] Foley log captured: {foley_log['totalItems']} items, tiers={foley_log['byTier']}", flush=True)

                for fname, t in act1_previews:
                    payload = sample_act1(t)
                    page.evaluate(
                        "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => requestAnimationFrame(() => r())); })",
                        payload,
                    )
                    shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 90})
                    (out_dir / fname).write_bytes(base64.b64decode(shot["data"]))
                    print(f"[{tid}] Saved Act 1 preview: {fname}", flush=True)

                page.evaluate("() => window.__cinemaPrepareAct2()")
                page.wait_for_timeout(700)
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))))")

                for fname, t in act2_previews:
                    payload = sample_act2(t)
                    page.evaluate(
                        "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => requestAnimationFrame(() => r())); })",
                        payload,
                    )
                    shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 90})
                    (out_dir / fname).write_bytes(base64.b64decode(shot["data"]))
                    print(f"[{tid}] Saved Act 2 preview: {fname}", flush=True)
            finally:
                try:
                    page.goto("about:blank", timeout=5000)
                except Exception:
                    pass
                try:
                    browser.close()
                except Exception:
                    pass

            # Build a crisp 4x3 contact sheet for instant visual QA!
            sheet = out_dir / f"contact_sheet_{tid}_v3.jpg"
            cmd = [
                "ffmpeg", "-y",
                "-pattern_type", "sequence", "-start_number", "1",
                "-i", str(out_dir / "%02d_*.jpg"),
            ]
            # Use concat via glob-sorted inputs for Windows ffmpeg
            imgs = sorted(out_dir.glob("[0-9][0-9]_*.jpg"))
            ff_cmd = ["ffmpeg", "-y"]
            for im in imgs:
                ff_cmd += ["-i", str(im)]
            n_im = len(imgs)
            inputs = "".join(f"[{i}:v]scale=480:270[v{i}];" for i in range(n_im))
            stack = "".join(f"[v{i}]" for i in range(n_im)) + f"xstack=inputs={n_im}:layout=0_0|480_0|960_0|1440_0|0_270|480_270|960_270|1440_270|0_540|480_540|960_540|1440_540[out]"
            ff_cmd += ["-filter_complex", inputs + stack, "-map", "[out]", "-frames:v", "1", "-q:v", "3", str(sheet)]
            subprocess.run(ff_cmd, capture_output=True)
            print(f"[{tid}] Contact sheet saved -> {sheet}", flush=True)


# ===================== BESPOKE ORCHESTRAL SCORE + SYNCED ASSEMBLY FOLEY =====================
SR = 48000
SEMITONES = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def hz(note):
    n = note[:-1]
    octv = int(note[-1])
    return 440.0 * (2.0 ** (((octv + 1) * 12 + SEMITONES[n] - 69) / 12.0))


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


def synth_piano(freq, dur=3.8, vel=0.52, bright=1.05):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.010)) * (0.65 * np.exp(-t / 0.62) + 0.35 * np.exp(-t / 2.15))
    y = np.zeros(n)
    for k, amp, dec in [(1, 1.0, 2.0), (2, 0.35 * bright, 1.15), (3, 0.15 * bright, 0.70), (4, 0.06 * bright, 0.42)]:
        fk = freq * k
        if fk < 9200.0:
            y += amp * np.sin(2.0 * math.pi * fk * t) * np.exp(-t / dec)
            y += (amp * 0.24) * np.sin(2.0 * math.pi * (fk * 1.0011) * t + 0.35) * np.exp(-t / dec)
    rng = np.random.default_rng(int(freq * 100) % 99991)
    y += bandpass(rng.normal(0, 1, n), 450.0, 2500.0, 2) * np.exp(-t / 0.015) * 0.10 * vel
    y = lowpass(y * env, min(6800.0, (1750.0 + freq * 4.2) * bright), 2)
    return y * (vel * 0.33)


def synth_harp(freq, dur=2.2, vel=0.42):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.005)) * np.exp(-t / 0.95)
    y = (
        np.sin(2.0 * math.pi * freq * t)
        + 0.38 * np.sin(4.0 * math.pi * freq * t) * np.exp(-t / 0.48)
        + 0.14 * np.sin(6.0 * math.pi * freq * t) * np.exp(-t / 0.26)
    )
    return lowpass(y * env, 5600.0, 2) * (vel * 0.26)


def synth_strings(notes, dur, gain=0.65, bright_hz=1750.0, seed=101):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    att = np.minimum(1.0, t / 1.15) ** 1.4
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 1.45)) ** 1.4
    breath = 0.89 + 0.11 * np.sin(2 * math.pi * 0.24 * t - 0.8)
    env = att * rel * breath
    L, R = np.zeros(n), np.zeros(n)
    rng = np.random.default_rng(seed)
    for note in notes:
        f = hz(note)
        for _ in range(2):
            fv = f * (2.0 ** (rng.uniform(-5.2, 5.2) / 1200.0))
            vib = 1.0 + 0.0022 * np.sin(2 * math.pi * rng.uniform(4.4, 5.2) * t + rng.uniform(0, 6.28))
            ph = 2 * math.pi * np.cumsum(np.full(n, fv) * vib) / SR
            sig = np.sin(ph) + 0.42 * np.sin(2 * ph + 0.2) + 0.18 * np.sin(3 * ph + 0.5) + 0.06 * np.sin(4 * ph)
            ang = (rng.uniform(-0.68, 0.68) + 1.0) * (math.pi / 4.0)
            L += sig * math.cos(ang)
            R += sig * math.sin(ang)
    L = lowpass(L, bright_hz, 2) * env * (gain * 0.056)
    R = lowpass(R, bright_hz, 2) * env * (gain * 0.056)
    return L, R


def synth_sub(note, dur, gain=0.19):
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f = hz(note)
    att = np.minimum(1.0, t / 0.45)
    rel = np.minimum(1.0, np.maximum(0.0, (dur - t) / 1.05))
    y = (np.sin(2 * math.pi * f * t) + 0.24 * np.sin(4 * math.pi * f * t)) * att * rel
    return lowpass(y, 220.0, 2) * gain


def foley_heavy_wall(seed=1):
    n = int(round(0.32 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    f_sweep = 76.0 * np.exp(-t / 0.065) + 38.0
    ph = 2.0 * math.pi * np.cumsum(f_sweep) / SR
    body = np.sin(ph) * (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.085)
    wood = bandpass(rng.normal(0, 1, n), 140.0, 480.0, 2) * np.exp(-t / 0.022) * 0.55
    return lowpass(body * 0.85 + wood * 0.45, 520.0, 2)


def foley_timber_thud(seed=2):
    n = int(round(0.24 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    f_base = 105.0 + (seed % 5) * 6.0
    f_sweep = f_base * np.exp(-t / 0.045) + 56.0
    ph = 2.0 * math.pi * np.cumsum(f_sweep) / SR
    body = np.sin(ph) * (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.060)
    tap = bandpass(rng.normal(0, 1, n), 240.0, 920.0, 2) * np.exp(-t / 0.014) * 0.60
    return lowpass(body * 0.78 + tap * 0.50, 1100.0, 2)


def foley_wood_settle(seed=3):
    n = int(round(0.18 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    f0 = 210.0 + (seed % 7) * 18.0
    tone = (np.sin(2.0 * math.pi * f0 * t) + 0.42 * np.sin(2.0 * math.pi * f0 * 2.15 * t)) * np.exp(-t / 0.032)
    click = bandpass(rng.normal(0, 1, n), 360.0, 1600.0, 2) * np.exp(-t / 0.010) * 0.55
    return lowpass((tone * 0.65 + click * 0.45) * (1.0 - np.exp(-t / 0.002)), 2100.0, 2)


def foley_chair_tap(seed=4):
    n = int(round(0.12 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    scale = [440.0, 493.88, 587.33, 659.25, 739.99]
    f0 = scale[seed % len(scale)]
    tone = (np.sin(2.0 * math.pi * f0 * t) + 0.35 * np.sin(2.0 * math.pi * f0 * 1.98 * t)) * np.exp(-t / 0.022)
    click = bandpass(rng.normal(0, 1, n), 650.0, 2600.0, 2) * np.exp(-t / 0.007) * 0.42
    return lowpass((tone * 0.55 + click * 0.55) * (1.0 - np.exp(-t / 0.0015)), 3100.0, 2)


def foley_soft_whoosh(seed=5):
    n = int(round(0.70 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    rng = np.random.default_rng(seed)
    env = np.sin(math.pi * t / 0.70) ** 1.6
    noise = bandpass(rng.normal(0, 1, n), 180.0, 950.0, 2)
    return noise * env * 0.45


def foley_crystal_chime(seed=6):
    n = int(round(1.65 * SR))
    t = np.arange(n, dtype=np.float64) / SR
    notes = [("D6", 0.0), ("F#6", 0.045), ("A6", 0.095), ("D7", 0.155)]
    y = np.zeros(n)
    for idx, (nt, dt0) in enumerate(notes):
        f = hz(nt) * (1.0 + ((seed % 3) - 1) * 0.0015)
        tt = np.maximum(0.0, t - dt0)
        mask = (t >= dt0).astype(np.float64)
        env = (1.0 - np.exp(-tt / 0.006)) * np.exp(-tt / (0.62 - idx * 0.07)) * mask
        y += (0.72 * np.sin(2.0 * math.pi * f * tt) + 0.28 * np.sin(2.0 * math.pi * f * 2.004 * tt) * np.exp(-tt / 0.25)) * env
    return lowpass(y, 7500.0, 2) * 0.28


def make_hall_ir(dur=2.4, seed=2055):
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
    L += lowpass(tl, 1150.0, 2) * pre * np.exp(-t / 0.82) * 0.22 + bandpass(tl, 1150.0, 4400.0, 2) * pre * np.exp(-t / 0.32) * 0.09
    R += lowpass(tr, 1150.0, 2) * pre * np.exp(-t / 0.82) * 0.22 + bandpass(tr, 1150.0, 4400.0, 2) * pre * np.exp(-t / 0.32) * 0.09
    en = math.sqrt(np.mean(L ** 2 + R ** 2)) + 1e-9
    return L / (en * 24.0), R / (en * 24.0)


def build_assembly_soundtrack(theme_id, foley_events):
    total_dur = TOTAL_DUR
    N = int(round(total_dur * SR))
    wav_path = SCRATCH_DIR / f"score_{theme_id}_v3.wav"
    print(f"[{theme_id}] Composing 78 BPM Architectural Assembly Score + {len(foley_events)} synced Foley cues ({total_dur:.2f}s)...", flush=True)

    dry_l, dry_r = np.zeros(N), np.zeros(N)
    wet_l, wet_r = np.zeros(N), np.zeros(N)

    beat = 60.0 / 78.0
    bar = beat * 4.0
    progression = [
        ( 0.0, 2.0, "D2",  ["D3", "A3", "E4", "F#4"],      ["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"], [(0.5, "A4", 0.50), (3.0, "F#4", 0.48), (5.5, "E4", 0.50)], 0.48, 1550.0),
        ( 2.0, 2.0, "G1",  ["G2", "D3", "F#3", "B3", "D4"], ["G2", "D3", "A3", "B3", "D4", "B3", "A3", "D3"],  [(0.0, "B4", 0.54), (2.5, "A4", 0.52), (5.0, "F#4", 0.50)], 0.56, 1750.0),
        ( 4.0, 2.0, "B1",  ["B2", "F#3", "A3", "D4", "F#4"],["B2", "F#3", "C#4", "D4", "F#4", "D4", "A3", "F#3"],[(0.0, "A4", 0.56), (2.5, "F#4", 0.54), (5.0, "E4", 0.54)], 0.64, 1900.0),
        ( 6.0, 2.0, "A1",  ["A2", "E3", "A3", "C#4", "E4"], ["A2", "E3", "B3", "C#4", "E4", "C#4", "B3", "E3"], [(0.0, "E4", 0.54), (2.0, "F#4", 0.58), (4.5, "A4", 0.62), (6.5, "B4", 0.64)], 0.72, 2050.0),
        ( 8.0, 2.0, "G1",  ["G2", "D3", "A3", "B3", "F#4", "A4"], ["G2", "D3", "A3", "B3", "D4", "F#4", "A4", "B4"], [(0.0, "D5", 0.70), (2.5, "C#5", 0.66), (5.0, "B4", 0.64)], 0.84, 2300.0),
        (10.0, 2.0, "D2",  ["D2", "A2", "D3", "F#3", "A3", "E4"], ["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"], [(0.0, "A4", 0.64), (2.5, "F#4", 0.58), (5.0, "A4", 0.62)], 0.80, 2200.0),
        (12.0, 2.0, "B1",  ["B2", "F#3", "A3", "D4", "F#4"],      ["B2", "F#3", "C#4", "D4", "F#4", "D4", "A3", "F#3"], [(0.0, "B4", 0.64), (2.5, "A4", 0.60), (5.0, "F#4", 0.56)], 0.82, 2250.0),
        (14.0, 1.5, "G1",  ["G2", "D3", "B3", "F#4", "A4"],       ["G2", "D3", "A3", "B3", "D4", "F#4"], [(0.0, "A4", 0.64), (2.5, "B4", 0.66), (4.5, "A4", 0.62)], 0.85, 2320.0),
        (15.5, 1.5, "A1",  ["A2", "E3", "A3", "C#4", "E4", "A4"], ["A2", "E3", "B3", "C#4", "E4", "A4"], [(0.0, "C#5", 0.70), (2.5, "B4", 0.66), (4.5, "A4", 0.66)], 0.88, 2400.0),
        (17.0, 2.0, "D2",  ["D2", "A2", "D3", "F#3", "A3", "C#4", "E4", "A4"], ["D3", "A3", "E4", "F#4", "A4", "D5"], [(0.0, "D5", 0.76), (2.5, "A4", 0.54), (4.2, "F#4", 0.44)], 0.94, 2500.0),
    ]

    for s_idx, (b0, blen, bass_n, pad_ns, arp, mel, swell_g, bright) in enumerate(progression):
        t0 = b0 * bar
        dur_s = blen * bar + 1.4
        st_l, st_r = synth_strings(pad_ns, dur_s, swell_g, bright_hz=bright, seed=520 + s_idx)
        i0 = int(round(t0 * SR))
        i1 = min(N, i0 + len(st_l))
        ln = i1 - i0
        if ln > 0:
            dry_l[i0:i1] += st_l[:ln] * 0.20
            dry_r[i0:i1] += st_r[:ln] * 0.20
            wet_l[i0:i1] += st_l[:ln] * 0.44
            wet_r[i0:i1] += st_r[:ln] * 0.44

        sub = synth_sub(bass_n, dur_s, gain=0.17 * swell_g + 0.05)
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
            vel = (0.44 if step % 4 == 0 else 0.28) * (0.88 + 0.18 * swell_g)
            f = hz(note)
            pan = np.clip((math.log2(f / 261.6) - 0.3) * 0.26, -0.48, 0.48)
            v = synth_piano(f, dur=3.8, vel=vel, bright=1.10)
            add_st(dry_l, dry_r, v, nt, gain=0.29, pan=pan)
            add_st(wet_l, wet_r, v, nt, gain=0.50, pan=pan)
            if step % 4 == 2:
                hp = synth_harp(f * (2.0 if f < 240 else 1.0), dur=2.2, vel=vel * 0.62)
                add_st(dry_l, dry_r, hp, nt + 0.012, gain=0.20, pan=-pan * 0.8)
                add_st(wet_l, wet_r, hp, nt + 0.012, gain=0.42, pan=-pan * 0.8)

        for mb, mn, mv in mel:
            nt = t0 + mb * beat
            if nt > total_dur - 2.2:
                continue
            v = synth_piano(hz(mn), dur=4.5, vel=mv, bright=1.12)
            add_st(dry_l, dry_r, v, nt, gain=0.38, pan=0.14)
            add_st(wet_l, wet_r, v, nt, gain=0.62, pan=0.14)

    min_gap = {
        "heavy_wall": 0.14,
        "soft_whoosh": 0.40,
        "timber_thud": 0.11,
        "wood_settle": 0.085,
        "chair_tap": 0.048,
        "crystal_chime": 0.55,
    }
    gains = {
        "heavy_wall":   (0.16, 0.14),
        "soft_whoosh":  (0.10, 0.18),
        "timber_thud":  (0.13, 0.12),
        "wood_settle":  (0.10, 0.10),
        "chair_tap":    (0.068, 0.08),
        "crystal_chime": (0.14, 0.28),
    }
    last_t = {}
    foley_used = 0
    for idx, ev in enumerate(foley_events):
        t_ev = float(ev["t"])
        kind = ev["foley"]
        pan = float(ev.get("pan", 0.0))
        if t_ev < 0.2 or t_ev > ACT1_DUR - 0.5:
            continue
        if t_ev - last_t.get(kind, -99.0) < min_gap.get(kind, 0.08):
            continue
        last_t[kind] = t_ev
        foley_used += 1

        if kind == "heavy_wall":
            snd = foley_heavy_wall(seed=100 + idx)
        elif kind == "soft_whoosh":
            snd = foley_soft_whoosh(seed=200 + idx)
        elif kind == "timber_thud":
            snd = foley_timber_thud(seed=300 + idx)
        elif kind == "wood_settle":
            snd = foley_wood_settle(seed=400 + idx)
        elif kind == "chair_tap":
            snd = foley_chair_tap(seed=500 + idx)
        else:
            snd = foley_crystal_chime(seed=600 + idx)

        gd, gw = gains.get(kind, (0.10, 0.10))
        add_st(dry_l, dry_r, snd, t_ev, gain=gd, pan=pan)
        add_st(wet_l, wet_r, snd, t_ev, gain=gw, pan=pan)

    trans_snd = foley_soft_whoosh(seed=999)
    add_st(dry_l, dry_r, trans_snd, ACT1_DUR - XFADE_DUR - 0.10, gain=0.14, pan=0.0)
    add_st(wet_l, wet_r, trans_snd, ACT1_DUR - XFADE_DUR - 0.10, gain=0.30, pan=0.0)
    trans_chime = foley_crystal_chime(seed=998)
    add_st(dry_l, dry_r, trans_chime, ACT1_DUR - XFADE_DUR + 0.18, gain=0.11, pan=0.0)
    add_st(wet_l, wet_r, trans_chime, ACT1_DUR - XFADE_DUR + 0.18, gain=0.25, pan=0.0)

    print(f"[{theme_id}] Mixed {foley_used} crystal-clear synced architectural Foley hits into stereo stage.", flush=True)

    rng = np.random.default_rng(773)
    dry_l += bandpass(rng.normal(0, 1, N), 130.0, 680.0, 2) * 0.007
    dry_r += bandpass(rng.normal(0, 1, N), 130.0, 680.0, 2) * 0.007

    ir_l, ir_r = make_hall_ir(dur=2.3, seed=2055)
    rev_l = signal.oaconvolve(wet_l, ir_l, mode="full")[:N]
    rev_r = signal.oaconvolve(wet_r, ir_r, mode="full")[:N]
    ml = dry_l + rev_l * 0.85 + rev_r * 0.15
    mr = dry_r + rev_r * 0.85 + rev_l * 0.15

    fi, fo = int(0.40 * SR), int(2.40 * SR)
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
    print(f"[{theme_id}] Soundtrack ready: {wav_path.name} ({wav_path.stat().st_size / 1e6:.2f} MB)", flush=True)
    return wav_path


def render_theme(theme_id):
    act1_dir = SCRATCH_DIR / f"frames_{theme_id}_v3_act1"
    act2_dir = SCRATCH_DIR / f"frames_{theme_id}_v3_act2"
    for d in (act1_dir, act2_dir):
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    n1 = int(round(ACT1_DUR * FPS))
    n2 = int(round(ACT2_DUR * FPS))
    total_frames = n1 + n2
    print(f"=== RENDERING 2-ACT ARCHITECTURAL ASSEMBLY v3 [{theme_id.upper()}] : {n1}+{n2}={total_frames} frames ({TOTAL_DUR:.2f}s @ {FPS}fps) ===", flush=True)
    t_start = time.time()
    foley_events = []

    with sync_playwright() as p:
        browser, page = launch_theme_page(p, theme_id)
        cdp = page.context.new_cdp_session(page)
        try:
            foley_log = page.evaluate("() => window.__cinemaGetFoleyLog()")
            foley_events = foley_log["events"]
            (SCRATCH_DIR / f"foley_{theme_id}_v3.json").write_text(json.dumps(foley_log, indent=2), encoding="utf-8")

            # Warmup Act 1 frame 0
            page.evaluate(
                "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))); })",
                sample_act1(0.0),
            )

            # -------- CAPTURE ACT 1 (Live Dropping Assembly, Open-Roof 3.20 m) --------
            for idx in range(n1):
                payload = sample_act1(idx / FPS)
                payload["updateShadow"] = (idx % 2 == 0)
                page.evaluate(
                    "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => r()); })",
                    payload,
                )
                shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93})
                (act1_dir / f"frame_{idx:05d}.jpg").write_bytes(base64.b64decode(shot["data"]))

                if (idx + 1) % 90 == 0 or idx == n1 - 1:
                    el = time.time() - t_start
                    rate = (idx + 1) / max(0.1, el)
                    eta = (total_frames - (idx + 1)) / max(0.1, rate)
                    print(f"  [{theme_id} ACT 1] {idx+1}/{n1} ({100*(idx+1)/total_frames:.1f}% total) | {rate:.2f} fps | ETA {eta:.0f}s", flush=True)

            # -------- TRANSITION TO ACT 2 (Closed Lit Ceiling, Eye-Level 1.60 m) --------
            print(f"  [{theme_id}] Transitioning scene cleanly to Act 2 (Closed 3.20 m Lit Ceiling + Eye-Level)...", flush=True)
            page.evaluate("() => window.__cinemaPrepareAct2()")
            page.wait_for_timeout(700)
            page.evaluate(
                "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))); })",
                sample_act2(0.0),
            )

            # -------- CAPTURE ACT 2 (Eye-Level Interior Victory Walkthrough) --------
            for idx in range(n2):
                payload = sample_act2(idx / FPS)
                page.evaluate(
                    "f => new Promise(r => { window.__cinemaApplyFrame(f); requestAnimationFrame(() => r()); })",
                    payload,
                )
                shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93})
                (act2_dir / f"frame_{idx:05d}.jpg").write_bytes(base64.b64decode(shot["data"]))

                done_tot = n1 + idx + 1
                if (idx + 1) % 90 == 0 or idx == n2 - 1:
                    el = time.time() - t_start
                    rate = done_tot / max(0.1, el)
                    eta = (total_frames - done_tot) / max(0.1, rate)
                    print(f"  [{theme_id} ACT 2] {idx+1}/{n2} ({100*done_tot/total_frames:.1f}% total) | {rate:.2f} fps | ETA {eta:.0f}s", flush=True)
        finally:
            try:
                page.goto("about:blank", timeout=5000)
            except Exception:
                pass
            try:
                browser.close()
            except Exception:
                pass

    wav_path = build_assembly_soundtrack(theme_id, foley_events)
    master_theme_mp4(theme_id, act1_dir, act2_dir, wav_path)


def master_theme_mp4(theme_id, act1_dir, act2_dir, wav_path):
    meta = THEME_META[theme_id]
    out_mp4 = meta["out_mp4"]
    xfade_offset = round(ACT1_DUR - XFADE_DUR, 3)

    fc = (
        f"[0:v]format=rgb24,setpts=PTS-STARTPTS[v0];"
        f"[1:v]format=rgb24,setpts=PTS-STARTPTS[v1];"
        f"[v0][v1]xfade=transition=fade:duration={XFADE_DUR:.2f}:offset={xfade_offset:.3f},"
        f"{meta['grade']}[vout];"
        f"[2:a]highpass=f=28,equalizer=f=3200:t=q:w=1.2:g=1.4,loudnorm=I=-14:TP=-1.0:LRA=9[aout]"
    )
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(FPS), "-i", str(act1_dir / "frame_%05d.jpg"),
        "-framerate", str(FPS), "-i", str(act2_dir / "frame_%05d.jpg"),
        "-i", str(wav_path),
        "-filter_complex", fc,
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-profile:v", "high", "-level", "4.2",
        "-pix_fmt", "yuv420p",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
        "-preset", "medium", "-crf", "17",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-shortest", "-movflags", "+faststart",
        str(out_mp4),
    ]
    print(f"[{theme_id}] Running FFmpeg 16:9 30fps BT.709 2-Act crossfade master + synced Foley mux...", flush=True)
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[{theme_id}] FFMPEG ERROR:", res.stderr[-2500:], flush=True)
        sys.exit(res.returncode)
    print(f"[{theme_id}] SUCCESS -> {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["preview", "render", "master"], default="preview")
    ap.add_argument("--themes", nargs="+", choices=["indochine", "zen"], default=["indochine"])
    args = ap.parse_args()
    SCRATCH_DIR.mkdir(parents=True, exist_ok=True)
    if args.mode == "preview":
        capture_previews(args.themes)
    elif args.mode == "render":
        for tid in args.themes:
            render_theme(tid)
    elif args.mode == "master":
        for tid in args.themes:
            foley_path = SCRATCH_DIR / f"foley_{tid}_v3.json"
            foley_events = json.loads(foley_path.read_text(encoding="utf-8"))["events"] if foley_path.exists() else []
            wav = build_assembly_soundtrack(tid, foley_events)
            master_theme_mp4(tid, SCRATCH_DIR / f"frames_{tid}_v3_act1", SCRATCH_DIR / f"frames_{tid}_v3_act2", wav)

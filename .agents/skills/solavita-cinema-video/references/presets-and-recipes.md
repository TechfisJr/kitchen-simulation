# SOLAVITA Cinema Video — Presets, Kinematics & Audio Recipes

Reference companion to [SKILL.md](../SKILL.md). Values distilled from the production scripts (`assembly-v2`, `assembly-v3`, `kinetic-swarm`, `walkthrough`, `showcase`).

## 1. Assembly Tier & Spatial Wavefront Timing

| Tier | Asset Category | Kind | Offset (s) | Dur (s) | Drop H (m) | Bounce (m) | Foley Cue |
|---|---|---|---|---|---|---|---|
| 0 | `partition_wall`, `column_square`, `door_*`, `elevator_door_bank`, `staircase_fire_exit` | drop | 0.00 | 0.84 | 3.60 | 0.012 | `heavy_wall` |
| 1 | `RoyalCarpet` rugs, radial `Medallion` | bloom | 0.14 | 0.72 | 0.00 | 0.000 | `soft_whoosh` |
| 2 | Heavy fixtures, kitchen line, bar, display island, sofas, booths, flower urn, WC | drop | 0.25 | 0.86 | 3.95 | 0.024 | `timber_thud` |
| 3 | Dining/kitchen tables, trolleys, floor plants, arc floor lamps | drop | 0.44 | 0.78 | 4.15 | 0.030 | `wood_settle` |
| 4 | Dining chairs, bar stools, small props (domino jitter `0–0.42s`) | drop | 0.62 | 0.68 | 3.85 | 0.036 | `chair_tap` |
| 5 | Chandelier, painting, pendants, sconces (`offset 0.38s` for sconces) | drop | 0.80 | 0.96 | 2.85 | 0.018 | `crystal_chime` |

Skipped completely: `floor_drain`, `heating_lamp_ceiling` (overhead hidden in isometric).

### 5 Spatial Waves (Act 1: `0.0s → 26.5s`)
1. **Wave 1 (`1.35–6.30s`):** Arrival lobby, elevators & open/back kitchen.
2. **Wave 2 (`6.20–11.40s`):** Main dining hall, north banquette & east glass facade.
3. **Wave 3 (`11.15–15.55s`):** Centerpiece medallion (`13.05s`), flower urn (`13.40s`), display island, welcome bar & crystal chandelier (`14.15s`).
4. **Wave 4 (`15.40–18.45s`):** West gallery, landscape painting (`16.45s`), west sofa & washroom core.
5. **Wave 5 (`17.85–21.75s`):** Lounge rug (`18.10s`), VIP curved booth round rug (`19.35s`) & curved booth bay.

## 2. Camera Paths

### Act 1 Crane Keyframes (Open Ceiling, 3/4 Elevated, C1 Catmull-Rom)
```python
ACT1_KEYFRAMES = [
    ( 0.0, [14.8,  9.2, 14.6], [ 7.0, 1.15,  6.2], 46.0),  # Empty floorplan + opening title
    ( 3.2, [15.0,  8.9, 13.6], [ 7.6, 1.20,  5.3], 46.0),  # Lobby & core
    ( 6.8, [16.6,  8.6, 12.2], [ 9.5, 1.20,  4.4], 46.0),  # Kitchen assembly
    (11.4, [23.6,  8.6, 12.2], [15.8, 1.10,  5.8], 46.0),  # Main dining domino chairs
    (15.6, [16.4,  9.3, 18.8], [10.3, 1.35,  9.4], 47.0),  # Display island, bar & chandelier
    (19.6, [15.0,  8.5, 22.8], [ 9.2, 1.25, 13.4], 48.0),  # West painting & carpets
    (22.8, [14.2,  8.8, 24.4], [11.6, 1.15, 15.2], 48.0),  # Lounge & VIP curved booth
    (26.5, [19.4, 10.8, 24.0], [11.0, 1.15,  9.8], 49.0),  # Hero 100% diorama panorama
]
```

### Act 2 Eye-Level Walkthrough (`y = 1.60 m`, Closed Lit Ceiling, Arc-Length + Smooth-Trapezoid)
```python
ACT2_POSES = {
    "lobby_in":    ([ 4.25, 1.60,  9.30], [ 5.85, 1.56,  8.15], 57.0),
    "center":      ([ 6.30, 1.60,  8.18], [ 8.92, 1.84,  7.95], 58.0),
    "dining_teal": ([14.90, 1.60,  4.65], [17.35, 1.56,  2.35], 55.0),
    "display":     ([13.25, 1.60,  8.62], [12.36, 1.52, 11.35], 54.0),
    "bar":         ([ 9.55, 1.60,  8.60], [ 8.05, 1.24, 10.16], 53.0),
    "painting":    ([ 7.25, 1.60, 14.65], [ 6.60, 1.64, 11.65], 54.0),
    "booth":       ([11.85, 1.60, 17.92], [13.41, 1.20, 16.42], 59.0),
    "finale":      ([13.15, 1.60, 18.08], [13.15, 1.62, 15.35], 58.0),
}
```
Segment durations sum to `31.10s` (`5.0 + 4.8 + 5.0 + 3.6 + 5.2 + 4.6 + 2.9`). With `0.90s` cross-dissolve (`xfade=transition=fade`), total duration is **`56.70s`** (`1,701` final frames).

### Anti-Judder Kinematics Rules
- Use **Smooth-Trapezoid velocity** (`ease_trap(u, ramp=0.10..0.22)`) rather than steep quintic easing to avoid mid-glide speed spikes.
- Arc-length reparameterize multi-point camera splines so walking speed stays steady (`≤ ~1.4 m/s`).
- Unwrap `(yaw, pitch)` differences across `-π..π` using explicit `turn` direction (`-1`, `0`, `+1`) so the camera never spins the long way around.
- Keep native `30 fps` output (exact 2:1 cadence on 60 Hz monitors).

## 3. Procedural Soundtrack & Synced Foley

- **Score:** 78 BPM, D-Major progression (`D2 → G1 → B1 → A1 → G1 → D2 → B1 → G1 → A1 → D2`) synthesized in NumPy (`48 kHz` stereo) with piano, harp, lush detuned strings, sub bass, and a synthesized `2.3s` hall convolution reverb (`scipy.signal.oaconvolve`).
- **Synced Foley cues:** generated straight from each item's exact landing timestamp `tStart + 0.80 * dur` (or `0.15 * dur` for carpets), stereo-panned by world X (`clamp((wx - 10.7) / 11.0, -0.72, 0.72)`), and rate-limited per type for clarity:
  - `heavy_wall`: `min_gap=0.14s`
  - `soft_whoosh`: `min_gap=0.40s`
  - `timber_thud`: `min_gap=0.11s`
  - `wood_settle`: `min_gap=0.085s`
  - `chair_tap`: `min_gap=0.048s` (pentatonic D-major pitches)
  - `crystal_chime`: `min_gap=0.55s`
- **Audio mastering chain:** `highpass=f=28,equalizer=f=3200:t=q:w=1.2:g=1.4,loudnorm=I=-14:TP=-1.0:LRA=9`, AAC `256 kbps`, `48 kHz` stereo.

## 4. FFmpeg BT.709 Color Grading Filters

- **Indochine Daylight (`light`):**
  ```text
  eq=contrast=1.03:brightness=0.004:saturation=1.04:gamma=1.01,
  colorbalance=rs=-0.006:gs=0.00:bs=0.006:rm=0.008:gm=0.003:bm=-0.008:rh=0.014:gh=0.007:bh=-0.010,
  unsharp=5:5:0.35:3:3:0.0,
  scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p
  ```
- **Dark Oriental Zen (`dark`):**
  ```text
  eq=contrast=1.05:brightness=0.015:saturation=1.04:gamma=1.02,
  colorbalance=rs=-0.01:gs=-0.004:bs=0.015:rm=0.008:gm=0.00:bm=-0.008:rh=0.025:gh=0.012:bh=-0.016,
  unsharp=5:5:0.38:3:3:0.0,
  scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p
  ```

Always encode with:
`-c:v libx264 -profile:v high -level 4.2 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -preset medium -crf 17 -movflags +faststart`

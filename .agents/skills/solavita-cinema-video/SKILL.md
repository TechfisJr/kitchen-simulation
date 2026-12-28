---
name: solavita-cinema-video
description: >-
  Produces 1080p 30fps architectural cinema videos from the SOLAVITA Three.js /
  React Three Fiber web app without editing src/. Use when the user asks to
  render, re-render, or create a SOLAVITA assembly reveal video, kinetic swarm
  reveal, eye-level walkthrough, or showcase video with procedural soundtrack
  and synced Foley.
---

# SOLAVITA Cinema Video Producer

Generate 1920×1080, 30 fps, BT.709 H.264 showcase videos directly from the live Three.js/R3F scene (`window.__kitchen`) using Playwright + headless Edge (hardware GPU) + NumPy/SciPy procedural audio + FFmpeg mastering — with **zero edits to `src/`**.

## Supported Video Formats

Choose the format matching the user's request:

1. **2-Act Architectural Assembly Reveal** (default, e.g. `assembly-v2`, `assembly-v3`):
   - **Act 1 (`26.5s`, elevated 3/4 crane, open ceiling):** Starts on empty floorplan & glazed shell; unbatches `StaticBatch` and drops all ~250 assets in 5 spatial waves with gravity descent, micro-settle, radial carpet bloom, domino chairs, and chandelier chime.
   - **0.90s Cross-Dissolve → Act 2 (`31.1s`, eye-level `y = 1.60 m`, closed lit ceiling):** Unbroken walkthrough showcasing centerpiece chandelier, North banquette & teal silk panel, curio display island, welcome bar, landscape painting, and VIP curved booth, closing on a `SOLAVITA` brand card.
   - Template script: [record_assembly_reveal.py](./scripts/record_assembly_reveal.py).
2. **3-Act Kinetic Ribbon Swarm** (`kinetic-swarm`):
   - Assets erupt into 3 counter-rotating 3D orbital streams (Outer Ellipse, Lissajous Figure-8, Inner DNA Double-Helix), peel off along C1 Hermite arcs with SLERP alignment into the floorplan, then cross-dissolve to an eye-level walkthrough.
3. **Unbroken Eye-Level Walkthrough** (`walkthrough`):
   - Continuous `y = 1.60 m` zero-cut tour with tripod-locked pauses and optional spec cards that fade in only while stationary.
4. **Stop-and-Read Showcase** (`showcase`):
   - Smooth-trapezoid glides between 8 signature viewpoints with static architectural spec overlays and CinemaScope/fullscreen framing.

For exact camera waypoints, tier/wave timing, color-grade filters, and audio parameters, read [presets-and-recipes.md](./references/presets-and-recipes.md).

## Prerequisites

Verify before running:
- **Dev server running** (e.g. `http://localhost:5173/`, check port with `netstat -ano | Select-String ":5173"`).
- **Python packages:** `playwright`, `numpy`, `scipy`.
- **FFmpeg & FFprobe** available on `PATH`.
- **Browser:** Microsoft Edge (`channel="msedge"`) installed for Playwright.

## Mandatory GPU Acceleration

Always launch headless Edge with `--force_high_performance_gpu` so Windows routes WebGL2 through the discrete GPU (e.g. RTX 3050) instead of Intel UHD (roughly 4× faster rendering):

```python
args = [
    "--headless=new",
    "--use-gl=angle",
    "--use-angle=d3d11",
    "--force_high_performance_gpu",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
]
```

To verify which GPU is active, inspect `WEBGL_debug_renderer_info` → `UNMASKED_RENDERER_WEBGL`.

## Workflow (Always Follow This Order)

### 1. Confirm Scope Before Long Renders
If the user has not specified them, briefly confirm:
- **Video format** (Assembly Reveal / Kinetic Swarm / Walkthrough / Showcase).
- **Theme & lighting** (`indochine` / `zen` / `luxe`; `light` Ban ngày vs `dark` Buổi tối 2700K).
- **Output versioned filename** — never overwrite existing MP4s in `reports/` (e.g. increment `v3` → `v4`).

### 2. Zero-`src/`-Edit Browser Injection Rules
Adapt [record_assembly_reveal.py](./scripts/record_assembly_reveal.py) (put working frames/WAVs in a scratch directory, never inside `src/` or `public/`):
- **Seed `localStorage` before `page.goto()`:**
  - `solavita.plan.version = 'v11.14'`
  - `solavita.theme = '<theme_id>'`
  - `solavita.realism = '1'`
  - `solavita.lighting.<theme_id> = '<light|dark>'`
  - `solavita.space.mode = 'drawing'`
  - `solavita.realview = JSON.stringify({ full: true, ceiling: false })` (Act 1 open roof; switching camera to `'third'` for Act 2 closes the lit ceiling and `CofferedCeiling` automatically).
- **Append URL query:** `?fx=1&light=<light|dark>`.
- **Wait for scene settle:** wait for `window.__kitchen && window.__kitchen.renderer`, `.loading` gone, plus `~3.2s` + 3 `requestAnimationFrame` ticks so GLBs, 2K PBR maps, and HDRI finish streaming.
- **Hide all HUD overlays via injected CSS**, including floating toggles:
  `button[title*="ảnh thật"]`, `button[title*="Ảnh thật"]`, `button[title*="ánh sáng"]`, `button[title*="Ban ngày"]`.
- **Sync live camera inside `renderer.render` hook** (via `window.__camPose`, FOV, aspect `16/9`, `near=0.08`, `far=160`) rather than only cloning a separate camera — keeps `N8AO`, `Bloom`, and `GlassLod` pixel-aligned with zero ghost AO.
- **Hide characters & selection markers safely:** hide `isSkinnedMesh`, `isLine`, small `OctahedronGeometry` (`radius < 0.5`), and small `RingGeometry` (`outerRadius < 0.75`). **Never filter `name.includes('staff')`**, because `bar_counter_indochine.glb` contains a `StaffRiser` mesh.

### 3. Scene Asset Discovery (Current Floor 3 Setup)
When unbatching `StaticBatch` for Act 1 assembly:
- Hide `GroundShadows` `InstancedMesh` (`typeof obj.userData.fixtures === 'number'`) during Act 1; restore for Act 2.
- Hide every `StaticBatch` baked group (children having `mesh.userData.pickRanges`) and register individual item groups from `batchRoot.children`.
- Also register unbatched items with `userData.entityId`, `batchSkip` effect groups, and `ThemeDecor` children:
  - Radial `Medallion` (`CircleGeometry` near `y = 0.012`), `CrystalChandelier`, `KHUNG TRANH LỚN` painting, `RoyalCarpet` rugs.
  - `HeroDecorGLB` children (Pachira trees, potted plants, vases, bowls, throw pillows).
  - `WallFixtures` children (brass wall sconces, carved lotus medallions at `y > 1.2 m`, arc floor lamps).
  - `DiningPendant` groups at `y ≈ 2.50 m` (both new 1-child GLBs with `Pleated_Silk_Shade`/`Opal_Ribbed` materials and legacy 7-mesh pendants).
- **Act 1 sheer curtain readability:** temporarily lower sheer voile curtain material opacity to `~0.14` during Act 1 crane shots so curved-glass VIP booth & round rug read clearly from outside; restore original opacity before Act 2.
- **Shadow throttling:** force `renderer.shadowMap.needsUpdate = true` every 2nd frame in Act 1 (`idx % 2 == 0`) to balance crisp moving drop shadows with render speed; set `window.__cinemaForceShadow = true` once entering Act 2.

### 4. Step 1 — Mandatory Preview First (12 Keyframes)
Before rendering ~1,700 frames, run preview mode and inspect the generated contact sheet visually:

```powershell
python "<script_path>" --mode preview --themes indochine
```

Verify on the 12-frame contact sheet (`7` Act 1 + `5` Act 2):
- `totalAnimatedItems` is ~245–260 with all decor categories detected (`pendants`, `plants`, `sconces`, `floorLamps`, `props`).
- Frame at `t = 0.5s` shows a clean empty floorplan with **no floating lamps, plants, or props**.
- No UI pills, characters, or selection rings leak into frame.
- Bar `StaffRiser`, WC wall `w_29`, and curved-glass booth interiors look clean.
- Act 2 ceiling, `CofferedCeiling`, chandelier, painting, and sheer curtains render with natural exposure (not blown out or black).

### 5. Step 2 — Full Render & Master
Only after preview passes visual QA, run full capture + procedural audio + FFmpeg master:

```powershell
python "<script_path>" --mode render --themes indochine
```

If you only need to tweak audio or color grading after frames are already captured, re-run `--mode master` to skip Playwright capture.

Output specs:
- `1920×1080`, `30 fps` (integer 2:1 cadence on 60 Hz screens, zero pulldown judder).
- H.264 High Profile Level 4.2, `yuv420p`, `BT.709`, TV range, `CRF 17`, `-preset medium`, `-movflags +faststart`.
- Stereo AAC `48 kHz`, `256 kbps`, normalized with `loudnorm=I=-14:TP=-1.0:LRA=9`.

### 6. Step 3 — Verify Final MP4
Run `ffprobe` and extract a 24-frame contact sheet from the finished MP4 to confirm playback integrity, duration, color space, and seamless crossfade:

```powershell
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames,codec_type,color_space -of default=noprint_wrappers=1 "reports\<output>.mp4"
ffmpeg -y -i "reports\<output>.mp4" -vf "fps=1/2.35,scale=480:-1,tile=4x6" -frames:v 1 "<scratch>\contact.jpg"
```

Open `<scratch>\contact.jpg` visually and report file path, resolution, FPS, duration, bitrate, and file size to the user.

## Non-Negotiable Constraints
- Do **not** edit project `src/` files or overwrite existing `reports/*.mp4` files unless explicitly asked.
- Do **not** `git commit` automatically after generating a video.
- Never run unrelated global/browser test suites as part of video generation.

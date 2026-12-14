"""
Internal Blender 5.2 Worker Script executed via:
  blender -b --factory-startup --python blender_worker.py -- --mode preview|render --out <dir>
"""
import argparse
import json
import sys
import time
from pathlib import Path

import bpy

STUDIO_DIR = Path(__file__).resolve().parent
if str(STUDIO_DIR) not in sys.path:
    sys.path.insert(0, str(STUDIO_DIR))

from materials import build_material_bank, setup_golden_hour_world
from villa_cliff import build_cantilever_cliff_villa
from kinetic_engine import KineticSwarmController
from camera_director import HollywoodCameraDirector, FPS, TOTAL_FRAMES


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["preview", "render"], default="preview")
    ap.add_argument("--out", required=True)
    return ap.parse_args(argv)


def configure_render_output(scene, width=1920, height=1080):
    r = scene.render
    r.resolution_x = width
    r.resolution_y = height
    r.resolution_percentage = 100
    r.fps = FPS
    r.image_settings.file_format = "JPEG"
    r.image_settings.quality = 94
    r.use_persistent_data = True


def main():
    args = parse_args()
    out_root = Path(args.out)
    out_root.mkdir(parents=True, exist_ok=True)

    clear_scene()
    scene = bpy.context.scene
    setup_golden_hour_world(scene)
    mats = build_material_bank()
    kinetic_objs, anim_lights = build_cantilever_cliff_villa(mats)

    swarm = KineticSwarmController(kinetic_objs, anim_lights)
    director = HollywoodCameraDirector(scene)
    configure_render_output(scene, 1920, 1080)

    # Save exact frame-synced Foley log for audio_master.py
    foley_events = swarm.export_foley_events()
    (out_root / "foley_ep01.json").write_text(json.dumps(foley_events, indent=2), encoding="utf-8")
    print(f"[blender_worker] Exported {len(foley_events)} Foley cues. Mode={args.mode}", flush=True)

    if args.mode == "preview":
        prev_dir = out_root / "previews"
        prev_dir.mkdir(parents=True, exist_ok=True)
        # 9 key stills spanning empty cliff -> vortex ballet -> louvers converging -> all 5 Hollywood Act III shots!
        preview_frames = [
            ("01_empty_cliff_0s3.jpg",        10),
            ("02_vortex_swirl_6s5.jpg",      196),
            ("03_converge_monoliths_13s5.jpg",406),
            ("04_converge_louvers_19s0.jpg", 571),
            ("05_hollywood_s1_exterior.jpg", 840),
            ("06_hollywood_s2_water_fire.jpg",970),
            ("07_hollywood_s3_interior.jpg",1105),
            ("08_hollywood_s4_stair_halo.jpg",1235),
            ("09_hollywood_s5_sunset_end.jpg",1410),
        ]
        t0 = time.time()
        for fname, fr in preview_frames:
            scene.frame_set(fr)
            swarm.apply_frame(fr)
            director.apply_frame(fr)
            bpy.context.view_layer.update()
            scene.render.filepath = str(prev_dir / fname)
            bpy.ops.render.render(write_still=True)
            print(f"[preview] Saved {fname} (frame {fr}, elapsed {time.time() - t0:.1f}s)", flush=True)
        return

    # Full 1,440-frame 1080p 30fps EEVEE Next Raytraced Render!
    frames_dir = out_root / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    t_start = time.time()
    print(f"=== BLENDER 5.2 EEVEE NEXT RENDER: {TOTAL_FRAMES} frames (48.00s @ {FPS}fps) ===", flush=True)

    for fr in range(1, TOTAL_FRAMES + 1):
        out_jpg = frames_dir / f"frame_{fr - 1:05d}.jpg"
        scene.frame_set(fr)
        swarm.apply_frame(fr)
        director.apply_frame(fr)
        bpy.context.view_layer.update()
        scene.render.filepath = str(out_jpg)
        bpy.ops.render.render(write_still=True)

        if fr % 60 == 0 or fr == TOTAL_FRAMES:
            el = time.time() - t_start
            rate = fr / max(0.1, el)
            eta = (TOTAL_FRAMES - fr) / max(0.01, rate)
            print(f"  [EP01] {fr}/{TOTAL_FRAMES} ({100.0 * fr / TOTAL_FRAMES:.1f}%) | {rate:.2f} fps | ETA {eta:.0f}s", flush=True)


if __name__ == "__main__":
    main()

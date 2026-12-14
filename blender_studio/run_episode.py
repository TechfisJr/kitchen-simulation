"""
One-Command CLI Orchestrator for Blender Kinetic Cinema Studio (Episode 01: AETHERIA Cantilever Cliff Villa).
Runs either:
  - python run_episode.py --mode preview  (renders 9 crisp 1080p still frames across Act I vortex, Act II convergence & all 5 Hollywood Act III shots!)
  - python run_episode.py --mode render   (renders all 1,440 1080p EEVEE Next raytraced frames + composes synced soundtrack + masters BT.709 MP4!)
  - python run_episode.py --mode master   (re-masters audio + FFmpeg MP4 from existing frames)
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

STUDIO_DIR = Path(__file__).resolve().parent
BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
SCRATCH_DIR = Path(r"C:\Users\ikiga\.gemini\antigravity\brain\7ab30245-a466-492a-8559-8de6f54486d8\scratch\blender_ep01")
REPORTS_DIR = Path(r"c:\ThienDM\kitchen-simulation\reports")
OUT_MP4 = REPORTS_DIR / "episode01-cantilever-cliff-villa.mp4"


def run_blender_job(mode: str):
    worker = STUDIO_DIR / "blender_worker.py"
    cmd = [
        str(BLENDER_EXE),
        "-b",
        "--factory-startup",
        "--python", str(worker),
        "--",
        "--mode", mode,
        "--out", str(SCRATCH_DIR),
    ]
    print(f"[run_episode] Launching Blender 5.2.2 LTS ({mode})...", flush=True)
    res = subprocess.run(cmd)
    if res.returncode != 0:
        sys.exit(res.returncode)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["preview", "render", "master"], default="preview")
    args = ap.parse_args()
    SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

    if args.mode == "preview":
        run_blender_job("preview")
    elif args.mode == "render":
        run_blender_job("render")
        sys.path.insert(0, str(STUDIO_DIR))
        from audio_master import build_episode_soundtrack, master_episode_mp4
        foley_path = SCRATCH_DIR / "foley_ep01.json"
        events = json.loads(foley_path.read_text(encoding="utf-8")) if foley_path.exists() else []
        wav = build_episode_soundtrack(SCRATCH_DIR / "score_ep01.wav", 48.00, events)
        master_episode_mp4(SCRATCH_DIR / "frames", wav, OUT_MP4, fps=30, total_dur=48.00)
    elif args.mode == "master":
        sys.path.insert(0, str(STUDIO_DIR))
        from audio_master import build_episode_soundtrack, master_episode_mp4
        foley_path = SCRATCH_DIR / "foley_ep01.json"
        events = json.loads(foley_path.read_text(encoding="utf-8")) if foley_path.exists() else []
        wav = build_episode_soundtrack(SCRATCH_DIR / "score_ep01.wav", 48.00, events)
        master_episode_mp4(SCRATCH_DIR / "frames", wav, OUT_MP4, fps=30, total_dur=48.00)


if __name__ == "__main__":
    main()

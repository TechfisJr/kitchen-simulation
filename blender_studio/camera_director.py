"""
Hollywood Multi-Angle Cinema Camera Director for Blender 5.2 (Z-Up).
Drives one camera cleanly across 48.00s (1,440 frames @ 30 fps):
  - Act I & II (0.0 -> 26.0s): Continuous sweeping architectural crane around the swirling 3-stream
      kinetic sculpture & cliff edge -> magnetic convergence into 100% built Cliff Villa.
  - Act III (26.0 -> 48.0s): 5 Distinct Choreographed Hollywood Cinematic Shots (varied focal lengths
      24mm..55mm, physical shallow Depth-of-Field bokeh, water-level macro slider, sunlit louver interior
      dolly, low-angle monumental cantilever tilt, and grand sunset cliff pull-back finale!).
"""
import math
import bpy
from mathutils import Vector

FPS = 30
TOTAL_DUR = 48.00
TOTAL_FRAMES = int(round(TOTAL_DUR * FPS))  # 1440 frames


def _catmull(p0, p1, p2, p3, u):
    u2, u3 = u * u, u * u * u
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * u
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
    )


def _ease_cinema(u, r=0.18):
    u = max(0.0, min(1.0, u))
    if u <= r:
        return (0.5 * u - (r / (2.0 * math.pi)) * math.sin(math.pi * u / r)) / (1.0 - r)
    if u >= 1.0 - r:
        v = 1.0 - u
        return 1.0 - (0.5 * v - (r / (2.0 * math.pi)) * math.sin(math.pi * v / r)) / (1.0 - r)
    return (u - 0.5 * r) / (1.0 - r)


def _eval_spline(kfs, t):
    if t <= kfs[0][0]:
        return Vector(kfs[0][1]), Vector(kfs[0][2]), kfs[0][3]
    if t >= kfs[-1][0]:
        return Vector(kfs[-1][1]), Vector(kfs[-1][2]), kfs[-1][3]
    idx = 0
    for i in range(len(kfs) - 1):
        if kfs[i][0] <= t <= kfs[i + 1][0]:
            idx = i
            break
    t1, t2 = kfs[idx][0], kfs[idx + 1][0]
    u = (t - t1) / max(1e-6, t2 - t1)
    k0 = kfs[max(0, idx - 1)]
    k1 = kfs[idx]
    k2 = kfs[idx + 1]
    k3 = kfs[min(len(kfs) - 1, idx + 2)]
    pos = Vector([_catmull(k0[1][a], k1[1][a], k2[1][a], k3[1][a], u) for a in range(3)])
    look = Vector([_catmull(k0[2][a], k1[2][a], k2[2][a], k3[2][a], u) for a in range(3)])
    lens = _catmull(k0[3], k1[3], k2[3], k3[3], u)
    return pos, look, lens


# ACT I & II: Unbroken Wide-to-Hero Golden-Hour Crane Orbit around the Swirling Cliff Villa!
# Generous 30-35m distance during vortex ballet so ZERO floating monoliths ever brush the camera lens!
ACT12_CRANE = [
    # (time_s, pos(x,y,z), look(x,y,z), lens_mm)
    ( 0.0, ( 18.5, -28.0, 12.2), ( 1.0, -0.5, 4.5), 32.0),  # Spotless empty basalt cliff & ocean horizon
    ( 4.5, (-21.0, -25.5, 13.5), ( 1.2,  0.0, 7.6), 30.0),  # Sweeping SW sunset backlit vista of 3 counter-rotating ribbons!
    ( 9.5, (  3.5, -32.0, 14.8), ( 1.2,  0.0, 7.2), 30.0),  # Dead-center grand kinetic ballet above the cliff & ocean!
    (14.5, ( 22.5, -24.5, 13.2), ( 1.0, -0.8, 4.6), 32.0),  # Structural cantilevers & infinity pool locking onto cliff!
    (19.5, ( 16.5, -25.5, 11.4), ( 0.8, -1.0, 3.8), 34.0),  # 58 teak louvers domino-zipping + glass & furniture swooping in!
    (24.0, ( -9.5, -23.5,  9.2), ( 0.8, -0.6, 3.4), 35.0),  # Halo chandelier spiraling down & lighting the sanctuary!
    (26.0, (-12.5, -22.0,  7.8), ( 1.0, -0.8, 3.4), 35.0),  # Completed sunset Cliff Villa hero hold!
]

# ACT III (26.0 -> 48.0s): 5 DISTINCT HOLLYWOOD CINEMATIC SHOTS (varied lenses, macro DOF, dramatic angles!)
HOLLYWOOD_SHOTS = [
    # SHOT 1 (26.0 -> 30.2s): Hero Ocean-Side Sunset Push-In toward the cantilevered infinity pool & rotated upper wing
    {
        "t0": 26.0, "t1": 30.2, "lens": 34.0, "fstop": 5.6, "dof": True,
        "p0": (-14.5, -18.5, 4.6), "l0": ( 0.8, -1.2, 3.2),
        "p1": ( -9.2, -13.2, 3.4), "l1": ( 1.2, -0.5, 3.3),
        "chapter": "SHOT 01  ·  CANTILEVER CLIFF FACADE & INFINITY EDGE",
    },
    # SHOT 2 (30.2 -> 34.6s): 46mm Shallow-DOF Water-Level Slider skimming smoothly over shimmering infinity water -> glowing firepit flames!
    {
        "t0": 30.2, "t1": 34.6, "lens": 46.0, "fstop": 2.8, "dof": True,
        "p0": (-2.4, -6.5, 1.55), "l0": ( 7.6, -4.3, 0.86),
        "p1": ( 1.8, -6.1, 1.62), "l1": ( 7.8, -4.3, 0.86),
        "chapter": "SHOT 02  ·  MIRROR INFINITY WATER & SUNKEN FIREPIT LOUNGE",
    },
    # SHOT 3 (34.6 -> 39.0s): 26mm Interior Golden-Hour Sanctuary Dolly slicing past travertine dining, bouclé sofa & teak louvers!
    {
        "t0": 34.6, "t1": 39.0, "lens": 26.0, "fstop": 4.0, "dof": True,
        "p0": ( 6.0, -0.6, 1.65), "l0": (-2.4,  2.6, 1.55),
        "p1": ( 1.8,  0.4, 1.62), "l1": (-4.5,  2.8, 1.65),
        "chapter": "SHOT 03  ·  DOUBLE-HEIGHT SANCTUARY & GOLDEN LOUVER RAYS",
    },
    # SHOT 4 (39.0 -> 43.2s): 24mm Low-Angle Monumental Architectural Tilt looking up at Floating Oak Stairs & Twin-Ring Halo!
    {
        "t0": 39.0, "t1": 43.2, "lens": 24.0, "fstop": 3.5, "dof": True,
        "p0": ( 1.6,  0.2, 1.08), "l0": ( 1.4,  3.8, 2.85),
        "p1": (-1.4,  0.8, 1.35), "l1": ( 2.8,  4.6, 3.55),
        "chapter": "SHOT 04  ·  FLOATING CANTILEVER STAIR & HALO CHANDELIER",
    },
    # SHOT 5 (43.2 -> 48.0s): 30mm Grand Sunset Pull-Back Aerial Crane Finale over the basalt cliff & shimmering ocean!
    {
        "t0": 43.2, "t1": 48.0, "lens": 30.0, "fstop": 5.6, "dof": False,
        "p0": ( 9.5, -13.5, 4.2), "l0": ( 0.4, -0.4, 3.0),
        "p1": (18.5, -26.5, 9.8), "l1": ( 0.5, -0.2, 2.8),
        "chapter": "AETHERIA  ·  CANTILEVER CLIFF VILLA  ·  EPISODE 01",
    },
]


class HollywoodCameraDirector:
    def __init__(self, scene):
        cam_data = bpy.data.cameras.new("Cam_Hollywood")
        cam_data.sensor_width = 36.0
        cam_data.clip_start = 0.1
        cam_data.clip_end = 2600.0
        cam_obj = bpy.data.objects.new("Cam_Hollywood", cam_data)
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj
        self.cam = cam_obj

    def _aim(self, pos, look, lens_mm, use_dof=False, fstop=4.0):
        self.cam.location = pos
        direction = look - pos
        rot_quat = direction.to_track_quat("-Z", "Y")
        self.cam.rotation_mode = "QUATERNION"
        self.cam.rotation_quaternion = rot_quat
        self.cam.data.lens = lens_mm
        self.cam.data.dof.use_dof = use_dof
        if use_dof:
            self.cam.data.dof.focus_distance = max(1.0, direction.length)
            self.cam.data.dof.aperture_fstop = fstop

    def apply_frame(self, frame):
        t = (frame - 1) / float(FPS)
        if t < 26.0 - 1e-4:
            pos, look, lens = _eval_spline(ACT12_CRANE, t)
            self._aim(pos, look, lens, use_dof=False)
            return

        for sh in HOLLYWOOD_SHOTS:
            if sh["t0"] - 1e-4 <= t <= sh["t1"] + 1e-4 or sh is HOLLYWOOD_SHOTS[-1]:
                u = _ease_cinema((t - sh["t0"]) / max(1e-6, sh["t1"] - sh["t0"]), r=0.16)
                pos = Vector(sh["p0"]).lerp(Vector(sh["p1"]), u)
                look = Vector(sh["l0"]).lerp(Vector(sh["l1"]), u)
                self._aim(pos, look, sh["lens"], use_dof=sh["dof"], fstop=sh["fstop"])
                return

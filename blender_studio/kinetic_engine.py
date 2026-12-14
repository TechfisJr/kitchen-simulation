"""
Reusable 3-Stream Kinetic Ribbon Swarm & C1 Cubic-Bezier Quaternion Convergence Engine for Blender 5.2.
Works automatically on ANY architectural scene whose objects are tagged with:
  obj["kin_stream"] : 'A', 'B_louver', 'B_glass', 'C_furn', 'bloom', 'crown'
  obj["kin_foley"]  : 'concrete', 'timber', 'glass', 'water', 'furn', 'chair', 'chime'
"""
import math
from mathutils import Vector, Euler, Quaternion

FPS = 30
ACT12_DUR = 26.00  # 0.0 -> 26.0s (frames 1..780)
SWARM_CENTER = Vector((1.2, 0.2, 0.0))


def _smstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def _ease_in_out_cubic(u):
    x = max(0.0, min(1.0, u))
    return 4.0 * x * x * x if x < 0.5 else 1.0 - ((-2.0 * x + 2.0) ** 3) / 2.0


def _hash01(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return (h % 1000) / 1000.0


def _cubic_bezier(p0, c1, c2, p3, u):
    om = 1.0 - u
    return (
        p0 * (om * om * om)
        + c1 * (3.0 * om * om * u)
        + c2 * (3.0 * om * u * u)
        + p3 * (u * u * u)
    )


class KineticSwarmController:
    def __init__(self, objects, animated_lights):
        self.lights = animated_lights
        self.items = []
        self._locked_all = False

        by_stream = {"A": [], "B_louver": [], "B_glass": [], "C_furn": [], "bloom": [], "crown": []}
        for obj in objects:
            stream = obj.get("kin_stream", "C_furn")
            if stream not in by_stream:
                stream = "C_furn"
            obj.rotation_mode = "QUATERNION"
            base_pos = obj.location.copy()
            base_quat = obj.rotation_quaternion.copy()
            base_scale = obj.scale.copy()
            az = math.atan2(base_pos.y - SWARM_CENTER.y, base_pos.x - SWARM_CENTER.x)
            rec = {
                "obj": obj,
                "name": obj.name,
                "stream": stream,
                "foley": obj.get("kin_foley", "timber"),
                "order": float(obj.get("kin_order", 0.0)),
                "base_pos": base_pos,
                "base_quat": base_quat,
                "base_scale": base_scale,
                "az": az,
                "phase": 0.0,
                "rad_bias": (_hash01(obj.name + "_rb") - 0.5) * 1.1,
                "z_bias": (_hash01(obj.name + "_zb") - 0.5) * 0.75,
                "orbit_scale": 0.72 if stream == "A" else (0.90 if stream.startswith("B") else 1.0),
                "t_erupt": 0.6,
                "t_peel": 10.0,
                "dur_fly": 1.85,
                "swoop": None,
            }
            by_stream[stream].append(rec)
            self.items.append(rec)

        for key in by_stream:
            by_stream[key].sort(key=lambda r: (r["order"], r["az"]))

        # ---- 1. STREAM A: Structural Cantilever Monoliths (CCW Standing-Wave Halo) ----
        # Erupt 0.55..1.85s | Peel 9.60..13.80s (dur 1.90s -> lands 11.50..15.70s)
        nA = max(1, len(by_stream["A"]))
        for i, r in enumerate(by_stream["A"]):
            u = i / nA
            r["phase"] = u * math.tau
            r["rad_bias"] = 0.65 if i % 2 == 0 else -0.65
            r["t_erupt"] = 0.55 + u * 1.30
            r["t_peel"] = 9.60 + u * 4.20
            r["dur_fly"] = 1.90

        # ---- 2. BLOOM: Infinity Pool Water & Interior Wool Rug (14.4 -> 16.4s) ----
        for i, r in enumerate(by_stream["bloom"]):
            r["t_erupt"] = 14.40 + i * 0.85
            r["t_peel"] = r["t_erupt"]
            r["dur_fly"] = 1.40

        # ---- 3. STREAM B_LOUVER: 58 Burma Teak Louvers + 14 Floating Stairs (Clockwise Figure-8 Ribbon!) ----
        # Rapid satisfying domino cascade! Peel 14.50..18.90s (dur 1.65s -> lands 16.15..20.55s)
        nBL = max(1, len(by_stream["B_louver"]))
        for i, r in enumerate(by_stream["B_louver"]):
            u = i / nBL
            r["phase"] = u * math.tau
            r["t_erupt"] = 0.90 + u * 1.35
            r["t_peel"] = 14.50 + u * 4.40
            r["dur_fly"] = 1.65

        # ---- 4. STREAM B_GLASS: Frameless Panoramic Glazing & Balustrades (Counter-Weaving Figure-8!) ----
        # Peel 16.80..19.80s (dur 1.75s -> lands 18.55..21.55s)
        nBG = max(1, len(by_stream["B_glass"]))
        for i, r in enumerate(by_stream["B_glass"]):
            u = i / nBG
            r["phase"] = u * math.tau + math.pi * 0.5
            r["t_erupt"] = 1.15 + u * 1.15
            r["t_peel"] = 16.80 + u * 3.00
            r["dur_fly"] = 1.75

        # ---- 5. STREAM C_FURN: High DNA Double-Helix Furniture, Firepit, Domino Chairs & Olive Trees ----
        # Peel 18.60..22.60s (dur 1.75s -> lands 20.35..24.35s)
        nCF = max(1, len(by_stream["C_furn"]))
        for i, r in enumerate(by_stream["C_furn"]):
            u = i / nCF
            r["phase"] = u * math.tau
            r["t_erupt"] = 1.35 + u * 1.40
            r["t_peel"] = 18.60 + u * 4.00
            r["dur_fly"] = 1.75

        # ---- 6. CROWN JEWEL: Twin-Ring Bronze Halo Chandelier (Grand Vertical Spiral Descent 22.4..25.3s!) ----
        for r in by_stream["crown"]:
            r["t_erupt"] = 0.85
            r["t_peel"] = 22.40
            r["dur_fly"] = 2.90

        # Precompute exact C1-continuous Cubic Bezier curves for every airborne piece!
        for r in self.items:
            if r["stream"] == "bloom":
                continue
            p0, q0 = self._eval_orbit(r, r["t_peel"])
            vel = self._eval_orbit_vel(r, r["t_peel"])
            if vel.length > 13.0:
                vel = vel.normalized() * 13.0
            c1 = p0 + vel * (0.35 * r["dur_fly"])
            c1.z = max(4.2, c1.z)

            p3 = r["base_pos"].copy()
            radial = Vector((p3.x - SWARM_CENTER.x, p3.y - SWARM_CENTER.y, 0.0))
            side = Vector((-radial.y, radial.x, 0.0))
            if side.length > 0.01:
                side.normalize()
            lift = 2.8 if r["stream"] == "crown" else (2.4 if r["stream"] == "A" else 3.0)
            arc = 0.0 if r["stream"] == "crown" else (-1.4 if r["stream"].startswith("B") else 1.2)
            c2 = p3 + Vector((side.x * arc, side.y * arc, lift))
            r["swoop"] = (p0, c1, c2, p3, q0)

        self.items.sort(key=lambda r: r["t_peel"] + r["dur_fly"])

    def _eval_orbit(self, r, t):
        cx, cy = SWARM_CENTER.x, SWARM_CENTER.y
        st = r["stream"]

        if st == "A":
            # Counter-Clockwise Standing-Wave Elliptical Architectural Halo (z = 4.5..7.5 m)
            w = 0.36
            th = r["phase"] + w * t
            lobe = math.sin(3.0 * th - 0.55 * t)
            rx = 11.2 + 1.2 * lobe + r["rad_bias"]
            ry = 8.8 + 1.0 * lobe + r["rad_bias"] * 0.8
            pos = Vector((
                cx + rx * math.cos(th),
                cy + ry * math.sin(th),
                6.6 + 1.45 * math.sin(2.0 * th + 0.6 * t) + r["z_bias"] * 0.5,
            ))
            heading = math.atan2(ry * math.cos(th), -rx * math.sin(th))
            eul = Euler((0.15 * math.cos(2.0 * th + 0.6 * t), 0.22 * lobe, heading), "XYZ")
            return pos, eul.to_quaternion()

        if st in ("B_louver", "B_glass"):
            # Clockwise 3D Figure-8 Lissajous Ribbon weaving gracefully above Stream A! (z = 7.4..10.6 m)
            w = 0.50 if st == "B_louver" else 0.44
            ph = r["phase"] - w * t
            ax, ay = 10.6, 7.6
            pos = Vector((
                cx + ax * math.sin(ph),
                cy + ay * math.sin(2.0 * ph),
                8.8 + 1.65 * math.cos(3.0 * ph + 0.45 * t) + r["z_bias"] * 0.5,
            ))
            dx = -w * ax * math.cos(ph)
            dy = -w * 2.0 * ay * math.cos(2.0 * ph)
            heading = math.atan2(dy, dx)
            eul = Euler((0.24 * math.sin(2.0 * ph), -0.22 * math.sin(3.0 * ph + 0.45 * t), heading), "XYZ")
            return pos, eul.to_quaternion()

        if st == "C_furn":
            # High-Altitude DNA Double-Helix Constellation! (z = 9.8..13.8 m)
            strand = 0.0 if r["foley"] != "chair" else math.pi
            w = 0.68 if r["foley"] == "chair" else 0.56
            ps = r["phase"] + w * t
            rad = 5.4 + 2.6 * (0.5 + 0.5 * math.sin(ps * 0.6 + strand))
            pos = Vector((
                cx + rad * math.cos(ps + strand),
                cy + rad * 0.85 * math.sin(ps + strand),
                11.4 + 2.15 * math.sin(ps * 0.85 + strand * 1.2) + r["z_bias"] * 0.5,
            ))
            heading = math.atan2(rad * 0.85 * math.cos(ps + strand), -rad * math.sin(ps + strand))
            eul = Euler((0.24 * math.sin(ps * 1.1), 0.30 * math.cos(ps * 0.9), heading), "XYZ")
            return pos, eul.to_quaternion()

        if st == "crown":
            # Glowing Twin-Ring Halo Chandelier soaring at the luminous vortex apex!
            pos = Vector((
                r["base_pos"].x + 0.45 * math.cos(0.75 * t),
                r["base_pos"].y + 0.45 * math.sin(0.75 * t),
                13.8 + 0.55 * math.sin(1.25 * t),
            ))
            eul = Euler((0.12 * math.sin(0.9 * t), 0.12 * math.cos(0.9 * t), 0.95 * t), "XYZ")
            return pos, eul.to_quaternion()

        return r["base_pos"].copy(), r["base_quat"].copy()

    def _eval_orbit_vel(self, r, t):
        dt = 0.025
        a, _ = self._eval_orbit(r, t - dt)
        b, _ = self._eval_orbit(r, t + dt)
        return (b - a) / (2.0 * dt)

    def apply_frame(self, frame):
        t = (frame - 1) / float(FPS)

        # Fast path for Act III (t >= ACT12_DUR): everything 100% locked + living firepit flicker!
        if t >= ACT12_DUR - 1e-4:
            if not self._locked_all:
                for r in self.items:
                    o = r["obj"]
                    o.hide_render = False
                    o.hide_viewport = False
                    o.location = r["base_pos"]
                    o.rotation_quaternion = r["base_quat"]
                    o.scale = r["base_scale"]
                self._locked_all = True
            for lo, base_e, _, _ in self.lights:
                if "Firepit" in lo.name:
                    lo.data.energy = base_e * (1.0 + 0.09 * math.sin(t * 7.5) + 0.05 * math.cos(t * 12.3))
                else:
                    lo.data.energy = base_e
            return

        self._locked_all = False
        origin = Vector((SWARM_CENTER.x, SWARM_CENTER.y, 10.5))

        for r in self.items:
            o = r["obj"]
            if r["stream"] == "bloom":
                p = (t - r["t_peel"]) / r["dur_fly"]
                if p <= 0.0:
                    o.hide_render = True
                    o.hide_viewport = True
                elif p >= 1.0:
                    o.hide_render = False
                    o.hide_viewport = False
                    o.location = r["base_pos"]
                    o.rotation_quaternion = r["base_quat"]
                    o.scale = r["base_scale"]
                else:
                    o.hide_render = False
                    o.hide_viewport = False
                    sc = max(0.001, 1.0 - (1.0 - p) ** 3)
                    o.location = r["base_pos"]
                    o.rotation_quaternion = r["base_quat"]
                    o.scale = Vector((r["base_scale"].x * sc, r["base_scale"].y * sc, r["base_scale"].z))
                continue

            if t < r["t_erupt"]:
                o.hide_render = True
                o.hide_viewport = True
                continue

            o.hide_render = False
            o.hide_viewport = False

            if t < r["t_peel"]:
                orb_p, orb_q = self._eval_orbit(r, t)
                er_u = _smstep(r["t_erupt"], r["t_erupt"] + 1.35, t)
                pos = origin.lerp(orb_p, _ease_in_out_cubic(er_u))
                sc = (0.06 + 0.94 * er_u) * r["orbit_scale"]
                o.location = pos
                o.rotation_quaternion = orb_q
                o.scale = r["base_scale"] * sc
                continue

            p = (t - r["t_peel"]) / r["dur_fly"]
            if p < 1.0:
                p0, c1, c2, p3, q0 = r["swoop"]
                if p < 0.88:
                    u = _ease_in_out_cubic(p / 0.88)
                    o.location = _cubic_bezier(p0, c1, c2, p3, u)
                    o.rotation_quaternion = q0.slerp(r["base_quat"], _smstep(0.10, 0.92, u))
                    sc = r["orbit_scale"] + (1.0 - r["orbit_scale"]) * _smstep(0.08, 0.85, u)
                    o.scale = r["base_scale"] * sc
                else:
                    v = (p - 0.88) / 0.12
                    bounce = (0.015 if r["stream"] == "A" else 0.032) * math.sin(v * math.pi) * (1.0 - v)
                    o.location = Vector((r["base_pos"].x, r["base_pos"].y, r["base_pos"].z + bounce))
                    o.rotation_quaternion = r["base_quat"]
                    o.scale = r["base_scale"]
            else:
                o.location = r["base_pos"]
                o.rotation_quaternion = r["base_quat"]
                o.scale = r["base_scale"]

        # Smoothly bloom interior & pool architectural lights as the villa locks into place!
        for lo, base_e, t0, t1 in self.lights:
            a = _smstep(t0, t1, t)
            if "Firepit" in lo.name and a > 0.01:
                lo.data.energy = base_e * a * (1.0 + 0.08 * math.sin(t * 7.5))
            else:
                lo.data.energy = base_e * a

    def export_foley_events(self):
        events = []
        for r in self.items:
            t_hit = r["t_peel"] + (0.18 * r["dur_fly"] if r["stream"] == "bloom" else 0.88 * r["dur_fly"])
            pan = max(-0.75, min(0.75, (r["base_pos"].x - SWARM_CENTER.x) / 11.0))
            events.append({"t": round(t_hit, 3), "foley": r["foley"], "pan": round(pan, 3)})
        events.sort(key=lambda e: e["t"])
        return events

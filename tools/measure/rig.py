"""Dev's canonical skeleton (fractions of height H) and a small forward-kinematics model.

Axes as in docs/DESIGN.md: Y up, Dev faces +Z, so his left is +X. A joint rotation (x, y, z) in
degrees is THREE.Euler(x, y, z, 'XYZ'), i.e. matrix Rx*Ry*Rz, in the parent's frame. In the rest
pose every joint frame is parallel to the world axes, with arms and legs pointing along -Y.
"""
import numpy as np

REST = {  # joint: (parent, world position in the rest pose as a fraction of H)
    "hips": (None, (0, .363, 0)),
    "spine": ("hips", (0, .427, 0)),
    "chest": ("spine", (0, .534, 0)),
    "neck": ("chest", (0, .700, -.005)),
    "head": ("neck", (0, .760, -.005)),
    "shoulderL": ("chest", (.1265, .650, -.022)),
    "elbowL": ("shoulderL", (.1265, .484, -.022)),
    "wristL": ("elbowL", (.1265, .354, -.022)),
    "tipL": ("wristL", (.1265, .255, -.022)),
    "hipL": ("hips", (.054, .347, 0)),
    "kneeL": ("hipL", (.054, .206, 0)),
    "ankleL": ("kneeL", (.054, .059, 0)),
    "toeL": ("ankleL", (.054, .012, .095)),
    "heelL": ("ankleL", (.054, .005, -.034)),
}
for k in [k for k in REST if k.endswith("L")]:
    p, (x, y, z) = REST[k]
    REST[k[:-1] + "R"] = (p[:-1] + "R" if p.endswith("L") else p, (-x, y, z))
# points used only for drawing/fitting
REST["chin"] = ("head", (0, .725, .070))
REST["crown"] = ("head", (0, .975, -.005))
REST["noseTip"] = ("head", (0, .795, .113))


def rot(xyz):
    x, y, z = np.radians(np.asarray(xyz, float))
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return rx @ ry @ rz


def solve(pose, stretch=None):
    """World positions of every joint for {joint: (x, y, z) degrees}. stretch scales a bone, e.g. {'wristL': 1.2}."""
    pos, mat = {}, {}
    todo = list(REST)
    while todo:
        k = todo.pop(0)
        parent, p = REST[k]
        if parent is None:
            pos[k], mat[k] = np.array(p, float), rot(pose.get(k, (0, 0, 0)))
            continue
        if parent not in pos:
            todo.append(k)
            continue
        off = (np.array(p, float) - np.array(REST[parent][1], float)) * (stretch or {}).get(k, 1)
        pos[k] = pos[parent] + mat[parent] @ off
        mat[k] = mat[parent] @ rot(pose.get(k, (0, 0, 0)))
    return pos


def world_matrix(pose, joint):
    """World rotation of a joint."""
    m = rot(pose.get(joint, (0, 0, 0)))
    p = REST[joint][0]
    while p:
        m = rot(pose.get(p, (0, 0, 0))) @ m
        p = REST[p][0]
    return m


def hand_twist(pose, side, palm=None, thumb=None):
    """Turn (degrees, about the hand's own long axis, applied to the hand mesh inside the wrist) that best points the
    palm or the thumb the wanted way in the world. At 0 the thumb points to +Z and the palm faces the thigh."""
    m = world_matrix(pose, "wrist" + side)
    rest = np.array([-1 if side == "L" else 1, 0, 0]) if palm else np.array([0, 0, 1])
    want = np.array(palm or thumb, float)
    return max(range(-175, 181, 5), key=lambda a: float(want @ m @ rot((0, a, 0)) @ rest))


def project(p, yaw, pitch=0):
    """Orthographic image position (right, up). yaw > 0 moves the camera towards Dev's left (+X);
    pitch > 0 raises the camera."""
    a, b = np.radians([yaw, pitch])
    x = p[0] * np.cos(a) - p[2] * np.sin(a)
    d = p[0] * np.sin(a) + p[2] * np.cos(a)
    return np.array([x, p[1] * np.cos(b) - d * np.sin(b)])


BONES = [(k, p) for k, (p, _) in REST.items() if p and k not in ("chin", "crown", "noseTip")]

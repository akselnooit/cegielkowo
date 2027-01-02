"""Makes the model for trying out the size: same shape, same weight class, nothing inside.

    pip install trimesh manifold3d numpy
    python size-model.py [folder]

Children hold it before anything is bought or soldered. All measures are in millimetres, and the buttons are where
the real ones will be, so changing a number here shows at once whether a thumb still reaches them. The real case
comes after the first try on the desk, because it has to fit the parts that were really delivered.
"""

import sys
from pathlib import Path

import manifold3d as m3
import numpy as np
import trimesh

WIDTH = 120.0
HEIGHT = 74.0
BODY = 22.0  # thickness in the middle
GRIP = 26.0  # thickness of the grips
EDGE = 5.0  # everything a hand touches is round

# Name: across, along (from the middle of the controller), radius, how far it stands out.
STICKS = {"left stick": (-37, 11), "right stick": (18, -9)}
STICK = dict(neck=5.0, cap=9.0, height=9.0)
BUTTONS = {"green": (42, 4, 9.0, 3.5), "yellow": (27, 18, 6.5, 3.0)}
PAUSE = (0, 22, 4.0, -0.6)  # lower than the case, so that nobody meets it by accident


def ball(radius: float, x: float, y: float, z: float) -> m3.Manifold:
    return m3.Manifold.sphere(radius, 48).translate((x, y, z))


def rod(radius: float, bottom: float, top: float, x: float, y: float) -> m3.Manifold:
    return m3.Manifold.cylinder(top - bottom, radius, radius, 64).translate((x, y, bottom))


def pad(x: float, y: float, radius: float, thickness: float) -> m3.Manifold:
    """A flat round stone: what the corners and the grips are made of."""
    r = EDGE
    return m3.Manifold.batch_hull(
        [
            ball(r, x + (radius - r) * np.cos(a), y + (radius - r) * np.sin(a), z)
            for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)
            for z in (-thickness / 2 + r, thickness / 2 - r)
        ]
    )


def shape() -> m3.Manifold:
    """The outside without sticks and buttons."""
    side = WIDTH / 2
    top = HEIGHT / 2
    body = m3.Manifold.batch_hull([pad(sx * (side - 19), top - 19, 19, BODY) for sx in (-1, 1)]
                                  + [pad(sx * 24, -8, 17, BODY) for sx in (-1, 1)])
    grips = [
        m3.Manifold.batch_hull([pad(sx * (side - 19), top - 19, 19, BODY), pad(sx * (side - 15), -top + 15, 15, GRIP)])
        for sx in (-1, 1)
    ]
    return m3.Manifold.batch_boolean([body, *grips], m3.OpType.Add)


def bricks() -> m3.Manifold:
    """A wall of bricks around the lower middle, cut in where no finger rests."""
    cuts = []
    face = BODY / 2
    for row in range(3):
        y = -4.5 - row * 5.4
        cuts.append(m3.Manifold.cube((26, 0.9, 1.4), True).translate((-13, y, face)))
        for column in range(4):
            x = -24 + column * 8 + (4 if row % 2 else 0)
            if x <= -1:
                cuts.append(m3.Manifold.cube((0.9, 5.4, 1.4), True).translate((x, y - 2.7, face)))
    return m3.Manifold.batch_boolean(cuts, m3.OpType.Add)


def build() -> m3.Manifold:
    face = BODY / 2
    hull = shape()
    parts = [hull]
    for x, y in STICKS.values():
        top = face + STICK["height"]
        parts.append(rod(STICK["neck"], face - 4, top - 2, x, y))
        # Below it is a cone, so that it can be printed without supports.
        parts.append(
            m3.Manifold.batch_hull([
                rod(STICK["cap"], top - 2.2, top - 0.8, x, y),
                rod(STICK["cap"] - 1, top - 1, top, x, y),
                rod(STICK["neck"], top - 6.5, top - 6, x, y),
            ])
        )
    for x, y, radius, out in BUTTONS.values():
        parts.append(m3.Manifold.batch_hull([rod(radius, face - 4, face + out - 1, x, y), rod(radius - 1, face - 4, face + out, x, y)]))
    whole = m3.Manifold.batch_boolean(parts, m3.OpType.Add) - bricks()
    # The sticks tip over, so the case has a bowl around them, as the real one will.
    for x, y in STICKS.values():
        bowl = rod(13, face - 1.6, face + 1, x, y) - rod(STICK["neck"], face - 3, face + 3, x, y)
        whole -= bowl
    x, y, radius, out = PAUSE
    whole -= rod(radius + 1.2, face - 2, face + 2, x, y) - rod(radius, face - 3, face + out, x, y)
    whole -= m3.Manifold.cube((9.4, 8, 3.6), True).translate((0, HEIGHT / 2 - 1, 0))  # the USB-C socket
    return whole


def save(part: m3.Manifold, path: Path) -> None:
    mesh = part.to_mesh()
    solid = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], np.asarray(mesh.tri_verts), process=True)
    if not solid.is_watertight:
        raise SystemExit(f"{path.name} has a hole and cannot be printed")
    solid.export(path)
    size = solid.extents
    print(f"{path.name}: {size[0]:.1f} x {size[1]:.1f} x {size[2]:.1f} mm, {solid.volume / 1000:.0f} cm3, {len(solid.faces)} faces")


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
    whole = build()
    # Two halves lie flat on the printer and need no supports; short pieces of filament and glue hold them together.
    front = whole.trim_by_plane((0, 0, 1), 0)
    back = whole.trim_by_plane((0, 0, -1), 0)
    pins = [(-44, -24), (44, -24), (-44, 24), (44, 24)]
    for x, y in pins:
        front -= rod(1.0, -1, 5, x, y)
        back -= rod(1.0, -5, 1, x, y)
    save(front, folder / "size-model-front.stl")
    save(back.rotate((180, 0, 0)), folder / "size-model-back.stl")

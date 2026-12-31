"""Compile Molten Core's hand-authored basalt shelves and spawn data.

Run with Shapely 2.1+ and Python 3.12:
    python scripts/build_molten.py path/to/Molten-Core.html

The local catalogue provides coordinates only. Nothing from its executable
code, images, models or sounds is needed by the game. Distances are in metres.
"""
import json
import math
import sys
from pathlib import Path

from shapely import (LineString, Point, Polygon, constrained_delaunay_triangles,
                     orient_polygons, set_precision, union_all)
from shapely.affinity import scale, translate

DEST = Path(__file__).resolve().parents[1] / "server/app/game_data/molten.json"
BOSSES = (12118, 11982, 12259, 12057, 12056, 12264, 12098, 11988, 12018, 11502)
ATTENDANTS = {12119, 11661, 12099, 11662, 11672, 11663, 11664, 12143}
# The reference grid is 1002 x 668 for a 1145.83 x 764.58 world extent.
SCALE = 1.145


def caverns():
    pieces, bridges, voids = [], [], []

    def shelf(*points):
        pieces.append(Polygon(points))

    def path(width, *points):
        pieces.append(LineString(points).buffer(width / 2, quad_segs=3))

    def bridge(width, start, end):
        path(width, start, end)
        bridges.append((start, end, width))

    def chimney(x, y, radius):
        voids.append(Point(x, y).buffer(radius, quad_segs=3))

    # Entrance, two bends around the northern fissure and a hanging ledge.
    path(21, (264, 158), (275, 178), (287, 177), (308, 153), (324, 138),
         (347, 114), (370, 116), (383, 91), (398, 77), (412, 77),
         (446, 97), (467, 124))
    shelf((309, 133), (327, 126), (336, 100), (359, 96), (384, 101),
          (375, 126), (361, 134), (340, 130), (327, 150), (313, 151))
    path(17, (461, 102), (438, 110), (409, 126))
    shelf((462, 98), (481, 113), (508, 112), (521, 126), (517, 164),
          (505, 195), (477, 214), (461, 224), (431, 231), (394, 225),
          (387, 203), (401, 187), (406, 163), (428, 146), (452, 132))
    chimney(398, 231, 6)

    # The imp crossings form a fork with two broken spurs overlooking lava.
    bridge(12, (497, 188), (505, 221))
    path(11, (471, 241), (488, 229), (509, 221), (528, 211),
         (539, 198), (538, 180))
    path(10, (532, 233), (553, 215), (560, 183), (561, 168))
    bridge(14, (531, 198), (574, 217))
    path(16, (574, 191), (577, 214), (573, 240))
    bridge(10, (571, 230), (605, 235))
    path(21, (606, 186), (606, 215), (609, 246), (599, 270))
    path(16, (608, 255), (612, 266), (603, 272))
    bridge(10, (607, 262), (638, 273))

    # Lucifron at the foot of the ascent, five hound packs and Magmadar.
    path(25, (628, 294), (638, 273), (661, 248))
    shelf((642, 264), (634, 251), (645, 213), (651, 176), (662, 154),
          (679, 136), (695, 109), (713, 106), (724, 124), (718, 166),
          (709, 186), (689, 198), (682, 218), (679, 256), (668, 269))

    # Western fault down to Gehennas and the massive shelf below Garr.
    shelf((398, 195), (444, 213), (438, 249), (426, 276), (402, 309),
          (399, 348), (411, 381), (424, 399), (407, 411), (389, 399),
          (376, 393), (365, 403), (317, 406), (323, 376), (316, 349),
          (307, 335), (310, 312), (329, 303), (343, 304), (353, 287),
          (346, 261), (369, 229))
    chimney(381, 261, 9)
    chimney(402, 292, 7)
    chimney(358, 365, 8)
    shelf((323, 387), (369, 389), (375, 407), (363, 443), (367, 472),
          (355, 499), (334, 514), (298, 518), (267, 504), (256, 485),
          (264, 454), (280, 423), (297, 404))
    chimney(321, 411, 5)

    # Upper route from Gehennas to the outer lip of the firelord's caldera.
    path(22, (400, 389), (420, 400), (441, 426), (476, 441), (505, 449),
         (563, 449), (605, 426), (620, 410), (628, 380), (626, 345), (611, 318))
    path(17, (614, 328), (593, 307), (569, 302), (536, 309), (515, 312),
         (499, 324), (502, 346), (516, 351), (536, 333), (551, 328))
    # Inner spiral. Three cuts in the rim separate the Sons of Flame.
    path(21, (502, 345), (507, 373), (532, 406), (554, 410), (579, 403),
         (596, 387), (599, 363), (596, 348))
    path(14, (512, 363), (529, 363))
    path(15, (599, 374), (580, 374), (556, 368))
    path(13, (580, 381), (578, 344))
    path(13, (532, 335), (552, 346))
    path(12, (537, 402), (542, 389))
    path(12, (515, 312), (523, 330))

    # Lower crossing from Garr to the two neighbouring patrol basins.
    bridge(17, (350, 464), (418, 485))
    path(18, (415, 485), (448, 467), (462, 470), (496, 492))
    shelf((458, 467), (496, 480), (551, 480), (584, 460), (615, 449),
          (650, 435), (677, 433), (684, 446), (648, 460), (626, 481),
          (606, 489), (591, 504), (577, 533), (579, 569), (565, 590),
          (523, 595), (498, 582), (491, 547), (484, 517))

    # Lower eastern causeway to Sulfuron's spur. The central cleft keeps
    # returning raids from cutting through the Golemagg ledge above.
    path(21, (671, 442), (705, 443), (717, 456), (723, 492), (735, 516))
    shelf((735, 470), (763, 475), (777, 489), (789, 515), (800, 524),
          (835, 529), (852, 539), (856, 559), (843, 577), (812, 580),
          (778, 571), (743, 551), (725, 536), (718, 503))
    # Return up the west arm of the horseshoe, with a second branch down
    # the east arm to Executus. The intervening lake is impassable.
    path(23, (746, 494), (753, 443), (764, 410), (790, 379))
    path(28, (790, 378), (779, 352), (748, 331), (710, 327))
    shelf((665, 308), (701, 301), (724, 310), (741, 332), (718, 365),
          (713, 400), (705, 421), (688, 418), (660, 426), (653, 409),
          (661, 363), (654, 340))
    path(23, (786, 373), (805, 397), (791, 422), (783, 449), (793, 478),
         (812, 496), (837, 499), (845, 470))
    shelf((805, 426), (825, 405), (851, 406), (883, 421), (890, 436),
          (880, 461), (852, 486), (822, 486), (799, 461))
    return pieces, voids, bridges


def groups(posts):
    """Keep the original flocks distinct where two of them overlap."""
    ids = {kind: [i for i, post in enumerate(posts) if post[0] == kind]
           for kind in (11669, 11671, 11666, 11667, 12100, 12076)}
    for kind, size in ((11669, 10), (11671, 5)):
        for i in range(0, len(ids[kind]), size):
            yield ids[kind][i:i+size]

    def dist(i, j):
        return math.dist(posts[i][1:], posts[j][1:])

    # Each lava pack has a walker and guard plus either a reaver or two
    # elementals. Use their nearest walker as the group anchor.
    packs = {i: [i] for i in ids[11666]}
    for kind in (11667, 12100, 12076):
        for j in ids[kind]:
            packs[min(packs, key=lambda i: dist(i, j))].append(j)
    for pack in packs.values():
        assert len(pack) in (3, 4)
        yield pack

    # Giant / Destroyer pairs on the western approach.
    giants = {i for i, (kind, _, _) in enumerate(posts) if kind in (11658, 11659)}
    while len(giants) >= 2:
        gap, i, j = min((dist(i, j), i, j) for i in giants for j in giants if i < j)
        assert gap < 25
        yield [i, j]
        giants.difference_update((i, j))


def compile_atlas(source):
    text = source.read_text(encoding="utf-8")
    offset = text.index('const data={"rows"') + len("const data=")
    sheet = json.JSONDecoder().raw_decode(text, offset)[0]["maps"][0]
    ox, oy = sheet["entry"]

    def world(x, y):
        return [round((x-ox)*SCALE, 2), round((oy-y)*SCALE, 2)]

    pieces, voids, bridges = caverns()
    # Give scattered sentries a small foothold at the ends of the shelves
    # without snapping them onto a different ledge or altering their pins.
    for kind, x, y, mode in sheet["pins"]:
        if mode != "ref":
            radius = 23 if kind in BOSSES else 5
            pieces.append(Point(x, y).buffer(radius, quad_segs=6 if radius == 23 else 2))
    for route in sheet["paths"]:
        for point in route["xy"]:
            pieces.append(Point(point).buffer(4, quad_segs=2))
    shape = union_all(pieces).difference(union_all(voids))
    shape = shape.buffer(1.2, join_style="bevel").buffer(-1.2, join_style="bevel")
    shape = scale(translate(shape, -ox, -oy), SCALE, -SCALE, origin=(0, 0))
    shape = orient_polygons(set_precision(shape.simplify(.65), .01))
    assert isinstance(shape, Polygon) and shape.is_valid, shape.geom_type
    inset = set_precision(shape.buffer(-1.35).simplify(.4), .01)
    assert isinstance(inset, Polygon) and inset.is_valid, "Disconnected causeway"

    def points(ring):
        return [[round(x, 2), round(y, 2)] for x, y in list(ring.coords)[:-1]]

    def triangles(area):
        return [points(t.exterior) for t in constrained_delaunay_triangles(area).geoms]

    def pin(x, y):
        pos = world(x, y)
        assert inset.contains(Point(pos)), f"Blocked pin {x}, {y}"
        return pos

    bosses, posts, stations = {}, [], {}
    for kind, x, y, mode in sheet["pins"]:
        if mode == "ref":
            continue  # Lava Spawns only appear when summoned by a Firelord.
        if kind in BOSSES:
            bosses[kind] = pin(x, y)
        elif kind in ATTENDANTS:
            stations.setdefault(kind, []).append(pin(x, y))
        else:
            posts.append([kind, *pin(x, y)])

    floor = dict(entry=pin(ox, oy), halls=[
        dict(room=i, center=bosses[kind], spawn=bosses[kind], radius=round(23*SCALE, 2))
        for i, kind in enumerate(BOSSES, 1)],
        bridges=[[world(*a), world(*b), round(w*SCALE, 2)] for a, b, w in bridges],
        rings=[points(ring) for ring in [shape.exterior, *shape.interiors]],
        triangles=triangles(shape))

    # Several patrol records begin on the opposite end of the circuit.
    # Rotate each one to the waypoint closest to its own occupant.
    patrols, routes = [], {}
    for route in sheet["paths"]:
        kind = route["id"]
        path = [pin(*q) for q in route["xy"]]
        if kind in bosses:
            start = bosses[kind]
        else:
            candidates = [i for i, post in enumerate(posts) if i not in routes and post[0] == kind]
            i = min(candidates, key=lambda k: min(math.dist(posts[k][1:], p) for p in path))
            routes[i] = len(patrols)
            start = posts[i][1:]
        first = min(range(len(path)), key=lambda j: math.dist(start, path[j]))
        patrols.append([kind, path[first:]+path[:first]])

    start = pin(310, 149)
    assert len(posts) == 206 and len(routes) == 27 and len(stations) == 8
    result = dict(floors=[floor], nav=[triangles(inset)], posts=posts, start=start,
                  patrols=patrols, routes=routes, groups=list(groups(posts)), stations=stations)
    print("Triangles", len(floor["triangles"]), "Posts", len(posts), "Paths", len(patrols))
    DEST.write_text(json.dumps(result, separators=(",", ":"))+"\n", encoding="utf-8")


if __name__ == "__main__":
    compile_atlas(Path(sys.argv[1]))

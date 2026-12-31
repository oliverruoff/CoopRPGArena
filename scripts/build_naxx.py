"""Compile original walkable floor plans against a locally supplied atlas.

Run with Python 3.12 and shapely 2.1: python scripts/build_naxx.py path/to/Naxxramas.html
Only the numerical pins, patrols and entries are read. Maps, art, model files
and scripts are neither executed nor shipped. Runtime needs no geometry library.
"""
import json
import math
import sys
from pathlib import Path

from shapely import (LineString, Point, Polygon, box, constrained_delaunay_triangles,
                     orient_polygons, set_precision, union_all)
from shapely.affinity import rotate, scale, translate
from shapely.ops import nearest_points

DEST = Path(__file__).resolve().parents[1] / "server/app/game_data/naxx.json"
BOSSES = (15956, 15953, 15952, 15954, 15936, 16011, 16061, 16060, 16062,
          16028, 15931, 15932, 15928, 15989, 15990)


class Plan:
    def __init__(self, sheet, factor):
        self.sheet = sheet
        self.factor = factor
        self.pieces = []
        self.halls = []
        self.entry = sheet["entry"]

    def point(self, x, y):
        return [round((x-self.entry[0])*self.factor, 2), round((self.entry[1]-y)*self.factor, 2)]

    def hall(self, x, y, radius, room=-1, *, sides=16, turn=0):
        self.halls.append(dict(center=self.point(x, y), radius=round(radius*self.factor, 2), room=room))
        self.pieces.append(rotate(Point(x, y).buffer(radius, quad_segs=sides//4), turn))

    def rect(self, x1, y1, x2, y2, turn=0):
        self.pieces.append(rotate(box(x1, y1, x2, y2), turn))

    def passage(self, width, *points):
        self.pieces.append(LineString(points).buffer(width/2, cap_style="flat", join_style="bevel"))

    def compile(self):
        shape = union_all(self.pieces).buffer(.6, join_style="bevel").buffer(-.6, join_style="bevel")
        shape = scale(translate(shape, -self.entry[0], -self.entry[1]),
                      self.factor, -self.factor, origin=(0, 0))
        shape = orient_polygons(set_precision(shape.simplify(.55), .01))
        assert isinstance(shape, Polygon) and shape.is_valid, shape.geom_type
        area = shape.buffer(-1.3)
        assert area.geom_type == "Polygon", "A corridor is too narrow"
        def points(ring):
            return [[round(x, 2), round(y, 2)] for x, y in list(ring.coords)[:-1]]
        floor = dict(entry=[0, 0], halls=self.halls,
                     rings=[points(ring) for ring in [shape.exterior, *shape.interiors]],
                     triangles=[points(t.exterior) for t in constrained_delaunay_triangles(shape).geoms])
        def project(x, y):
            p = Point(self.point(x, y))
            if not area.contains(p):
                p = nearest_points(area, p)[0]
            return [round(p.x, 2), round(p.y, 2)]
        for hall in self.halls:
            if hall["room"] > 0:
                boss = BOSSES[hall["room"] - 1]
                pin = next(pin for pin in self.sheet["pins"] if pin[0] == boss)
                hall["spawn"] = project(*pin[1:3])
        # A second, inset mesh provides clear waypoints even for a party
        # member hugging a concave corner. It never needs to go on the wire.
        nav = [points(t.exterior) for t in constrained_delaunay_triangles(
            set_precision(area.simplify(.45), .01)).geoms]
        return floor, project, nav


def necropolis(plan):
    hall, walk, rect = plan.hall, plan.passage, plan.rect
    hall(534, 332, 27, 0, sides=24)
    # Four corner chapels and paired guard towers of the outer cloister.
    for quadrant in range(4):
        def spin(x, y):
            for _ in range(quadrant):
                x, y = 534 - (y-332), 332 + (x-534)
            return x, y
        towers = [spin(x, 106) for x in (381, 486, 582, 687)]
        corner = spin(725, 141)
        hall(*corner, 24, sides=8, turn=22.5)
        for t in towers:
            hall(*t, 21)
        walk(30, towers[0], towers[1])
        walk(10, towers[1], towers[2])
        walk(30, towers[2], towers[3])
        walk(24, towers[3], corner, spin(760, 179))

    # Spider quarter. West dead end, sacristy, widow's alcove, outer gallery.
    walk(15, (534, 332), (584, 281), (624, 242), (650, 214), (690, 214), (716, 230))
    hall(584, 281, 31, sides=8, turn=22.5)
    rect(600, 222, 642, 264, 45)
    walk(16, (581, 280), (554, 252), (554, 192))
    hall(554, 195, 23, 1, sides=24)
    rect(547, 163, 562, 185)
    hall(554, 175, 16, sides=12)
    walk(23, (677, 216), (677, 182), (658, 158), (629, 158))
    hall(660, 157, 21)
    hall(634, 157, 18, 2)
    hall(689, 216, 18)
    walk(22, (712, 220), (714, 269))
    walk(10, (714, 258), (714, 284), (760, 284))
    walk(12, (725, 141), (766, 81))
    hall(766, 81, 25, 3, sides=24)
    walk(9, (779, 87), (808, 110))

    # Plague quarter. The narrow bridge and return aisle flank the bat halls.
    walk(14, (534, 332), (577, 374), (577, 396))
    rect(550, 384, 603, 408)
    walk(10, (563, 399), (563, 491))
    rect(546, 471, 595, 516)
    hall(569, 493, 21, 4, sides=8, turn=22.5)
    walk(12, (583, 494), (620, 494))
    walk(10, (584, 510), (584, 558))
    rect(603, 377, 632, 508)
    rect(587, 417, 615, 463)
    hall(618, 395, 18)
    rect(620, 377, 674, 415)
    hall(668, 396, 18)
    walk(12, (661, 405), (661, 452), (705, 452))
    hall(664, 449, 24, 5, sides=8, turn=22.5)
    rect(692, 373, 716, 463)
    walk(10, (701, 382), (820, 382))
    hall(818, 382, 24, 6, sides=12, turn=15)
    rect(826, 373, 849, 392)

    # Military quarter. Stables, enclosed training yard, armoury, divided chapel.
    walk(16, (534, 332), (470, 397), (424, 397))
    rect(444, 374, 492, 421, 45)
    rect(392, 390, 430, 452)
    hall(410, 376, 20)
    rect(390, 376, 413, 417)
    rect(343, 402, 393, 450)
    hall(365, 451, 21, 7, sides=20)
    walk(12, (365, 456), (365, 484), (397, 484))
    hall(412, 483, 25, sides=8, turn=22.5)
    rect(390, 460, 451, 496)
    walk(14, (437, 476), (455, 441), (510, 441), (510, 486))
    rect(461, 461, 536, 519)
    hall(498, 490, 26, 8, sides=8, turn=22.5)
    walk(11, (486, 510), (486, 558))
    walk(18, (343, 523), (291, 575))
    hall(291, 575, 31, 9, sides=8, turn=22.5)
    for angle in range(0, 360, 90):
        a = math.radians(angle+15)
        hall(291+28*math.cos(a), 575+28*math.sin(a), 16, sides=8)

    # Construct quarter. A crescent of operating theatres, narrow slime canal,
    # crossing, abattoir and the reanimation lab beyond the outer junction.
    walk(15, (534, 332), (472, 270), (422, 270))
    hall(502, 302, 18, sides=8)
    rect(447, 247, 495, 294, 45)
    hall(422, 270, 21)
    arc = [(422+54*math.cos(t/10), 270+54*math.sin(t/10)) for t in range(12, 33)]
    walk(50, *arc)
    walk(19, (398, 301), (386, 275), (394, 250), (432, 210), (432, 174), (470, 174))
    hall(432, 183, 15, 10, sides=8, turn=22.5)
    rect(447, 168, 501, 238)
    rect(461, 158, 485, 175)
    rect(487, 216, 520, 238)
    hall(472, 205, 24, 11, sides=8, turn=22.5)
    walk(10, (471, 228), (471, 260))
    walk(9, (454, 252), (400, 194))
    rect(369, 168, 419, 218)
    hall(394, 192, 24, 12, sides=8, turn=22.5)
    walk(14, (394, 195), (343, 141), (299, 98))
    rect(265, 66, 331, 132, 45)
    hall(282, 80, 27, 13, sides=20)


def frost(plan):
    plan.hall(743, 486, 32)
    plan.passage(32, (743, 486), (564, 451), (386, 409), (330, 323), (368, 150))
    plan.hall(566, 451, 113, 14, sides=32)
    for index in range(16):
        a = math.tau * index / 16
        plan.hall(566+107*math.cos(a), 451+107*math.sin(a), 14, sides=8)
    plan.hall(368, 153, 77, 15, sides=24)
    for pocket in ((345, 250), (287, 207), (268, 134), (314, 73), (450, 102), (465, 173), (418, 234)):
        plan.passage(43, (368, 153), pocket)
        plan.hall(*pocket, 26, sides=12)


def compile_atlas(source):
    text = source.read_text(encoding="utf-8")
    start = text.index('const data={"nx"') + len("const data=")
    data = json.JSONDecoder().raw_decode(text, start)[0]
    lower = Plan(data["maps"][0], 1.65)
    upper = Plan(data["maps"][5], .42)
    necropolis(lower)
    frost(upper)
    main, project, lower_nav = lower.compile()
    lair, frost_point, upper_nav = upper.compile()
    # The four detail sheets repeat the overview. Alternate inhabitants of
    # one position share a slot. References and scripted summons are not pulls.
    hostile = {r["id"] for r in data["rows"] if r["group"] == "Weitere Gegner"}
    posts, alternatives = [], {}
    for kind, x, y, mode in lower.sheet["pins"]:
        if kind not in hostile:
            continue
        if mode == "alt":
            alternatives.setdefault((x, y), []).append(kind)
        elif mode == "db":
            posts.append([kind, *project(x, y)])
    for i, ((x, y), choices) in enumerate(alternatives.items()):
        posts.append([choices[i % len(choices)], *project(x, y)])
    paths = [[p["id"], [project(*q) for q in p["xy"]]] for p in lower.sheet["paths"]]
    stations = {}
    for sheet, locate in ((lower.sheet, project), (upper.sheet, frost_point)):
        for kind, x, y, mode in sheet["pins"]:
            if kind in (16573, 16505, 16506, 16803, 16984, 16286, 16360, 16441, 16427, 16428, 16429):
                if mode != "ref" and not (kind == 16573 and mode != "db"):
                    stations.setdefault(kind, []).append(locate(x, y))
    result = dict(floors=[main, lair], nav=[lower_nav, upper_nav], posts=posts,
                  patrols=paths, stations=stations)
    print("Triangles", [len(f["triangles"]) for f in result["floors"]], "Posts", len(posts), "Paths", len(paths))
    DEST.write_text(json.dumps(result, separators=(",", ":"))+"\n", encoding="utf-8")


if __name__ == "__main__":
    compile_atlas(Path(sys.argv[1]))

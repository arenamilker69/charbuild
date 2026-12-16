# Foot flesh tools

The scripts that built `standard_flesh.json`, the skin around the feet that the
page shows at the start, and that turned the toes of the two standard
skeletons so the skin fits around them. The app does not need them to run.

## Run

Needs Node and Python 3 with `numpy`, `scipy`, `pillow` and `py7zr`. Run every
line in the repository root.

```
mkdir -p tools/foot_flesh/work
git fetch origin statues
git archive FETCH_HEAD statues | tar -x -C tools/foot_flesh/work
python3 tools/foot_flesh/extract.py
node tools/foot_flesh/toefit.js
node tools/foot_flesh/export_bones.js
python3 tools/foot_flesh/refs.py
python3 tools/foot_flesh/build.py
```

Everything the scripts write goes to `tools/foot_flesh/work`, except
`standard_flesh.json` and the two skeletons in the repository root. Git ignores
the folder. With `FOOT_WORK=/some/folder` set, the scripts use that folder
instead; unpack the scans there in that case.

| Step | What it does |
|---|---|
| `extract.py` | unpacks the scans of Ares Borghese and Venus Cesarini from the `statues` branch |
| `toefit.js` | turns every toe about its base joint and writes `standard_blue_<sex>.obj` and `.json`; it changes nothing when the toes already fit, and `--check` only prints |
| `export_bones.js` | writes the shin and foot bones of both bodies, with their joint points, to `work/bones_<sex>.json` |
| `refs.py` | cuts one foot out of each scan, stands it on its ground plane and scales it to length 1 (`work/ref/`), with a picture in `work/out/` |
| `build.py` | lays the scanned foot over the bones, builds the skin and writes `standard_flesh.json`, with pictures in `work/out/` |

## How the toes are placed

`toefit.js` works on the bones only. For every toe it turns the toe bones
together about the point of the toe base joint:

- up or down until the lowest point of the end bone is 5.5 mm above the sole
  (7 mm for the big toe). The sole is 4 mm below the body's zero level for the
  male body and 8.5 mm for the female one, which leaves 12 to 14 mm under the
  heel bone and 8.5 to 11 mm under the ball;
- sideways until the bones of neighbouring toes are at least 4 mm apart from
  the web between the toes to the toe tips, so each toe can have skin of its
  own. The big toe is not moved sideways.

A toe that is within 1 mm of its height and has its 4 mm is left alone.

## How the skin is built

1. `refs.py` and `statue_marks.py` find the heel, the two ankle knobs, the
   widest points of the ball, the webs and the toe tips on the scanned foot.
   The webs and tips were read by hand from the table `hmap.py` prints.
2. `warp.py` bends the scanned foot onto the bones with three thin-plate
   splines, one per axis: the scan marks go to the matching bone marks, the
   ground goes to the sole level, and the skin over the bones on the back of
   the foot goes to its usual thickness.
3. `skin_foot.py` samples that surface with rays: three rings around the shin,
   half rings around the heel, five rings from the instep to the ball. A ring
   point is never closer to a bone than 3 to 5 mm, and a ring gets an extra
   point wherever the outline bulges more than 2 mm out of the straight line
   between two points. Across the back of the foot the outline is stretched
   flat over the gaps between the metatarsals.
4. `skin_toes.py` adds the ring at the webs and, for every toe, two rings and
   a tip of four points, between straight lines that divide the room between
   the toe bones.
5. `skin_cover.py` pushes points outward until no bone point is closer to the
   skin than 2.5 to 4 mm (1.5 mm on the toes).
6. `skin_foot.py` gives every point a bone: the rings on the shin to tibia and
   fibula, the heel to the heel bone, the instep to navicular and cuboid, the
   forefoot to the metatarsals, the web ring and the first toe ring to the
   first toe bone, the outer rings to the end bone. Points move to a
   neighbouring bone of the same stiff group until every bone has 6 to 20.
7. `build.py` writes every point relative to the box of its bone, as the app
   stores flesh, and the links along the triangle edges.

`skin_view.py` and `render.py` draw the pictures; `skin_core.py`, `surf.py` and
`raycast.py` hold the geometry; `load.js` loads the app's modules into Node.

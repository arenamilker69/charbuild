# Thigh flesh tools

How the flesh on the knees, the thighs, the hips and the buttocks in
`standard_flesh.json` is made, and how its shape was measured on two statues.
The app does not need this folder to run.

## The flesh

`plan.json` is the recipe and `outline.json` the shape it aims at. Run

```
node tools/thigh_flesh/thigh.js
```

It makes the legs and the hips of both bodies, feet and shins included, and
writes `standard_flesh.json` in the repository root, or the file given as
argument. The feet come from `tools/foot_flesh`, the shins from
`tools/shin_flesh`. Flesh that the file already holds on other bones, the
hands of `tools/hand_flesh`, stays in it, after the legs. A run takes about
four minutes.
`KEEP=1 node tools/thigh_flesh/thigh.js trial.json` leaves the pruning out;
`SHOW=1` also lists how far each mark was moved off the bones and how deep
the hidden marks lie. With an unchanged plan the same file comes out again.

Places are in mm to the inner side, up and forward. Heights on the thigh are
parts of the thigh: 0 at the knee joint, 1 at the hip joint.

1. **The leg below.** The shin tool builds foot and shin from its own plan
   with two changes (`shin`): its top ring is replaced by a ring of 10
   points at 0.95 of the shin, low enough to leave the kneecap free, and it
   gets no lid. A bone may carry `most` 20 points; the ring points that the
   tibia and the fibula cannot take are put on the kneecap (`bone`), which
   moves with the shin.

2. **The form.** One smooth form on a grid of `cell` 2 mm, the same on both
   sides of the body (`form`): the shin's outline, blended between the top of
   the shin and 0.15 of the thigh (`blend`) into the thigh table of
   `outline.json`, that table up to `top` 0.85, and the hips table from the
   crotch up. The crotch is `crotch` 15 mm under the lowest point of the
   pelvis, the waist `waist` 4 mm over its highest. The bones are added with
   `pads` mm of padding and the whole is smoothed (`blur`).

3. **One solid for each group of bones.** Skin that hangs as one sheet
   across a joint cannot cover both bones in every pose: at a knee bent 135
   degrees it was up to 53 mm short. So each group of bones that move
   together has its own closed solid, which moves with it, and the solids
   reach into each other:

   - **Knee**, with the shin: kneecap, tibia and fibula above the shin's top
     ring, and the end of the thigh bone below `from` 20 mm above the joint,
     over which it turns.
   - **Thigh**, with the thigh bone: from its end inside the knee up to 40 mm
     below the hip joint (`top.from`).
   - **Hips**, with pelvis and sacrum: from the crotch to the waist, the
     head and the neck of the thigh bone inside.

   The skin one sees at rest is the outside of these solids and, between
   them, faces whose corners lie on two bones. The lids that close a solid
   inside its neighbour hang on hidden marks.

4. **Thigh.** Two rings (`rings`), of 6 points at 0.42 and of 8 at 0.68 on
   the male and 0.72 on the female body. A ring's outline is read from the
   thigh table, widened until it is `clear` 2 mm off every bone point within
   `hold` mm of its plane, and made `swell` times as wide, since the flat
   skin between the corners lies inside the outline. The points stay `apart`
   1 mm from the middle of the body. The lower end is closed by a lid on the
   four marks `thigh end …`, 5 to 12 mm above the knee joint, the upper end
   by a lid on `thigh top front` and `thigh top back`.

5. **Knee** (`knee`). Marks on the kneecap bone:

   | Mark | Place |
   |---|---|
   | `kneecap`, 4 corners | on the form in front of the middle and the corners of the kneecap (`box`) |
   | `inner knee`, `outer knee` | on the form on the line the knee turns about |
   | `knee front …`, `knee back …`, `hollow …` | on the form, `at` degrees round the leg from the front and degrees down |
   | `knee top …`, hidden | `spot`: mm from the knee joint |

   The two marks on the turning line (`pivot`) hardly move when the knee
   bends; they also close the thigh's solid, and move only sideways. A lower
   kneecap corner that falls within `above` mm of the shin's ring stops the
   run. The top of the knee solid is closed by a ridge on the two hidden
   marks.

6. **Hips** (`hip`). 39 marks on the pelvis and the sacrum. `row` gives the
   height as a part of the way from crotch to waist, the turn in degrees
   from the front over the side (90) to the back (180), and mm outward of
   the form. Marks at turn 0 and 180 lie in the middle of the body and form,
   with the waist, the rim (`rim`) at which the two halves meet. `crotch`
   (`under`) and `waist middle` (`over`) lie in the middle too, mm in front of
   the hip joint. The waist is closed by a lid (`lid`), the underside by a
   lid on the hidden mark `hip under` (`inside`: mm from the hip joint).
   A `row` or a `spot` may be given for each body under `male` and `female`.
   On the female body most marks stand 4 to 7 mm outside the form and the
   two low marks of the buttock higher: flat skin lies inside its corners,
   so with the corners on the form it was up to 33 mm inside it. On the male
   body the same move put the groin 16 mm outside the form; its marks stand
   on the form.

7. **Clear of the bones.** Each solid is tested with rays from a point
   inside it to every point of its bones: at rest and, for the knee, bent
   15 to 135 degrees (`poses`), for the hips in 14 poses of the hip. A mark
   is moved outward until every bone point has `clear` 2 mm of its own solid
   over it. The run stops if a mark would have to move more than `lift` mm
   (20 at the knee, 25 at the hips and the top of the thigh), or if three
   points are linked without being a planned face: the page would draw them
   as one.

8. **Pruning.** `tools/foot_flesh/prune.js` over the poses of the foot's and
   the shin's plan and the 24 under `poses`, with the bones under `bones`
   added. The run stops if a bone then carries more than `most` points.

| | Male | Female |
|---|---|---|
| Points and links before pruning | 259, 874 | 258, 840 |
| Points and links in the file | 253, 825 | 257, 817 |
| Marks of the knee, the hips, the top of the thigh | 19, 39, 2 | 19, 39, 2 |
| Mark moved furthest off the bones, mm | 12.9 | 8.7 |
| Hidden marks under the skin at rest, least, mm | 3.8 | 3.6 |

The pruning takes points from the toes only. Points on each bone in the
file, the same on both bodies: thigh bone 20, kneecap 17, tibia 20, fibula
19, pelvis 20, sacrum 19.

Checked on the file, both bodies:

- No bone point of thigh bone, kneecap, tibia, fibula, pelvis or sacrum can
  be seen from outside: every third point of these bones, from 60
  directions, in 32 poses: rest, the page's whole-body poses, the ends of
  knee and hip, and 10 random ones.
- No pruned face is the first thing a ray hits, with 2.9 million rays a body
  in 30 poses.
- No face on a hidden mark shows at rest.
- Feet and shins are the points and links of the shin tool, except the
  shin's top ring and lid.

### What is not good

- The skin is flat faces between few points: 20 on a bone at most. The
  thigh has 14 points one sees; links are up to 200 mm long.
- At the hips the flat skin is 4 mm off the form in the mean on both
  bodies: up to 14 mm inside it on the male and 13 mm on the female body,
  up to 12 and 14 mm outside it. Under the female buttock the skin runs
  straight to the thigh and fills the fold by up to 24 mm.
- The kneecap bone turns with the shin in this skeleton. At a knee bent more
  than 90 degrees it stands under the end of the thigh and the knee is a
  pointed wedge. The knee is angular in every bent pose, and at 90 degrees
  the female one shows a thin lip in front.
- Under the buttock and across the groin of the female body the skin makes
  a sharp crease at rest. The waist ends in a flat lid: there is no flesh
  above it yet.
- From below, thin slivers show where the two halves meet under the crotch.
- No tuning against folds, as was done for the ankle: marks stand where the
  plan puts them. The sharpest fold at rest, the rim of the waist aside, is
  62 degrees on the male body, beside the buttock cleft, and 76 on the
  female one, where the cleft ends between the thighs; in bent poses folds
  are sharper and were not measured.

## The outline

`outline.json` holds two tables for each body, in mm:

- `thigh`: the distance of the skin from the upright line through the knee
  joint, at heights from -0.15 to 1.0 of the thigh in steps of 0.025
  (`levels`) and in 72 directions (`angles`: 0 front, 90 inner side, 180
  back, 270 outer side). It stops 3 mm short of the middle of the body.
- `hips`: the distance of the skin from the upright line through the middle
  of the body at the depth of the hip joints, at heights from -0.16 to
  +0.24 m from the hip joint in steps of 0.01, in directions from 0 (front)
  over 90 (side) to 180 (back).

The male tables are taken from the Doryphoros, the female ones from the
Venus Cesarini. The other legs measured for the shin were tried and not
used: placed on the skeleton, their thighs and hips did not fit well enough.

`measure/` holds the scripts. They use the scans, the work folder and some
scripts of `tools/shin_flesh/measure`; run its `scans.py`, `bones.js` and
`fit.py` first as its README says. Then, in the repository root:

```
node tools/thigh_flesh/measure/bones.js
python3 tools/thigh_flesh/measure/place.py
python3 tools/thigh_flesh/measure/table.py
python3 tools/thigh_flesh/measure/export.py
```

| Step | What it does |
|---|---|
| `bones.js` | writes the bones and joints of both bodies, pelvis and thigh bone included |
| `place.py` | fits the statue's leg to the model's shin and knee, then places the whole statue: scaled to the model's height by its own height, turned to face the front, and made as wide as `wide` in `stand.json` says so that the pelvis bones lie inside |
| `table.py` | cuts the placed statue in slices and measures both tables; the thigh is moved onto the line of the model's thigh bone and untwisted |
| `export.py` | repairs the tables and writes `outline.json`, or the file given as argument |

The repairs, all set in `stand.json`: the support behind the Doryphoros'
thigh and his genitals are bridged (`bridged`); the inner side of the Venus'
thigh, pressed against the other one, is rebuilt (`inner`); her buttock
cleft, which lies beside the middle of the model, is moved onto it
(`cleft`); slices up to `rounded` of the thigh are rounded to their hull;
the thigh keeps `gap` m from the middle of the body.

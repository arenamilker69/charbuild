# Blue bones. Fit the body.

## View and fit the actual skeleton in HTML

Open `skeleton_fit.html` through a local web server. The page reads the real
`standard_blue_male.obj` or `standard_blue_female.obj` mesh and its matching
JSON metadata from this folder. Run `python3 serve_skeleton_studio.py 8000` (or
`python3 -m http.server 8000` for read-only hosting), then visit
`http://localhost:8000/skeleton_fit.html`. The preview renders the
original bone meshes—not a block model. Choose sex and height, and drag to
rotate. Each body region follows its own formula fit, not one whole-body
scale. The formulas hold from 0.50 to 2.50 m; a shorter or taller body is the
0.50 m or the 2.50 m body scaled evenly. The pelvis ring stays intact, so
fitted torso and leg sizes can differ slightly from their targets.

Spawn any number of bodies to compare them side by side. Each selected body
has its own height, sex, place (**World X / Y / Z**) and turn (**Rotate X / Y /
Z**), and every field takes any number. A body turns about the point on the
floor between its feet, first about X, then Y, then Z. While **Stand on the
floor** is ticked the page sets World Y so that the lowest point of the body
touches the floor; type a World Y and the body stays at that height. Posing,
joint types, joint limits and your own extra joints live in the **Joints (J)**
popup, described in the next section. Right-drag or left-drag to orbit,
Shift-drag to pan, and use the wheel or the visible zoom
controls to change camera distance. Press `F` (or click **Freecam (F)**) to
toggle free-moving camera navigation: drag to look around, use `W`/`A`/`S`/`D`
to move forward/left/backward/right, `Space` to move up vertically, `Ctrl` to
move down vertically, `Shift` for faster movement, and the scroll wheel to step
forward/backward along the look direction. Resizing a skeleton does not auto-zoom the
camera. **Fit all bodies** is an explicit framing action. The reach check
compares the target surface gap from the shoulder/hip against measured full
limb length and separately reports whether the current endpoint is in contact.

## Joints: types, limits and your own joints

Press `J` (or click **Joints (J)** above the viewer) to open the joint popup. It
always edits the selected body. The Joints and Flesh popups are never open
together: opening one closes the other. This is the short version;
`JOINTS_USER_MANUAL.md` is the full guide.

- **102 built-in joints** per body: the jaw, 25 spine joints from the skull
  down to the sacrum, and on each side the collarbone / girdle, shoulder,
  elbow, forearm turn, wrist, hip, knee, ankle, foot tilt and every finger and
  toe joint. Pick one in the list or click its marker in the view. The base
  joint of a toe is a ball joint like a finger knuckle: it bends and moves
  sideways.
- **Limits follow biology.** Types, axes and limits come from published ranges
  of motion; `JOINT_RANGES.md` lists every joint with its sources. Joint
  points and hinge lines are measured from the bone meshes of each body.
- **The spine** bends, turns and tilts joint by joint, or a whole region at
  once with the **Whole neck**, **Whole chest** and **Whole lower back**
  sliders. The limits of a whole region can be typed there as well: every
  joint in it keeps its share. A vertebra takes its ribs along; the pelvis
  stays.
- **The jaw** moves like a real one: it turns while its two knobs slide
  forward and down, and it can slide forward and to either side.
- **Everything can be changed**: the point of a joint, the joint that carries
  it, the bones it moves, its type (hinge, ball, jaw joint, slider or fixed),
  its axis and its limits. **Move to test** bends the joint while you edit it,
  and **Restore defaults** brings a body joint back.
- **Left and right mirror automatically**, every change to a setup offers
  **Undo**, and **Add joint** puts a joint of your own on any bone.
- **Whole-body poses**: standing, sitting, squatting, kneeling, hands and
  knees, elbows and knees, on belly, on back and arms raised. A joint outside
  its limits is flagged red and never moved behind your back; **Pull into
  range** moves it.
- **Saving.** **Save joints file** and **Load joints file** store and load a
  joint setup without the pose, **Copy to other bodies** gives the setup to the
  other bodies in the scene, and the scene JSON stores each body's setup with
  its pose. A setup fits itself to the body that receives it: hinge lines and
  jaw lengths are taken from that body's bones. Scenes and joints files saved
  by an earlier version of the app are refused. Nothing is kept in the browser.

`J` opens and closes the popup, `Esc` leaves a click mode, and `B` switches to
the flesh popup.

## Flesh: hack skin on the bones

Press `B` (or click **Flesh (B)** above the viewer) to open the flesh popup.

The page starts with **standard flesh on the feet and shins** of the male and
of the female body: 175 points and 577 links on the male leg, 179 and 570 on
the female one, each stored once and drawn on both legs.

The toes and the front of the foot are made with **Auto-shape** at **Flesh %**
0: 8 points around every bone. The shapes are then joined by links. The front
of the foot is one tight wrap of links around the points of the midfoot bones,
the metatarsals and the sesamoids, with every point taken out that the wrap
does not need to hold those bones; a second wrap around it and the base of
each toe joins the toes. Every toe bone keeps its own shape and shares one
more wrap with the next bone of its toe.

The shins are five rings of points around the tibia and the fibula, 32
points: a ring of 6 above the ankle, at 0.15 of the shin's height, a ring of
6 where the calf begins, a ring of 8 around the calf, a ring of 6 at the head
of the fibula and a ring of 6 around the knee. The corners of the lower four
rings lie on the outline of the shin measured on seven legs of four statues,
three male legs and four legs of the Three Graces, each statue at its own
proportions, so the flat skin between the corners lies inside that outline.
The outline is laid around the line from the middle of the ankle to the
middle of the thigh bone's knee end, not around the shin bone: on the male
skeleton the shin bone's head stands 11 mm to the outside of the thigh bone,
on the female one 1 mm. A ring is made wider, or a corner moved outward, only
where the skin would come closer than 2 mm to a bone. The top ring is as wide
from side to side as the statues' knee and the bones of the knee, the thigh
bone's end among them; in front and behind it stays at the bones: the
kneecap, its tendon and the hollow of the knee belong to the thigh, which has
no flesh. Neighbouring rings are linked and the top ring is closed by a lid.

Ankle, heel and midfoot are one skin with the shin. It hangs between the
lowest ring and a cut across the foot, 55 mm in front of the ankle on the
male foot and 58 mm on the female one, where the front of the foot takes
over. It follows one smooth form: the statues' outline as far down as it fits
the skeleton, the bones under 1 to 2.5 mm of padding, the front of the foot
and a rounded heel, with the hollows between them filled. The cut has few
points, 7 on the male foot and 8 on the female one: corners of its outline
less than 15 mm apart are one point, and the top of the instep is a single
point on the navicular. Only 19 more points hold the skin: four on the tibia
in front of the ankle and on the inner ankle bump, one on the fibula on the
outer bump, three beside the instep and at both edges of the foot, on the
cuboid, the navicular and the fifth metatarsal, and eleven on the heel bone
around the heel and the back of the sole. Every point moves with its bone, so
the skin folds when the ankle bends. The 19 points are therefore not put
where the skin lies closest to the form at rest. They are shifted over the
form, and links between them are turned, until the skin folds least with the
foot pointed down, raised and tilted, stays near the form and leaves no bone
bare: no fold is sharper than 49 degrees at rest and 57 in the twelve poses
that go to the ends of both joints. Last, points are moved outward, by up to
1.2 mm, until every bone has 2 mm of skin over it in every pose.

Then every piece of skin that cannot be seen from outside in any pose of the
toes, the foot and the ankle is removed, with the links and points only it
used. Of the 112 points on the toe bones 106 are left on the male foot and 111
on the female one; all other points stay.

It is ordinary flesh, so you can move, delete and extend it like your own. It
is read from `standard_flesh.json`, which has the format of **Save flesh
JSON**: to make your own flesh the standard, save it and put the file there
under that name. `tools/foot_flesh` and `tools/shin_flesh` hold the recipes
and the scripts.

With **Stand on the floor** ticked a body stands on its flesh: the floor is under
the lowest flesh point, or the lowest bone without flesh. While the Joints popup is open the
skin is see-through, so bones and joint points stay visible. Skin is shaded smoothly; an edge where
two faces meet at more than 60° stays sharp.

A bone and its mirror are **one flesh bone**: the editor shows `Humerus`, never
`Humerus_L` / `Humerus_R`, and placing a point on either side of the body puts it
on that one bone. Everything you draw is mirrored automatically.

Flesh is a set of points that live **on a bone**. Click a bone mesh in the view
to make it the active bone (clicking selects, it does not add), then press
**Add point**. Clicking an existing flesh point selects it. One press adds one
point at the **middle of the bone** — `0 0 0` — whatever you clicked. With no point selected, a new point always
goes on the bone the view currently has selected. With a point selected, a new point starts
exactly on that selected point.
**Auto-shape** builds a quick flesh volume around the active bone: set **Points** (min 4, no maximum; default 8), set **Flesh %** (how much to expand the fitted shape), then press **Add shape**. It lays flat faces against the bone, starting from a box that is squared up with the body, and turns them until the corners sit as close to the bone as they can while the shape still contains the whole bone; then it expands the shape about its middle by exactly the chosen %. With 0 the shape stays tight on the bone (a number below 0 counts as 0). There is no limit on how far a corner may end up from the bone: the fit only looks for the closest shape. From 8 points this takes about a second for most bones. With fewer than 8 points the older point-by-point search runs as well and the closer of the two results is kept; that takes several seconds, on a vertebra up to a minute. More points fit a bone more tightly: a long bone is wrapped well by 8, a compact one (heel, wrist and ankle bones, vertebrae) wants 12 or more. Midline bones (head/spine/sternum/sacrum) get a half-shape that mirrors cleanly across the body.
The **Opacity** slider above the point list fades the flesh from solid to
invisible so you can see the bones underneath; **Show point handles** hides only
the bulky markers, leaving surfaces and connections visible. Drag in the view
to box-select points. `Z` undoes point edits, `Shift+Z` redoes, `Delete` removes
the selection, and `C` toggles connections. These view/editor settings are not
saved with the scene. A point
is stored **relative to that bone**: `0 0 0` is the middle of the bone and `1` is
its surface, so the point keeps its place on the bone at any body size. It follows
the bone when you move, turn or pose it, and resizing the body needs no special
handling — the proportions simply carry. **X / Y / Z** fields and the **X− X+ Y− Y+ Z− Z+** nudges move the
point relative to its bone; **Snap to surface** drops it onto the nearest point of the
bone surface, and **Onto symmetry axis** moves it onto the plane that cuts the body
in half — useful for the head and the spine.

**Save flesh JSON** downloads the flesh points for both sexes; **Load flesh JSON**
reads such a file back and replaces the current flesh. Apart from the standard
flesh at the start, nothing is saved or loaded behind your back.

The point list is grouped by bone: each bone is a collapsible section, so points
stay together instead of one flat scroll. Click a point in the 3D view — on
either side — to select it; both dots turn blue and the row highlights. Click it
again to deselect; Shift-click or Ctrl/Cmd-click adds to the selection. When
several are selected, the **X / Y / Z** fields and the nudges move all of them
together: the typed value lands on the point you clicked last and the rest follow
by the same amount.
Select two or more points and press
**Connect**. Two points make a line, three connected points make a triangle,
four make a quad — triangulation is automatic wherever a closed loop forms.
Points on **different bones** connect too: that link stretches and flexes as
the joints move, so it behaves like skin over a joint. Membranes are filled
with a skin colour, links draw as dark red lines, points as dots. Lines and
dots are drawn only while the popup is open; the closed popup shows the skin
alone.

Flesh is **mirrored and there is no mirror switch**. There is no separate left
and right point: each point is one entity that owns its reflection, so a point on
`Humerus_L` draws a dot on `Humerus_R` and a point on the **Head** is reflected
across its midline. Moving it moves both sides, so the two halves stay equal. Flesh uses the same axes as the bone editor (X right, Y up,
Z forward).

**Male** and **Female** have completely separate flesh stores — the tabs at the
top of the popup switch which one you are looking at, and points always go to
the sex of the body you clicked. **Nothing is saved automatically.** Flesh stays
in the page for the session and is only written out when you press **Download
scene JSON**; **Open scene JSON** brings it back. A scene without flesh points
leaves the flesh on the page as it is. A reload starts again with the standard
flesh, and **Clear flesh** removes it for the session.

Click a bone mesh in the 3D view to select it (the nearest visible triangle
wins). Shift-click adds or removes a bone. Use **Select / box** above the viewer
to switch left-drag from orbit to rectangular selection of projected bone
centers; Shift-drag in that mode adds to the group. Right-drag still orbits,
middle-drag pans. Selected meshes are highlighted in orange. The **Individual
bones** panel (second in the sidebar) shows the selected names; its name
picker is an optional fallback. For one bone, enter absolute fitted-local
translation (m) and rotation (degrees) about its fitted bounding-box center.
For a group, fields start at zero and apply relative changes: translation
moves all selected meshes and rotation turns them around their shared center
(while also rotating each mesh). Offsets are applied before the joint pose,
so they stay with the articulated bones. With **Mirror left and right edits** on (default),
`_L` / `_R` partners receive reflected offsets: X translation reverses, Y/Z
translation stays the same; X rotation stays the same, Y/Z rotations reverse.
Midline components cannot translate in X or rotate about Y/Z while symmetry
is on. Turning symmetry on again copies the currently selected side to its
partner; turning it off permits independent edits. Reset selected bones respects
the current symmetry setting. These constraints apply to *individual offsets*,
not to the joint editor or asymmetric pose presets.

The **Permanent skeleton templates** panel permanently modifies how bones are
positioned and oriented relative to each other inside the baseline Male and
Female skeletons independently:

- **Save bone edits to Male/Female template** bakes the selected body's bone
  offsets into that sex's baseline template (kept while the page is open, saved
  with the scene JSON, and applied to all current and newly spawned bodies of
  that sex at any height).
- **Export male OBJ+JSON** / **Export female OBJ+JSON** downloads updated
  `standard_blue_male.obj` + `.json` or `standard_blue_female.obj` + `.json`
  files with the modified relative bone geometry baked directly into the OBJ
  vertices and recorded in `skeleton_template`, so external programs or other
  skeleton viewers can load the modified files directly.
**Reset Male/Female** restores factory bone relationships.

**Download scene JSON** transfers the entire scene (bodies, world transforms,
poses, joint setups, bone edits, symmetry flags, permanent male/female templates
and flesh) between browsers; **Open scene JSON** loads it back. Invalid imports leave the
current scene intact. These scenes are different from the single-body fit JSON.

Download the selected body's fitted, posed OBJ and fit JSON from the page. The
OBJ retains the bone objects and triangles; keep `standard_blue.mtl` beside it
in an OBJ viewer. The JSON records height, mesh bounds, formula and fitted measurements, fit
parameters, joint pivots, joint angles, the joint setup (`joint_setup`: types,
axes, limits, positions, bones and the joints you added, in the joints-file
format), bone offsets,
symmetry setting, and world transform.
At either source model's default height, the HTML preview uses the existing OBJ
vertices directly. Units are **m**; axes are **X right, Y up, Z forward**.

## Open the ready-made model

Pick one OBJ:

- `standard_blue_male.obj` — profile height 1.722 m.
- `standard_blue_female.obj` — profile height 1.594 m.

Keep `standard_blue.mtl` beside the OBJ. Open the OBJ in a program that reads
Wavefront OBJ. Units: **m**. Axes: **X right, Y up, Z forward**. Do not turn
the axes. The ready-made OBJ is static. It has no animation rig.

## Make a new body size

Do **not** make a bigger or smaller copy with one whole-body factor. That does
not change human proportions.

Use the browser fitter in `skeleton_fit.html`: choose a profile and height,
then download the fitted OBJ and fit JSON. Keep `standard_blue.mtl` beside the
OBJ. The native `rescale.sh` mentioned in older documentation is **not included
in this checkout**, so there is no command-line rescale entry point here.

## The body-size formulas

`scale.mjs` returns the seven formula targets. The fitter uses the same formulas.
Input `H` is height in metres. Every answer is in metres. These are body spans
and widths, not seven bone lengths. They overlap. Do not add them together.

| Target | Measure |
|---|---|
| `head` | Head top Y to Jaw bottom Y. |
| `neck` | Mean C7 Y to mean C1 neck-contact Y. |
| `torso` | Pelvis bottom Y to C7 Y. |
| `arm` | Mean left/right straight 3D span: inner Humerus to tip of `HandDistP3`. |
| `leg` | Mean left/right hip-centre height above the floor. |
| `hip` | Full X width of both pelvis meshes. |
| `shoulder` | Full X width of both scapula meshes. |

### Male

```
head     = 0.0561*H + 0.12179
neck     = 0.0193*H + 0.074136
torso    = 0.3536*H + 0.044647
arm      = 0.4515*H + 0.014121
leg      = 0.5553*H - 0.065708
hip      = 0.076737 * exp(0.75*H)
shoulder = 0.10719 * exp(0.77*H)
```

### Female

```
head     = 0.0568*H + 0.11832
neck     = 0.0213*H + 0.071832
torso    = 0.3446*H + 0.045758
arm      = 0.4734*H - 0.013187
leg      = 0.568*H - 0.069588
hip      = 0.067179 * exp(0.89*H)
shoulder = 0.1087 * exp(0.75*H)
```

## Statues in the scene — bring your own

The curated statue library was removed. **You supply the statues.** Drop any
Wavefront `.obj` file into `statues/user/` and it auto-appears in the
**Statues in scene** dropdown. Refresh the page, click **Spawn**, then move
(world X/Y/Z), rotate (X/Y/Z) and resize (scale X/Y/Z) it independently on
all three axes beside a skeleton.

See `STATUES_USER_MANUAL.md` for the step-by-step guide, including the
optional `.meta.json` sidecar for naming and metadata.

The viewer compares your statue against the skeleton using the **Skeleton vs
statue** panel: pick a skeleton and your statue, click **Measure nearest
surface gap**, and read the gap in metres.

`exp(x)` means e to the power x. In JavaScript, use `Math.exp(x)`.

```js
import { comparisonTargetsM } from './scale.mjs';
const targets = comparisonTargetsM('male', 1.80);
```

`scale.mjs` gives target numbers. `skeleton_fit.html` makes the matching mesh in the browser.
The output JSON has `target_measurements_m.requested` (formula targets) and
`target_measurements_m.fitted` (sizes the mesh fit actually reached). Read
those numbers. Do not assume every target can fit exactly.

## Why some fitted sizes differ

The pelvis ring stays one piece. The fitter will not bend it to force every
number. At the default heights, torso and leg each miss their formula target
by the same amount:

| Body | Formula torso | Fitted torso | Formula leg | Fitted leg |
|---|---:|---:|---:|---:|
| Male, 1.722 m | 0.653546 | 0.645592 | 0.890519 | 0.882564 |
| Female, 1.594 m | 0.595050 | 0.580008 | 0.835804 | 0.820761 |

All values are metres. New output JSON tells you the new requested and fitted
values. Use `fitted` to describe the mesh that was actually made.

## What the fitter calculates

The ready-made OBJ is already fitted. For a new height, the browser fitter loads the
source skeleton and runs these calculations again. All values below use m.
`source_` means the saved source landmark. `target` means the formula result.

```
height_scale = H / (source_head_top_y - source_floor_y)
head_scale   = fitted_head / (source_head_top_y - source_jaw_bottom_y)
hip_scale    = fitted_hip / source_hip_width_x
shoulder_scale = target_shoulder / source_shoulder_width_x
```

So `height_scale` uses source head-top minus source floor. It does **not** use
the ready-made OBJ height as its divisor.

The pelvis ring stays one piece. First the fitter finds the target Y landmarks:

```
neck_contact_target = H - (source_head_top_y - source_neck_contact_y) * head_scale
C1_join_target      = H - (source_head_top_y - source_C1_join_y) * head_scale
C7_target           = neck_contact_target - fitted_neck
ring_height         = (source_pelvis_top_y - source_pelvis_bottom_y) * hip_scale
hip_offset          = (source_hip_center_y - source_pelvis_bottom_y) * hip_scale
epsilon             = 0.000001 * H
```

Then it splits the space below C7 between torso and leg. This is the exact
starting point and clamp:

```
pelvis_bottom_target = clamp(
  ((C7_target - target_torso) + (target_leg - hip_offset)) / 2,
  epsilon,
  C7_target - ring_height - epsilon
)
pelvis_top_target = pelvis_bottom_target + ring_height
```

The seven source Y stops are floor, pelvis bottom, pelvis top, C7, C1 join,
neck contact, and head top. Their target stops are 0, pelvis bottom target,
pelvis top target, C7 target, C1 join target, neck contact target, and H.
Between stops, Y moves by straight-line interpolation. The pelvis top-to-bottom
space uses the same `hip_scale` in X, Y, and Z.

If the head, neck, and hip requests cannot fit in order, the fitter blends
those three targets toward their source-height-scaled sizes. It picks the
largest safe blend with 48 bisection steps. It then calculates the fitted
torso and leg from the final map. That is why requested and fitted numbers can
differ.

For the shoulders and arms:

```
shoulder_target_y = mapY(mean_source_shoulder_y)
e = max(0.000000001, (source_head_top_y - source_floor_y) * 0.0000001)
shoulder_vertical_scale = (mapY(y+e) - mapY(y-e)) / (2*e)
upper_arm_scale = shoulder_scale * arm_multiplier
```

`arm_scale` is not a simple length ratio. The fitter tests the full 3D left and
right start-to-end distances after the shoulder and body maps. It finds the
`arm_scale` whose mean distance reaches the arm target, using 50 bisection
steps. If the fixed upper arm alone is too long, it also shortens the upper arm
with a separate 50-step fit. The engine handles that edge case.

## Which pieces get which fit

The exact object names are in `obj-groups.tsv`. These are the fit branches:

- `Head`, `Jaw`, `C1`: one shared head transform.
- `C2`–`C7`, `T1`–`T12`, `L1`–`L5`: body map plus each vertebra's own surface
  plane fit. It keeps the mesh from being cut at a height-map stop.
- Ribs and `Sternum`: body map. Paired ribs get their source seam offsets.
- `Pelvis_L`, `Pelvis_R`, `Sacrum`: one pelvis-ring fit; the ring is not bent.
- `Scapula_L/R`, `Clavicula_L/R`: shared shoulder frame.
- `Humerus_L/R`: shoulder frame, then upper-arm span branch.
- `Radius_L/R`, `Ulna_L/R`, and all hand pieces: arm branch around the elbow
  frame. Radius and ulna are separate mesh objects.
- Leg and foot pieces: body map plus special shin/foot-height fit.
  `Tibia_L/R` and `Fibula_L/R` are separate mesh objects.

The head-side C1 join and neck-side C2 use their matching source landmarks and
separate fit branches. C7/T1 and L5/Sacrum are mapped by the body fit; the
vertebrae use local surface planes. This OBJ has no rig-joint records, so do
not treat a mesh seam as an animation pivot.

The browser fitter starts from the registered OBJ skeleton and writes fitted,
posed vertices. Do not apply the fit or pose a second time.

## Find a mesh piece

Each OBJ `o` name matches its `g` name. Names are exact and case-sensitive.
`obj-groups.tsv` lists every name for both skeletons and maps it to a category.
Use the TSV to find the exact object.

| Category | Pieces inside |
|---|---|
| `head` | `Head`, `Jaw`, `C1` |
| `neck` | `C2` through `C7` |
| `torso` | `T1` through `T12`, `L1` through `L5`, ribs, `Sternum` |
| `hip` | `Pelvis_L`, `Pelvis_R`, `Sacrum` |
| `shoulder` | scapulae and clavicles |
| `arm` | humeri, radius and ulna meshes, hand pieces |
| `leg` | femurs, patellae, tibia and fibula meshes, foot pieces |

`Radius_L/R` and `Ulna_L/R` are four independently selectable forearm meshes;
`Tibia_L/R` and `Fibula_L/R` are four independently selectable shin meshes.
All eight objects are present for both sexes in `obj-groups.tsv` and the OBJs.

## Units and JSON

Every position and size is in **m**. No other unit. Each JSON gives the model
name, default height, axis directions, object/vertex/triangle counts, final
mesh bounds, and requested/fitted formula measurements. Baseline JSON also
records its source landmarks and saved fit values. Bounds are the exact
`[X, Y, Z]` minimum and maximum coordinates of that OBJ.

The OBJ has separate mesh pieces, but no skin weights, moving joints, joint
pivots, or animation. It is a fitted static body. For motion, add a rig in a
separate tool.

## Placing a statue by hand

Press **H** to show the statue gizmo. It is a standard three-axis transform
gizmo, drawn on the statue in 3D:

- **X / Y / Z arrows** — drag an arrow and the statue moves along that axis only
- **Rotation rings** — one ring per axis; drag around a ring to rotate about it
The arrows and rings are sized to the statue and centred on it. Scale and free
dragging are not part of the gizmo: use the **Scale** fields.

Press **H** again to hide it. The numeric fields stay in sync while you drag.

## No caching

`serve_skeleton_studio.py` sends `Cache-Control: no-store`, `Pragma: no-cache`
and `Expires: 0` on every response and ignores `If-Modified-Since` /
`If-None-Match`, so a refresh always reloads every file from disk. The page
keeps nothing in the browser between loads: no localStorage, no session storage.


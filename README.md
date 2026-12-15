# Blue bones. Fit the body.

## View and fit the actual skeleton in HTML

Open `skeleton_fit.html` through a local web server. The page reads the real
`standard_blue_male.obj` or `standard_blue_female.obj` mesh and its matching
JSON metadata from this folder. Run `python3 serve_skeleton_studio.py 8000` (or
`python3 -m http.server 8000` for read-only hosting), then visit
`http://localhost:8000/skeleton_fit.html`. The preview renders the
original bone meshes—not a block model. Choose sex and height (0.50–2.50 m),
and drag to rotate. Each body region follows its own formula fit, not one
whole-body scale. The pelvis ring stays intact, so fitted torso and leg sizes
can differ slightly from their targets.

Spawn up to four bodies to compare them side by side. Adjust each selected
body's height, sex, world position, and orientation independently. Posing,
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
together: opening one closes the other.

**Body joints.** Every body has 77 built-in joints: the neck, and on each side
the collarbone / girdle, shoulder, elbow, forearm turn, wrist, hip, knee, ankle
and foot tilt, three joints for the thumb and for every finger, two for the big
toe and three for every other toe. The list groups them into body, hands and
feet. Pick a joint there or click its marker; finger markers are smaller.

**Limits follow biology.** The default types, axes and limits come from
published ranges of motion; `JOINT_RANGES.md` lists every joint with its
sources. Every joint turns in the frame of the joints that carry it, so an
elbow or a finger bends the right way however the limb is held.

**Joint points sit in the middle of the "ball".** A joint turns about the
centre of the rounded bone end in it: the heads of the humerus and femur, the
lower ends of the humerus (elbow) and femur (knee), the carpal bones facing the
radius, the talus, and the knuckle under every finger and toe bone. These
centres, and the hinge axes of elbow, forearm, foot tilt, fingers and toes, are
measured from the bone meshes of each body (`skeleton_fit_balls.js`). The neck
and collarbone, and any joint where no ball is found, keep the point on the
seam between their two bones. A point you moved yourself always wins;
**Restore defaults** brings the centre back.

**The three settings of every joint**, body joints and your own alike, sit at
the top of the editor and are numbered. None of them is fixed: every bone and
every link can be changed.

1. **Point is attached to**: the point the bones turn about, and the bone it
   sits on. Pick any bone from the list: the point stays where it is and now
   belongs to that bone (a bone that is far away pulls the point onto its
   middle, and the message says so). **Click a spot** lets you click the place
   on a bone in the view; the point lands in the middle of the bone's thickness
   there. **X Y Z** is the same point in centimetres in the rest pose: type a
   number and press Enter.
2. **Linked to**: the joint that carries this one. When that joint moves, this
   joint and its bones go with it. *Automatic* names the joint it stands for;
   pick any other joint instead, or *Nothing*.
3. **Moves these bones**: the bones this joint moves directly. Add one from
   the **Add a bone** list, or press **Click bones**, click bones in the view to
   add them or take them off, and press **Done**. **Add selected** adds the
   bones selected in the view (also with **Select / box**), the × on a bone
   takes it off and **Clear** takes all off. Adding a bone takes it from the
   joint that moved it before, and the message names that joint. A bone taken
   off goes back to its own joint, or to the joint above. The line underneath
   names the joints this one carries and counts every bone that moves with it.

**How it moves** is the fourth block:

- **Type**: *Hinge* turns about one axis (knee, finger), *Ball* turns about X,
  Y and Z (shoulder, hip), *Slider* slides along one axis without turning, and
  *Fixed* locks the joint.
- **Axis** (hinge and slider): type three numbers, or press **X**, **Y**, **Z**
  or **Flip**. X is left / right, Y is up / down, Z is front / back, all in the
  rest pose.
- **Limits**: a **Min** and a **Max** per axis, in degrees (centimetres for a
  slider). The hard caps are ±180° and ±50 cm.
- **Move to test**: a slider between Min and Max. The body moves as you drag,
  so you see at once whether the limits are right. A joint cannot be dragged
  past its limits.
- **Reset joint** returns it to rest. **Restore defaults**, on body joints,
  puts the point, link, bones, type and limits of that joint back.

**Left and right mirror automatically.** There is no mirror button. Every
change to a joint on one side is made on the other side at once: its point, its
link, its bones, its type, axis and limits. A joint you add on a left or right
bone gets a twin on the other side, and renaming or removing it covers both.
The status line names the joint that was mirrored. Only the test slider and
the pose stay on one side. Joints on the midline, such as the neck, the jaw or
a vertebra, have no other side. To change one side alone, untick **Mirror left
and right automatically**; after you tick it again, the next change to a joint
copies that joint across.

Every change to a joint's setup offers **Undo** in the status line, and Undo
takes back both sides. An edit that would make joints carry each other in
a loop is refused with a message, and nothing changes. On a narrow window the
popup folds down to its status line while you click in the view, with
**Cancel** or **Done** next to the message.

**Your own joints.** The built-in set has no jaw or spine. Press **Add
joint**, then click the bone that should move, at the spot it should turn
about. The new joint is a hinge. It moves the bone you clicked, plus the bones
further out when you clicked a finger, a toe or the spine: a vertebra takes the
spine above it with its ribs, and the head and arms follow along. On a finger
or toe bone the point goes into the knuckle, wherever you clicked, and the new
joint works on top of the built-in joint of that bone. A joint of your own also
has a **Name** and **Remove**. A body holds up to 200 of them.

**In the view.** The bones a joint moves are tinted purple. Markers show every
joint of the selected body: grey for body joints, purple for your own, orange
for the one being edited and red for a joint outside its limits. Around the
edited joint, green is the allowed range, red is blocked and the yellow needle
is where the joint is now. **Show joint markers** hides the markers; they only
show while the popup is open.

**Whole-body poses.** Pick standing, sitting, squatting, kneeling, hands and
knees, elbows and knees, on belly, on back or arms raised and press **Apply
pose**. Every joint is reset first, and **Undo** brings the previous pose back.
A preset, or a scene saved earlier, can put a joint outside limits you have
tightened. Nothing is moved behind your back: the joint is flagged red and
**Pull into range** moves every flagged joint to its nearest allowed position.

**Saving.** **Save joints file** downloads `skeleton_studio_joints.json` with
the types, axes, limits, positions and bones of all joints and the joints you
added. It does not contain the pose. **Load joints file** replaces the selected
body's joint setup with a file and keeps the body's pose; joints whose bone the
body does not have are skipped and counted in the message, and **Undo**
restores what was there. **Copy to other bodies** gives every other body in the
scene the same setup. The scene JSON stores each body's joint setup together
with its pose. A scene or joints file from an earlier version keeps its pose
and the joints you changed; untouched joints get the corrected defaults, and a
joint that is then outside its limits, such as an elbow bent backward, is
flagged red. Nothing is kept in the browser.

`J` opens and closes the popup, `Esc` leaves a click mode, and `B` switches to
the flesh popup.

## Flesh: hack skin on the bones

Press `B` (or click **Flesh (B)** above the viewer) to open the flesh popup.

A bone and its mirror are **one flesh bone**: the editor shows `Humerus`, never
`Humerus_L` / `Humerus_R`, and placing a point on either side of the body puts it
on that one bone. Everything you draw is mirrored automatically.

Flesh is a set of points that live **on a bone**. Click a bone mesh in the view
to make it the active bone (clicking selects, it does not add), then press
**Add point**. Clicking an existing flesh point selects it. One press adds one
point at the **middle of the bone** — `0 0 0` — whatever you clicked. With no point selected, a new point always
goes on the bone the view currently has selected. With a point selected, a new point starts
exactly on that selected point.
**Auto-shape** builds a quick flesh volume around the active bone: set **Points** (min 4, no maximum; default 8), set **Flesh %** (how much to expand the fitted shape), then press **Add shape**. It places N points around the bone and shrinks the convex hull point-by-point to a tight fit that still contains the bone, then expands it by the chosen %. More points can fit complex bones more tightly. Midline bones (head/spine/sternum/sacrum) get a half-shape that mirrors cleanly across the body.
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
reads such a file back and replaces the current flesh. Nothing is saved or loaded
behind your back.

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
with a skin colour, links draw as dark red lines, points as dots.

Flesh is **mirrored and there is no mirror switch**. There is no separate left
and right point: each point is one entity that owns its reflection, so a point on
`Humerus_L` draws a dot on `Humerus_R` and a point on the **Head** is reflected
across its midline. Moving it moves both sides, so the two halves stay equal. Flesh uses the same axes as the bone editor (X right, Y up,
Z forward).

**Male** and **Female** have completely separate flesh stores — the tabs at the
top of the popup switch which one you are looking at, and points always go to
the sex of the body you clicked. **Nothing is saved automatically.** Flesh stays
in the page for the session and is only written out when you press **Download
scene JSON**; **Open scene JSON** brings it back. A reload starts empty.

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


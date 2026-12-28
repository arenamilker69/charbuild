# Joints: user manual

Press `J` (or click **Joints (J)** above the viewer) to open the joint popup. It
always edits the selected body. The Joints and Flesh popups are never open
together: opening one closes the other. `J` opens and closes the popup, `Esc`
leaves a click mode, and `B` switches to the flesh popup.

## The built-in joints

Every body has 102 built-in joints:

- the **jaw**;
- 25 **spine** joints: 8 in the neck (skull–C1 down to C7–T1), 12 in the chest
  (T1–T2 down to T12–L1) and 5 in the lower back (L1–L2 down to L5–sacrum);
- on each side the collarbone / girdle, shoulder, elbow, forearm turn, wrist,
  hip, knee, ankle and foot tilt;
- three joints for the thumb and for every finger, two for the big toe and
  three for every other toe. The knuckle of a finger and the base joint of a
  toe are ball joints that bend and move sideways; the joints further out are
  hinges.

The list groups them into body joints, spine, hands and feet. Pick one there or
click its marker in the view; the markers of spine, finger and toe joints are
smaller. While the popup is open, flesh is drawn see-through so the bones and
the joint points under it stay visible.

**Limits follow biology.** The default types, axes and limits come from
published ranges of motion; `JOINT_RANGES.md` lists every joint with its
sources. Every joint turns in the frame of the joints that carry it, so an
elbow or a finger bends the right way however the limb is held.

**Joint points sit in the middle of the "ball".** A joint turns about the
centre of the rounded bone end in it: the heads of the humerus and femur, the
lower ends of the humerus (elbow) and femur (knee), the carpal bones facing the
radius, the talus, the two knobs of the jaw in front of the ears (the jaw turns
about the line through both), and the round head of the bone before every
finger and toe bone. That head is measured in the plane the joint bends in:
the point is the centre of the circle the head makes there, so the base of
the next bone goes round the head as the joint bends. In the standard
skeletons the finger and toe bones are seated on these heads, so two bones of
a joint neither run into each other nor stand apart anywhere in its range
(`tools/joint_seat`).
These centres, and the hinge axes of jaw, elbow, forearm, foot tilt, fingers
and toes, are measured from the bone meshes of each body
(`skeleton_fit_balls.js`). A spine joint has no ball; its point is the place
measured spines turn about, in or just under the disc between two vertebrae
(`skeleton_fit_spine.js`). The collarbone, and any joint where no ball is
found, keeps the point on the seam between its two bones. A point you moved
yourself always wins; **Restore defaults** brings the centre back.

## The spine

Each spine joint moves the vertebra above it and everything further up. A
chest vertebra takes its pair of ribs along. T4 also takes the breastbone, and
with it the collarbones, shoulder blades and arms. The pelvis is the fixed end:
bending the lower back moves the upper body, never the legs.

A spine joint is a ball joint with three rows:

- **Bend**: forward (+) and back (−);
- **Turn**: to the left (+) and to the right (−);
- **Tilt**: to the right (+) and to the left (−).

One spine joint moves only a few degrees. Under its own rows, the editor of a
spine joint therefore has a second set of sliders: **Whole neck: all 8 joints
together**, **Whole chest: all 12 joints together** or **Whole lower back: all
5 joints together**. Drag one to bend, turn or tilt the whole region. Every
joint takes the share of the movement that its own range allows, so the joints
that move most in a real spine move most here. A joint you made *Fixed* (or
gave any type other than *Ball*) is left out, and the slider gets shorter by
its share. The other two regions keep their pose.

With the default limits the whole neck bends 57° forward and 58° back, turns
62° and tilts 34° to each side. The chest gives 17° and 14°, 21° and 18°; the
lower back 52° and 16°, 6° and 19.5°.

**Limits of a whole region.** The **Min** and **Max** next to these sliders
are the limits of the whole region, and you can type new ones. Type 40 as the
Max of Bend and the whole neck bends 40° forward at most. The limit of every
joint in the region changes by the same factor, so the eight limits add up to
40 and each joint keeps its share.

- Max is the limit forward (Bend), to the left (Turn) and to the right (Tilt);
  Min is the limit the other way. The sign you type does not matter: 25 as a
  Min means 25° back and is shown as −25.
- A region that is bent further than its new limit comes along to that limit.
- A limit you set on a single joint keeps its share as well: a joint you
  closed stays closed, a joint you widened stays wider. Shares are kept to
  0.01°. After a region limit of 0 the joints take their default shares again.
- A joint whose own Max is below 0, or whose own Min is above 0, keeps that
  limit. The other joints make up the total.
- No joint goes beyond ±180°. A joint that gets there stops, and the others
  take the rest.
- A joint you made *Fixed* (or gave any type other than *Ball*) is left out.

**Restore neck limits**, **Restore chest limits** or **Restore lower back
limits** gives every joint of that region its default limits again.

**Straighten the neck**, **Straighten the chest** or **Straighten the lower
back** puts every joint of that region back to rest. **Undo** in the status
line takes any of these back.

## The jaw

The jaw has a type of its own, *Jaw joint*. A real jaw does not turn about a
fixed pin: while the mouth opens, the two knobs of the jaw slide forward and
down along the base of the skull. The jaw joint does both, and it has three
rows:

- **Open**, 0 to 33°. The knobs slide along their track as the jaw opens.
- **Forward**, −1 to 11 mm. Pushes the jaw forward along the track, or pulls
  it back a little.
- **Side**, −10 to 10 mm; + is toward the body's left. The knob on the other
  side slides forward, down and a little inward, and the jaw swings toward the
  side you chose.

Open, Forward and Side share one track. A knob cannot slide farther than it
does in a fully open jaw, so an open jaw has less room to go forward or
sideways, and a fully open jaw can only come back. The sliders show the room
that is left.

Four fields describe the track:

- **Knob slide of a fully open jaw (mm)**: how far the knobs travel, 15.
- **Slope of the slide, down from level (°)**: 40.
- **Inward turn of a side slide (°)**: 8.
- **Distance between the knobs (mm)**: measured on each body, 106.5 on the male
  stock body.

The axis is the line through both knobs. All lengths belong to the size of the
jaw: a smaller body has a shorter track and shorter limits, in proportion to
the distance between its knobs.

The slide that comes with the opening is a share of the whole: at half of the
**Max** of Open the knobs have gone half of their way. If you change that Max
or one of the four track fields, a jaw that is open or slid therefore moves
with the change.

If you choose *Hinge* as the type, the jaw becomes a plain hinge that keeps its
opening and has no slide. Choosing *Jaw joint* again brings the track and the
limits back. Any other joint can be made a jaw joint too; it starts with a
15 mm track, 40°, 8° and knobs 100 mm apart.

## The three settings of every joint

Body joints and your own alike have three numbered settings at the top of the
editor. None of them is fixed: every bone and every link can be changed.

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

## How it moves

The fourth block:

- **Type**: *Hinge* turns about one axis (knee, finger), *Ball* turns about X,
  Y and Z (shoulder, hip, every spine joint), *Jaw joint* turns and slides
  (the jaw), *Slider* slides along one axis without turning, and *Fixed* locks
  the joint.
- **Axis** (hinge, jaw joint and slider): type three numbers, or press **X**,
  **Y**, **Z** or **Flip**. X is left / right, Y is up / down, Z is front /
  back, all in the rest pose.
- **Limits**: a **Min** and a **Max** per row, in degrees; a slider uses
  centimetres and the two slides of the jaw use millimetres. The hard caps are
  ±180°, ±50 cm for a slider and ±50 mm for the jaw.
- **Move to test**: a slider between Min and Max. The body moves as you drag,
  so you see at once whether the limits are right. A joint cannot be dragged
  past its limits.
- **Reset joint** returns it to rest. **Restore defaults**, on body joints,
  puts the point, link, bones, type and limits of that joint back. The joint
  keeps its pose as far as the default limits allow.

## Left and right mirror automatically

There is no mirror button. Every change to a joint on one side is made on the
other side at once: its point, its link, its bones, its type, axis and limits.
A joint you add on a left or right bone gets a twin on the other side, and
renaming or removing it covers both. The status line names the joint that was
mirrored. Only the test slider and the pose stay on one side. Joints on the
midline, the jaw and the spine joints, have no other side. To change one side
alone, untick **Mirror left and right automatically**; after you tick it again,
the next change to a joint copies that joint across.

## Undo and messages

Every change to a joint's setup offers **Undo** in the status line, and Undo
takes back both sides. An edit that would make joints carry each other in
a loop is refused with a message, and nothing changes. On a narrow window the
popup folds down to its status line while you click in the view, with
**Cancel** or **Done** next to the message.

## Your own joints

Press **Add joint**, then click the bone that should move, at the spot it
should turn about. The new joint is a hinge. It moves the bone you clicked,
plus the bones further out when you clicked a finger or a toe, and the ribs of
a chest vertebra. On a finger or toe bone the point goes into the knuckle,
wherever you clicked. On a bone with
a built-in joint of its own, such as a vertebra, a finger bone or the jaw, the
new joint works on top of that joint: a joint added on C4 moves C4 itself, is
carried by the joint under C4 and carries the joint above it, so everything
above C4 follows. A joint of your own also has a **Name** and **Remove**. A
body holds up to 200 of them.

## In the view

The bones a joint moves are tinted purple. Markers show every joint of the
selected body: grey for body joints, purple for your own, orange for the one
being edited and red for a joint outside its limits. Around the edited joint,
green is the allowed range, red is blocked and the yellow needle is where the
joint is now. A jaw joint and a slider also show the lines they slide along.
**Show joint markers** hides the markers; they only show while the popup is
open.

## Whole-body poses

Pick standing, sitting, squatting, kneeling, hands and knees, elbows and knees,
on belly, on back or arms raised and press **Apply pose**. Every joint is reset
first, so the spine is straight and the jaw is closed afterwards; no preset
bends the spine. **Undo** brings the previous pose back.

A preset can put a joint outside limits you have tightened. Nothing is moved
behind your back: the joint is flagged red and **Pull into range** moves every
flagged joint to its nearest allowed position. **Undo** takes that back too.

## Saving, loading and copying

**Save joints file** downloads `skeleton_studio_joints.json` with the types,
axes, limits, positions and bones of all joints and the joints you added. It
does not contain the pose.

**Load joints file** replaces the selected body's joint setup with a file and
keeps the body's pose: no angle and no slide of a body joint is changed. The
joints you added yourself are replaced by those of the file, which start at
rest. Joints whose bone the body does not have are skipped and counted in the
message, and **Undo** restores what was there.

**Copy to other bodies** gives every other body in the scene the same setup,
in the same way: their poses are kept and their own joints are replaced.
**Undo** takes the copy back on all of them.

A joint that ends up outside a loaded or copied limit is flagged red, not
moved; **Pull into range** moves it when you want that. One thing can shift:
a jaw that is open or slid, when the new setup has another opening limit or
another track (see "The jaw"). With an opening limit of 25° instead of 33°, a
jaw that is open by 10° sits 1.3 mm farther along its track.

The scene JSON stores each body's joint setup together with its pose. Scenes
and joints files saved by an earlier version of the app are refused. Nothing is
kept in the browser.

## When a body changes size, or a setup moves to another body

Hinge lines and the size of the jaw are measured from the bones, so they differ
from body to body: between the two stock bodies a hinge line can point up to
15° another way, and the female jaw is a tenth narrower. Three rules keep a
setup right on every body. They apply when you change the height or the profile
of a body, when you load a joints file saved from another body, and when you
copy a setup to other bodies.

- **A hinge keeps the line measured on its own bones.** A limit you changed
  comes along; the hinge line stays the one of the body that receives it. Only
  an axis you typed in yourself is taken as typed.
- **Jaw lengths are converted.** The track, the knob distance and the slide
  limits are scaled to the jaw of the body that receives them. A length you
  changed keeps its proportion: a forward limit of 3 mm instead of the usual
  11 mm stays 3 / 11 of the usual limit.
- **The pose stays.** A bent hinge keeps its angle about the new line, and the
  slide of the jaw is scaled with the jaw. A joint that was flagged red is left
  exactly as it was.

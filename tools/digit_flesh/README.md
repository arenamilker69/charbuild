# Finger and toe flesh tool

Places the flesh points of the fingers, the thumb and the toes in
`standard_flesh.json`, from inside the hand and the foot to the tips: on a
hand the 5 metacarpals and the 14 bones of the fingers and the thumb, on a
foot the 5 metatarsals and the 14 toe bones. The app does not need this
folder to run.

The points of these 38 bones stand in rings around the finger. A finger is
one skin from its metacarpal to the tip and bends at the joints, the knuckle
among them. Neighbouring fingers and toes are joined by a web at their
roots, and the thumb's metacarpal carries the ball of the thumb.

Before, the tool began at the first finger bone. The metacarpals and the
metatarsals had Auto-shapes, tight lumps around the bone: the thumb was a
flat slab with a tube on it, and the roots of the fingers and the toes were
wedges and boxes with steps and gaps between them.

| Points on a bone | Hand | Foot |
|---|---|---|
| Bone of a finger, of the thumb or of a toe | 16 | 12, the end bone 14 |
| The thumb's metacarpal | 16 | |
| Metacarpals 2 to 5, metatarsals | 8 and the 4 to 7 kept ones | 6 and the 4 kept ones |
| All 19 bones | 291 male, 289 female | 228 |

## Run

```
node tools/digit_flesh/digits.js
node tools/thigh_flesh/thigh.js
node tools/hand_flesh/hand.js
```

`digits.js` takes 20 seconds. It writes the shapes of the 38 bones into
`tools/hand_flesh/shapes.json` and `tools/foot_flesh/shapes.json`, in place
of the shapes those bones have there, with the links at the joints and the
links between neighbouring fingers and toes. Of metacarpals 2 to 5 and of the
metatarsals it first reads the shape that is there: the points in the half
toward the wrist or the heel stay. It does not read `standard_flesh.json`.
The other two commands build `standard_flesh.json` from the two files, the
legs first; together they take two minutes. Run again on what they wrote,
all three write the same files.

Run it after the bones or the joint points of a hand or a foot change, and
after `tools/hand_flesh/shapes.js`, which writes Auto-shapes for all hand
bones again.

## Where the points go

`plan.json` is the recipe, with a block for the hand and one for the foot.
Under `digits` each finger has its `bones`, from the metacarpal to the end
bone, and the `joints` between them. A finger is measured along the line
from joint point to joint point and on to the tip, `tip` mm past the end of
the last bone. The line begins at the wrist end of the metacarpal, the
thumb's at its base joint. Top is the side of the nail, under is the side the
finger bends to.

- **Two rings at each joint between two finger bones**, one on the bone
  before the joint and one on the bone after it, with the same outline: the
  double points. `around` is the number of points in a ring, 8 on a finger
  and 6 on a toe. On top the two rings stand close together, `front` mm past
  the front of the round head of the bone before: there the skin has to turn
  when the joint bends. They are `apart` degrees apart as seen from the joint
  point, and as many degrees more as the joint can bend back, so they never
  cross. Under the finger they stand far apart, so that they just meet when
  the joint is bent to its end (`fold`), but never further from the joint
  than `share` of the bone's length. Bent, the skin opens on top and closes
  underneath.
- **The outline of a ring.** A finger ring has two points on top, two on
  each side and two underneath, a toe ring two on top, one on each side and
  two underneath (`section` says where). On the hand the width and the depth
  are those of the statue's finger at that place, from
  `tools/hand_flesh/outline.json`; never less than the bone and `beside`,
  `top` and `under` mm of flesh. The toes have no statue: bone and `top`,
  `under` and `side` mm, `outer` mm on a side without a neighbour, `pad` mm
  under the end bone. A ring is laid out no further than halfway to the
  neighbour's bone less `gap` mm. Where a bone has square corners, the
  corners of the ring move out to it.
- **The root**, the joint between the metacarpal and the first finger bone.
  It has two rings as well, ring A on the metacarpal and ring B on the
  finger bone.
  - Ring B has its two top points close over the knuckle and its two under
    points where the palm ends, `hidden` of the first bone's length from the
    joint: 0.5 on a finger and on the big toe, 0.7 on the other toes. The
    side points lie between, on a curve (`root.bow`). So the finger leaves
    the hand at the knuckle on the back and halfway along its first bone on
    the palm side. The thumb has `hidden` 0: no web, a ring straight across.
  - Ring A is laid out around the finger bone as it lies at rest, but its
    points belong to the metacarpal. Its top points lie behind the knuckle,
    so far that the skin does not cross when the finger bends back by
    `root.stretch` degrees; its under points lie so far back that the skin
    just closes when the finger bends by `root.flex` degrees, 90 on the hand
    and 10 on the foot; its side points lie `front` mm past the head of the
    metacarpal. It is `root.swell` times as wide and as deep as ring B.
  - The width of both is found as for any ring, but over the whole stretch
    from the joint to the web: it starts from the widest place of the bones
    there and ends halfway to the neighbour's bones where they come nearest,
    less `rootGap` mm. `rootSection` replaces numbers of `section`: the
    roots are wider underneath.
  - On the hand the two rings do not share one outline (`rootOwn`): where
    the fit moves a point of ring A out over the head of the metacarpal,
    ring B stays as it is. After the fit the under points of the rings B are
    set level (`level`). Where the under points of two neighbours face each
    other, the one nearer the back of the hand is lowered onto the straight
    line from the other under point of its own finger to the neighbour's
    point. The step between two facing points was 7.0, 1.5 and 7.4 mm on the
    male hand and 5.4, 0.5 and 5.5 mm on the female one, from the index
    finger to the little finger; it is 2.8, 0.8 and 1.1 mm and 1.0, 0.0 and
    0.5 mm.
- **The base**, the metacarpal or metatarsal itself. The thumb's has a ring
  behind its wrist end, sized as a ring of the thumb at its web and `ball`
  mm more on each side named: the ball of the thumb. The others keep the
  points of the shape they had, those within `keep` of the bone's length
  from the wrist end.
- **On the wrap.** `tools/hand_flesh` closes the palm, and
  `tools/foot_flesh` the front of the foot, with one tight wrap of links
  around the points of their bones, the metacarpals among them. A top or an
  under point of a ring A that would lie inside that wrap is moved up or
  down until it is 0.5 mm outside: the palm and the top of the foot run
  into the fingers and the toes without a step.
- **The knuckles.** On the hand the two top points of a ring A are not part
  of that wrap. They are set `knuckle` mm (3) above it and end, after the
  root rings are widened, 3.1 to 5.6 mm above it. They are linked to their
  own finger only. So on the back of the hand every finger runs on as a
  ridge of its own, from the knuckle toward the wrist, with a hollow between
  two knuckles. The palm side has no such division: a real hand shows the
  fingers apart on its back and is one pad underneath.
- **The tip.** The end bone has six points around the fingertip, two beside
  the nail close to the end, two at the widest place and two underneath on
  the pad, further back (`endRing`: how far each pair lies from the end, as a
  share of the bone), and two points at the very end (`endEdge`, `endDrop`).
- **The sole.** No point of a toe lies lower than the lowest point of the
  rings A, the ball of the foot, unless the bone lies so low that it needs
  `cover` mm under it.

Other names in `plan.json`:

| Name | What it says |
|---|---|
| `statue` | whether widths and depths come from the statue's hand |
| `neighbours` | which fingers or toes lie side by side |
| `root.spare` | mm by which both root rings are widened at the end, see below |
| `knuckle` | mm by which the top points of a ring A stand above the wrap; they are then left out of the wrap and of the web |
| `level` | share of the step between the under points of two neighbouring rings B that is taken away, 1 for all of it |
| `rootOwn` | ring B of a root has its own outline, not that of ring A |
| `endWide` | the least width at the tip, as a share of the width at the last joint |

## Covered bones

A point is then moved outward wherever a bone would come closer than `cover`
mm to the skin. `fit.js` looks at every bone point at rest and with each
joint of the finger, the knuckle among them, bent step by step, every 12.5
degrees or less, through its whole range. A bone point must lie inside the
shape of its own bone, or of the neighbouring bone, or in the piece of skin
between the two rings of the joint. If it does not, the points of the nearest
face move outward, within their ring, or the top points of the joint move on
along the finger. That is repeated until nothing is left. The kept points of
a metacarpal do not move, and the outline of every ring is kept bulged
outward at each corner. After that the rings B of the hand are set level
and the rings A are set on the wrap; then the fit runs once more and moves 3
points of the middle finger by 0.1 mm.

| Points moved, the furthest in mm | Male | Female |
|---|---|---|
| Thumb, index, middle, ring, little finger | 1.5, 2.7, 1.7, 1.2, 4.3 | 1.5, 2.8, 1.8, 2.5, 3.0 |
| Toes 1 to 5 | 4.5, 3.4, 2.8, 3.8, 1.7 | 2.8, 0.6, 1.5, 1.5, 1.7 |

The fit bends the joints but does not tilt a finger sideways. So at the end
both root rings are widened all round by `root.spare` mm, 1.5 on the hand and
1 on the foot. With narrower root rings up to 8 bone points showed in the
poses listed below, at most 0.9 mm deep: at the knuckles of the index and
the little finger tilted sideways and at the root of a toe bent far.

## The links

- **In a bone's shape**: the tight wrap around its points. An end that faces
  a joint of the finger is left open; the skin goes on there.
- **At a joint**: every point of one ring is linked to its mate on the other
  ring and to one of the mate's neighbours. At the root it is linked to both
  neighbours wherever the four points do not lie flat: the skin there is a
  thin wedge that stays closed whichever way the finger bends.
- **Between neighbours**: the web. On the sides that face each other, the
  top point and the side point of ring A, the side points and the under
  point of ring B and the under point of ring A of one toe are linked to
  the same points of the other, each also to the next one across, the
  shorter way. That closes the gap between two roots on top, in front and
  underneath. On the hand (`knuckle`) the top point of ring A is left out:
  the web begins at the side points, under the knuckles, and the hollow
  between two knuckles is the wrap of the hand. Underneath the web goes on
  to the under points of the rings B, halfway along the first bones: the
  palm is closed between the fingers as far as the line where they leave
  it.

  Before, the hand had it the other way round. Underneath, the web ended at
  the side points of ring B, so every finger ran into the palm by itself,
  with a groove 5 to 9 mm deep and 35 mm long between two fingers. On the
  back the top points of the rings A lay on the wrap, and the back of the
  hand was one flat plate as far as the fingers.
- **To the hand and the foot**: in `plan.json` of `tools/hand_flesh` and
  `tools/foot_flesh` the bones of each finger stand under `links.joined`,
  from the metacarpal on: `whole.js` keeps their links and adds none
  between them. The wraps there take the points of the metacarpals in: the
  palm, the ball and the web of the thumb, the front of the foot.

## Checked

- Bone points that can be seen from outside through the faces the page
  draws: none, on both bodies. Looked at with every joint of every finger and
  toe at a quarter, half, three quarters and the end of its range, both ways;
  the first joint of each also tilted sideways, alone and bent at once; the
  thumb's base joint at the ends of its three turns; all joints at their ends
  together: 153 poses of the hand and 135 of the foot on each body. The same
  with body heights of 1.50 and 2.00 m (male) and 1.45 and 1.85 m (female),
  in 24 and 26 poses. On the hand 63 poses more: a thumbs up, the thumb
  spread, a fist, the thumb's base joint with each of its three turns at one
  end, at rest or at the other end, with straight and with curled fingers,
  and with all three turns halfway to an end.
- The midfoot bones and the sesamoids, which carry few points or none: no
  point of them can be seen at rest, with all toe joints at their ends or
  with the big toe raised, lowered and tilted.
- No link of a finger or a toe has fewer than two faces: the skin has no
  open rim.
- The page loads the file without errors and opens the flesh popup on it.

## What is not good

- A finger is a tube with eight flat sides, a toe one with six. There are no
  nails, no creases and no bulge between the joints.
- The knuckle of a joint bent far is one sharp corner.
- A finger bent alone pulls the webs to its neighbours behind it, as flat
  sheets that reach halfway along its first bone. The links between the
  first bones of two fingers are 6 to 18 mm long at rest and up to 49 mm
  with one of them bent 90 degrees.
- Between the palm and the line where the fingers leave it, the pads under
  the finger roots are flat panels, each a little differently tilted, and
  that line is not straight: it steps back from finger to finger.
- The ridges on the back of the hand are flat wedges with sharp edges that
  run from the knuckle nearly to the wrist. A real hand has round knuckles
  and only faint lines behind them.
- At rest the roots of neighbouring fingers run into each other by up to 3.0
  mm on the male hand and 5.4 mm on the female one, those of neighbouring
  toes by up to 4.9 and 6.6 mm; 2.3 to 2.8 mm before.
- Where the rings, the webs and the wraps meet, many faces lie under the
  skin, some nearly flat against it: on the male hand 600 of 1129 faces
  cannot be seen from outside. On a software renderer they show as thin
  dotted lines along links at the roots.
- The ball of the thumb is a flat plate, no thicker than the thumb, and
  meets the palm in a corner; `tools/hand_flesh/README.md` tells more.
- The root rings of a toe are made for a toe raised 30 degrees and lowered
  10. A toe goes further, the big toe up to 70 degrees: then the skin over
  its root folds over itself.
- On toes 3 and 4 of the male foot and 3 to 5 of the female one the middle
  bone is too short for `fold`: in the last 3 to 10 degrees of the end joint
  the skin under the joint folds over itself.
- The female toe bones lie low: the pads of the female toes end 3.6 mm under
  the ball of the foot and 2.8 mm under the heel. On the male foot the ball
  lies 11.2 mm lower than the heel, 9.9 mm before.
- The palm ends flat and square at the wrist.

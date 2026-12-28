# Finger and toe flesh tool

Places the flesh points on the bones of the fingers, the thumb and the toes
in `standard_flesh.json`: the 14 finger and thumb bones of the hand (not the
metacarpals) and the 14 toe bones (not the metatarsals). The app does not
need this folder to run.

Before, each of these bones had an Auto-shape, a tight lump around the bone.
Every bone was a block of its own with a step at each joint, and a toe was as
thin as its bone. Now the points of each bone stand in rings around the
finger, a finger is one skin from the hand to the tip, and it bends at the
joints.

A finger bone has 16 points, as many as before. A toe bone had 8 and has 12
now, the end bone of a toe 14: a ring of four is a box, a toe needs six
points around, and the tip needs points of its own. That is 66 points more on
each body, all on toe bones.

## Run

```
node tools/digit_flesh/digits.js
node tools/thigh_flesh/thigh.js
node tools/hand_flesh/hand.js
```

`digits.js` takes ten seconds. It writes the shapes of the 28 bones into
`tools/hand_flesh/shapes.json` and `tools/foot_flesh/shapes.json`, in place
of the shapes those bones have there, with the links at the joints between
them. The other two commands build `standard_flesh.json` from the two files
as before, the legs first. `digits.js` reads `standard_flesh.json`, or the
file given as argument, only for the height of the sole. Run again on the
same bones it writes the same files.

Run it after the bones or the joint points of a hand or a foot change, and
after `tools/hand_flesh/shapes.js`, which writes Auto-shapes for the finger
bones again.

## Where the points go

`plan.json` is the recipe, with a block for the hand and one for the foot.
A finger is measured along the line from joint point to joint point and on to
the tip, `tip` mm past the end of the last bone. Top is the side of the nail,
under is the side the finger bends to.

- **Two rings at each joint**, one on the bone before the joint and one on
  the bone after it, with the same outline: the double points. `around` is
  the number of points in a ring, 8 on a finger and 6 on a toe. On top the
  two rings stand close together, `front` mm past the front of the round head
  of the bone before: there the skin has to turn when the joint bends. They
  are `apart` degrees apart as seen from the joint point, and as many
  degrees more as the joint can bend back, so they never cross. Under the
  finger they stand far apart, so that they just meet when the joint is bent
  to its end (`fold`), but never further from the joint than `share` of the
  bone's length. Bent, the skin opens on top and closes underneath.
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
- **The first ring**, where the finger leaves the hand. Two points lie over
  the knuckle. Two lie at the sides at the web, `webTop` of the first bone's
  length from the joint, and two underneath where the palm ends, `hidden` of
  that length. Two lie low behind the base of the bone, so that the base
  stays inside the finger's own shape when the finger folds into the palm. A
  toe has two points over the joint, two at the sides at the web and two low
  behind the base. The thumb has no web on its first bone: its first ring
  stands behind the base of that bone.
- **The tip.** The end bone has six points around the fingertip, two beside
  the nail close to the end, two at the widest place and two underneath on
  the pad, further back (`endRing`: how far each pair lies from the end, as a
  share of the bone), and two points at the very end (`endEdge`, `endDrop`).
- **The sole.** No toe point lies lower than the lowest flesh of the rest of
  the foot, unless the bone lies so low that it needs `cover` mm under it.

Other names in `plan.json`:

| Name | What it says |
|---|---|
| `statue` | whether widths and depths come from the statue's hand |
| `neighbours` | which fingers or toes lie side by side |
| `rootLift` | how far past the joint point the pair over the knuckle lies, as a share of what the joint's bend back would need |
| `rootWide` | the width of that pair as a share of the finger's width; 0: as wide as the base of the bone |
| `rootTop` | mm of flesh over the base of the first bone |
| `rootGap` | `gap` at the web; below 0 the roots of neighbours run into each other there |
| `endWide` | the least width at the tip, as a share of the width at the last joint |

## Covered bones

A point is then moved outward wherever a bone would come closer than `cover`
mm to the skin. `fit.js` looks at every bone point at rest and with each
joint between two finger bones bent step by step, every 12.5 degrees or less,
through its whole range. A bone point must lie inside the shape of its own
bone, or of the neighbouring bone, or in the piece of skin between the two
rings of the joint. If it does not, the points of the nearest face move
outward, within their ring, or the top points of the joint move on along the
finger. That is repeated until nothing is left.

| Points moved, the furthest in mm | Male | Female |
|---|---|---|
| Thumb, index, middle, ring, little finger | 0.1, 0.2, 0.5, 1.3, 1.5 | 1.5, 1.4, 1.2, 0.3, 2.4 |
| Toes 1 to 5 | 3.7, 1.9, 2.2, 2.4, 0.3 | 2.8, 2.3, 0.7, 1.5, 1.2 |

## The links

- **In a bone's shape**: the tight wrap around its points. An end that faces
  a joint to the next finger bone is left open; the skin goes on there.
- **At a joint between two finger bones**: every point of one ring is linked
  to its mate on the other ring and to one of the mate's neighbours. These
  links are written into `shapes.json` with the shapes. In `plan.json` of
  `tools/hand_flesh` and `tools/foot_flesh` the bones stand under
  `links.joined`: `whole.js` keeps them and adds no band there.
- **To the hand and the foot**: the first bone is joined to its metacarpal
  or metatarsal by the band `whole.js` makes, as before. The shapes of the
  metacarpals, the metatarsals and all other flesh are untouched.

## Checked

- Bone points that can be seen from outside through the faces the page
  draws: none, on both bodies. Looked at with every joint of every finger and
  toe at a quarter, half, three quarters and the end of its range, both ways;
  the base joints also tilted sideways, alone and bent at once; the thumb's
  base joint at the ends of its three turns; all joints at their ends
  together: 123 poses of the hand and 135 of the foot on each body. The same
  with body heights of 1.50 and 2.00 m (male) and 1.45 and 1.85 m (female),
  in 41 and 49 poses.
- No link of a finger or a toe has fewer than two faces: the skin has no
  open rim.
- All other flesh in the file has the same points as before. Seven links
  between two points of one metacarpal are gone; the old bands had made
  them.
- The page loads the file without errors.

## What is not good

- A finger is a tube with eight flat sides, a toe one with six. There are no
  nails, no creases and no bulge between the joints.
- The knuckle of a joint bent far is one sharp corner.
- At rest the skins of neighbouring fingers run into each other by up to 2.6
  mm (up to 4.5 mm before), those of neighbouring toes by up to 2.5 mm; the
  toes were too thin to touch before.
- On toes 3 and 4 of the male foot and 3 to 5 of the female one the middle
  bone is too short for `fold`: in the last 3 to 10 degrees of the end joint
  the skin under the joint folds over itself.
- The roots of the toes show as ridges on the instep, from the joint to the
  web.
- The female toe bones lie lower than the sole, so the pads of the female
  toes end 2.2 mm under it.
- The palm, the thumb's web and the front of the foot are as they were.

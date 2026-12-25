# Hand flesh tools

How the flesh on the hands in `standard_flesh.json` is made. The app does not
need this folder to run.

## The flesh

`plan.json` is the whole recipe. Run

```
node tools/hand_flesh/hand.js
```

It makes the right hand of both bodies, which the page draws on both sides,
and puts it into `standard_flesh.json` in the repository root, or into the
file given as argument. Flesh on the hand bones in that file is replaced,
flesh on other bones stays as it is and the hand goes after it. A run takes
about three and a half minutes, nearly all of it pruning.
`KEEP=1 node tools/hand_flesh/hand.js trial.json` leaves the pruning out and
takes ten seconds; `SHOW=1` also lists where the gap rule and the cover rule
changed a solid. With an unchanged plan the same file comes out again.

Three steps:

1. **Points** (`design.js`). The hand is not made with Auto-shape: at Flesh %
   0 a shape is as thin as its bone, and a higher Flesh % makes a finger
   longer and wider as much as thicker. Each solid under `solids` is a row of
   rings instead. A ring is a flat polygon across the bones. Each of its sides
   is listed under `faces` as a direction in degrees and the flesh in mm: the
   side lies that far outside the bones between `from` and `to` of the
   solid's length. 90 is the palm side, -90 the back of the hand, 0 the side
   of the thumb and 180 the side of the little finger. The ring stands at
   `at` of the length, moved `out` mm.
   - Directions. A finger bone runs from its joint to the next joint, and its
     palm side is where it goes when that joint bends by the angles under
     `bend`. The palm runs from the wrist joint to the knuckle of the middle
     finger, and its palm side is the mean of the four fingers'. On the thumb
     0 is the side that looks the way the palm looks.
   - **Fingers and thumb.** Every bone has a solid of its own: a ring of six
     at each end. The end bone has three rings, the last one at the fingertip
     and made smaller by `shrink` (across, deep), flush with the nail side.
     The thumb's metacarpal has two rings of eight with up to 13 mm on the
     palm side, the ball of the thumb.
   - **Palm.** The eight wrist bones and metacarpals 2 to 5 move together and
     share one solid: five rings of eight from the wrist to the knuckles. The
     last ring goes around metacarpals 2 to 4 only (`of`) and the one before
     it stands at the little finger's knuckle, so the far edge of the palm
     follows the knuckles. `bones` names the two bones that carry the points
     of a ring, thumb half and little finger half.
   - `scale`: all flesh thicknesses times this number, 0.85 on the female
     body.
   - `cover`: a solid grows until all its bones lie 0.5 mm inside it.
   - `gap`: where two neighbouring fingers come closer than 0.3 mm, the sides
     that face each other lose flesh, at most `most` mm and never to less
     than `cover` over the bone. The first ring of a finger's first bone is
     left out (`web`): there the fingers are joined.
2. **Links** (`../foot_flesh/join.js`, with every point kept). `parts`: the
   palm is one wrap of links around all its points, and a second wrap around
   it and the base ring of every finger and of the thumb. The thumb's
   metacarpal is tied to the palm by a tent, the skin between thumb and
   forefinger. Every finger bone keeps the links of its own solid and shares
   one more wrap with the next bone, as the toes do.
3. **Pruning** (`../foot_flesh/prune.js`). The hand is put in the rest pose
   and in 150 random poses of the 15 finger and thumb joints, each value at
   its lower limit, at its upper limit or between, a third each. A triangle
   never seen from outside is dropped. Then the links on the sides of the
   finger bones' own solids come back where both ends are still there: a side
   that a wrap hides in all those poses can show in another one.

| | Points | Links |
|---|---|---|
| Placed, per sex | 254 | |
| Male hand after joining | 247 | 882 |
| Male hand in the file | 245 | 863 |
| Female hand after joining | 251 | 896 |
| Female hand in the file | 250 | 878 |

With the legs the file holds 498 points and 1688 links for the male body and
507 and 1695 for the female one. `tools/thigh_flesh/thigh.js` builds the legs
anew and keeps the hand that is in the file.

To change the hand, change the numbers under `solids` and run it again: more
mm under `faces` is more flesh on that side, more pairs make a rounder ring.

## What is not good

- The flesh thicknesses are numbers chosen for a grown hand: about 2 mm on
  the back, 3 to 8 mm on the palm side, up to 13 mm on the ball of the thumb.
  They are not measured on the statues.
- The palm is one block with flat faces: no hollow, no knuckles, no folds.
  At the wrist it ends flat, and the forearm has no flesh.
- Fingers are six-sided. A bent joint is a wedge, not a round knuckle.
- Flesh does not give way. In a fist the fingertips sink into the palm, and
  the thumb sinks into the fingers it lies on.
- The finger bones of the skeletons lie close: on the female hand the first
  bones of middle and ring finger still overlap by 2 mm past the web, on the
  male hand the ring finger's first bone and the little finger's second by
  1 mm.
- The wrist joint moves the whole hand as one piece.

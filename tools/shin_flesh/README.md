# Shin flesh tools

How the flesh on the shins in `standard_flesh.json` is made, and how the
shape it follows was measured on the statues. The app does not need this
folder to run.

## The flesh

`plan.json` is the whole recipe and `outline.json` the shape it aims at. Run

```
node tools/foot_flesh/link.js tools/foot_flesh/shapes.json
node tools/shin_flesh/shin.js
```

The first line writes the feet alone into `standard_flesh.json` in the
repository root (about two minutes), the second adds the shins to that file
(about four minutes). `shin.js feet.json out.json` reads the feet from one
file and writes to another. In a file that already has shins, everything
from the first point on the tibia or the fibula to the end of the list is
the shin's and is made anew; the points before it are the foot and stay as
they are. With an unchanged plan the same file comes out again.

1. **The leg's line.** Heights are parts of the shin: 0 at the ankle, the
   middle between the two ankle bumps, and 1 at the top of the tibia. That
   is the shin line, around which the statues were measured. The outline is
   not laid around it, though, but around the leg's line: from the middle of
   the ankle to the middle of the knee end of the thigh bone (`knee`). At
   the knee that is 11.1 mm to the inner side of the shin line on the male
   body and 1.4 mm on the female one, and in proportion less further down.
   On the male skeleton the head of the tibia reaches 8 mm further out than
   the thigh bone above it and the head of the fibula 21 mm; skin laid
   around the shin line sits to the outside of the knee that one sees.

2. **Rings.** The shin is six rings of points, listed under `rings` from the
   ankle up. `at` is the height, `points` the number of points.

   | Ring | Height | Points | Place |
   |---|---|---|---|
   | 0 | 11 mm above the ends of both bones | 7 | through the two ankle bumps |
   | 1 | 0.12 | 6 | the thinnest place above the ankle |
   | 2 | 0.32 | 6 | where the calf begins |
   | 3 | 0.58 | 8 | the calf |
   | 4 | 0.90 | 6 | the head of the fibula |
   | 5 | 1.006 | 6 | the knee |

   Ring 0 lies in the plane through the lowest point of the tibia and the
   lowest point of the fibula (`"at": "tips"`), moved up by `above` mm.

   A ring is made in two moves:

   - Its outline is read from `outline.json` at its height, in 144
     directions, and moved sideways to the leg's line. Where a ring has
     `hold`, the outline is widened until it is `clear` mm off every bone
     point within `hold` mm of the ring's plane. Where a ring has `front`,
     the outline within `inside` degrees of straight ahead goes no further
     than `pad` mm in front of those bone points, fading back to the table
     by `outside` degrees: at ankle height the table runs out onto the
     instep there, 40 mm on the male and 66 mm on the female body, and the
     instep is the foot's. A ring with `bones` takes its outline from the
     bone points, with `knee` from those of the thigh bone's end too, and
     from the table only within `sides` degrees of straight sideways. So
     the top ring is as wide as the statues' knee and as the bones, 108 mm
     on the male and 101 mm on the female body, and stays at the bones in
     front and behind, 82 and 73 mm deep.
   - The corners are put on the tight wrap around the outline. Of all places
     they take those where no bone point that the ring holds comes out
     through a side, and among these the ones where the straight sides leave
     the wrap least: the sum of the fourth powers of the largest gap under
     each side is the smallest. Where the corners cannot hold the bones, the
     wrap is grown about its centre in steps of 1 % until they can: on the
     male shin by 4 % on rings 0 and 4 and 5 % on ring 5, on the female one
     by 1 to 3 % on all rings but ring 1.

   So the corners of a ring lie on the statue's outline, or a few percent
   outside it, and the flat skin between two corners lies inside it. The
   skin is never grown to make up for that.

3. **Off the bones.** The wall between two neighbouring rings is the tight
   wrap around their points. While a point of the tibia or the fibula is
   less than `clear` mm under a wall, the corners of that wall move outward
   from the centre of their ring, the corner nearest to the bone point the
   most. That takes 14 moves on the male shin and 9 on the female one. The
   corner moved most on the male shin is the one of ring 0 in front of the
   inner ankle bump, by 1.6 mm, on the female shin the one of ring 3 over
   the front edge of the tibia, by 0.9 mm.

4. **Bones.** Of every ring, the half of the points nearest to the fibula is
   stored on the fibula and the rest on the tibia. One more point lies
   under the end of the fibula (`tip`), `out` mm further from the middle of
   ring 0 and `down` mm lower than the bone's lowest point: it keeps that
   end under the skin when the foot tilts. That makes 20 points on each
   bone. The two bones never move against each other, so the split does not
   change the skin.

5. **The cuff** (`land`). Ring 0 stands above the foot, and the foot's skin
   is closed on top. A cuff carries the shin's skin down into it.

   - From each corner of ring 0 a straight line runs down and away from the
     ring's centre. Its slope is tried in steps of 5 degrees (`falls`), from
     35 degrees under level, far out onto the foot, over 90, straight down,
     to 125, back in under the ring. A slope counts if the line meets the
     foot's skin within `reach` mm. Each has two bends: against the wall
     above it, between ring 1 and ring 0, and against the foot's skin where
     it meets it. The slope with the smaller larger bend wins, each mm of
     length counted as `long` degrees. On the male foot that is 50 and 65
     degrees at the front, onto the instep 34 and 36 mm on, 75 degrees at
     the back, onto the top edge of the heel, and 85 to 110 degrees at the
     sides. The largest bend is 33 degrees on the male and 36 on the female
     foot.
   - The cuff's point is put `depth` mm under the foot's skin where the line
     meets it, and stored on the bone of the nearest corner of the triangle
     of skin it met. Where the line meets the skin within `snap` mm of an
     edge of that triangle, the ends of that edge within `near` mm are taken
     in.
   - The cuff is the tight wrap around ring 0, the point under the fibula
     and these points. While a point of the foot stands out through the side
     of the wrap by less than `graze` mm, or is one of those taken in, the
     wrap gets a point `lift` mm above it: the two ends of the heel's top
     edge and one point of the navicular on the male foot, those two ends
     and five points of the instep, the navicular and the ankle bone on the
     female one, one of them twice.
     Points the wrap does not need are dropped. Left are 4 points from the
     lines and 3 above points of the foot on the male foot, 2 and 8 on the
     female one.

   The points on the tibia and the fibula are then 2.1 mm or more under the
   cuff. The cuff is not linked to the foot: the two skins cross.

6. **Links.** Neighbouring rings are linked along the edges of the wrap
   around both. The top ring is closed by a lid (`cap`). The cuff is linked
   along the edges of its wrap, all but those between corners of ring 0
   alone, so it has a floor inside the foot.

7. **Pruning.** `tools/foot_flesh/prune.js`, as for the feet, over the poses
   of the foot's plan and the twelve under `poses` here, each an ankle angle
   and a tilt of the foot in degrees. Only the shin's own skin is pruned:
   the foot keeps all its points and links, also where the cuff hides them,
   so the file can be the start of the next run. `most` is the largest
   number of points a bone may carry; the run stops if a bone has more.

| | Points | Links |
|---|---|---|
| Male foot alone | 143 | 485 |
| Male foot and shin | 190 | 620 |
| Female foot alone | 150 | 491 |
| Female foot and shin before pruning | 200 | 635 |
| Female foot and shin | 200 | 634 |

Of the points, 40 are on the tibia and the fibula and 7 (male) or 10 (female)
are the cuff's on bones of the foot: on the male foot 3 on the heel bone and
one each on the ankle bone, the navicular, the inner cuneiform and the fifth
metatarsal; on the female foot 4 on the heel bone, 3 on the navicular, 2 on
the middle cuneiform and one on the ankle bone. No other bone carries more
than 13 points. Of the links, 109 are among the 40
points, 14 (male) or 18 (female) run from these to the cuff's points and 12
or 16 among the cuff's points. The pruning takes one link out of the floor
of the female cuff.

Width across and depth front to back in mm, the skin against the statues:

| Height | Male skin | Male statues | Female skin | Female statues |
|---|---|---|---|---|
| 0.10 | 60 x 74 | 59 x 76 | 64 x 66 | 64 x 73 |
| 0.30 | 80 x 82 | 81 x 87 | 73 x 75 | 76 x 70 |
| 0.60 | 108 x 116 | 113 x 120 | 109 x 103 | 110 x 103 |
| 0.80 | 109 x 113 | 97 x 109 | 112 x 98 | 115 x 104 |
| 0.90 | 110 x 111 | 97 x 109 | 113 x 95 | 110 x 99 |
| 1.00 | 108 x 82 | 100 x 118 | 101 x 73 | 104 x 100 |

Measured around the leg's line, between 0.05 and 0.8 of the shin the skin
lies inside the outline at three places out of four on both bodies; over all
places it is 1.9 mm (male) and 2.0 mm (female) inside on average. On the
female shin it is nowhere more than 4.4 mm outside.

Above 0.7 of the shin the male shin is wider than the statues, by 12 and
13 mm at 0.8 and 0.9, and that is the skeleton:

- On the outer side the head of the fibula reaches 53 mm from the shin line
  at 0.9. The outline, moved to the leg's line, would pass at 45 mm; the
  ring holds the bone and passes at 57 mm.
- On the inner side the statues are hollow under the knee: 44 mm from the
  shin line at the calf, 35 mm at 0.8, 49 mm at the knee. On this skeleton
  the knee end of the thigh bone reaches 55 mm, so the hollow would be
  20 mm deep under a bare knuckle. Ring 4 stands at 0.9 and not in the
  hollow, and the skin runs straight from the calf to the knee, up to
  10 mm outside the outline at 0.8.

In front and behind the top ring leaves the outline on purpose, by up to
22 mm at the back. What makes the statues deep there is the knee: the
kneecap and its tendon in front, the tendons of the thigh and the hollow of
the knee behind. These belong to the flesh of the knee and the thigh, which
does not exist yet; when it does, ring 5 and the lid are the place to join
it.

Weak places of the skin:

- The cuff and the foot are two skins that cross. The line where they cross
  shows as a crease, and where they meet at a small angle it wanders by a
  few mm. Points of the foot that stand 3 mm or more out of the cuff stay
  what they were, corners of the foot.
- A point of skin moves with one bone. With the foot pointed down the heel
  rises behind the leg and its top stands out behind the cuff as a wedge;
  with the foot raised the instep folds against the cuff.
- Six to eight corners make flat faces up to 60 mm wide.

To change the shin, change `plan.json` and run the second line again: more
points make a ring rounder, another ring follows the outline more closely
along the shin. A point costs about three links, and the tibia and the
fibula are full at 20 points each.

## The outline

`outline.json` holds, for the male and the female body, the distance of the
skin from the shin line in mm: at 49 heights (`levels`, from -0.10 to 1.10 of
the shin in steps of 0.025) and in 72 directions (`angles`, every 5 degrees:
0 is the front, 90 the inner side, 180 the back, 270 the outer side). The
shin line runs from the middle between the two ankle bumps to the middle of
the top of the tibia.

It is the mean of seven legs of four statues:

- male: the left leg of the Artemision Zeus (or Poseidon), the right leg of
  the Ares Borghese and the right leg of the Doryphoros;
- female: both legs of two of the three figures of the Three Graces. The two
  legs of a figure are averaged first.

`measure/` holds the scripts. They need Node and Python 3 with `numpy`,
`scipy`, `pillow` and `py7zr`. Run every line in the repository root:

```
mkdir -p tools/shin_flesh/measure/work
git fetch origin statues
git archive FETCH_HEAD statues | tar -x -C tools/shin_flesh/measure/work
python3 tools/shin_flesh/measure/scans.py
node tools/shin_flesh/measure/bones.js
python3 tools/shin_flesh/measure/fit.py
python3 tools/shin_flesh/measure/radii.py
python3 tools/shin_flesh/measure/mean.py
python3 tools/shin_flesh/measure/charts.py
```

Everything goes to `measure/work`, which Git ignores, except `outline.json`,
which `mean.py` writes. With `SHIN_WORK=/some/folder` set, the scripts use
that folder instead; unpack the scans there in that case. After a new run of
`fit.py` run `radii.py` again before `mean.py`.

| Step | What it does |
|---|---|
| `scans.py` | unpacks the scans of the four statues |
| `bones.js` | writes the tibia and the fibula of both bodies |
| `fit.py` | lays the two bones into every statue leg and writes the statue's skin in the measure of the body |
| `radii.py` | reads the skin of every fitted leg at 121 heights in 144 directions |
| `mean.py` | mends and averages the legs of each sex and writes `outline.json` |
| `charts.py` | draws the legs and their mean, as profiles and as cuts with the bones in them, to `work/out` |

`legs.json` lists the legs. For each: the statue, the sex, the side, the
height of a cut through the ankle and of a cut through the knee in the units
of the scan, a spot near the leg in each cut, and `front`, the way the toes
of that foot point. The middle of the leg's outline in the two cuts gives
the shin line. `sets` names the legs that count; the legs of one inner list
are averaged first. `bent` names the legs with a bent knee.

`fit.py` keeps the statue's own proportions. There is one scale for a leg:
the length of its shin, from the middle of the ankle cut to the middle of
the knee cut, is made the length of the body's shin. How thick the leg is
for its length is then the statue's and nothing else's. The bones are not
turned about the shin line either: their front is where the statue's toes
point. Only four things are free, a lean of the bones to the side and to
the front and a shift to the side and to the front, and they are set so
that the marks on the bones lie at a set depth under the statue's skin and
as little bone as possible comes nearer than 2 mm to it. The depths are
assumed: 3.5 mm on the inner face of the shin, 3 mm on the two ankle bumps,
7 and 8 mm on the inner and the outer side of the tibia's head, 6 mm under
the kneecap and 5 mm on the head of the fibula, and 1.4 times these for the
female body.

`mean.py` first mends each leg. Where a line from the shin line ran on into
another surface, the other calf or the thigh behind a bent knee, the
distance jumps by more than 8 mm from one direction to the next; the stretch
between two such jumps is filled in from its two ends. A leg with a bent
knee fades out of the mean toward the knee: at the back between 0.72 and
0.86 of the shin, elsewhere between 0.88 and 0.98. The mean is smoothed over
0.02 of the shin in height and 5 degrees in direction.

What the table shows, width across and depth front to back in mm:

| Height | 0.1 | 0.2 | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 | 0.8 | 0.9 | 1.0 |
|---|---|---|---|---|---|---|---|---|---|---|
| Male | 59 x 76 | 69 x 80 | 81 x 87 | 91 x 97 | 108 x 114 | 113 x 120 | 108 x 115 | 97 x 109 | 97 x 109 | 100 x 118 |
| Female | 64 x 73 | 70 x 67 | 76 x 70 | 86 x 79 | 100 x 91 | 110 x 103 | 115 x 107 | 115 x 104 | 110 x 99 | 104 x 100 |

The male calf is thickest at 0.6 of the shin and reaches 86 mm behind the
shin line there. The female calf is slim up to 0.4, thickest at 0.7 to 0.8
and reaches 76 mm behind the shin line. At 0.6 of the shin the three
male legs measure 112 to 115 mm across and 118 to 125 mm deep, the four
female ones 107 to 114 mm across and 98 to 107 mm deep.

Weak places of the table:

- The female half is one group of statues: four legs of two figures that
  stand close together and touch. Their bones fit less well, with up to
  6 mm of bone outside the skin against at most 3.6 mm for the male legs.
- The two cuts of a leg are set by eye on the scan, and the length between
  them is the scale: a shin read 5 % too long gives a leg 5 % too thin.
- The shins of the statues are not the skeleton's share of the body. With
  its shin made as long as the skeleton's, the Doryphoros stands about
  1.56 m tall, the Zeus 1.60 m in his stride, the Ares 1.67 m with his
  helmet, and the two Graces 1.66 and 1.78 m, against the skeleton's
  1.72 m. Brought to the skeleton's height instead, the male legs would be
  3 to 10 % thicker than in the table, one Grace's 4 % thicker and the
  other's 3 % thinner.
- The depths of the bones under the skin are assumed, not measured.
- The Ares has a ring carved around the ankle, which leaves a small bump in
  the male outline at 0.13 to 0.17 of the shin.

Legs that were measured and left out:

- the Venus Cesarini and the Allegory of Architecture: their lower legs are
  much heavier than the Graces', at 0.3 of the shin 76 to 102 mm across and
  88 to 108 mm deep against 70 to 82 mm and 64 to 77 mm;
- the Venus Callipyge: drapery;
- the Capitoline Venus and the Aphrodite of the Dresden-Capitoline type:
  the knee is bent by 25 to 35 degrees and the other leg and the thigh
  stand in the way;
- the right leg of the Zeus and the left leg of the Doryphoros: both
  stride, and the bones could not be laid into them;
- the third figure of the Three Graces: its legs run into those of its
  neighbours.

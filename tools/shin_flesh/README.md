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
file and writes to another. Run on a file that already has shins, it puts
new ones in their place and, with an unchanged plan, writes the same file
again. After a change to `plan.json` start from the feet alone, because the
last step also removes the points of the foot that the old shin hid.

1. **Rings.** The shin is six rings of points, listed under `rings` from the
   ankle up. `at` is the height of a ring as a part of the shin: 0 at the
   ankle, the middle between the two ankle bumps, and 1 at the top of the
   tibia. `points` is the number of points.

   | Ring | Height | Points | Place |
   |---|---|---|---|
   | 0 | 6 mm under the ends of both bones | 8 | around the ankle bumps |
   | 1 | 0.12 | 6 | the thinnest place above the ankle |
   | 2 | 0.36 | 6 | where the calf begins |
   | 3 | 0.58 | 8 | the calf |
   | 4 | 0.84 | 6 | under the knee, around the head of the fibula |
   | 5 | 1.006 | 6 | the top of the tibia, around the bones alone |

   Ring 0 lies in the plane through the lowest point of the tibia and the
   lowest point of the fibula (`"at": "tips"`), moved down by `below` mm, so
   the ends of both bones stay inside the skin when the foot is raised.

   A ring is made in two moves:

   - Its outline is read from `outline.json` at its height, in 144
     directions. Where a ring has `hold`, the outline is widened until it is
     `clear` mm off every bone point within `hold` mm of the ring's plane. A
     ring with `bones` takes nothing from the table: its outline is those
     bone points alone. Where a ring has `front`, the directions within
     `inside` degrees of straight ahead take their distance from the height
     `front.at` instead, fading back to the ring's own height by `outside`
     degrees: at ankle height the front of the outline is the instep, which
     the foot makes.
   - The corners are put on the tight wrap around the outline. Of all places
     they take those where no bone point that the ring holds comes out
     through a side, and among these the ones where the straight sides leave
     the wrap least: the sum of the fourth powers of the largest gap under
     each side is the smallest. Where six or eight corners cannot hold the
     bones, the wrap is grown about its centre in steps of 1 % until they
     can: by 0 to 4 % on rings 0 to 4, by 9 % (male) and 14 % (female) on
     the top ring.

   So the corners of a ring lie on the statue's outline, or a few percent
   outside it, and the flat skin between two corners lies inside it. The
   skin is never grown to make up for that.

2. **Settling.** The wall between two neighbouring rings is the tight wrap
   around their points. One at a time, every corner slides along the wrap of
   its ring to where less bone comes nearer than `clear` mm to the walls
   above and below it while the sides of the ring still follow the wrap,
   until no slide helps.

3. **Off the bones.** While a point of the tibia or the fibula is still less
   than `clear` mm under a wall, the corners of that wall move outward from
   the centre of their ring, the corner nearest to the bone point the most.
   That takes 25 moves on the male shin and 15 on the female one. The corner
   moved most is the one of ring 0 in front of the inner ankle bump: 6.1 mm
   on the male shin, 2.4 mm on the female one.

4. **Bones.** Of every ring, the half of the points nearest to the fibula is
   stored on the fibula and the other half on the tibia: 20 points on each
   bone. The two bones never move against each other, so this does not
   change the skin.

5. **Links.** Neighbouring rings are linked along the edges of the wrap
   around both. The top ring is closed by a lid (`cap`). Ring 0 is linked to
   the foot: one wrap around the ring and those points of the foot on the
   bones under `foot` that lie between 0.5 and `reach` mm under the ring's
   plane, of which only the faces between ring and foot are kept. After that
   foot and shin are one skin.

6. **Pruning.** `tools/foot_flesh/prune.js`, as for the feet, over the poses
   of the foot's plan and the twelve under `poses` here, each an ankle angle
   and a tilt of the foot in degrees.

| | Points | Links |
|---|---|---|
| Male foot alone | 143 | 485 |
| Male foot and shin before pruning | 183 | 608 |
| Male foot and shin | 181 | 605 |
| Female foot alone | 150 | 491 |
| Female foot and shin before pruning | 190 | 616 |
| Female foot and shin | 187 | 608 |

Of the 40 points of the shin 39 stay. The pruning takes one corner that
stands behind its two neighbours after those were moved off the bone: on the
male shin the front corner of ring 1, on the female shin a corner of ring 0
in front of the inner ankle bump. It also takes one point off the male ankle bone and
two off the female one, which the shin hides. Of the links that stay, 106
(male) or 107 (female) are within the shin and 14 run from ring 0 to the
foot.

Width across and depth front to back in mm, the skin against the statues:

| Height | Male skin | Male statues | Female skin | Female statues |
|---|---|---|---|---|
| 0.10 | 61 x 81 | 59 x 76 | 58 x 66 | 64 x 73 |
| 0.30 | 79 x 85 | 81 x 87 | 75 x 73 | 76 x 70 |
| 0.60 | 106 x 113 | 113 x 120 | 105 x 103 | 110 x 103 |
| 0.80 | 94 x 104 | 97 x 109 | 114 x 102 | 115 x 104 |
| 1.00 | 93 x 71 | 100 x 118 | 82 x 60 | 104 x 100 |

Between 0.05 and 0.8 of the shin the skin lies inside the outline at three
places out of four on the male shin and four out of five on the female one;
over all places it is 2.6 and 2.4 mm inside on average. It lies more than
4 mm outside at 7 % and 1 % of the places, and 6.9 mm at the most: on the
front edge and the inner face of the shin, where the tibia is right under
the skin and a corner stands out over it, and on the inner side at 0.78 of
the male shin, where the leg is hollow between two rings.

From ring 4 up the skin leaves the outline on purpose. The top ring goes
around the bones alone, because what makes the statues wide and deep there
is the knee: the kneecap and its tendon in front, the tendons of the thigh
and the hollow of the knee behind. These belong to the flesh of the knee and
the thigh, which does not exist yet; when it does, ring 5 and the lid are
the place to join it.

To change the shin, change `plan.json` and run the two lines again: more
points make a ring rounder, another ring follows the outline more closely
along the shin. A point costs about three links.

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
and reaches about 75 mm behind the shin line. At 0.6 of the shin the three
male legs measure 112 to 115 mm across and 118 to 125 mm deep, the four
female ones 107 to 114 mm across and 98 to 107 mm deep.

Weak places of the table:

- The female half is one group of statues: four legs of two figures that
  stand close together and touch. Their bones fit less well, with up to
  6 mm of bone outside the skin against at most 3.6 mm for the male legs.
- The two cuts of a leg are set by eye on the scan, and the length between
  them is the scale: a shin read 5 % too long gives a leg 5 % too thin. On
  the Doryphoros the kneecap seems to lie lower against the knee cut than
  on the skeleton; if that cut is too high, the male table is a little too
  thin, not too thick.
- The depths of the bones under the skin are assumed, not measured.
- The Ares has a ring carved around the ankle, which leaves a small bump in
  the male outline at 0.13 to 0.17 of the shin.

Legs that were measured and left out:

- the Venus Cesarini and the Allegory of Architecture: their lower legs are
  much heavier than all the others and partly under drapery;
- the Venus Callipyge: drapery;
- the Capitoline Venus and the Aphrodite of the Dresden-Capitoline type:
  the knee is bent by 25 to 35 degrees and the other leg and the thigh
  stand in the way;
- the right leg of the Zeus and the left leg of the Doryphoros: both
  stride, and the bones could not be laid into them;
- the third figure of the Three Graces: its legs run into those of its
  neighbours.

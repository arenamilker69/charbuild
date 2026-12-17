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
   | 1 | 0.14 | 6 | the thinnest place above the ankle |
   | 2 | 0.42 | 6 | the lower end of the calf |
   | 3 | 0.62 | 8 | the thickest place of the calf |
   | 4 | 0.88 | 6 | under the knee |
   | 5 | 1.02 | 6 | just above the top of the tibia |

   Ring 0 lies in the plane through the lowest point of the tibia and the
   lowest point of the fibula (`"at": "tips"`), moved down by `below` mm, so
   the ends of both bones stay inside the skin when the foot is raised.

   A ring is made in three moves:

   - Its outline is read from `outline.json` at its height, in 144
     directions. Where a ring has `hold`, the outline is widened until it is
     `clear` mm off every bone point within `hold` mm of the ring's plane;
     only ring 0 has it, for the ankle bumps. Where a ring has `front`, the
     directions within `inside` degrees of straight ahead take their distance
     from the height `front.at` instead, fading back to the ring's own height
     by `outside` degrees: at ankle height the front of the outline is the
     instep, which the foot makes.
   - The points are put on the tight wrap around the outline, where the
     straight sides between them leave it least: the sum of the fourth
     powers of the largest gap under each side is the smallest.
   - The polygon is grown about its centre until it has the area of the
     outline. Its corners then stand outside the outline and the middles of
     its sides inside.

2. **Off the bones.** The wall between two neighbouring rings is the tight
   wrap around their points. While a point of the tibia or the fibula is less
   than `clear` mm under a wall, the corners of that wall move outward from
   the centre of their ring, the corner nearest to the bone point the most.
   That takes 13 moves on the male shin and 8 on the female one; the corner
   moved most, 5.6 mm, is the one in front of the male inner ankle bump.

3. **Bones.** Of every ring, the half of the points nearest to the fibula is
   stored on the fibula and the other half on the tibia: 20 points on each
   bone. The two bones never move against each other, so this does not
   change the skin.

4. **Links.** Neighbouring rings are linked along the edges of the wrap
   around both. The top ring is closed by a lid (`cap`). Ring 0 is linked to
   the foot: one wrap around the ring and those points of the foot on the
   bones under `foot` that lie between 0.5 and `reach` mm under the ring's
   plane, of which only the faces between ring and foot are kept. After that
   foot and shin are one skin.

5. **Pruning.** `tools/foot_flesh/prune.js`, as for the feet, over the poses
   of the foot's plan and the twelve under `poses` here, each an ankle angle
   and a tilt of the foot in degrees.

| | Points | Links |
|---|---|---|
| Male foot alone | 143 | 485 |
| Male foot and shin before pruning | 183 | 611 |
| Male foot and shin | 182 | 604 |
| Female foot alone | 150 | 491 |
| Female foot and shin before pruning | 190 | 621 |
| Female foot and shin | 188 | 613 |

The 40 points of the shin all stay. The pruning takes one point off the male
ankle bone and two off the female one, which the shin hides, with 7 and 8
links. Of the links that stay, 109 are within the shin and 15 (male) or 17
(female) run from ring 0 to the foot.

Between the heights 0.12 and 0.99 the skin is on average 2.2 mm away from
the outline, and within 4 mm of it at 84 % of the places on the male shin
and 82 % on the female one. It is farthest out, by 8 to 10 mm, on the front
edge and the inner edge of the shin between two rings: there the tibia lies
right under the skin and the corners of the rings stand out over its flat
face.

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

It is the mean of nine legs of seven statues:

- male: the left leg of the Artemision Zeus (or Poseidon), the right leg of
  the Ares Borghese and the right leg of the Doryphoros;
- female: both legs of the Venus Cesarini, both legs of the Allegory of
  Architecture, and the right legs of the Capitoline Venus and of the
  Aphrodite of the Dresden-Capitoline type. These last two are copies of one
  figure and count as one.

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
that folder instead; unpack the scans there in that case.

| Step | What it does |
|---|---|
| `scans.py` | unpacks the scans of the seven statues |
| `bones.js` | writes the tibia and the fibula of both bodies |
| `fit.py` | lays the two bones into every statue leg and writes the statue's skin in the measure of the body |
| `radii.py` | reads the skin of every fitted leg at 121 heights in 144 directions |
| `mean.py` | mends and averages the legs of each sex and writes `outline.json` |
| `charts.py` | draws the legs and their mean, as profiles and as cuts with the bones in them, to `work/out` |

`legs.json` lists the legs. For each: the statue, the sex, the side, the
height of a cut through the ankle and of a cut through the knee in the units
of the scan, a spot near the leg in each cut, and the way the leg faces. The
middle of the leg's outline in the two cuts gives the first shin line. `sets`
names the legs that count; the legs of one inner list are averaged first, so
a statue with two legs weighs as much as a statue with one. `bent` names the
legs with a bent knee.

`fit.py` turns, shifts and scales the two bones, with one scale along the
shin and one across it, until the marks on the bones lie at a set depth
under the statue's skin and as little bone as possible comes nearer than
2 mm to it. The depths are assumed: 3.5 mm on the inner face of the shin,
3 mm on the two ankle bumps, 7 and 8 mm on the inner and the outer side of
the tibia's head, 6 mm under the kneecap and 5 mm on the head of the fibula,
and 1.4 times these for the female body.

`mean.py` first mends each leg. Where a line from the shin line ran on into
another surface, the other calf or the thigh behind a bent knee, the
distance jumps by more than 8 mm from one direction to the next; the stretch
between two such jumps is filled in from its two ends. A leg with a bent
knee fades out of the mean toward the knee: at the back between 0.72 and
0.86 of the shin, elsewhere between 0.88 and 0.98. The mean is smoothed over
0.02 of the shin in height and 5 degrees in direction.

What the cuts show: the inner face of the tibia lies 2 to 5 mm under the
skin from 0.12 to 0.70 of the shin, the fibula lies deep at the outer back,
and the calf bulges to the back and outward, farthest at about 0.6 of the
shin: 85 mm from the shin line on both bodies.

Weak places of the table:

- Three male and four female statues are few, and two of the female ones
  are copies of one figure. The back of the female calf differs most
  between the legs: 66 to 96 mm at 0.6 of the shin.
- Three of the female legs are a free leg or stand against a support, and
  their bones fit less well: up to 3 mm of bone outside the skin, against
  less than 1 mm for the other six.
- The Ares has a ring carved around the ankle, which leaves a small bump in
  the male outline at 0.13 to 0.17 of the shin.
- The right leg of the Zeus and the left leg of the Doryphoros are in
  `legs.json` and not under `sets`: both stride, and the bones could not be
  laid into them.

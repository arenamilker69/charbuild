# Shin flesh tools

How the flesh on the shins, the ankles and the heels in `standard_flesh.json`
is made, and how the shape of the shin was measured on the statues. The app
does not need this folder to run.

## The flesh

`plan.json` is the recipe and `outline.json` the shape of the shin it aims
at. Run

```
node tools/shin_flesh/shin.js
```

It makes the leg of both bodies up to the knee, the foot included, and writes
`standard_flesh.json` in the repository root, or the file given as argument,
with nothing else in it. The file in the repository is written by
`tools/thigh_flesh/thigh.js`, which builds foot and shin with this tool and
adds knee, thigh and hips, and by `tools/hand_flesh/hand.js`, which adds the
hands.
It reads no flesh file: the foot comes from `shapes.json` and `plan.json` in
`tools/foot_flesh`. A run takes about two and a half minutes: more than one
tuning the ankle skin, the rest pruning.
`KEEP=1 node tools/shin_flesh/shin.js trial.json` leaves the pruning out;
`SHOW=1` also lists the marks of the ankle skin before and after tuning, its
sharpest folds in every pose and its faces. With an unchanged plan the same
file comes out again.

Places are given in mm to the inner side, up and forward from the ankle, the
middle between the two ankle bumps. Heights are also given as parts of the
shin: 0 at the ankle and 1 at the top of the tibia.

1. **The leg's line.** The line from the ankle to the top of the tibia is
   the shin line, around which the statues were measured. The outline is not
   laid around it, though, but around the leg's line: from the ankle to the
   middle of the knee end of the thigh bone (`knee`). At the knee that is
   11.1 mm to the inner side of the shin line on the male body and 1.4 mm on
   the female one, and in proportion less further down. On the male skeleton
   the head of the tibia reaches 8 mm further out than the thigh bone above
   it and the head of the fibula 21 mm; skin laid around the shin line sits
   to the outside of the knee that one sees.

2. **Rings.** The shin is five rings of points, listed under `rings` from
   the ankle up. `at` is the height, `points` the number of points.

   | Ring | Height | Points | Place |
   |---|---|---|---|
   | 0 | 0.15 | 6 | above the ankle |
   | 1 | 0.32 | 6 | where the calf begins |
   | 2 | 0.58 | 8 | the calf |
   | 3 | 0.90 | 6 | the head of the fibula |
   | 4 | 1.006 | 6 | the knee |

   A ring is made in two moves:

   - Its outline is read from `outline.json` at its height, in 144
     directions, and moved sideways to the leg's line. It is widened until
     it is `clear` mm off every bone point within `hold` mm of the ring's
     plane. A ring with `bones` takes its outline from the bone points, with
     `knee` from those of the thigh bone's end too, and from the table only
     within `sides` degrees of straight sideways. So the top ring is as wide
     as the statues' knee and as the bones, 108 mm on the male and 101 mm on
     the female body, and stays at the bones in front and behind, 82 and
     73 mm deep.
   - The corners are put on the tight wrap around the outline. Of all places
     they take those where no bone point that the ring holds comes out
     through a side, and among these the ones where the straight sides leave
     the wrap least: the sum of the fourth powers of the largest gap under
     each side is the smallest. Where the corners cannot hold the bones, the
     wrap is grown about its centre in steps of 1 % until they can.

   So the corners of a ring lie on the statues' outline, or a few percent
   outside it, and the flat skin between two corners lies inside it.

3. **Off the bones.** The wall between two neighbouring rings is the tight
   wrap around their points. While a point of the tibia or the fibula is
   less than `clear` mm under a wall, the corners of that wall move outward
   from the centre of their ring, the corner nearest to the bone point the
   most. That takes 8 moves on the male shin, the largest 1.5 mm, and 5 on
   the female one, the largest 0.9 mm. Of every ring, the half of the points
   nearest to the fibula is stored on the fibula and the rest on the tibia.
   The two bones never move against each other, so the split does not change
   the skin.

4. **The form** (`form`). Under ring 0 the skin has no rings. It follows one
   smooth form of the ankle and the heel, made of cells of `cell` mm from
   the sole to `top` mm above the ankle and `ahead` mm in front of it. The
   form is all of this together:

   - The statues' outline, as far down as it can be used (`table`). Within
     `inside` degrees of straight ahead it is used above the height `above`
     only: under it the table's front is the statues' instep, which stands
     13 to 17 mm above the instep bones of these skeletons. From `outside`
     degrees on, towards the back, it is used down to its lowest height,
     -0.10. In between the lower end rises evenly.
   - Every cell within `pads` mm of the surface of a bone: 2.5 mm around the
     tibia, the fibula, the ankle bone and the heel bone, 1 mm around the
     midfoot bones.
   - The inside of the foot's `front` wrap (`wraps`), so the form runs into
     the front of the foot without a step.
   - The heel (`heel`): the tight wrap around the heel bone grown by `pad`
     mm, with the table's lowest outline carried down behind it to the sole.
     Its corners are rounded as by a ball of `round` mm. The front of the
     foot plan's `heel` wrap is added, from twice `round` mm ahead of the
     heel bone's back end on: it fills the sole between heel and forefoot.
   - What a ball cannot reach from outside (`fill`): a ball of 45 mm above
     50 mm under the ankle, which closes the hollows beside the tendon and
     under the ankle bumps, and a ball of 12 mm everywhere above the sole.

   The edge of the form is then smoothed over `blur` mm.

5. **The cut** (`ankle`). The front of the foot keeps its own skin, the
   `front` wrap of the foot plan (`cut`). The ankle skin takes over at a
   plane across the foot: the first one, `from` to `to` mm ahead of the
   ankle, that has no point of the wrap within `bare` mm in front of it and
   where the form stands out of the wrap by less than `flush` mm all round.
   That is 55 mm ahead of the ankle on the male foot and 58 mm on the female
   one. The corners of the wrap's outline in that plane become new points,
   each on the nearest bone, all but those that leave the line between their
   neighbours by less than `flat` mm. Two corners less than `apart` mm from
   each other then become one, where the two sides of the outline that lead
   to them cross. They stay two if the outline turns by more than `turn`
   degrees between those sides, if the crossing lies more than `apart` mm
   from either of them, or when only four corners are left. That leaves 7
   corners on the male foot and 8 on the female one.

   A mark with `rim` (step 6) lies on the rim too. That is the instep, 12 mm
   behind the plane on the male foot and 6 mm on the female one. A tight
   wrap is laid around the points of the foot's wrap ahead of the plane, the
   corners and the instep, and a corner this wrap does not need is left out:
   on both feet the one on the middle cuneiform, 15 and 9 mm from the
   instep. So the rim has 7 points on the male foot and 8 on the female one,
   the instep among them.

   The foot's wrap loses its points behind the plane and is made again with
   the points of the rim. Of its links between two points of the rim only
   those between neighbours are kept, and the run stops with an error if two
   neighbours are not linked. The `heel` and `ankle` parts of the foot plan
   are not made (`replaces`).

6. **The ankle skin** (`marks`). Between ring 0 and the rim the skin is held
   by 19 points with names, the marks; the twentieth mark is the instep on
   the rim. A mark names the `bone` it moves with and, under `male` and
   `female`, where it starts on that body: three numbers. The first two give
   a direction in degrees, seen from the middle of the ankle bone
   (`centre`): the turn (0 in front, 90 on the inner side, 180 behind, 270
   on the outer side) and the drop below level. The mark sits where the line
   in that direction leaves the form, and the third number moves it outward
   along that line, in mm. The starts are the places where the tuning of an
   earlier run ended; this run tunes on from there. A mark with `rim` is not
   tuned and stays where it starts.

   | Bone | Marks |
   |---|---|
   | Tibia | shin front, shin outer front, inner ankle, inner ankle front |
   | Fibula | outer ankle |
   | Navicular | instep, inner foot |
   | Cuboid | outer instep |
   | Fifth metatarsal | outer foot |
   | Heel bone | heel back outer, heel back inner, heel low, heel under, heel outer back, heel inner back, heel outer, heel inner, sole back, sole outer, sole inner |

   The points of ring 0 stay on the tibia and the fibula, and a corner of the
   rim moves with the nearest of the `bones`. The skin is the tight wrap
   around the directions of all these points as seen from the middle of the
   ankle bone, so it cannot fold at rest. The wrap's faces across ring 0 and
   across the rim are left out.

7. **Tuning** (`tune`). A point of skin moves with one bone, so the skin
   folds when the ankle bends. The marks are moved and links are turned
   until one sum is as small as it gets. It is taken over the rest pose and
   the twelve `poses`, each an ankle angle and a tilt of the foot in
   degrees, the rest pose counting `rest` times:

   - Folds: for every link between two faces, the angle between them,
     divided by `soft` degrees, to the power `power`.
   - Tips: for every mark, what the corners of the faces around it lack of
     a full turn, divided by `sharp` degrees, squared. A mark that stands
     out of the skin as a spike lacks much.
   - Bare bone, times `cover`: for every bone point less than `watch` mm
     under the skin, the square of what it lacks of `clear` mm of skin, in
     mm.
   - The form, times `form`: along `rays` lines from the middle of the
     ankle bone, the mean square of the distance between the flat skin and
     the form, counted in `near` mm.

   One mark at a time tries a step in its turn, in its drop and 1 mm out of
   the form or into it, and keeps the step if the sum falls. The steps are
   of `steps` degrees, one size after the other, each for at most `rounds`
   rounds through all marks. A mark stays within `roam` degrees of where it
   started, between the two numbers of `out` in mm off the form, `margin` mm
   under ring 0 and behind the cut, and the faces around it must keep facing
   outward. After every round each link between two faces is tried the other
   way across those two faces and stays so if the sum falls; the links along
   ring 0 and along the rim are not turned.

   Last, points are moved outward from the middle of the ankle bone until
   every bone point under ring 0 and behind the cut has `clear` mm of skin
   over it in every pose. The run stops with an error if a point would have
   to move more than `lift` mm, or if three points of the ankle skin are
   linked without being a face: the page would draw them as one.

8. **Links.** The ankle skin is linked along the sides of its faces,
   neighbouring rings along the edges of the wrap around both, and the top
   ring is closed by a lid (`cap`).

9. **Pruning.** `tools/foot_flesh/prune.js`, as for the feet, over the poses
   of the foot's plan and the twelve of this one. The run stops if a bone
   then carries more than `most` points.

| | Male | Female |
|---|---|---|
| Points of the toes and the front of the foot | 123 | 121 |
| Points of the five rings | 32 | 32 |
| Points on the rim, the instep among them | 7 | 8 |
| Marks between ring 0 and the rim | 19 | 19 |
| Faces of the ankle skin | 51 | 52 |
| Rounds of tuning, links turned | 16, 15 | 18, 14 |
| Sharpest fold at rest, degrees | 46 | 49 |
| Sharpest fold in a pose, degrees | 57 | 53 |
| Flat skin off the form, root mean square in mm | 4.4 | 2.8 |
| Points moved outward, the furthest in mm | 11, 1.1 | 11, 1.2 |
| All points and links | 181, 624 | 180, 591 |
| Points and links after pruning | 175, 577 | 179, 570 |

The pruning takes points from the toes only, 6 on the male foot and one on
the female one. Points on each bone in the file:

| Bones | Male | Female |
|---|---|---|
| Toe bones | 106 | 111 |
| Metatarsals | 12 | 11 |
| Sesamoids | 2 | 3 |
| Cuneiforms | 4 | 3 |
| Navicular | 2 | 2 |
| Cuboid | 1 | 1 |
| Heel bone | 11 | 11 |
| Ankle bone | 0 | 0 |
| Tibia | 20 | 20 |
| Fibula | 17 | 17 |

The tibia is full: 16 points of the rings and 4 marks.

Width across and depth front to back in mm, the skin against the statues:

| Height | Male skin | Male statues | Female skin | Female statues |
|---|---|---|---|---|
| 0.10 | 66 x 83 | 59 x 76 | 64 x 73 | 64 x 73 |
| 0.20 | 65 x 78 | 69 x 80 | 66 x 70 | 70 x 67 |
| 0.30 | 79 x 82 | 81 x 87 | 73 x 75 | 76 x 70 |
| 0.45 | 95 x 100 | 99 x 106 | 91 x 90 | 93 x 85 |
| 0.60 | 108 x 116 | 113 x 120 | 109 x 104 | 110 x 103 |
| 0.80 | 109 x 113 | 97 x 109 | 112 x 98 | 115 x 104 |
| 0.90 | 110 x 111 | 97 x 109 | 113 x 95 | 110 x 99 |
| 1.00 | 108 x 82 | 100 x 118 | 101 x 73 | 104 x 100 |

Above 0.7 of the shin the male shin is wider than the statues, by 12 and
13 mm at 0.8 and 0.9, and that is the skeleton:

- On the outer side the head of the fibula reaches 53 mm from the shin line
  at 0.9. The outline, moved to the leg's line, would pass at 45 mm; the
  ring holds the bone and passes at 57 mm.
- On the inner side the statues are hollow under the knee: 44 mm from the
  shin line at the calf, 35 mm at 0.8, 49 mm at the knee. On this skeleton
  the knee end of the thigh bone reaches 55 mm, so the hollow would be
  20 mm deep under a bare knuckle. Ring 3 stands at 0.9 and not in the
  hollow, and the skin runs straight from the calf to the knee, up to
  10 mm outside the outline at 0.8.

In front and behind the top ring leaves the outline on purpose, by up to
22 mm at the back. What makes the statues deep there is the knee: the
kneecap and its tendon in front, the tendons of the thigh and the hollow of
the knee behind. These belong to the flesh of the knee and the thigh.
`tools/thigh_flesh` joins it here: it puts a ring of 10 points at 0.95 in the
place of ring 4 and leaves the lid out.

Weak places of the skin:

- The skin is flat between its points, and 19 marks are few: around the
  ankle and the heel the faces are 20 to 60 mm wide. The outline has
  corners, most of all at the heel, which from the side is three or four
  straight pieces, at the outer ankle bump and across the front of the
  ankle, and face edges show in slanting light. Between two rings the faces
  are up to 60 mm wide and the shin runs straight from ring to ring.
- Each ankle bump is one mark over the bone under 2.5 mm of padding.
- With the foot pointed down the heel rises behind the leg. The skin runs
  in one straight line from the calf to the heel and the heel stands out
  behind it as a corner; nothing folds in between, but the hollow beside
  the heel cord is not there. With the foot raised one crease runs across
  the front of the ankle, through the instep. No fold of the ankle skin is
  sharper than 57 degrees in the twelve poses.
- The folds across ring 0 and across the rim are not in the sum of step 7.
  The sharpest lies on the male foot between the instep and the next point
  of the rim on the inner side: 41 degrees at rest and up to 44 in the
  poses. On the female foot none is sharper than 31 degrees.
- At 0.10 of the shin the male ankle is 66 mm wide, 7 mm more than the
  statues: the skin runs straight from ring 0 to the marks on the two ankle
  bumps, and the mark on the inner bump ends 8 mm outside the form, as far
  as `out` allows.
- Below the ankle the form is not the statues' foot but the bones with
  padding: the statues' feet do not fit these skeletons.

To change the leg, change `plan.json` and run again. A mark can be moved,
taken out or added under `marks`. More marks make the ankle rounder but give
it more places to fold when it bends, and the tibia has no room for another
one. A larger `apart` leaves fewer points on the rim. A larger `power` makes
the sharpest folds count more against the many soft ones. A smaller `soft`
or `sharp` trades closeness to the form for softer folds and blunter marks.
Another ring follows the outline more closely along the shin, but its points
on the tibia and the fibula are then missing at the ankle. Larger `pads`
make the ankle fuller, a larger `round` a rounder heel.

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

# Hand flesh tools

How the flesh on the hands in `standard_flesh.json` is made. The app does not
need this folder to run.

## The flesh

The wrist bones get one **Auto-shape** each and keep it whole. The
metacarpals and the bones of the fingers and of the thumb get their points
from `tools/digit_flesh`: rings around the finger at the joints, the knuckle
among them, a tip, and the ball of the thumb. Of their Auto-shapes only the
points of metacarpals 2 to 5 near the wrist stay. Links are only added,
between neighbouring shapes. Statues tell how much flesh there is.
`plan.json` is the recipe. Five steps:

1. **Statues.** `measure/` measures an open hand on a statue for each body
   and writes `outline.json`: how wide and deep each finger is along its
   length and how thick the palm is. See "The statues" below.
2. **Flesh %.** Run

   ```
   node tools/hand_flesh/percent.js
   ```

   It takes four to five minutes. For every bone under `shapes` in `plan.json`
   it makes the Auto-shape with the listed **Points** at **Flesh %** 0, finds
   the Flesh % at which the shape is as big as the statue says, and writes
   that number into `plan.json`. `shapes` is a list for each body:
   bone, Points, Flesh %. Points are 8 on a wrist bone, 10 on metacarpals 2
   to 5 and 16 on every bone of a finger or of the thumb: 344 points a body.
   - **Fingers and thumb**, 15 bones. The shape at 0 % is cut across at the
     middle of its bone. The statue's finger is cut at the same share of
     its free length, from the fingertip to the web; on the model that
     length counts `skin` mm of flesh over the tip of the bone and ends
     halfway along the first finger bone. Flesh % is the growth that gives
     the shape's cut the area of the statue's cut, never less than 0. The
     thumb's metacarpal lies inside the hand; it is compared with the
     statue's thumb at its web. An end bone gets no more Flesh % than lets
     its shape reach `tip` mm past the tip of the bone. That holds back the
     thumb and the index finger of the male hand (40 for 59, 51 for 94) and
     the index and the little finger of the female hand (47 for 56, 69 for
     76).
   - **Palm**, the eight wrist bones and metacarpals 2 to 5. They move
     together. One tight wrap around their twelve shapes is measured as the
     statue's palm was: on eight rows (`rows`) from the wrist line, at the
     end of the radius, to 0.7 of the way to the webs, and on five lines,
     one through each finger web and one near the edge on the little
     finger's side. Wanted on each spot: the back of the hand as far below
     the highest bone point of that row, `band` mm to either side of it
     along the hand, as the statue's back lies below its own highest point,
     and the palm side below it by the statue's thickness. Wanted on each
     row: the little finger's edge as far outside as on the statue. Bone
     after bone tries every Flesh % under `steps`, and the one with the
     smallest sum of squared errors in mm stays, until no bone changes.
     `weight` times the square of each Flesh % is added to the sum, so a
     bone that changes nothing stays at 0. A row the wrap does not reach
     counts as `miss` mm off in every number. The line near the thumb's
     edge is left out: on the statue the ball of the thumb lies there, on
     the model that is the shape of the thumb's metacarpal.

   The numbers it found:

   | | Male, Zeus or Poseidon | Female, Venus Cesarini |
   |---|---|---|
   | Thumb: metacarpal, first, end bone | 14, 52, 40 | 0, 0, 0 |
   | Index: first, middle, end bone | 20, 32, 51 | 0, 24, 47 |
   | Middle finger | 35, 31, 41 | 14, 22, 27 |
   | Ring finger | 30, 30, 39 | 36, 32, 64 |
   | Little finger | 3, 17, 25 | 26, 86, 69 |
   | Palm | pisiform 40, trapezium 120, metacarpal 5 5, the other nine 0 | scaphoid 50, the other eleven 0 |

   The Flesh % of the thumb and the fingers do not show in the standard
   flesh: step 4 replaces the shapes of those 15 bones. Of metacarpals 2 to 5
   the half toward the wrist stays, with its Flesh %.

3. **Shapes.** Run

   ```
   node tools/hand_flesh/shapes.js
   ```

   It makes one Auto-shape for every bone under `shapes`, with the listed
   Points and Flesh %, for both bodies, and writes `shapes.json`. It runs the
   page's own code, so the file holds what the page gives: select the bone,
   open the Flesh popup (`B`), set **Points** and **Flesh %**, press **Add
   shape**, and at the end **Save flesh JSON**. It takes four to five
   minutes.
4. **Fingers.** Run

   ```
   node tools/digit_flesh/digits.js
   ```

   In `shapes.json` it replaces the shapes of the 14 bones of the fingers and
   the thumb and of the thumb's metacarpal by its own: 16 points a bone as
   before, in two rings at the joints, with a tip on the end bone, sized by
   the same statues; on the thumb's metacarpal a ring around the knuckle and
   one for the ball of the thumb. Of metacarpals 2 to 5 it keeps the points
   in the half toward the wrist, 4 to 7 of 10, and puts a ring of 8 around
   the knuckle in place of the others: 355 points on the male hand and 353
   on the female one. It also writes the links at the joints of each finger,
   from the metacarpal on, and the webs between the roots of neighbouring
   fingers. `tools/digit_flesh/README.md` tells how. It takes 20 seconds and
   does the same for the toes in `tools/foot_flesh/shapes.json`.
5. **Links.** Run

   ```
   node tools/hand_flesh/hand.js
   ```

   It puts the right hand of both bodies, which the page draws on both
   sides, into `standard_flesh.json` in the repository root, or into the
   file given as argument. Flesh on the hand bones in that file is replaced,
   flesh on other bones stays as it is and the hand goes after it. A run
   takes a few seconds. With unchanged `shapes.json` the same file comes out
   again.

   Every bone keeps all the points and all the links it has in
   `shapes.json`. The run stops if a shape is not named under `links`.
   `whole.js` of `tools/foot_flesh` only adds links, as `links` in
   `plan.json` says:

   - `joined`: the bones of each finger and of the thumb, from the
     metacarpal on. Their joints are linked in `shapes.json` already, by
     step 4; nothing is added there.
   - `web`: two more points, which `hand.js` makes on each run and binds to
     the index finger's metacarpal. They stand off its thumb side, where the
     web of the thumb leaves the palm. Seen from that bone, the knuckle of
     the thumb at rest lies beside it and toward the palm side; the two
     points lie at `toward` (0.83) of that distance, at the same place
     along the bone, `apart` (12) mm from each other, one nearer the palm
     side and one nearer the back. That is 39 mm from the wrist end of the
     bone and 20 mm beside its line on the male hand, 38 and 15 mm on the
     female one. Under `around` they are named `web`.
   - `around`: lists of bones that get one tight wrap of links around all
     their points. A point inside the wrap gets no new link and keeps those
     of its own shape. The first list is the eight wrist bones, metacarpals
     2 to 5 and the web points. They do not move against each other; the
     wrap closes the hollows between their shapes and is the palm and the
     back of the hand, up to the knuckle rings. Their under points lie on
     it; their top points are named under `free`, see below. The second
     list is the thumb's metacarpal, the scaphoid, the trapezium, the
     trapezoid and the web points, with the thumb's base joint as `joint`.
     A list with a joint is wrapped once for every way of setting each of
     the joint's three turns to one end, to rest or to the other end: 27
     poses, the rest pose among them, and the links of all 27 wraps are
     kept. So in each of these poses the ball of the thumb and its web are
     closed skin, from the wrist to the knuckle of the thumb and to the web
     points on the edge of the palm. In the poses between, the skin there
     stays inside the tight wrap around these points.

     Before, the second wrap was laid at rest only and went around the whole
     shape of the index finger's metacarpal, its knuckle ring too. At rest
     the thumb lies along the index finger. With the thumb spread, the links
     from the thumb's knuckle to the index finger's knuckle held a flat
     sheet of skin between the two, as far out as the knuckles: a thumbs up
     looked like a mitten.
   - `between`: pairs of neighbouring bones that get a short band of links
     around the joint between them, one tight wrap around the points of the
     two shapes that face each other. The hand has none now: the rings at
     the knuckles took the place of the bands.
   - `free`: names of points that no wrap takes in. `digits.js` gives the
     two top points of the knuckle ring of each of the four fingers the
     name `knuckle` in `shapes.json`. They stand 3 to 6 mm above the wrap
     and keep the links of their own finger only: on the back of the hand
     each finger runs on as a ridge, with a hollow between two knuckles.
     Inside the one wrap they lay on it, and the back of the hand was a
     flat plate as far as the fingers.

   Nothing is taken out: each hand has the points of its 27 shapes, 355 on
   the male hand and 353 on the female one, the two web points, the links
   of `shapes.json`, 1074 and 1070, and 158 added links on the male hand,
   168 on the female one. The links in `shapes.json` join neighbouring
   fingers at their roots.
   When a joint bends, the links around it are stretched, at a knuckle also
   the web to the neighbours.

The hands this folder made first were removed. Their links were wraps
around whole groups of bones: one around the palm and the bases of all
fingers, one around each two bones of a finger. Those wraps left out 73
Auto-shape points on the male hand and 70 on the female one, and a bent
finger pulled a web of skin behind it. On the male hand their longest link
between two bones that move against each other was 105 mm at rest and 115 mm
in a pose. Now the longest are those of the thumb: from the wrist bones to
the knuckle of the thumb, 87 mm at rest and 91 mm in a pose on the male
hand, 95 and 100 mm on the female one, and from the web points to the
thumb's metacarpal, up to 51 mm at rest and 71 mm in a pose on the male
hand, 48 and 66 mm on the female one. Between two fingers the links of
the web are 6 to 18 mm long at rest and up to 49 mm with one of the two
fingers bent 90 degrees at the knuckle.

Looked at on the page, both bodies: the open hand from the palm, the back
and the thumb's side, one finger bent alone, a pointing hand, a fist, the
thumb spread, a thumbs up and the thumb turned to the ends of its base
joint. Counted for 153 poses of each hand and 63 more of the thumb: no bone
point can be seen from outside through the faces the page draws, and no link
of a finger has fewer than two faces. `tools/digit_flesh/README.md` lists
the poses.

What is still wrong:

- A finger is a tube with eight flat sides, without nail, creases or a bulge
  between the joints, and the knuckle of a joint bent far is one sharp
  corner.
- A finger bent alone pulls the webs to its neighbours behind it, as flat
  sheets that reach halfway along its first bone.
- Under the finger roots the palm ends in flat panels, and the line where
  the fingers leave it steps back from finger to finger. On the back the
  fingers run on as flat wedges with sharp edges, nearly to the wrist; a
  real hand has round knuckles and only faint lines behind them.
- At rest the roots of neighbouring fingers run into each other by up to 3.0
  mm on the male hand and 5.4 mm on the female one.
- The ball of the thumb and its web have flat faces. With the thumb spread
  they meet the edge of the palm in a corner, where a real hand has a
  hollow arc of skin, and the ball is a flat plate from the knuckle of the
  thumb to the wrist, no thicker than the thumb, not a round mound. Between
  the 27 poses of the wrap the skin there can fold inward. At rest and in a
  fist a groove runs between the thumb and the palm as far as the wrist.
- The palm has flat faces: no hollow, no folds. The flesh ends flat and
  square at the wrist; the forearm has none.
- The palm meets the statue's thickness only roughly. On the male hand it
  is within 6 mm on most spots, 12 mm too thin at the wrist line under the
  little finger and 9 mm too thick before its knuckle. Under the knuckles it
  is as thin as the bones.
- The statues' hands have other proportions than the skeletons'. The female
  skeleton has a long, narrow hand, and the wrist bones alone are deeper
  than the statue's palm is thick: there the palm is up to 11 mm thicker
  than measured.
- On the male hand the ring finger and the little finger of the statue are
  short and partly lost in scan noise; their numbers are less sure.

## The statues

`outline.json` holds for each body, in mm:

- `units per metre`: the scale of the scan.
- `hand`, `span`, `wrist`: the length from the wrist line to the tip of the
  middle finger, the distance from the web of the index finger to the web of
  the little finger, and the width and thickness at the wrist line.
- `digits`: for thumb and fingers the `free` length from the tip to the web
  and, at the shares `f` of it (0 the tip, 1 the web), the `width` and the
  `depth` of the cut across.
- `palm`: tables with a row for each `u` from 0, the wrist line, to 1, the
  line of the webs, and six numbers a row: near the edge on the thumb's side
  (`edge` of the width inside it), on the lines through the webs of the
  index, middle, ring and little finger (`webs` says where they lie across
  the hand), and near the edge on the little finger's side. `top` is how far
  the back of the hand lies below its highest point in that row, `thick` the
  thickness there, and `out` how far the two edges lie outside the outer
  lines.

The male hand is the flat, open hand of the stretched arm of the Artemision
Zeus (or Poseidon), the female one the lower hand of the Venus Cesarini,
open, with straight fingers. Other statues were looked at and not used: the
hands of the Doryphoros, the Ares Borghese and the Borghese Gladiator are
closed or half closed, the Boxer at Rest wears thongs. The raised hand of
the Sabine woman is open, but its fingers are bent.

`measure/` holds the scripts. They use the scans, the work folder and some
scripts of `tools/shin_flesh/measure`; run its `scans.py` first as its README
says. Then, in the repository root:

```
node tools/hand_flesh/measure/bones.js
python3 tools/hand_flesh/measure/measure.py
```

| Step | What it does |
|---|---|
| `bones.js` | writes the lengths of the model's hands: hand, span of the webs, free and whole length of thumb and fingers, with `skin` mm of flesh over each fingertip |
| `measure.py` | measures both hands, writes `outline.json` and a picture of each hand with its lines into the work folder; with one name from `hands.json` it measures that hand alone and writes no table |

`hands.json` says where each hand is: the statue, a `centre` and a `radius`
in scan units around the hand, a `seed` point on it when other parts of the
statue lie within the radius, the direction `along` the hand and the
`normal` of its back, the `wrist` line as a distance along the hand, and for
thumb and fingers a rough tip and base, both set by eye. `maps.py` cuts the
hand out, lays it flat and makes two height maps, of the back and of the
palm side. `measure.py` then

- finds the middle line of each finger between its two sides and follows it
  from the tip in steps, cutting the finger across; where a cut grows by
  more than 1.4 times, the finger has run into its neighbour or into the
  hand: that is the web;
- turns the hand so that the four fingers lie level (15 degrees on the Zeus,
  26 on the Venus) and measures again;
- cuts the thumb away, along its line and as far into the hand as the
  model's thumb reaches, and reads the palm tables from the two maps; spots
  without a map are filled from their neighbours along the hand; under the
  thumb's side the thickness is not more than under the ring finger, so the
  ball of the thumb is not counted twice;
- sets the scale (`scale`: `knuckles`) so that the statue's webs are as far
  apart as the model's: 79.36 scan units a metre for the Zeus, 89.36 for the
  Venus. With that scale the fingers lie side by side on the model as on the
  statue. The Zeus' shin gave nearly the same scale, 79.85. The Venus' shin
  gave 79.86 and her body height 68.35: by those her fingers would be 1.12
  and 1.31 times thicker, too thick for the narrow hand of the female
  skeleton.

# Hand flesh tools

How the flesh on the hands in `standard_flesh.json` is made. The app does not
need this folder to run.

## The flesh

The hands follow the recipe of the toes in `tools/foot_flesh`: every bone
gets one **Auto-shape**, then links join the shapes. Statues tell how much
flesh each shape gets. `plan.json` is the whole recipe. Four steps:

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

3. **Shapes.** Run

   ```
   node tools/hand_flesh/shapes.js
   ```

   It makes one Auto-shape for every bone under `shapes`, with the listed
   Points and Flesh %, for both bodies, and writes `shapes.json`. It runs the
   page's own code, so the file holds what the page gives: select the bone,
   open the Flesh popup (`B`), set **Points** and **Flesh %**, press **Add
   shape**, and at the end **Save flesh JSON**. It takes four to five
   minutes. Nothing else places points and no point is moved afterwards.
4. **Links.** Run

   ```
   node tools/hand_flesh/hand.js
   ```

   It makes the links of the right hand of both bodies, which the page draws
   on both sides, and puts the hand into `standard_flesh.json` in the
   repository root, or into the file given as argument. Flesh on the hand
   bones in that file is replaced, flesh on other bones stays as it is and
   the hand goes after it. A run takes a few seconds. With unchanged
   `shapes.json` the same file comes out again. `join.js` of
   `tools/foot_flesh` makes the links from the points alone:

   - `parts`, in order. `palm` is one tight wrap of links around the points
     of the wrist bones and metacarpals 2 to 5; every point on the outside
     of the wrap is kept. `fingers` adds a second wrap around it and the
     base of every finger and of the thumb: the points of the first bone's
     shape that face the hand. `thumb base` is the thumb's metacarpal. It
     moves against the palm, and `tent` ties it down: one wrap around its
     points and the palm's, of which only the faces that touch the thumb's
     bone are kept. That is the skin between thumb and palm.
   - `fingers`: every bone of a finger and of the thumb keeps the links of
     its own shape, and each two neighbouring bones get one wrap around both
     shapes. At rest the wrap hides the step between the two; when the joint
     bends, the bones' own shapes come out of it and keep the joint closed.

   No link is taken out afterwards. The pruning of the legs was tried on a
   trial build: it removed a tenth of the links, all of them inside the
   shape of a finger bone, and in a full fist one removed triangle of the
   female hand showed. So every bone keeps its whole shape. A point no link
   uses is dropped: 271 of the 344 points and 990 links are left on the male
   hand, 274 points and 1000 links on the female one.

Checked on both bodies in 42 poses of the thumb and the fingers, 12 set ones
such as rest, fist and spread and 30 random ones, from 60 directions: no
point of a hand bone can be seen from outside.

What is still wrong:

- The hand is angular. A finger is a row of three tapering blocks with
  flat sides and a blunt end. In a fist the blocks stand out as steps.
- The palm is one block with flat faces: no hollow, no knuckles, no folds.
  The flesh ends flat at the wrist; the forearm has none.
- Flesh % makes a shape grow the same way to all sides. So a finger gets as
  much more flesh on the nail side as on the pad, and it gets longer: the
  shape of an end bone reaches up to 6 mm past the bone, and where its
  Flesh % was held back the fingertip is thinner than the statue's.
- The palm meets the statue's thickness only roughly. On the male hand it
  is within 6 mm on most spots, 12 mm too thin at the wrist line under the
  little finger and 9 mm too thick before its knuckle.
- The statues' hands have other proportions than the skeletons'. The female
  skeleton has a long, narrow hand, and the wrist bones alone are deeper
  than the statue's palm is thick: there the palm is up to 11 mm thicker
  than measured, and the thumb is thicker than the statue's at 0 %.
- On the male hand the ring finger and the little finger of the statue are
  short and partly lost in scan noise; their numbers are less sure.
- The thumb's ball has no shape of its own: it is the wrap between the
  thumb's metacarpal and the palm.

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

# Hand flesh tools

How the flesh on the hands in `standard_flesh.json` is made. The app does not
need this folder to run.

## The flesh

The hands in `standard_flesh.json` were removed. Their links were wraps
around whole groups of bones and around each two bones of a finger: points
of the Auto-shapes were cut, and a bent finger pulled a web of skin behind
it. They are being made again: every bone keeps its whole Auto-shape, and
links only join neighbouring shapes.

What is kept: the statue measures (`outline.json`, below), `percent.js`,
which finds the **Flesh %** of every bone's Auto-shape from them and writes
it into `plan.json`, and `shapes.js`, which makes the Auto-shapes with the
page's own code.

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

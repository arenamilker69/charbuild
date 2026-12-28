# Joint seat tool

Seats the finger and toe bones of the standard skeletons on each other. The
app does not need this folder to run.

## Why

A finger or toe bone turns about the round head of the bone before it. In the
skeleton files the bones did not sit on those heads: bases stood 3 to 7 mm
off, mostly toward the palm, some inside the head and some away from it. A
bent finger then pulled its base under and behind the head.

## What it does

```
node tools/joint_seat/seat.js            writes the four standard_blue files
node tools/joint_seat/seat.js out/       writes them into out/
node tools/joint_seat/seat.js --check    measures only, writes nothing
```

It takes about two minutes. For every finger and toe joint except the base of
the thumb it takes the joint point of the app, which is the centre of the
head of the bone before, and moves the next bone without turning it:

- **Fingers and thumb.** The middle of the base of the bone is put on the
  line through that centre along the bone. Then the bone is slid along its
  length until it is as close as it can be with these gaps kept: 12 % of the
  head radius at rest and 4 % of it at every quarter of the range of the
  joint, both ways.
- **Toes.** The bone is only slid forward or back, level with the ground, to
  the same gaps. Its height stays, so the toes rest on the ground as before.

A move is passed on to the bones further out. The joint points depend on the
bones, so the steps are repeated until no bone moves more than 0.02 mm. A
second run on its own result moves nothing.

Only the moved bones change in the `.obj` files, and only their entries in
the `.json` files. Left and right stay mirrored.

The standard flesh lies on the bones. After a run that moved bones, make it
again: `node tools/digit_flesh/digits.js`, then
`node tools/thigh_flesh/thigh.js` and `node tools/hand_flesh/hand.js`.

## What it prints

For every joint the gap between its two bones in mm: at rest, the smallest
and the widest over the range. A minus sign means the bones overlap.

`geom.js` holds the distance measuring, `write.js` the file writing.

# Foot flesh tools

How the toes and the front of the foot in `standard_flesh.json`, the flesh
that the page shows at the start, are made, and the script that turned the
toes of the two standard skeletons. The app does not need this folder to
run. `tools/shin_flesh/shin.js` writes that file: it takes the shapes, the
`front` part and the toes from here and makes the heel and the ankle anew,
in one skin with the shin. `link.js` makes a foot alone, with a heel and an
ankle of its own, as the standard flesh was before it had shins.

## The flesh

`plan.json` is the recipe. Three steps:

1. **Shapes.** In the page, for the male and for the female body, every bone
   in `plan.json` under `shapes` gets one Auto-shape: select the bone, open
   the Flesh popup (`B`), set **Points** and **Flesh %** to the two numbers in
   the list, press **Add shape**. That is 8 points at 0 % on every bone, 14 on
   the heel bone and 12 on the ankle bone: 234 points per sex. Saved with
   **Save flesh JSON**, that flesh is `shapes.json` in this folder as it was
   before step 2.
2. **Toes.** Run

   ```
   node tools/digit_flesh/digits.js
   ```

   In `shapes.json` it replaces the shapes of the 14 toe bones by its own:
   rings of six points around the toe at the joints and a tip, 12 points on
   a bone and 14 on an end bone. Of each metatarsal it keeps the 4 points in
   the half toward the heel and puts a ring of 6 around the root of the toe
   in place of the others. It writes the links at the joints of each toe,
   from the metatarsal on, and the webs between the roots of neighbouring
   toes. That makes 310 points per sex. `tools/digit_flesh/README.md` tells
   how. The other bones keep their Auto-shapes.
3. **Links.** Run

   ```
   node tools/foot_flesh/link.js tools/foot_flesh/shapes.json feet.json
   ```

   It writes the feet alone to the second file and takes a few seconds.

   - `links`, the toes, made by `whole.js`. Each of the 14 toe bones and the
     5 metatarsals keeps its whole shape: all its points and all the links it
     has in `shapes.json`. The bones of each toe, from the metatarsal on,
     stand under `joined`: their joints and the roots of neighbouring toes
     are linked in `shapes.json` already, by step 2, and nothing is added.
     When a toe bends, the links around its joint are stretched, at its root
     also the web to the neighbours.
     `whole.js` can add links as well. Under `between` stand pairs of
     neighbouring bones: of each of the two shapes the points on the side
     that faces the other shape are taken, and one tight wrap of links goes
     around those points. Under `around` stand lists of bones that get one
     wrap around all their shapes. A list can also be written as `of`, the
     bones, with a `joint`: then it is wrapped once for every way of setting
     each of that joint's three turns to one end, to rest or to the other
     end, and all the links are kept. Points that carry a `part` name
     are listed by that name, not by their bone. A name under `free` is in
     no wrap: those points keep the links they have. The foot uses none of
     `between`, `around` and `free` now; `tools/hand_flesh` makes the hands
     with the same script and uses `around` and `free`.
   - `parts`, in order, made by `join.js`. A part is one tight wrap of links
     around the points of its bones. Before the links are made the wrap is
     thinned: a point is taken out when the wrap without it still holds
     every bone of the part, the point whose loss shrinks the wrap most
     first, until none can go.
     - `front` is the midfoot, the metatarsals and the sesamoids. It closes
       the foot behind the toes. A point that has a link to another bone in
       `shapes.json`, as the points around the roots of the toes have, is
       never taken out. The points of the metatarsals that the thinning
       does take out of this wrap stay in the foot with their shapes.
     - `heel` is the heel bone. `hold` makes its wrap reach the points of the
       front part on the listed bones, those on the side of their bone that
       faces the heel. They are never taken out. The fifth metatarsal is in
       the list and the first is not, so the outer edge of the sole is filled
       and the arch on the inner side stays open.
     - `ankle` is the ankle bone alone, so it keeps all its points and stays
       covered when the foot turns away under it. `tent` ties it down: one
       wrap around its points and the listed points of the other parts, of
       which only the faces that touch the ankle bone are kept.

     `shin.js` calls `join` with a list of parts without `heel` and `ankle`
     and with a function that may change the points of a part's wrap after
     the thinning: it takes the points of `front` behind its cut away and
     puts the points on the cut in. `join` also returns, under `wraps`, the
     points each part's wrap kept.

Nothing is taken out afterwards. Before, a wrap went around each two bones
of a toe and another around the foot and the bases of all toes, and skin
that could not be seen from outside was removed, with points of the toes.
A bent toe pulled those wraps behind it. They are gone, and so is the
removing.

| Per sex | Points | Links |
|---|---|---|
| Shapes, male | 310 | 923 |
| Shapes, female | 310 | 925 |
| Male foot alone after joining | 256 | 883 |
| Female foot alone after joining | 258 | 898 |

All 228 points on the toe bones and the metatarsals are in the foot. Of the
82 points on the heel bone, the ankle bone, the midfoot bones and the
sesamoids, 28 stay on the male foot alone and 30 on the female one; the
thinning takes the others out.

In `standard_flesh.json` the toes and the metatarsals are the same 228
points. None of the others is left: the `front` wrap ahead of the cut, 52
and 58 mm in front of the ankle, needs only points of the metatarsals, and
the sesamoids lie inside the ball of the foot without points of their own.
The heel, the ankle bone and the midfoot behind the cut carry the points of
the ankle skin instead (see `tools/shin_flesh`).

What is not good:

- A toe is a tube with six flat sides, without nail or creases. No statue
  was measured for the toes: they are as thick as their bones and a few mm
  of flesh. `tools/digit_flesh/README.md` lists what else is not good.
- Neighbouring toes run into each other at their roots by up to 4.9 mm on
  the male foot and 6.6 mm on the female one.
- The heel, the ankle and the midfoot are not Auto-shapes joined this way:
  they are the ankle skin of the shin tool.

To change the foot, change `plan.json` and run the steps again: more points
on a bone give a rounder shape there, a Flesh % above 0 gives a thicker one,
and other bones under `parts` move the seams. The toes are changed in
`tools/digit_flesh/plan.json`.

## The toes

`node tools/foot_flesh/toefit.js` turned the toe bones of
`standard_blue_male` and `standard_blue_female` (`.obj` and `.json`): male
toes 2 to 5 lifted by 3 to 6 degrees, female toes lowered by 4 to 14 degrees
and turned sideways by up to 5 degrees so that neighbouring toe bones are at
least 4 mm apart. Run on the files as they are now it changes nothing.
`load.js` loads the app modules into Node for these scripts.

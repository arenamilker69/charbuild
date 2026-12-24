# Foot flesh tools

How the toes and the front of the foot in `standard_flesh.json`, the flesh
that the page shows at the start, are made, and the script that turned the
toes of the two standard skeletons. The app does not need this folder to
run. `tools/shin_flesh/shin.js` writes that file: it takes the shapes, the
`front` part and the toes from here and makes the heel and the ankle anew,
in one skin with the shin. `link.js` makes a foot alone, with a heel and an
ankle of its own, as the standard flesh was before it had shins.

## The flesh

`plan.json` is the whole recipe. Three steps:

1. **Shapes.** In the page, for the male and for the female body, every bone
   in `plan.json` under `shapes` gets one Auto-shape: select the bone, open
   the Flesh popup (`B`), set **Points** and **Flesh %** to the two numbers in
   the list, press **Add shape**. That is 8 points at 0 % on every bone, 14 on
   the heel bone and 12 on the ankle bone: 234 points per sex. Nothing else
   places points and no point is moved afterwards. Saved with **Save flesh
   JSON**, that flesh is `shapes.json` in this folder.
2. **Links.** Run

   ```
   node tools/foot_flesh/link.js tools/foot_flesh/shapes.json feet.json
   ```

   It writes the feet alone to the second file and takes about half a minute.
   `join.js` makes the links from the points alone:

   - `parts`, in order. A part is one tight wrap of links around the points
     of its bones. Before the links are made the wrap is thinned: a point is
     taken out when the wrap without it still holds every bone of the part,
     the point whose loss shrinks the wrap most first, until none can go.
     - `front` is the midfoot, the metatarsals and the sesamoids. `toes` adds
       a second wrap around what is left of it and the base of every toe: the
       four points of the first toe bone's shape that face the foot.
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
   - `toes`: every toe bone keeps the links of its own shape, and each two
     neighbouring bones of a toe get one wrap around both shapes. At rest the
     wrap hides the step between the two; when the joint bends, the bones'
     own shapes come out of it and keep the joint closed.
3. **Pruning.** In the same run `prune.js` puts the foot in every pose under
   `poses` and looks at it from 80 directions all around, at 55 spots on
   every triangle of skin, most of them along its edges. A triangle that
   cannot be seen from outside in any pose is dropped, and so is every link
   and point that no remaining triangle uses. Then a line goes out from every
   bone vertex in the same directions and poses; where no remaining triangle
   crosses it, the outermost dropped one comes back. A pose is five angles in
   degrees: toe base joints, toe middle joints, toe end joints, the tilt of
   the foot under the ankle bone, and the sideways turn of the toe bases
   (neighbouring toes turn opposite ways, so the gaps between them open).

| Per sex | Points | Links |
|---|---|---|
| Shapes from Auto-shape | 234 | 534 |
| Male foot alone after joining and pruning | 143 | 485 |
| Female foot alone after joining and pruning | 150 | 491 |

Of the 112 points on the toe bones 106 stay on the male foot and 111 on the
female one: at 0 % each shape is a close box around a thin bone, and a joint
needs the corners of both its bones to stay closed when it bends. Of the 122
points on the heel, the ankle bone, the midfoot, the metatarsals and the
sesamoids, 37 stay on the male foot alone and 39 on the female one.

In `standard_flesh.json` the toes are the same points. Of the 37 and 39
others, 11 are left on the male foot and 9 on the female one, those of the
`front` wrap ahead of the cut, 55 and 58 mm in front of the ankle: 8
(female 6) on the metatarsals, 2 (3) on the sesamoids and, on the male foot,
one on a cuneiform. The heel, the ankle bone and the midfoot behind the cut
carry the points of the ankle skin instead (see `tools/shin_flesh`).

To change the foot, change `plan.json` and run the steps again: more points
on a bone give a rounder shape there, a Flesh % above 0 gives a thicker one,
and other bones under `parts` move the seams.

## The toes

`node tools/foot_flesh/toefit.js` turned the toe bones of
`standard_blue_male` and `standard_blue_female` (`.obj` and `.json`): male
toes 2 to 5 lifted by 3 to 6 degrees, female toes lowered by 4 to 14 degrees
and turned sideways by up to 5 degrees so that neighbouring toe bones are at
least 4 mm apart. Run on the files as they are now it changes nothing.
`load.js` loads the app modules into Node for these scripts.

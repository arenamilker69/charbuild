# Foot flesh tools

How the feet in `standard_flesh.json`, the flesh that the page shows at the
start, are made, and the script that turned the toes of the two standard
skeletons. The app does not need this folder to run. The shins in that file
come from `tools/shin_flesh`.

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
   node tools/foot_flesh/link.js tools/foot_flesh/shapes.json
   ```

   It writes `standard_flesh.json` in the repository root (or the file given
   as second argument) and takes about two minutes. The file then holds the
   feet alone: run `node tools/shin_flesh/shin.js` after it to add the shins.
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
| Male foot after joining and pruning | 143 | 485 |
| Female foot after joining and pruning | 150 | 491 |

Of the 112 points on the toe bones 106 stay on the male foot and 111 on the
female one: at 0 % each shape is a close box around a thin bone, and a joint
needs the corners of both its bones to stay closed when it bends. Of the 122
points on the heel, the ankle bone, the midfoot, the metatarsals and the
sesamoids, 37 stay on the male foot and 39 on the female one. The shin
takes none of them away: its cuff runs into the foot's skin and has points of
its own on the foot's bones (see `tools/shin_flesh`).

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

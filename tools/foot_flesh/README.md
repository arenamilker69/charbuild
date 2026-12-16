# Foot flesh tools

How `standard_flesh.json`, the flesh on the feet that the page shows at the
start, is made, and the script that turned the toes of the two standard
skeletons. The app does not need this folder to run.

## The flesh

`plan.json` is the whole recipe. Three steps:

1. **Shapes.** In the page, for the male and for the female body, every bone
   in `plan.json` under `shapes` gets one Auto-shape: select the bone, open
   the Flesh popup (`B`), set **Points** and **Flesh %** to the two numbers in
   the list, press **Add shape**. That is 8 points at 0 % on every bone and 14
   points at 0 % on the heel bone: 230 points and 522 links per sex. Nothing
   else places points and no point is moved afterwards. Saved with **Save
   flesh JSON**, that flesh is `shapes.json` in this folder.
2. **Links.** Run

   ```
   node tools/foot_flesh/link.js tools/foot_flesh/shapes.json
   ```

   It writes `standard_flesh.json` in the repository root (or the file given
   as second argument). `join.js` adds the links:

   - `wraps`: the bones of one group give up the links of their own shapes
     and get the links of one tight wrap around all their points instead. A
     point that the wrap does not reach lies inside the foot and ends up
     without links. The first group is heel, midfoot, metatarsals and
     sesamoids: the foot below the ankle bone, closed on its own, because it
     turns against the ankle bone. The second group is the same bones with
     the ankle bone: it closes the instep and the back of the heel up to the
     ankle.
   - `whole`: the ankle bone keeps the links of its own shape as well, so it
     stays covered when the foot turns away under it.
   - `chains`: along every toe, the end of one shape is joined to the facing
     end of the next by a band of links from ring to ring, so the skin stays
     closed when a toe joint bends.
3. **Pruning.** In the same run `prune.js` puts the foot in every pose under
   `poses` and looks at it from 80 directions all around. A triangle of skin
   that cannot be seen from outside in any of them is dropped, and so is
   every link and point that no remaining triangle uses. A pose is five
   angles in degrees: toe base joints, toe middle joints, toe end joints, the
   tilt of the foot under the ankle bone, and the sideways turn of the toe
   bases (neighbouring toes turn opposite ways, so the gaps between them
   open).

| Per sex | Points | Links |
|---|---|---|
| Shapes from Auto-shape | 230 | 522 |
| Male foot after joining and pruning | 160 | 494 |
| Female foot after joining and pruning | 161 | 489 |

The toe bones keep all their 8 points (112 in all): at 0 % each shape is a
close box around a thin bone, and every corner of it shows. Of the 118 points
on the heel, the ankle bone, the midfoot, the metatarsals and the sesamoids,
48 stay on the male foot and 49 on the female one.

To change the foot, change `plan.json` and run the steps again: more points
on a bone give a rounder shape there, a Flesh % above 0 gives a thicker one.

## The toes

`node tools/foot_flesh/toefit.js` turned the toe bones of
`standard_blue_male` and `standard_blue_female` (`.obj` and `.json`): male
toes 2 to 5 lifted by 3 to 6 degrees, female toes lowered by 4 to 14 degrees
and turned sideways by up to 5 degrees so that neighbouring toe bones are at
least 4 mm apart. Run on the files as they are now it changes nothing.
`load.js` loads the app modules into Node for these scripts.

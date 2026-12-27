# Foot flesh tools

How the toes and the front of the foot in `standard_flesh.json`, the flesh
that the page shows at the start, are made, and the script that turned the
toes of the two standard skeletons. The app does not need this folder to
run. `tools/shin_flesh/shin.js` writes that file: it takes the shapes, the
`front` part and the toes from here and makes the heel and the ankle anew,
in one skin with the shin. `link.js` makes a foot alone, with a heel and an
ankle of its own, as the standard flesh was before it had shins.

## The flesh

`plan.json` is the whole recipe. Two steps:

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

   It writes the feet alone to the second file and takes a few seconds.

   - `links`, the toes, made by `whole.js`. Each of the 14 toe bones and the
     5 metatarsals keeps its whole Auto-shape: all 8 points and all the
     links of the shape. Links are only added, one band for every pair of
     neighbouring bones under `between`: of each of the two shapes the
     points on the side that faces the other shape are taken, and one tight
     wrap of links goes around those points. The pairs are the joints of
     every toe and each toe's first bone with its own metatarsal. No link
     joins two toes, and none runs past a joint to the far end of a bone:
     when a toe bends, only the short band around its joint is stretched.
     `tools/hand_flesh` makes the hands with the same script. There
     `around` lists bones that do not move against each other; they get one
     wrap around all their shapes.
   - `parts`, in order, made by `join.js`. A part is one tight wrap of links
     around the points of its bones. Before the links are made the wrap is
     thinned: a point is taken out when the wrap without it still holds
     every bone of the part, the point whose loss shrinks the wrap most
     first, until none can go.
     - `front` is the midfoot, the metatarsals and the sesamoids. It closes
       the foot behind the toes. The points of the metatarsals that the
       thinning takes out of this wrap stay in the foot with their shapes.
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
| Shapes from Auto-shape | 234 | 534 |
| Male foot alone after joining | 183 | 630 |
| Female foot alone after joining | 186 | 643 |

All 152 points on the toe bones and the metatarsals are in the foot. Of the
82 points on the heel bone, the ankle bone, the midfoot bones and the
sesamoids, 31 stay on the male foot alone and 34 on the female one; the
thinning takes the others out.

In `standard_flesh.json` the toes and the metatarsals are the same 152
points. Of the others, 3 are left on each foot, those of the `front` wrap
ahead of the cut, 55 and 58 mm in front of the ankle: 2 (female 3) on the
sesamoids and, on the male foot, one on a cuneiform. The heel, the ankle
bone and the midfoot behind the cut carry the points of the ankle skin
instead (see `tools/shin_flesh`).

What is not good:

- Every toe bone is a block of its own. At each joint a step or a notch
  shows where two shapes differ; at rest the toes look rougher than with the
  wraps they had before.
- The toes are thin: at 0 % a shape is as thin as its bone. No statue was
  measured for them.
- The shapes of the metatarsals stand up to 5 mm out of the front of the
  foot: narrow ridges on the instep.
- The heel, the ankle and the midfoot are not Auto-shapes joined this way:
  they are the ankle skin of the shin tool.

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

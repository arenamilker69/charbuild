# Foot flesh tools

How `standard_flesh.json`, the flesh on the feet that the page shows at the
start, was made, and the script that turned the toes of the two standard
skeletons. The app does not need this folder to run.

## The flesh

1. **Shapes.** In the page, for the male and for the female body, every bone
   in `plan.json` under `shapes` got one Auto-shape: select the bone, open the
   Flesh popup (`B`), set **Points** and **Flesh %** to the two numbers in the
   list, press **Add shape**. Nothing else places points; no point was moved
   afterwards.
2. **Links.** Save that flesh with **Save flesh JSON** and run

   ```
   node tools/foot_flesh/link.js saved_flesh.json
   ```

   It writes `standard_flesh.json` in the repository root (or the file given
   as second argument). For every pair of bones in `plan.json` under `links`
   it takes the face of each shape that looks at the other shape and joins
   the two rings of points with links and diagonals, so the band between them
   is closed skin.

`plan.json` is the whole design: which bone gets how many points and how much
Flesh %, and which shapes are joined. Change it and run the two steps again.

| Links | Why |
|---|---|
| metatarsal to toe, toe bone to toe bone | skin stays closed when a toe joint bends |
| metatarsal to its neighbour | closes the gaps between the metatarsals, above and below |
| heel to each metatarsal | the sole and the arch |
| ankle bone to heel and navicular | skin stays closed when the foot tilts |
| sesamoids to first metatarsal | the ball under the big toe |

Flesh % is the only thing that sets the thickness: 12 to 25 on the heel,
midfoot and metatarsals, 30 on the first toe bones, 55 and 75 on the small
middle and end bones of the toes, which are much thinner than a toe.

## The toes

`node tools/foot_flesh/toefit.js` turned the toe bones of
`standard_blue_male` and `standard_blue_female` (`.obj` and `.json`): male
toes 2 to 5 lifted by 3 to 6 degrees, female toes lowered by 4 to 14 degrees
and turned sideways by up to 5 degrees so that neighbouring toe bones are at
least 4 mm apart. Run on the files as they are now it changes nothing.
`load.js` loads the app modules into Node for both scripts.

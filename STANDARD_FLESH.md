# Standard flesh

How the flesh in `standard_flesh.json` is built, with which the page starts:
635 points and 2163 links on the male body, 636 and 2189 on the female one,
from the feet to the waist and on the hands, each stored once and drawn on
both sides. `tools/foot_flesh`, `tools/shin_flesh`, `tools/thigh_flesh` and
`tools/hand_flesh` hold the recipes, the scripts and the details.
`node tools/thigh_flesh/thigh.js` writes the legs and
`node tools/hand_flesh/hand.js` the hands. Each keeps the other's flesh in
the file, the legs first.

Toes and hands are made the same way. Every bone gets one **Auto-shape** and
keeps it whole: all its points and all the links of the shape. Links are only
added, and only between neighbouring shapes: around each joint a short band
of links goes from the end of one shape to the end of the next. No link joins
two toes or two fingers, and none runs past a joint to the far end of a bone.
So when a joint bends, only the short band around it is stretched.

On the foot these bones are the 14 toe bones and the 5 metatarsals, each with
8 points at **Flesh %** 0. Each toe's first bone has its band to its own
metatarsal. Behind the toes the front of the foot is one tight wrap of links
around points of the midfoot bones, the metatarsals and the sesamoids. The
midfoot bones and the sesamoids do not keep their whole shapes: of their
Auto-shape points only those the wrap needs are in it.

The shins are five rings of points around the tibia and the fibula: a ring of
6 above the ankle, at 0.15 of the shin's height, a ring of 6 where the calf
begins, a ring of 8 around the calf, a ring of 6 at the head of the fibula and
a ring of 10 under the knee. The corners of the lower four rings lie on the
outline of the shin measured on seven legs of four statues, three male legs
and four legs of the Three Graces, each statue at its own proportions, so the
flat skin between the corners lies inside that outline. The outline is laid
around the line from the middle of the ankle to the middle of the thigh bone's
knee end, not around the shin bone: on the male skeleton the shin bone's head
stands 11 mm to the outside of the thigh bone, on the female one 1 mm. A ring
is made wider, or a corner moved outward, only where the skin would come
closer than 2 mm to a bone. Neighbouring rings are linked.

Ankle, heel and midfoot are one skin with the shin. It hangs between the
lowest ring and a cut across the foot, 55 mm in front of the ankle on the
male foot and 58 mm on the female one, where the front of the foot takes
over. It follows one smooth form: the statues' outline as far down as it fits
the skeleton, the bones under 1 to 2.5 mm of padding, the front of the foot
and a rounded heel, with the hollows between them filled. The cut has few
points, 7 on the male foot and 8 on the female one: corners of its outline
less than 15 mm apart are one point, and the top of the instep is a single
point on the navicular. Only 19 more points hold the skin: four on the tibia
in front of the ankle and on the inner ankle bump, one on the fibula on the
outer bump, three beside the instep and at both edges of the foot, on the
cuboid, the navicular and the fifth metatarsal, and eleven on the heel bone
around the heel and the back of the sole. Every point moves with its bone, so
the skin folds when the ankle bends. The 19 points are therefore not put
where the skin lies closest to the form at rest. They are shifted over the
form, and links between them are turned, until the skin folds least with the
foot pointed down, raised and tilted, stays near the form and leaves no bone
bare: no fold is sharper than 49 degrees at rest and 57 in the twelve poses
that go to the ends of both joints. Last, points are moved outward, by up to
1.2 mm, until every bone has 2 mm of skin over it in every pose.

Knee, thigh and hips are not one skin with the shin: a single sheet across
the knee or the hip cannot cover both bones when the joint bends. Each group
of bones that move together has its own closed solid, and the solids reach
into each other. The knee turns with the shin, the kneecap in front, over the
end of the thigh bone. The thigh ends inside the knee below and inside the
hips above. The hips hold the pelvis, the sacrum and the head of the thigh
bone. At rest one sees the outside of the three and, between them, skin whose
corners lie on two bones; when a joint bends, one solid turns inside the
other and the body stays closed.

The thigh is two rings, of 6 and of 8 points. The knee has 15 marks on the
kneecap bone, 13 of them seen, the hips 39 on the pelvis and the sacrum, from
the crotch to the waist, where the flesh ends in a flat lid. Their shape is
measured on two statues, each scaled to the model's height: the Doryphoros
for the male body, the Venus Cesarini for the female one. Points are moved
outward, by up to 13 mm, until every bone has 2 mm of its own solid over it
at rest, with the knee bent up to 135 degrees and in 14 poses of the hip. No
bone carries more than 20 points. These marks are not tuned against folds as
the ankle's are: the knee is angular when bent, a pointed wedge beyond 90
degrees. The flat skin of the hips is 4 mm off the measured shape in the mean
and up to 14 mm; under the female buttock it fills the fold by up to 24 mm.

Nothing is taken out afterwards: every point and link the tools make is in
the file.

On the hand all 27 bones have their Auto-shape: 8 points on a wrist bone, 10
on metacarpals 2 to 5 and 16 on every bone of a finger or of the thumb. The
**Flesh %** of each shape comes from a statue's hand, the open hand of the
Artemision Zeus (or Poseidon) for the male body and the lower hand of the
Venus Cesarini for the female one. A finger bone's shape grows until its cut
across is as large as the statue's finger at that place; an end bone stops
when its shape reaches 6 mm past the bone. The shapes of the wrist bones and
metacarpals 2 to 5 grow until the wrap around them is as thick as the
statue's palm, as nearly as they can. Bands join the bones of each finger and
of the thumb, each finger to its own metacarpal, the thumb's metacarpal to
the trapezium and, as the web of the thumb, to the index finger's metacarpal.
The wrist bones and metacarpals 2 to 5 do not move against each other: one
wrap of links around all their shapes closes the hollows between them.

Fingers and toes are angular: every bone is a block of its own, and at each
joint a step shows where two shapes differ in thickness. The toes are thin:
at 0 % a shape is as thin as its bone. The palm is one block with flat faces,
without hollow or knuckles, and the flesh ends flat at the wrist.

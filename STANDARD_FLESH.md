# Standard flesh

How the flesh in `standard_flesh.json` is built, with which the page starts:
722 points and 2432 links on the male body, 720 and 2441 on the female one,
from the feet to the waist and on the hands, each stored once and drawn on
both sides. `tools/foot_flesh`, `tools/shin_flesh`, `tools/thigh_flesh`,
`tools/hand_flesh` and `tools/digit_flesh` hold the recipes, the scripts and
the details. `node tools/digit_flesh/digits.js` places the points of the
fingers and the toes, `node tools/thigh_flesh/thigh.js` writes the legs and
`node tools/hand_flesh/hand.js` the hands, in that order. Each of the last
two keeps the other's flesh in the file.

Toes and hands are made the same way. Every bone has one shape and keeps it
whole: all its points and all the links of the shape. Links are only added:
around each joint, between the roots of neighbouring fingers and toes, as a
web, and as tight wraps around bones that lie side by side, for the palm,
the ball of the thumb and the front of the foot. When a joint of a finger
bends, the links around it are stretched, at the knuckle also the web to
the neighbours.

A finger runs from its metacarpal to the tip, a toe from its metatarsal:
their points stand in rings around the finger. At every joint there are two
rings, one on each bone, close together on top and far apart underneath:
when the joint bends, the skin opens on top and closes underneath. At the
knuckle one ring lies around the head of the metacarpal and the other on the
first finger bone, close over the joint on top and halfway along the bone
underneath: the finger leaves the hand at the knuckle on the back and later
on the palm side. On the back of the hand the knuckles stand 3 to 6 mm above
the hand, each by itself, and every finger runs on behind its knuckle as a
ridge; underneath the palm is closed between the fingers, as one pad, to the
line where they leave it. Neighbouring roots meet halfway between their
bones. The end bone has a tip with a pad. A finger ring has eight points and
a toe ring six: 16 points on a finger bone, 12 on a toe bone, 14 on the end
bone of a toe. At each joint a finger is as wide and as deep as the statue's finger
there, the same statues as for the hand below. The toes have no statue: they
are as thick as their bones and 2 to 7 mm of flesh, and their pads end at
the height of the ball of the foot. Points are moved outward, by up to 4.5
mm, until every bone has 1 mm of skin over it at rest and with each joint
bent through its whole range.

On the foot each metatarsal carries the ring of 6 around the root of its
toe and keeps 4 points of an **Auto-shape** of 8 points at **Flesh %** 0,
those in the half toward the heel. Behind the toes the front of the foot is
one tight wrap of links around points of the midfoot bones and the
metatarsals. The midfoot bones do not keep their whole shapes: of their
Auto-shape points only those the wrap needs are in it. The sesamoids carry
no points; they lie inside the ball of the foot.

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
lowest ring and a cut across the foot, 52 mm in front of the ankle on the
male foot and 58 mm on the female one, where the front of the foot takes
over. It follows one smooth form: the statues' outline as far down as it fits
the skeleton, the bones under 1 to 2.5 mm of padding, the front of the foot
and a rounded heel, with the hollows between them filled. The cut has few
points, 8 on each foot: corners of its outline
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
bare: no fold is sharper than 54 degrees at rest and 58 in the twelve poses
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

On the hand the wrist bones have their Auto-shape, with 8 points. The
**Flesh %** of each shape comes from a statue's hand, the open hand of the
Artemision Zeus (or Poseidon) for the male body and the lower hand of the
Venus Cesarini for the female one: the shapes of the wrist bones and of
metacarpals 2 to 5 grow until the wrap around them is as thick as the
statue's palm, as nearly as they can. Of the Auto-shape of each of these
metacarpals the 4 to 7 points in the half toward the wrist stay; the ring of
8 around the knuckle takes the place of the others. The thumb's metacarpal
has two rings of 8: one around the knuckle and one behind its wrist end,
wider and deeper than the thumb, the ball of the thumb. The same statues
give the width and the depth of the fingers. The wrist bones and metacarpals
2 to 5 do not move against each other: one wrap of links around all their
points closes the palm, and the knuckle rings lie on it with their under
points; their top points stand above it and are not part of it. Two more
points stand off the thumb side of the index finger's metacarpal, where the
web of the thumb leaves the palm; they belong to the palm's wrap. A second wrap,
around these two, the points of the thumb's metacarpal and the three wrist
bones at the thumb's base, is the ball of the thumb and its web. It is laid
27 times, with each of the three turns of the thumb's base joint at rest or
at one of its ends, and the links of all of them stay: in each of these
poses the skin there is closed, and with the thumb spread the web ends at
the edge of the palm and not at the knuckle of the index finger.

Fingers and toes are plain tubes, a finger with eight flat sides and a toe
with six, without nails or creases, and the knuckle of a joint bent far is
one sharp corner. A finger bent alone pulls the webs to its neighbours
behind it as flat sheets. The ridges on the back of the hand are flat wedges
with sharp edges, and under the finger roots the palm ends in flat panels.
The palm has flat faces, without hollow, and the flesh ends flat and square
at the wrist. The ball of the thumb is a flat plate, not a mound, and meets
the palm in a corner.

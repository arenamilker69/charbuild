# Joint ranges: biology against the model

The default limits of the 102 body joints follow published clinical reference
values for healthy adults. The main reference is the AAOS set (American Academy
of Orthopaedic Surgeons), because it covers nearly every joint and is the one
most tables repeat. Where AAOS has no value, the source is named in the row.
Measured averages from the CDC study are added for comparison: real people vary
with age and sex, so these numbers are a guide, not a hard border. The jaw and
the 25 spine joints follow studies that measured them directly, with X-ray, CT
or jaw-tracking devices; they have their own sections below.

All numbers are degrees unless a row says mm. "Before" is the model up to
commit `1d619fe`.

## Comparison

| Joint | Movement | Biological range | Model before | Model now |
|---|---|---|---|---|
| Neck, 8 joints together | bend forward / back | 45 / 45 [3][4], measured 58 / 59 [36] | 60 / 60 in one joint | 57 / 58 |
| | turn left / right | 60 each [3][4], measured 70 [36] | 80 each | 62 each |
| | tilt to the side | 45 each [3][4], measured 41 to 42 [36] | 45 each | 34 each |
| Chest, 12 joints together | bend forward / back | 32 in total [29] | no joint | 17 / 14 |
| | turn left / right | 25 each [30] | no joint | 21 each |
| | tilt to the side | 16 each [31] | no joint | 18 each |
| Lower back, 5 joints together | bend forward / back | 52 / 16 [32] | no joint | 52 / 16 |
| | turn left / right | 5 to 6 each [33] | no joint | 6 each |
| | tilt to the side | about 20 each [33] | no joint | 19.5 each |
| Jaw | open | 30 to 39 of turning at the widest opening [14][15][18], 35 to 60 mm between the front teeth [16] | no joint, fixed to the skull | 33, while the knobs slide 15 mm; 53 to 55 mm between the front teeth |
| | slide forward / back | 7 to 12 mm [16] / 0.5 mm [24] | no joint | 11 mm / 1 mm |
| | slide to the side | 7 to 11 mm each way at the front teeth [16] | no joint | 10 mm each way at the knob, 9 mm at the front teeth |
| Collarbone | lift / lower the shoulder | 45 / 5 to 10 [11] | 30 / 15 | 45 / 10 |
| | forward / back | 15 / 15 [11], 35 in total [12] | 25 / 25 | 15 / 15 |
| | roll back / forward | 40 / 10 [11] | 15 / 15 | 40 / 10 |
| Shoulder | raise the arm sideways | 180, that is 90 above level [2][3] | 150 above level | 90 above level |
| | lower the arm, across the body | to the side, then 40 across [3][4] | 10 past the side | 40 past the side |
| | across the chest / backward, arm level | 130 / 45 [13] | 135 / 45 | 130 / 45 |
| | turn in / out | 70 / 90, a 160 arc [2] | 90 / 90 from the rest pose | 0 to 180 turned in (note 3) |
| Elbow | bend / straighten | 150 / 0 [2][3], measured 145 to 150 / 1 to 5 [5] | 150 backward / 0 forward (note 2) | 150 / 0 |
| Forearm | palm down / palm up | 80 / 80 [2], measured 77 to 82 / 85 to 91 [5] | no joint; a twist of 90 / 90 at the wrist | 80 / 80, a joint of its own |
| Wrist | bend / stretch back | 80 / 70 [2] | 80 / 80 | 80 / 70 |
| | toward the thumb / little finger | 20 / 30 [2] | 45 / 45 | 20 / 30 |
| | twist | 0, it happens in the forearm | 90 / 90 | 0 |
| Thumb base | away from the palm, in the palm plane | 60 and 60 [3][6] | no joint | about 60 and 60 (note 5) |
| Thumb knuckle | bend / straighten | 50 / 0 [3][4], measured 60 / 8 [6] | no joint | 15 more / 35 back (note 5) |
| Thumb end joint | bend / straighten | 80 / 0 [3][4], measured 88 / 12 [6] | no joint | 80 / 0 |
| Finger knuckle | bend / stretch back | 90 / 30 [4][7][8] | no joint | 90 / 30 |
| | spread sideways | 20 to 25 each way [8] | no joint | 20 each way |
| Finger middle joint | bend / straighten | 100 / 0 [4] | no joint | 100 / 0 |
| Finger end joint | bend / straighten | 90 / 0 [4] | no joint | 90 / 0 |
| Hip | thigh forward / back | 120 / 20 [1][3], measured 130 to 134 / 17 to 18 [5] | 125 / 30 | 120 / 20 |
| | thigh out / in | 40 / 20 [1][3] | 45 / 30 | 40 / 20 |
| | turn in / out | 45 / 45 [1] | 45 / 45 | 45 / 45 |
| Knee | bend / straighten | 135 / 0 [1][3], measured 138 to 142 / 1 to 2 [5] | 150 / 35 backward | 135 / 0 |
| Ankle | toes up / toes down | 20 / 50 [1][3][4], measured 13 to 14 / 55 to 62 [5] | 100 / 60 | 20 / 50 |
| Foot tilt | sole inward / outward | 35 / 15 [4] | no joint | 35 / 15, a joint of its own |
| Big toe base | lift / curl | 70 / 45 [9][10] | no joint | 70 / 45 |
| | toward / away from the second toe | 10 to 20 / about 10 [38][39] | no joint | 20 / 10 |
| Big toe end joint | curl / straighten | 90 / 0 [9][10] | no joint | 90 / 0 |
| Other toes, base | lift / curl | 40 / 40 [9][10] | no joint | 40 / 40 |
| | sideways | less than the bend [40]; no measured value found | no joint | 10 each way |
| Other toes, middle joint | curl / straighten | 35 / 0 [9][10] | no joint | 35 / 0 |
| Other toes, end joint | curl / stretch back | 60 / 30 [9][10] | no joint | 60 / 30 |

## What was wrong, and what changed

1. **Joints turned in body axes.** Every body joint turned about the fixed left,
   up and front axes of the body, whatever the joints above it did. An elbow
   therefore only bent correctly while the arm stayed in its rest direction.
   Now each joint turns in the frame of the joints that carry it, so a finger
   keeps bending toward the palm however the arm is held.
2. **The elbow bent backward.** In the rest pose the elbow crease faces up and a
   little back. The old hinge turned the forearm down, away from the crease:
   150° of hyperextension and none of flexion. The hinge line is now measured
   from the bones (the widest line across the lower end of the humerus) and the
   forearm bends toward the crease.
3. **Shoulder turn.** The bone shapes put the rest pose about 30° past the point
   where a real shoulder stops turning out. The range is therefore 0 to 180
   turned in; an arm that hangs naturally has the shoulder turned in by about
   120.
4. **Forearm and foot tilt** are new joints. Turning the palm used to twist the
   hand off the forearm at the wrist; now the radius turns around the ulna.
   The foot tilts below the ankle, about a line from the heel to the head of
   the talus, and the talus stays in the ankle.
5. **Thumb.** In the rest pose the thumb knuckle is already bent about 35°, so
   its range is 35 back and 15 further. The thumb base is a saddle joint; the
   model uses a ball with X −15 to 35, Y −50 to 25 and Z −30 to 30 (left
   hand), which covers about 60° away from the palm and 60° in the palm plane.
6. **Fingers and toes** have joints of their own. The point of each is the
   centre of the round head of the bone before it, measured per body in the
   plane the joint bends in; the hinge lines run across the finger or toe.
   The bones of the standard skeletons are seated on those heads
   (`tools/joint_seat`), so a bent bone rides round the head before it.
   The base joint of every toe is a ball joint like a finger knuckle. It bends
   and moves sideways and does not twist: the joint in the head of the first
   metatarsal lets the big toe turn up and down and sideways, and keeps it from
   rolling about its own length [38]. In walking the big toe moves 10 to 20°
   toward the second toe [38], and people who spread their toes on purpose
   move it about 10° the other way [39]. For the other toes the sideways
   movement is only described as smaller than the bend [40]; the 10° each way
   is an estimate.
7. **Poses.** The stock poses broke the corrected limits (an ankle bent up by
   95°, knees bent backward by 32°, arms crossed through the neck), so they
   were set up again inside the limits.
8. **Jaw.** The jaw was fixed to the skull. It now has a joint type of its
   own, which turns and slides at the same time; see "The jaw" below.
9. **Spine.** The spine was one stiff piece with a single neck joint on top.
   It now has a joint between every two vertebrae, from the skull down to the
   sacrum; see "The spine" below.

## The jaw

A real jaw does not turn about a fixed pin. Its hinge line runs through the two
knobs of the jaw in front of the ears (the condyle heads), and while the mouth
opens both knobs slide forward and down along the base of the skull. The model
does the same: the hinge line is measured from the jaw bone of each body, the
jaw turns about it, and the line travels along a straight track.

| Setting | Model | Measured in people |
|---|---|---|
| Turn at the widest opening | 33° | 30° to 39° [14][15][18] |
| Knob slide at the widest opening | 15 mm | 12 to 20 mm [15][17][18] |
| Slope of the track, down from level | 40° | means of 38° to 50° [19][20][22], up to 60° [23]; articulators are set to 20° to 33° [23] |
| Inward angle of a side slide | 8° | means of 3.5° to 12°, most of them 8° to 10° [19][20][21][22]; textbooks use 15° [23] |
| Forward slide, mouth closed | 11 mm | 7 to 12 mm [16] |
| Backward slide | 1 mm | 0.5 ± 0.3 mm [24] |
| Side slide | 10 mm at the knob, 9 mm at the front teeth | 7 to 11 mm at the front teeth [16] |
| Opening between the front teeth | 53 mm male, 55 mm female | 35 to 60 mm [16] |

- **Opening.** The slide grows evenly with the turn: half open is half the
  slide. Because the hinge line moves forward, the jaw no longer swings back
  into the neck as the plain hinge did.
- **Forward and back.** With the mouth closed or partly open the jaw can be
  pushed forward along the same track and pulled back by a millimetre.
- **Side.** The knob on the far side slides forward, down and inward by the
  inward angle. The knob on the near side stays in its socket and shifts
  outward by 0.6 mm at most, so the jaw keeps its width. The textbook angle of
  15° pushed that knob out by 1.5 mm; the measured means do not.
- **One track for all three.** A knob cannot slide farther than it does in a
  fully open jaw. An open jaw therefore has less room to go forward or
  sideways, and a fully open jaw has none.
- **Size.** The lengths belong to a jaw whose knobs are 106.5 mm apart, the
  male stock body at 1.72 m. Every other body gets them in proportion to its
  own knob distance: the female stock body (94.8 mm) has a 13.3 mm track.

Simplified: the track is straight (a real one is curved), turn and slide are
tied together in one fixed proportion (in a real jaw the share of sliding
changes during the opening), there is one inward angle for the whole side
slide, and there is no disc and no contact between the teeth, so the teeth can
pass through each other when a closed jaw slides.

On the male stock body the knobs of the closed jaw sit up to 2.9 mm inside the
skull mesh, as the bone meshes always did. That grows to 3.8 mm when the jaw
is pulled back and 3.1 mm at the full side slide, and is gone when the jaw is
open or forward. The female body has no overlap.

## The spine

25 joints: 8 in the neck, 12 in the chest and 5 in the lower back. Each one is
a ball joint that moves the vertebra above it and everything further up. A
chest vertebra takes its pair of ribs along, T4 takes the breastbone as well,
and the shoulders hang on the breastbone. The pelvis is the fixed end.

Limits per joint, in degrees. Turn and tilt are the same to both sides.

| Joint | Forward / back | Turn | Tilt |
|---|---|---|---|
| Neck skull–C1 | 3.5 / 21 | 2.4 | 0.95 |
| Neck C1–C2 | 8.1 / 5.6 | 38.5 | 3.8 |
| Neck C2–C3 | 5.6 / 3.9 | 3.1 | 5.65 |
| Neck C3–C4 | 8.8 / 6.1 | 4 | 6.2 |
| Neck C4–C5 | 11.4 / 8 | 5.3 | 4.9 |
| Neck C5–C6 | 10.1 / 7 | 4.6 | 5 |
| Neck C6–C7 | 7.3 / 5 | 2.3 | 5.3 |
| Neck C7–T1 | 2.4 / 1.7 | 1.6 | 2.5 |
| **Whole neck** | **57.2 / 58.3** | **61.8** | **34.3** |
| Chest T1–T2 | 2.1 / 1.8 | 1.2 | 1.4 |
| Chest T2–T3 | 1.4 / 1.2 | 1.6 | 1.3 |
| Chest T3–T4 | 0.7 / 0.5 | 1.4 | 1.4 |
| Chest T4–T5 | 0.5 / 0.4 | 1.6 | 0.9 |
| Chest T5–T6 | 0.8 / 0.7 | 1.8 | 0.8 |
| Chest T6–T7 | 1.2 / 0.9 | 1.9 | 1.1 |
| Chest T7–T8 | 1 / 0.9 | 2.3 | 1.7 |
| Chest T8–T9 | 1.5 / 1.2 | 2.5 | 1.3 |
| Chest T9–T10 | 1.8 / 1.5 | 2.7 | 1.6 |
| Chest T10–T11 | 2 / 1.6 | 2.6 | 1.8 |
| Chest T11–T12 | 2.1 / 1.7 | 1.3 | 2.3 |
| Chest T12–L1 | 2.3 / 1.9 | 0.5 | 2.2 |
| **Whole chest** | **17.4 / 14.3** | **21.4** | **17.8** |
| Lower back L1–L2 | 8 / 5 | 1 | 5 |
| Lower back L2–L3 | 10 / 3 | 1 | 5 |
| Lower back L3–L4 | 12 / 1 | 1.5 | 5 |
| Lower back L4–L5 | 13 / 2 | 1.5 | 3 |
| Lower back L5–sacrum | 9 / 5 | 1 | 1.5 |
| **Whole lower back** | **52 / 16** | **6** | **19.5** |

Where the numbers come from:

- **Neck, forward and back.** [25] measured the full range of every joint in
  standing people (94.5° from the skull to T1). It is split 59 : 41 into
  forward and back, so that the whole neck comes close to the 58° / 59° that
  [36] measured in 300 young adults. The joint under the skull is the
  exception: [25] found only 6.3° there, and the model takes the 3.5° forward
  and 21° back of [27].
- **Neck, turn.** [26], CT scans at the full turn to each side. More than half
  of the turn happens between C1 and C2.
- **Neck, tilt.** Half of the left-to-right range of [25]. The whole neck then
  tilts 34° to a side. Goniometer tables say 41° to 45° [3][36]; they measure
  the head against the trunk, so the upper chest joints count as well.
- **Chest, forward and back.** [29], CT scans in full forward and full backward
  bend, 31.7° from T1 to L1. The study has no scan in the middle, so the split
  into 55 % forward and 45 % back is an assumption. Its 50 subjects were
  patients with neck or lower-back trouble and a healthy chest spine, 55 years
  old on average, and they were bent passively. A young healthy spine may move
  more.
- **Chest, turn and tilt.** [30] and [31], healthy men. The values per joint
  add up to 21.4° and 17.8°; for T1 against L1 the same studies report 24.9°
  and 15.6°. The model uses the values per joint.
- **Lower back.** [32] for forward and back, half of the two-sided values of
  [33] for turn and tilt.
- **Chest and lower back together** give 69° forward, 30° back, 37° of tilt and
  27° of turn. The AAOS table for the trunk has 80, 25, 35 and 45 [37]. Its
  45° of turn is measured at the shoulders and is far more than the imaging
  studies find in the spine itself, about 31° [30][33].

Where the joints sit. A spine joint has no ball, so its point is the place
measured spines turn about:

- **Skull–C1**: the centre of a sphere through the two knobs under the skull
  that rest on C1. It is fitted on the stock body and scaled with the body, so
  at other heights it can lie up to 8 mm from a fresh fit.
- **C1–C2**: the middle of the peg of C2, which C1 turns around.
- **C2–C3 to C7–T1**: below and behind the middle of the top plate of the
  lower vertebra, by the distances of [28] taken as fractions of the plate
  depth (0.6 to 0.2 depths down and 0.4 to 0.1 back, less toward the lower
  joints). [28] stops at C6–C7; C7–T1 uses the fractions of C6–C7.
- **T1–T2 to T11–T12**: mid depth, 0.2 plate depths below the top plate of
  the lower vertebra. [35] found the centre 15 to 45 mm below the middle of
  the moving vertebra.
- **T12–L1 to L5–sacrum**: on the top plate of the lower bone, a quarter of
  its depth behind the middle [34].

Simplified: every joint has one fixed point (real centres wander while the
joint moves), side bend and turn are independent (in a real spine each brings
some of the other), and the limits of one joint do not depend on its
neighbours. The ribs are stiff on their vertebra and the breastbone is stiff
on T4, so at the chest limits the front ends of the ribs shift against the
breastbone by up to about 10 mm instead of bending. There is no joint between
the sacrum and the hip bones.

## Still not in the model

The small turn of the bent knee, the points listed as simplified for the jaw
and the spine above, and the fact that real joints limit each other (a bent
knuckle cannot spread). The whole-body poses straighten the spine; none of
them bends it.

## Reading the numbers in the editor

Limits are shown per joint in the rest pose of that joint: X is left / right,
Y is up / down, Z is front / back. A hinge has one axis and one Min / Max; its
positive direction is the one that makes the largest axis number positive, so
the same movement can be negative on one side and positive on the other. Left
joints: elbow 0 to 150, forearm −80 to 80 (+ is palm down), knee 0 to 135,
ankle −20 to 50 (+ is toes down), foot tilt −35 to 15 (+ lifts the outer edge),
finger joints −100 to 0 and −90 to 0 (− is bending), toes + is curling. The
base joint of a toe has three rows like every ball joint: X is the bend (+ is
curling), Y is sideways (+ moves the toe toward the body's left, so on the left
foot toward the little toe) and Z, the twist, is locked at 0.

The jaw has three rows: Open 0 to 33 (+ opens the mouth), Forward −1 to 11 mm
(+ is forward) and Side −10 to 10 mm (+ is toward the body's left). A spine
joint has Bend (+ is forward), Turn (+ is to the left) and Tilt (+ is to the
right). Under them the editor shows the same three rows for the whole neck,
chest or lower back. Their Min and Max are the sums in the table above; a
number typed there changes the limit of every joint in the region by the same
factor.

## Sources

1. [Physiopedia: Range of Motion Normative Values](https://www.physio-pedia.com/Range_of_Motion_Normative_Values)
2. [Norkin and White, Measurement of Joint Motion, table A.1](https://fadavispt.mhmedical.com/content.aspx?bookid=2124&sectionid=158980269)
3. [Hendriks et al. 2020, supplement: normal ROM values according to AAOS](https://cdn-links.lww.com/permalink/prsgo/b/prsgo_8_6_2020_04_17_hendriks_gox-d-20-00155r2_sdc1.pdf)
4. [AAOS reference chart](https://goniometer.io/rom-chart.pdf)
5. [CDC Normal Joint Range of Motion Study, ages 20 to 44](https://www.cdc.gov/ncbddd/jointrom/)
6. [Barakat et al. 2013: The range of movement of the thumb](https://pmc.ncbi.nlm.nih.gov/articles/PMC3653006/)
7. [OrthoNet: Hand exam](https://www.orthonet.on.ca/core-topics/hand-and-wrist-topics/hand-exam/)
8. [Musculoskeletal Key: Chronic finger injuries, table 8.2](https://musculoskeletalkey.com/chronic-finger-injuries/)
9. [Physiopedia: Lower Extremity Range of Motion](https://www.physio-pedia.com/Lower_Extremity_Range_of_Motion)
10. [Physiotutors: active range of motion of the ankle and foot](https://book.physiotutors.com/content/ankle-and-foot-assessment/basic-assessment-of-the-ankle-and-foot/active-range-of-motion-arom-of-the-ankle-and-foot/)
11. [ScienceDirect Topics: Sternoclavicular joint](https://www.sciencedirect.com/topics/immunology-and-microbiology/sternoclavicular-joint)
12. [Kenhub: Sternoclavicular joint](https://www.kenhub.com/en/library/anatomy/sternoclavicular-joint)
13. [Verywell Health: normal range of motion of joints](https://www.verywellhealth.com/what-is-normal-range-of-motion-in-a-joint-3120361)
14. [Ferrario et al. 2005: turning and gliding of the jaw during mouth opening](https://pubmed.ncbi.nlm.nih.gov/15777532/)
15. [Muto and Kanazawa 1996: linear and angular measurements of the mandible during maximal mouth opening](https://pubmed.ncbi.nlm.nih.gov/8765386/)
16. [Scripta Scientifica Medicinae Dentalis 2015: normal ranges of mouth opening and jaw movement](https://journals.mu-varna.bg/index.php/ssmd/article/download/1228/1235)
17. [Lewis, Buschang and Throckmorton 2001: sex differences in mandibular movements during opening and closing](https://www.sciencedirect.com/science/article/abs/pii/S0889540601682891)
18. [Matsumoto et al. 1995: turn and slide of the jaw at full opening in 50 people](https://pubmed.ncbi.nlm.nih.gov/9088164/)
19. Hernandez, Jasinevicius, Kaleinikova and Sadan 2010, Cranio 28(1): slope and inward angle of the knob path in 45 healthy people
20. [Dental Hypotheses 2018: revising average condylar inclinations, 50 healthy people](https://journals.lww.com/dhyp/fulltext/2018/09040/revising_average_condylar_inclinations_using.3.aspx)
21. [2025 comparison of two jaw-tracking systems in 26 people with a normal bite](https://pmc.ncbi.nlm.nih.gov/articles/PMC11886402/)
22. [Salame et al., International Arab Journal of Dentistry 17(4): ultrasound against mechanical recording of the knob path](https://e-journals.usj.edu.lb/iajd/vol17/iss4/1/)
23. [Applied Sciences 2025;15(11):5993: axiography in 30 people, with the textbook values](https://www.mdpi.com/2076-3417/15/11/5993)
24. [Utz, Duvenbeck and Oettershagen 1990: backward slide of the jaw in 117 people](https://pubmed.ncbi.nlm.nih.gov/2300795/)
25. [Zhou et al. 2020: range of every neck joint from the skull to T1, 8 healthy women](https://pmc.ncbi.nlm.nih.gov/articles/PMC6938025/)
26. [Zhao et al. 2013: turn of every neck joint, 16 healthy volunteers](https://pmc.ncbi.nlm.nih.gov/articles/PMC3701975/)
27. [Panjabi et al. 1988: movements of the two joints under the skull, 10 specimens](https://pubmed.ncbi.nlm.nih.gov/3194778/)
28. [Kim et al. 2019: centres of rotation of the neck joints C2 to C7, 3 healthy men](https://pmc.ncbi.nlm.nih.gov/articles/PMC6867919/)
29. [Morita et al. 2014: forward and backward bend of every chest joint, 50 patients](https://pmc.ncbi.nlm.nih.gov/articles/PMC3940794/)
30. [Fujimori et al. 2012: turn of every chest joint, 13 healthy men](https://pubmed.ncbi.nlm.nih.gov/22772578/)
31. [Fujimori et al. 2014: side bend of every chest joint, 15 healthy men](https://www.sciencedirect.com/science/article/abs/pii/S1529943013019694)
32. Pearcy, Portek and Shepherd 1984, Spine 9:294–297: forward and backward bend of every lower-back joint, 11 healthy men
33. [Pearcy and Tibrewal 1984: turn and side bend of every lower-back joint](https://pubmed.ncbi.nlm.nih.gov/6495028/)
34. Pearcy and Bogduk 1988, Spine 13:1033–1041: axes of rotation of the lower-back joints, as summarised in [this review](https://pmc.ncbi.nlm.nih.gov/articles/PMC10045105/)
35. [Panjabi et al. 1984: centres of rotation of the chest joints](https://pubmed.ncbi.nlm.nih.gov/6491788/)
36. [Journal of Turkish Spinal Surgery 2023: neck and lower-back ranges of 300 healthy adults aged 18 to 29](https://www.jtss.org/articles/normative-values-for-cervical-and-lumbar-range-of-motion-in-healthy-young-adults/doi/jtss.galenos.2023.33042)
37. [TheOTBench: AAOS values for the neck and the trunk](https://theotbench.com/rom/spine)
38. [Glasoe, Pena and Phadke 2014: angles of the big toe base joint in three stance positions, 31 women](https://onlinelibrary.wiley.com/doi/10.1186/1757-1146-7-29)
39. [Kim, Kwon, Kim and Jung 2013: big toe angle in the toe-spread-out exercise, 18 people](https://pubmed.ncbi.nlm.nih.gov/23640317/)
40. [WikiMSK: Metatarsophalangeal joints](https://wikimsk.org/wiki/Metatarsophalangeal_Joints)

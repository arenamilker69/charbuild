# Joint ranges: biology against the model

The default limits of the 78 body joints follow published clinical reference
values for healthy adults. The main reference is the AAOS set (American Academy
of Orthopaedic Surgeons), because it covers nearly every joint and is the one
most tables repeat. Where AAOS has no value, the source is named in the row.
Measured averages from the CDC study are added for comparison: real people vary
with age and sex, so these numbers are a guide, not a hard border.

All numbers are degrees unless a row says mm. "Before" is the model up to
commit `1d619fe`.

## Comparison

| Joint | Movement | Biological range | Model before | Model now |
|---|---|---|---|---|
| Neck | bend forward / back | 45 / 45 [3][4] | 60 / 60 | 45 / 45 |
| | turn left / right | 60 each [3][4] | 80 each | 60 each |
| | tilt to the side | 45 each [3][4] | 45 each | 45 each |
| Jaw | open | 32 to 39 of turning at the widest opening [14][15], 35 to 60 mm between the front teeth [16] | no joint, fixed to the skull | 35, about 55 mm between the front teeth |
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
| Big toe end joint | curl / straighten | 90 / 0 [9][10] | no joint | 90 / 0 |
| Other toes, base | lift / curl | 40 / 40 [9][10] | no joint | 40 / 40 |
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
6. **Fingers and toes** have joints of their own, with their points in the
   knuckles and their hinge lines across the finger or toe, measured per body.
7. **Poses.** The stock poses broke the corrected limits (an ankle bent up by
   95°, knees bent backward by 32°, arms crossed through the neck), so they
   were set up again inside the limits.
8. **Jaw.** The jaw was fixed to the skull. It is now a hinge of its own. The
   hinge line runs through the two knobs of the jaw in front of the ears (the
   condyle heads) and is measured from the jaw bone of each body; the joint
   point is halfway between them. Measured jaws turn 32° to 39° at the widest
   opening [14][15], and 35° puts about 55 mm between the front teeth of both
   stock bodies, inside the normal 35 to 60 mm [16]. A real jaw also slides
   forward by 12 to 20 mm while it opens [15][17]. The model does not slide,
   so its jaw swings back toward the neck: at 35° it clears the neck bones by
   about 4 mm, and at 40° the male jaw is inside them. That is why the limit
   is 35.

Still not in the model: spine joints (add them with **Add joint**), the forward
slide of the jaw and its 7 to 10 mm of side movement [16], the small turn of
the bent knee, and the fact that real joints limit each other (a bent knuckle
cannot spread).

## Reading the numbers in the editor

Limits are shown per joint in the rest pose of that joint: X is left / right,
Y is up / down, Z is front / back. A hinge has one axis and one Min / Max; its
positive direction is the one that makes the largest axis number positive, so
the same movement can be negative on one side and positive on the other. Left
joints: elbow 0 to 150, forearm −80 to 80 (+ is palm down), knee 0 to 135,
ankle −20 to 50 (+ is toes down), foot tilt −35 to 15 (+ lifts the outer edge),
finger joints −100 to 0 and −90 to 0 (− is bending), toes + is curling. The jaw
is 0 to 35 (+ opens the mouth).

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

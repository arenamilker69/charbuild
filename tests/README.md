# Tests

Two test kits for the joint system. The app does not need them to run.

## Node

```
tests/node/run.sh
```

Loads the app's modules into Node, without a browser, and checks the joint
maths. It prints one line per suite; a suite passed when the line shows
`exit 0`, `FAIL lines 0` and `0 fails`. Tested with Node 22.

| Suite | Checks |
|---|---|
| `t_new.js`, `t_std.js`, `t_edit.js` | the joint model, limits, poses, editing, mirroring |
| `t_own.js` | measured hinge axes on bodies of another size or sex |
| `t_jaw.js` | the jaw joint: track, slides, sizes, files |
| `t_spine.js`, `t_flesh_spine.js` | the 25 spine joints, the limits of a whole region, and flesh on the spine |
| `t_balls.js` | joint points measured from the bone meshes |
| `t_feet.js` | the standard flesh of the feet: points per bone, a closed skin, no bone outside it, the floor under the sole, the toe bones, the toe base joints, smooth normals |
| `t_paths.js`, `t_flesh.js`, `equiv_rig.js` | the rig against the joint table and the code from before this work |
| `check_refs.js` | every `Module.name` the app uses exists |

The three suites in the second-to-last row run with `LEGACY_TABLE=1 SEAMS=1`
(the old joint table in `legacy_table.js`, joint points on the bone seams).
`t_paths.js` also runs `t_model.js`, `t_custom.js` and `t_io.js`. `t_flesh.js`
and `equiv_rig.js` compare with the code of commit `97b55aa`, which they read
with `git show`, so they need that commit in the history.

## Browser

```
python3 serve_skeleton_studio.py 8000
cd tests/browser && npm install && ./runall.sh
```

The first line runs in the repository root and serves the app; the tests open
`http://127.0.0.1:8000/skeleton_fit.html` in a headless Chromium for Linux
(`puppeteer-core` with `@sparticuz/chromium`, about 100 MB). The whole run
takes about ten minutes. `./runall.sh t26 t28` runs single tests.

A test passed when its line shows `exit 0`, `FAIL lines 0`, `fails 0` and
`errors []`. `exit 0` alone is not a pass. `t3`, `t9`, `t11`, `t13`, `t16`,
`t19`, `t19b`, `t20` and `p4` print what they measured and have no tally.

| Test | Covers |
|---|---|
| `t4`, `t6`, `t10`, `t12`, `t15`, `t18`, `t21`, `t22` | the popup: point, link, bones, types, limits, own joints, mirroring, poses, files, scenes |
| `t23` | scenes and joints files, refused files, the jaw in a scene |
| `t26` | the jaw joint, profile change and Undo |
| `t27` | the spine, whole-region sliders and limits, Straighten, reach check |
| `t28` | Copy to other bodies, flagged joints, Pull into range, Undo, scene round trip |
| `t29` | axis buttons, a typed axis, a joints file from a body of another size, small windows |
| `t8`, `t25` | flesh on a finger joint; a joint added on the neck |
| `t30` | the standard flesh of the feet: what is drawn with the popup closed and open, the floor, Clear flesh, a scene; the toe base joints in the popup |
| the tests without a tally | screenshots of the popup, narrow windows, typing into the number fields |

`look6.mjs` takes screenshots of a posed body, for looking at a result.

## Scratch files

Logs, screenshots and scratch files go to `out/` in each folder. Git ignores
both.

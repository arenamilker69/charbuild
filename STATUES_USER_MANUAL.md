# Adding Your Own Statues — Caveman Manual

## The short version

1. Put your statue `.obj` file inside the folder `statues/user/`.
2. (Optional) Put a matching `.meta.json` sidecar file next to it to give it a name.
3. Refresh `skeleton_fit.html` in your browser.
4. Your statue shows up in the **Add statue** dropdown. Click **Spawn** to place it.

That's it. No code. No restarting the server.

---

## Step by step

### 1. Get your statue file

You need a Wavefront OBJ file. It must end in `.obj`.

Good sources:
- Scan the World (scan-the-world.org)
- MyMiniFactory, Cults3D, Thingiverse
- Museum websites (British Museum, Louvre, etc. — check their 3D download sections)
- Anything you scanned or made yourself

If you only have `.stl` or `.ply`, convert it to `.obj` first. Any converter works (Blender, MeshLab, online converters). The viewer reads OBJ.

### 2. Name it something sensible

The file name becomes the statue's name in the dropdown.

Examples:
- `venus_de_milo.obj` → shows as "Venus De Milo"
- `david.obj` → shows as "David"
- `my_scan_01.obj` → shows as "My Scan 01"

Use letters, numbers, underscores, and hyphens. Avoid spaces and weird characters.

### 3. (Optional) Add a sidecar info file

If you want a proper label, culture, era, and gender instead of guessed values, create a sidecar file with the **same name** plus `.meta.json`.

Example: your statue is `venus_de_milo.obj`. Create `venus_de_milo.meta.json` next to it:

```json
{
  "label": "Venus de Milo",
  "culture": "Greek",
  "era": "2nd century BCE",
  "gender": "female",
  "description": "Aphrodite of Milos. Missing arms. Full body.",
  "source": "Scan the World / Louvre",
  "sourceUrl": "https://example.com/venus",
  "height_m": 2.0,
  "spawn_scale": 1.0
}
```

Fields you can use (all optional):

| Field | What it does | Example |
|-------|--------------|---------|
| `label` | Name shown in dropdown | "Venus de Milo" |
| `culture` | Culture shown in dropdown | "Greek" |
| `era` | Time period shown in dropdown | "2nd century BCE" |
| `gender` | male / female / unknown | "female" |
| `description` | Extra info (shown in README only) | "Missing arms" |
| `source` | Where it came from | "Scan the World" |
| `sourceUrl` | Link to source page | "https://..." |
| `height_m` | Real height in metres (for reference) | 2.04 |
| `spawn_scale` | How big it spawns (1.0 = file's natural size) | 1.0 |

**Auto-scaling:** Every statue auto-scales to ~1.7 m tall at spawn
(skeleton size), regardless of what units the file uses. If your OBJ is
in millimetres (e.g. a 1307-unit-tall statue), the program detects that,
converts to metres, and scales it down so it stands beside the skeleton
instead of towering over it like a mountain. You can still resize it
afterwards with the Scale X/Y/Z controls.

If you skip the sidecar, the program guesses:
- Label = file name (underscores → spaces)
- Culture = "custom"
- Era = "user upload"
- Gender = "unknown"
- Spawn scale = auto-computed to make the statue ~1.7 m tall

### 4. Drop it in the folder

Put the `.obj` (and optional `.meta.json`) directly into `statues/`:

```
charbuild/
└── statues/
    ├── venus_de_milo.obj
    ├── venus_de_milo.meta.json
    ├── david.obj
    └── my_cool_scan.obj
```

### 5. Refresh the page

Open or refresh `skeleton_fit.html`. Your statue now appears in the **Add statue** dropdown at the bottom of the list.

Click **Spawn** → it appears in the 3D view beside the skeleton, already scaled to ~1.7 m tall.

### 6. Move, rotate, resize it

Use the controls under **Statues in scene**:
- World X / Y / Z — move it left-right, up-down, forward-back (metres)
- Rotate X / Y / Z — spin it on each axis (degrees)
- Scale X / Y / Z — stretch or squash it on each axis (×)

Place and turn take any number; a scale takes any number above 0. A skeleton
has the same World X / Y / Z and Rotate X / Y / Z fields under **Compare
bodies**.

Use **Fit all bodies** to reframe the camera so both skeleton and statue are in view.

Use **Skeleton vs statue** → pick a skeleton and your statue → **Measure nearest surface gap** to see how close they are (metres). That's your skeleton-to-statue comparison.

---

## Bonus: the flesh overlay on your skeletons

The flesh editor lets you build soft-tissue volumes (muscle, fat) on top of a
skeleton. It works alongside statues — both ride along in the same scene file.

1. Select a skeleton, then click **Flesh (B)** in the toolbar (or press `B`).
2. Click a bone in the 3D view to make it the active bone, or pick one from the
   bone dropdown. The panel shows which bone is active. Clicking an existing
   flesh point selects that point instead.
3. Click **+ Add point**. One press adds **one** point, at the **middle of the
   bone** (`0 0 0`). With nothing selected it goes on the bone the view has
   selected. If a point is already selected, the new point starts exactly on it.
   The **Opacity** slider fades the flesh so you can check the bones under it.
4. **Auto-shape** (in the same panel) makes a quick volume around the active
   bone: set **Points** (minimum 4, default 8), set **Flesh %** (how much to
   expand the fitted shape; 10 % default, 0 keeps it tight on the bone), then
   click **Add shape**. It fits a convex shape with that many points as
   closely around the bone as it can while the whole bone stays inside, then
   expands it about its middle by exactly the chosen %. Midline bones
   (head/spine/sternum) get a half-shape that mirrors cleanly.
5. Points are mirrored automatically and there is no switch or extra entry. The
   left and right of a bone are one flesh bone: the panel shows `Humerus`, not
   `Humerus L` and `Humerus R`, so there is never a side to pick. Each
   point is a single entity carrying its own reflection, so deleting or moving it
   affects both sides.
6. The point list groups points under their bone; click a group to collapse it.
   Click a point in the 3D view (either side) or its row to select it — both dots
   draw blue and the row highlights. Drag in the view to box-select points;
   Shift-drag adds to the selection. **Show point handles** hides only the bulky
   point markers; surfaces and connections stay visible. Click again to deselect;
   Shift-click or Ctrl/Cmd-click adds to the selection. The **X / Y / Z** fields
   show the selected point's offset relative to its bone: 0 0 0 is the bone's
   centre and 1 is its surface. Type a value and press Enter to move the point. With several points selected, the fields and the
   nudge buttons move all of them together. Press **Connect** to link them:
   2 points make a line, 3 make a triangle. In the view, `Z` undoes point
   edits, `Shift+Z` redoes, `Delete` removes the selection, and `C` toggles
   connections for the selected points.
7. Use the **X− / X+ / Y− / Y+ / Z− / Z+** buttons to nudge the selected point in
   steps of 0.05 of the bone box, **Snap to surface** to pull it onto the nearest point of the bone
   surface, or **Onto symmetry axis** to move it onto the plane that cuts the
   body in half (the middle of the head, the spine line).
8. **Delete points** removes the selection (and its mirror twin); **Clear flesh**
   wipes the current sex only. Close the panel with the **×** or by pressing `B`
   again.

**Nothing is saved automatically.** Flesh lives in the page for the session only,
and a reload starts again with the standard flesh of the legs and the hands
(`standard_flesh.json`, see the README). **Save flesh JSON** in the panel writes the flesh for
both sexes to a file, and **Load flesh JSON** reads one back. **Save scene** also
carries a `flesh` block, so one file can hold skeleton + statue + flesh.

Notes:
- Clicking a bone in the view only selects it. It never inserts a point.
- Points are stored bone-relative, so posing, resizing or swapping the skeleton
  keeps each point stuck to the bone; links between different bones stretch.
- Up to 500 points per sex.

---

## Rules / what works

| Needs | Yes / No |
|-------|----------|
| `.obj` file | Yes (required) |
| `.mtl` material file | No (ignored — statues draw in a flat stone color) |
| Textures / images | No (ignored) |
| `.stl` or `.ply` directly | No — convert to `.obj` first |
| Sidecar `.meta.json` | No (optional) |
| Restarting the server | No — just refresh the page |
| Internet after loading | No — files are read from your local folder |

---

## Troubleshooting

**My statue doesn't appear in the dropdown**
- Did you put it in `statues/user/`? (Not `statues/` directly.)
- Does it end in `.obj`?
- Did you refresh the page after adding it?
- Check the browser console (F12 → Console) for red errors.

**My statue is huge / tiny / invisible**
- It spawns at its file's natural size (scale 1.0). Use the **Scale X/Y/Z** controls to resize it.
- If it's behind or off-screen, click **Fit all bodies**.
- If it's pure white / invisible, check you're using an OBJ with actual vertex data (`v ` lines) and triangle faces (`f` lines).

**The sidecar JSON didn't take effect**
- Is the file named exactly `<statue>.meta.json` (same as the `.obj`)?
- Is it valid JSON? (No trailing commas, quotes around keys and strings.)
- Did you refresh the page?

---

## Where statues live

Your statues: `statues/*.obj` (+ optional `*.meta.json`)

Drop as many `.obj` files as you want directly into `statues/`. Each one
auto-appears in the dropdown after a page refresh. The program reads them
via `GET /api/user-statues` from the local server.

## Moving a statue by hand

The statue fields are exact but coarse to nudge. Press **H** to show a handle at
the selected statue:

- **X / Y / Z arrows** — dragging an arrow moves the statue along that one axis
- **rotation rings** — drag around a ring to rotate about its axis
- **H** again to hide the handles

The handles are centred on the statue and sized to it. Scaling is done with the
**Scale** fields.

The number fields update as you drag, so you can still type an exact value.

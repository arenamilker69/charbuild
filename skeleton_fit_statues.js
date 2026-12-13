'use strict';

// Statue scanning, spawn, transform controls and the skeleton-vs-statue gap.
const SkeletonFitStatues = (() => {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  let statues = [], selectedId = null, index = [], loaded = false, nextId = 1;
  let deps = {};

  function boundsOf(vertices) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of vertices) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
    return { min, max };
  }
  function createStatue(spec, objText) {
    let hasObjectLine = false;
    for (const raw of objText.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line[0] === '#') continue;
      const part = line.split(/\s+/);
      if (part[0] === 'o') { hasObjectLine = true; break; }
      if (part[0] === 'v') break;
    }
    if (!hasObjectLine) objText = `o ${spec.label.replace(/\s+/g, '_')}\n` + objText;
    const parsed = SkeletonFitGeometry.parseOBJ(objText);
    if (!parsed.objects.length) throw new Error(`Statue ${spec.key} contains no geometry.`);
    const mesh = parsed.objects[0];
    mesh.category = 'statue';
    const box = boundsOf(mesh.vertices);
    const rawHeight = box.max[1] - box.min[1];
    const unitScale = rawHeight > 100 ? 0.001 : 1;
    for (const v of mesh.vertices) { v[0] *= unitScale; v[1] *= unitScale; v[2] *= unitScale; }
    mesh.box = boundsOf(mesh.vertices);
    const heightM = mesh.box.max[1] - mesh.box.min[1];
    const spawnScale = heightM > 0 ? 1.7 / heightM : 1;
    const center = [0, 1, 2].map(i => (mesh.box.min[i] + mesh.box.max[i]) / 2);
    spec.spawnScale = spawnScale;
    spec.height_m = spec.height_m || heightM;
    return {
      id: nextId++, key: spec.key, label: spec.label, culture: spec.culture, era: spec.era,
      gender: spec.gender, source: spec.source, sourceUrl: spec.sourceUrl, height_m: spec.height_m,
      file: spec.file, spawnScale,
      meshes: [mesh], worldX: 0, worldY: 0, worldZ: 0, rotX: 0, rotY: 0, rotZ: 0,
      scaleX: spawnScale, scaleY: spawnScale, scaleZ: spawnScale,
      center, uniformScale: true, opacity: 1,
      buffers: null, drawCount: 0, meshBounds: null,
      pickMeshes: [{ name: mesh.name, vertices: mesh.vertices, faces: mesh.faces, box: mesh.box }]
    };
  }
  const byId = id => statues.find(statue => statue.id === id) || null;
  const selected = () => byId(selectedId);
  const $ = id => deps.$ ? deps.$(id) : (typeof document === 'undefined' ? null : document.getElementById(id));
  function renderOptions() {
    const select = $('statuePick');
    if (!select) return;
    select.replaceChildren(...index.map(spec => new Option(`${spec.label} (${spec.culture}, ${spec.era}) · ${spec.gender}`, spec.key)));
  }
  async function loadIndex(force = false) {
    if (loaded) return index;
    index = [];
    try {
      const resp = await fetch('/api/user-statues');
      if (resp.ok) {
        const specs = await resp.json();
        if (Array.isArray(specs)) for (const spec of specs) if (!index.find(existing => existing.key === spec.key)) index.push(spec);
      }
    } catch (error) {
      loaded = false;
      console.warn('Could not load statues:', error);
    }
    loaded = true;
    renderOptions();
    return index;
  }
  async function add(key) {
    const spec = index.find(candidate => candidate.key === key);
    if (!spec) { deps.message('Unknown statue.', true); return; }
    deps.$('headerStatus').textContent = `Loading ${spec.label} scan…`;
    try {
      const response = await fetch(`statues/${spec.file}`);
      if (!response.ok) throw new Error(`Could not load ${spec.file}.`);
      const statue = createStatue(spec, await response.text());
      const scale = spec.spawnScale ?? spec.spawn_scale ?? 1;
      statue.scaleX = statue.scaleY = statue.scaleZ = scale;
      statue.worldX = 1.0 + statues.length * 1.8;
      statue.worldY = statue.center ? statue.center[1] : 0;
      deps.upload(statue);
      statues.push(statue);
      selectedId = statue.id;
      renderList();
      deps.draw();
      deps.fitAll();
      deps.$('headerStatus').textContent = `${statues.length} statue${statues.length === 1 ? '' : 's'} in scene`;
    } catch (error) {
      deps.$('headerStatus').textContent = `Statue load failed: ${error.message}`;
      deps.$('fitStatus').className = 'status error';
      deps.$('fitStatus').textContent = error.message;
      console.error('addStatue failed:', error);
    }
  }
  function select(id) {
    selectedId = id;
    renderList();
    deps.draw();
  }
  function remove(id) {
    const statue = byId(id);
    if (!statue) return;
    deps.dispose(statue);
    statues = statues.filter(item => item.id !== id);
    if (selectedId === id) selectedId = statues[0]?.id ?? null;
    renderList();
    deps.draw();
  }
  function renderList() {
    const $ = deps.$;
    $('statueCount').textContent = statues.length;
    $('statueList').innerHTML = '';
    for (const statue of statues) {
      const card = document.createElement('div');
      card.className = `body-card${statue.id === selectedId ? ' selected' : ''}`;
      const pick = document.createElement('button');
      pick.className = 'body-pick';
      pick.innerHTML = `<strong>${statue.label}</strong><small>${statue.culture} · ${statue.era} · ${statue.gender} · scan height ${(statue.height_m || 0).toFixed(2)} m</small>`;
      pick.addEventListener('click', () => select(statue.id));
      const kill = document.createElement('button');
      kill.className = 'body-x';
      kill.title = 'Remove this statue';
      kill.textContent = '×';
      kill.addEventListener('click', () => remove(statue.id));
      card.append(pick, kill);
      $('statueList').append(card);
    }
    $('removeStatue').disabled = !statues.length;
    const selectNode = $('cmpStatue');
    selectNode.replaceChildren(...statues.map(statue => new Option(`${statue.label} (statue ${statues.indexOf(statue) + 1})`, String(statue.id))));
    if (statues.length && !statues.some(statue => String(statue.id) === selectNode.value)) selectNode.value = String(statues[0].id);
    syncControls();
  }
  function syncControls() {
    const $ = deps.$, statue = selected(), disabled = !statue, uniform = statue && statue.uniformScale;
    for (const id of ['statueWorldX', 'statueWorldY', 'statueWorldZ', 'statueRotX', 'statueRotY', 'statueRotZ', 'statueScaleX', 'statueScaleY', 'statueScaleZ', 'removeStatue']) $(id).disabled = disabled;
    $('statueUniformScale').disabled = disabled;
    $('statueUniformScale').checked = Boolean(uniform);
    if (!statue) return;
    $('statueWorldX').value = statue.worldX.toFixed(2);
    $('statueWorldY').value = statue.worldY.toFixed(2);
    $('statueWorldZ').value = statue.worldZ.toFixed(2);
    $('statueRotX').value = statue.rotX.toFixed(0);
    $('statueRotY').value = statue.rotY.toFixed(0);
    $('statueRotZ').value = statue.rotZ.toFixed(0);
    $('statueScaleX').value = statue.scaleX.toFixed(2);
    $('statueScaleY').value = (uniform ? statue.scaleX : statue.scaleY).toFixed(2);
    $('statueScaleZ').value = (uniform ? statue.scaleX : statue.scaleZ).toFixed(2);
    $('statueScaleY').disabled = disabled || uniform;
    $('statueScaleZ').disabled = disabled || uniform;
    $('statueOpacity').value = statue.opacity.toFixed(2);
  }
  function setField(field, prop, lo, hi) {
    const statue = selected();
    if (!statue) return;
    statue[prop] = clamp(Number(deps.$(field).value) || 0, lo, hi);
    if (statue.uniformScale && field === 'statueScaleX') statue.scaleY = statue.scaleZ = statue.scaleX;
    deps.upload(statue);
    syncControls();
    deps.draw();
  }
  function setOpacity() {
    const statue = selected();
    if (!statue) return;
    statue.opacity = clamp(Number(deps.$('statueOpacity').value) || 1, 0, 1);
    deps.draw();
  }
  async function measureGap(body) {
    const $ = deps.$, statue = selected();
    if (!body || !statue) { $('cmpResult').textContent = 'Select a skeleton and a statue first.'; return; }
    $('cmpResult').textContent = 'Measuring surface gap…';
    try {
      const gap = await Promise.resolve(SkeletonFitRig.surfaceGapBetween(body, statue));
      const bodyHeight = body.meshBounds ? body.meshBounds.max[1] - body.meshBounds.min[1] : 0;
      const statueHeight = statue.meshBounds ? (statue.meshBounds.max[1] - statue.meshBounds.min[1]) * statue.scaleY : 0;
      const result = $('cmpResult');
      result.className = 'status';
      result.innerHTML = `<strong>Nearest surface gap: ${gap.toFixed(3)} m</strong><br>` +
        `Skeleton height: ${bodyHeight.toFixed(2)} m · statue height: ${statueHeight.toFixed(2)} m · ` +
        `gap is ${(gap / Math.max(bodyHeight, 0.001) * 100).toFixed(1)}% of skeleton height`;
    } catch (error) {
      $('cmpResult').className = 'status error';
      $('cmpResult').textContent = error.message;
    }
  }
  // In-view statue gizmo, toggled with H: drag to move, right-drag to turn, wheel
  // to scale, so the statue can be placed by hand instead of typed into fields.
  let gizmo = false;
  const gizmoOn = () => gizmo;
  function setGizmo(on) {
    gizmo = Boolean(on);
    const card = deps.$ && deps.$('statueGizmo');
    if (card) card.hidden = !gizmo || !selected();
    if (deps.draw) deps.draw();
    return gizmo;
  }
  const toggleGizmo = () => setGizmo(!gizmo);
  // the statue's own middle in world space, so the handle sits on the statue
  function anchorOf(statue) {
    const c = statue.center || [0, 0, 0];
    return [
      statue.worldX + c[0] * statue.scaleX,
      statue.worldY + c[1] * statue.scaleY,
      statue.worldZ + c[2] * statue.scaleZ
    ];
  }
  // projectPoint returns page coordinates (canvas rect plus the projected
  // position). The overlay canvas sits at the top-left of the stage, which is
  // the canvas origin, so page coordinates have to be turned back into
  // canvas-relative ones or the handle is drawn off to the side.
  function screenOf(statue, camera, canvas) {
    if (!camera || !canvas || !statue) return null;
    const rect = canvas.getBoundingClientRect();
    const page = SkeletonFitCamera.projectPoint(camera, anchorOf(statue), rect);
    if (!page) return null;
    return [page[0] - rect.left, page[1] - rect.top];
  }
  // Hit test: the handle itself, or anywhere on the statue's projected bounds,
  // so you can grab the statue rather than having to find a small target.
  function hitGizmo(x, y, camera, canvas) {
    const statue = selected();
    if (!gizmo || !statue || !canvas || !camera) return false;
    const rect = canvas.getBoundingClientRect();
    const local = screenOf(statue, camera, canvas);
    if (local && Math.hypot(x - rect.left - local[0], y - rect.top - local[1]) <= 24) return true;
    // project the statue's box corners and test the screen box
    const box = statue.meshBounds;
    if (!box) return false;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const corner of [box.min, box.max]) {
      for (let i = 0; i < 8; i++) {
        const p = [
          (i & 1 ? box.max : box.min)[0],
          (i & 2 ? box.max : box.min)[1],
          (i & 4 ? box.max : box.min)[2]
        ];
        const page = SkeletonFitCamera.projectPoint(camera, [
          statue.worldX + p[0] * statue.scaleX,
          statue.worldY + p[1] * statue.scaleY,
          statue.worldZ + p[2] * statue.scaleZ
        ], rect);
        if (!page) continue;
        minX = Math.min(minX, page[0] - rect.left); maxX = Math.max(maxX, page[0] - rect.left);
        minY = Math.min(minY, page[1] - rect.top); maxY = Math.max(maxY, page[1] - rect.top);
      }
    }
    if (!Number.isFinite(minX)) return false;
    return x - rect.left >= minX - 6 && x - rect.left <= maxX + 6 && y - rect.top >= minY - 6 && y - rect.top <= maxY + 6;
  }
  // A drag is turned into world movement at the statue's depth, so pointer travel
  // and statue travel stay proportional however far the camera is.
  function moveBy(statue, dx, dy, camera) {
    if (!statue) return;
    const step = 0.0016 * Math.max(0.25, camera ? camera.distance : 1);
    statue.worldX = clamp(statue.worldX + dx * step, -10, 10);
    statue.worldY = clamp(statue.worldY - dy * step, -10, 10);
    deps.upload(statue);
    syncControls();
    deps.draw();
  }
  function wrapDegrees(value) {
    let v = value % 360;
    if (v > 180) v -= 360;
    if (v < -180) v += 360;
    return Math.round(v * 100) / 100;
  }
  function rotateBy(statue, dx, dy) {
    if (!statue) return;
    statue.rotY = wrapDegrees(statue.rotY + dx * 0.5);
    statue.rotX = wrapDegrees(statue.rotX + dy * 0.5);
    deps.upload(statue);
    syncControls();
    deps.draw();
  }
  function scaleBy(statue, steps) {
    if (!statue) return;
    const factor = Math.pow(1.08, steps);
    statue.scaleX = clamp(statue.scaleX * factor, 0.01, 20);
    if (statue.uniformScale) statue.scaleY = statue.scaleZ = statue.scaleX;
    else {
      statue.scaleY = clamp(statue.scaleY * factor, 0.01, 20);
      statue.scaleZ = clamp(statue.scaleZ * factor, 0.01, 20);
    }
    deps.upload(statue);
    syncControls();
    deps.draw();
  }
  // ---- gizmo geometry -------------------------------------------------------
  // Handles are described in 3D and projected, so they line up with the statue
  // from any camera angle instead of being a flat screen overlay.
  const AXES = [
    { key: 'x', name: 'X', dir: [1, 0, 0], colour: '#c0392b' },
    { key: 'y', name: 'Y', dir: [0, 1, 0], colour: '#1e8449' },
    { key: 'z', name: 'Z', dir: [0, 0, 1], colour: '#2c62b8' }
  ];
  const HANDLE_METRES = 0.42;   // axis arm length in world metres
  const HIT_PIXELS = 12;

  function gizmoFrame(statue) {
    // arms scale with the statue so they read at any size
    const arm = HANDLE_METRES * Math.max(0.6, Math.min(4, statue.scaleX || 1));
    return { origin: anchorOf(statue), arm };
  }
  function projectLocal(statue, local, camera, canvas) {
    const rect = canvas.getBoundingClientRect();
    const page = SkeletonFitCamera.projectPoint(camera, local, rect);
    return page ? [page[0] - rect.left, page[1] - rect.top] : null;
  }
  function axisTips(statue, camera, canvas) {
    const { origin, arm } = gizmoFrame(statue);
    return AXES.map(axis => {
      const tipWorld = [0, 1, 2].map(i => origin[i] + axis.dir[i] * arm);
      const tip = projectLocal(statue, tipWorld, camera, canvas);
      const base = projectLocal(statue, origin, camera, canvas);
      return base && tip ? { ...axis, base, tip, arm } : null;
    }).filter(Boolean);
  }
  // which axis handle is under the pointer, or null
  function hitAxis(x, y, camera, canvas) {
    const statue = selected();
    if (!gizmo || !statue || !camera || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = x - rect.left, py = y - rect.top;
    let best = null, bestDistance = HIT_PIXELS;
    for (const axis of axisTips(statue, camera, canvas)) {
      const d = distanceToSegment(px, py, axis.base, axis.tip);
      if (d < bestDistance) { bestDistance = d; best = axis.key; }
    }
    return best;
  }
  function distanceToSegment(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    if (!len2) return Math.hypot(px - a[0], py - a[1]);
    let t = ((px - a[0]) * dx + (py - a[1]) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a[0] + dx * t), py - (a[1] + dy * t));
  }
  // Dragging along an axis: the pointer travel is projected onto that axis's
  // screen direction, so the statue follows the arrow rather than the mouse.
  function moveAlongAxis(statue, axisKey, from, to, camera, canvas) {
    const statueNow = statue;
    const { origin, arm } = gizmoFrame(statueNow);
    const axis = AXES.find(a => a.key === axisKey);
    if (!axis) return;
    const rect = canvas.getBoundingClientRect();
    const basePage = SkeletonFitCamera.projectPoint(camera, origin, rect);
    const tipPage = SkeletonFitCamera.projectPoint(camera, [0, 1, 2].map(i => origin[i] + axis.dir[i] * arm), rect);
    if (!basePage || !tipPage) return;
    const sx = tipPage[0] - basePage[0], sy = tipPage[1] - basePage[1];
    const len2 = sx * sx + sy * sy;
    if (len2 < 1) return;
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const t = (dx * sx + dy * sy) / len2;   // fraction of the arm travelled
    const metress = t * arm;
    const prop = axisKey === 'x' ? 'worldX' : axisKey === 'y' ? 'worldY' : 'worldZ';
    statueNow[prop] = clamp(statueNow[prop] + metress, -10, 10);
    deps.upload(statueNow);
    syncControls();
    deps.draw();
  }
  // Rotation rings: one per axis, drawn as a projected circle around the statue.
  const RING_SEGMENTS = 48;
  function ringPoints(statue, axisKey, camera, canvas) {
    const { origin, arm } = gizmoFrame(statue);
    const radius = arm * 1.25;
    const pts = [];
    for (let i = 0; i <= RING_SEGMENTS; i++) {
      const a = (i / RING_SEGMENTS) * Math.PI * 2;
      const c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      const local = axisKey === 'x' ? [origin[0], origin[1] + c, origin[2] + s]
        : axisKey === 'y' ? [origin[0] + c, origin[1], origin[2] + s]
        : [origin[0] + c, origin[1] + s, origin[2]];
      const p = projectLocal(statue, local, camera, canvas);
      if (p) pts.push(p);
    }
    return pts;
  }
  function hitRing(x, y, camera, canvas) {
    const statue = selected();
    if (!gizmo || !statue || !camera || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = x - rect.left, py = y - rect.top;
    for (const axis of AXES) {
      const pts = ringPoints(statue, axis.key, camera, canvas);
      for (let i = 1; i < pts.length; i++) {
        if (distanceToSegment(px, py, pts[i - 1], pts[i]) <= 9) return axis.key;
      }
    }
    return null;
  }
  function rotateAboutAxis(statue, axisKey, from, to, camera, canvas) {
    const rect = canvas.getBoundingClientRect();
    const origin = anchorOf(statue);
    const centre = SkeletonFitCamera.projectPoint(camera, origin, rect);
    if (!centre) return;
    const a0 = Math.atan2(from[1] - centre[1], from[0] - centre[0]);
    const a1 = Math.atan2(to[1] - centre[1], to[0] - centre[0]);
    let delta = (a1 - a0) * 180 / Math.PI;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const prop = axisKey === 'x' ? 'rotX' : axisKey === 'y' ? 'rotY' : 'rotZ';
    statue[prop] = wrapDegrees(statue[prop] + delta);
    deps.upload(statue);
    syncControls();
    deps.draw();
  }
  function drawGizmo(camera, canvas) {
    const card = deps.$ && deps.$('statueGizmo');
    if (!card) return;
    const statue = selected();
    card.hidden = !gizmo || !statue;
    if (card.hidden || !camera || !canvas) return;
    const ratio = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth)), h = Math.max(1, Math.floor(canvas.clientHeight));
    if (card.width !== Math.floor(w * ratio) || card.height !== Math.floor(h * ratio)) {
      card.width = Math.floor(w * ratio); card.height = Math.floor(h * ratio);
    }
    const ctx = card.getContext && card.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const at = screenOf(statue, camera, canvas);
    if (!at) return;
    ctx.save();
    // rings first, so the arrows sit on top of them
    for (const axis of AXES) {
      const pts = ringPoints(statue, axis.key, camera, canvas);
      if (pts.length < 2) continue;
      ctx.strokeStyle = axis.colour;
      ctx.globalAlpha = hover === 'ring-' + axis.key ? 1 : 0.45;
      ctx.lineWidth = hover === 'ring-' + axis.key ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // three axis arrows
    for (const axis of axisTips(statue, camera, canvas)) {
      const on = hover === 'axis-' + axis.key;
      ctx.strokeStyle = axis.colour;
      ctx.fillStyle = axis.colour;
      ctx.lineWidth = on ? 3.5 : 2.5;
      ctx.beginPath(); ctx.moveTo(axis.base[0], axis.base[1]); ctx.lineTo(axis.tip[0], axis.tip[1]); ctx.stroke();
      // arrow head
      const ang = Math.atan2(axis.tip[1] - axis.base[1], axis.tip[0] - axis.base[0]);
      const head = on ? 11 : 9;
      ctx.beginPath();
      ctx.moveTo(axis.tip[0], axis.tip[1]);
      ctx.lineTo(axis.tip[0] - Math.cos(ang - 0.4) * head, axis.tip[1] - Math.sin(ang - 0.4) * head);
      ctx.lineTo(axis.tip[0] - Math.cos(ang + 0.4) * head, axis.tip[1] - Math.sin(ang + 0.4) * head);
      ctx.closePath(); ctx.fill();
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.fillText(axis.name, axis.tip[0] + 8 * Math.cos(ang), axis.tip[1] + 8 * Math.sin(ang) + 4);
    }
    // centre point
    ctx.fillStyle = '#203044';
    ctx.beginPath(); ctx.arc(at[0], at[1], 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  let hover = null;
  function setHover(which) {
    if (hover === which) return;
    hover = which;
    if (deps.draw) deps.draw();
  }
  function bind(context) {
    deps = { ...context, $: context.$ , message: context.message || (() => {}) };
    const $ = deps.$;
    $('spawnStatue').addEventListener('click', async () => {
      try { await loadIndex(); await add($('statuePick').value); } catch (error) { deps.message(error.message, true); }
    });
    for (const [id, prop, lo, hi] of [
      ['statueWorldX', 'worldX', -10, 10], ['statueWorldY', 'worldY', -10, 10], ['statueWorldZ', 'worldZ', -10, 10],
      ['statueRotX', 'rotX', -180, 180], ['statueRotY', 'rotY', -180, 180], ['statueRotZ', 'rotZ', -180, 180],
      ['statueScaleX', 'scaleX', 0.01, 20], ['statueScaleY', 'scaleY', 0.01, 20], ['statueScaleZ', 'scaleZ', 0.01, 20]
    ]) $(id).addEventListener('change', () => setField(id, prop, lo, hi));
    $('statueUniformScale').addEventListener('change', () => {
      const statue = selected();
      if (!statue) return;
      statue.uniformScale = $('statueUniformScale').checked;
      syncControls();
      deps.draw();
    });
    $('statueOpacity').addEventListener('input', setOpacity);
    $('removeStatue').addEventListener('click', () => { if (selected()) remove(selectedId); });
    $('measureGap').addEventListener('click', () => measureGap(deps.body()));
  }
  return {
    bind, loadIndex, add, select, remove, removeSelected: () => remove(selectedId), renderList,
    syncControls, get: () => statues, selected, selectedId: () => selectedId,
    setSelected: id => { selectedId = id; }, measureGap,
    toggleGizmo, setGizmo, gizmoOn, hitAxis, hitRing, hitGizmo, setHover, moveAlongAxis, rotateAboutAxis, moveBy, rotateBy, scaleBy, drawGizmo, screenOf
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitStatues;

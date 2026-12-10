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
    setSelected: id => { selectedId = id; }, measureGap
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitStatues;

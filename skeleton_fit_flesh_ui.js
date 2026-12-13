'use strict';

// The B-key flesh popup: point list, bone-local nudging, connecting, mirroring.
const SkeletonFitFleshUI = (() => {
  const { SEXES } = SkeletonFitFlesh;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const AXES = ['X', 'Y', 'Z'];

  function createFleshUI(deps) {
    const { canvas, getBody, getStore, setStore, onChange, camera, getSurfacePoint, getSource } = deps;
    let open = false, sex = null, activeBone = null, activeId = null, selected = [], card = null, message = '', nodes = null, fileInput = null, opacity = 1;
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    };
    const body = () => getBody();
    const storeFor = target => getStore(target?.sex || sex);
    const store = () => storeFor(body());
    const editable = () => {
      const b = body();
      return Boolean(b && b.sex === sex);
    };
    const names = () => (body()?.meshes || []).map(mesh => mesh.name);
    // the point the XYZ fields edit: the one clicked last, never store order
    const active = () => {
      const points = store()?.points || [];
      return points.find(point => point.id === activeId) || null;
    };
    // the only way selection changes: `selected` and `activeId` always agree
    function setSelection(ids, active = null) {
      const have = new Set((store()?.points || []).map(point => point.id));
      const next = [...new Set(ids)].filter(id => have.has(id));
      selected = next;
      activeId = active != null && next.includes(active) ? active : next[next.length - 1] ?? null;
    }
    function prune() {
      setSelection(selected, activeId);
    }


    function ensureNodes() {
      if (card) return;
      const overlay = el('div');
      overlay.id = 'fleshOverlay';
      overlay.hidden = true;
      card = el('div', 'flesh-card', '');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'Flesh editor');
      const head = el('div', 'flesh-head');
      head.append(el('h2', '', 'Flesh'), el('span', 'kbd', 'B'), (() => {
        const x = el('button', 'flesh-x', '×');
        x.title = 'Close the flesh editor (B)';
        x.addEventListener('click', () => setOpen(false));
        return x;
      })());
      const tabs = el('div', 'flesh-tabs');
      for (const s of SEXES) {
        const b = el('button', '', s === 'male' ? 'Male' : 'Female');
        b.dataset.sex = s;
        b.addEventListener('click', () => {
          sex = s;
          setSelection([]);
          const current = body();
          message = current && current.sex !== s ? `This is the ${s} flesh store. Spawn a ${s} body to edit it.` : '';
          repaint();
        });
        tabs.append(b);
      }
      const bone = el('div', 'flesh-bone');
      bone.id = 'fleshBone';
      const list = el('div', 'flesh-list');
      list.id = 'fleshList';
      const grid = el('div', 'flesh-grid3');
      const boxes = [];
      AXES.forEach((axis, i) => {
        const box = el('div', 'fbox');
        const label = el('label', '', axis);
        const input = el('input');
        input.id = `fleshLocal${axis}`;
        input.type = 'number';
        input.step = '0.02';
        input.min = -SkeletonFitFlesh.LIMIT;
        input.max = SkeletonFitFlesh.LIMIT;
        input.addEventListener('change', () => readFields());
        box.append(label, input);
        box.dataset.axis = String(i);
        boxes.push(input);
        grid.append(box);
      });
      const nudge = el('div', 'flesh-nudge');
      AXES.forEach((axis, i) => {
        for (const step of [-0.05, 0.05]) {
          const b = el('button', '', `${axis}${step > 0 ? '+' : '−'}`);
          b.title = `Nudge ${axis} ${step > 0 ? 'out' : 'in'} by 0.05 of the bone box`;
          b.addEventListener('click', () => nudgeAxis(i, step));
          nudge.append(b);
        }
      });
      const auto = el('div', 'flesh-auto');
      auto.append(el('div', 'flesh-auto-title', 'Auto-shape around bone'));
      const autoRow = el('div', 'flesh-auto-row');
      const shapeWrap = el('div');
      shapeWrap.append(el('label', '', 'Shape'));
      const shapeSelect = el('select');
      shapeSelect.id = 'fleshShape';
      for (const [id, spec] of Object.entries(SkeletonFitFlesh.SHAPES || {})) {
        const opt = el('option', '', spec.label);
        opt.value = id;
        shapeSelect.append(opt);
      }
      shapeWrap.append(shapeSelect);
      const padWrap = el('div');
      padWrap.append(el('label', '', 'Flesh %'));
      const padInput = el('input');
      padInput.id = 'fleshPad';
      padInput.type = 'number';
      padInput.min = '-50';
      padInput.max = '300';
      padInput.step = '5';
      padInput.value = '10';
      padWrap.append(padInput);
      const ptsWrap = el('div');
      ptsWrap.append(el('label', '', 'Points'));
      const ptsInput = el('input');
      ptsInput.id = 'fleshPointCount';
      ptsInput.type = 'number';
      ptsInput.min = '4';
      ptsInput.step = '1';
      ptsInput.value = '8';
      ptsInput.title = 'How many points the flesh shape may use (min 4, no maximum)';
      ptsWrap.append(ptsInput);
      const addShapeBtn = el('button', '', 'Add shape');
      addShapeBtn.id = 'fleshAddShape';
      addShapeBtn.title = 'Auto-create flesh points around the selected bone (or all selected bones)';
      addShapeBtn.addEventListener('click', addAutoShape);
      autoRow.append(shapeWrap, padWrap, ptsWrap, addShapeBtn);
      auto.append(autoRow);
      const io = el('div', 'flesh-io');
      const saveBtn = el('button', '', 'Save flesh JSON');
      saveBtn.id = 'fleshSave';
      saveBtn.title = 'Download the flesh points for both sexes as JSON';
      saveBtn.addEventListener('click', saveFlesh);
      const loadBtn = el('button', '', 'Load flesh JSON');
      loadBtn.id = 'fleshLoad';
      loadBtn.title = 'Replace the flesh points with a saved JSON file';
      loadBtn.addEventListener('click', () => {
        if (!fileInput) {
          fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.accept = 'application/json,.json';
          fileInput.addEventListener('change', loadFlesh);
        }
        fileInput.click();
      });
      io.append(saveBtn, loadBtn);
      const actions = el('div', 'flesh-actions');
      const buttons = new Map();
      const mk = (id, text, cls, fn, title) => {
        const b = el('button', cls, text);
        b.id = id;
        b.addEventListener('click', fn);
        buttons.set(id, b);
        actions.append(b);
        return b;
      };
      mk('fleshAdd', '＋ Add point', 'primary grow', addAtSelection, 'Click a bone in the view, then add a point on it');
      mk('fleshSurface', 'Snap to surface', '', snapToSurface, 'Move the selected point onto the nearest bone surface');
      mk('fleshAxis', 'Onto symmetry axis', '', snapToAxis, 'Move the selected point onto the plane that cuts the body in half, for the head and spine');
      mk('fleshConnect', 'Connect', '', () => run(() => {
        const s = store();
        const made = SkeletonFitFlesh.connect(s, selected);
        if (!made) message = 'Those points are already connected.';
        else message = `Connected ${made} link${made === 1 ? '' : 's'}.`;
        return made > 0;
      }), 'Link the selected points');
      mk('fleshDisconnect', 'Disconnect', '', () => run(() => {
        const removed = SkeletonFitFlesh.disconnect(store(), selected);
        message = removed ? `Removed ${removed} link${removed === 1 ? '' : 's'}.` : 'No links between the selected points.';
        return removed > 0;
      }), 'Remove links between the selected points');
      mk('fleshDelete', 'Delete points', 'danger', () => run(() => {
        const s = store();
        const count = SkeletonFitFlesh.deletePoints(s, selected);
        setSelection([]);
        message = `Deleted ${count} point${count === 1 ? '' : 's'}.`;
        return count > 0;
      }), 'Delete selected points and their links');
      mk('fleshClear', 'Clear flesh', 'danger', () => run(() => {
        SkeletonFitFlesh.clearStore(store());
        setSelection([]);
        message = 'Flesh cleared for this sex.';
        return true;
      }), 'Remove all flesh for the current sex');
      const fade = el('label', 'flesh-check');
      const fadeInput = el('input');
      fadeInput.type = 'range';
      fadeInput.id = 'fleshOpacity';
      fadeInput.min = '0';
      fadeInput.max = '1';
      fadeInput.step = '0.05';
      fadeInput.value = '1';
      const fadeText = el('span', '', 'Opacity 100%');
      fadeInput.addEventListener('input', () => {
        opacity = clamp(Number(fadeInput.value) || 0, 0, 1);
        fadeText.textContent = `Opacity ${Math.round(opacity * 100)}%`;
        onChange();
      });
      fade.append(fadeInput, fadeText);
      const msg = el('div', 'flesh-msg');
      msg.id = 'fleshMsg';
      const hint = el('p', 'flesh-hint', 'Click two or more points to build a line, three for a membrane.');
      card.append(head, tabs, bone, fade, list, grid, nudge, auto, actions, io, msg, hint);
      overlay.append(card);
      if (document.body) document.body.append(overlay);
      const widget = id => buttons.get(id);
      nodes = {
        overlay, bone, list, msg, tabs, hint, fade: fadeInput, fadeText,
        button: id => widget(id),
        input: axis => boxes[axis],
        shape: shapeSelect, pad: padInput, pts: ptsInput, addShape: addShapeBtn
      };
    }

    const setMessage = (text, kind = '') => {
      message = text;
      if (nodes) {
        nodes.msg.textContent = text;
        nodes.msg.className = `flesh-msg ${kind}`;
      }
    };
    function run(fn) {
      try {
        const s = store();
        if (!s) throw new Error('Spawn a body first.');
        if (!editable()) throw new Error(`This is the ${sex} flesh store. Spawn a ${sex} body to edit it.`);
        if (fn() !== false) { onChange(); render(); }
      } catch (error) {
        setMessage(error.message, 'err');
      }
    }
    const selectedPoints = () => (store()?.points || []).filter(point => selected.includes(point.id));
    function readFields() {
      const point = active();
      if (!point) return;
      run(() => {
        const values = AXES.map((axis, i) => {
          const value = Number(nodes.input(i).value);
          return Number.isFinite(value) ? value : point.local[i];
        });
        // the typed value is an absolute position for the active point; the rest
        // of the selection moves with it by the same delta
        const delta = values.map((value, i) => value - point.local[i]);
        if (!delta.some(d => d !== 0)) return false;
        for (const target of selectedPoints()) {
          SkeletonFitFlesh.movePoint(store(), target.id, target.local.map((v, i) => v + delta[i]), body());
        }
        return true;
      });
    }
    function nudgeAxis(index, delta) {
      if (!active()) { setMessage('Select a point first.', 'err'); return; }
      run(() => {
        for (const target of selectedPoints()) {
          const local = target.local.slice();
          local[index] = clamp(local[index] + delta, -SkeletonFitFlesh.LIMIT, SkeletonFitFlesh.LIMIT);
          SkeletonFitFlesh.movePoint(store(), target.id, local, body());
        }
        return true;
      });
    }
    const allStores = () => ({ male: getStore('male'), female: getStore('female') });
    const namesFor = target => (target?.meshes || []).map(mesh => mesh.name);
    function saveFlesh() {
      try {
        const payload = { version: 1, flesh: SkeletonFitFlesh.serialize(allStores()) };
        const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'flesh.json';
        link.click();
        URL.revokeObjectURL(url);
        setMessage('Saved flesh.json.', 'ok');
      } catch (error) {
        setMessage(error.message, 'err');
      }
    }
    function loadFlesh(event) {
      const input = event.target;
      const file = input?.files?.[0];
      if (input) input.value = '';
      if (!file) return;
      file.text().then(text => {
        const raw = JSON.parse(text);
        const flesh = raw && typeof raw === 'object' && raw.flesh ? raw.flesh : raw;
        // bone names come from the loaded source meshes, one list per sex
        const names = {};
        for (const entry of SkeletonFitFlesh.SEXES) {
          const source = getSource ? getSource(entry) : null;
          names[entry] = source ? source.rawMesh.objects.map(obj => obj.name) : namesFor(body()) || [];
        }
        const stores = SkeletonFitFlesh.validateStore(flesh, names);
        for (const entry of SkeletonFitFlesh.SEXES) setStore(entry, stores[entry]);
        setSelection([]);
        const total = SkeletonFitFlesh.SEXES.reduce((n, entry) => n + stores[entry].points.length, 0);
        message = `Loaded ${total} flesh point${total === 1 ? '' : 's'}.`;
        repaint();
      }).catch(error => setMessage(error.message, 'err'));
    }
    function snapToSurface() {
      const point = active();
      if (!point) { setMessage('Select a point first.', 'err'); return; }
      run(() => {
        const b = body();
        const mesh = b.pickMeshes.find(item => item.name === point.bone);
        const box = b.partBounds.get(point.bone);
        if (!mesh || !box) throw new Error('The bone is not available on this body.');
        const fitted = SkeletonFitFlesh.toFitted(point, b);
        if (!fitted) throw new Error('Could not place that point on the bone.');
        const best = SkeletonFitFlesh.closestOnMesh(mesh, fitted);
        if (!best) throw new Error('No surface found on that bone.');
        const half = [0, 1, 2].map(i => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5));
        SkeletonFitFlesh.movePoint(store(), point.id, [0, 1, 2].map(i => (best[i] - box.center[i]) / half[i]), b);
        message = `Snapped to the surface of ${point.bone}.`;
        return true;
      });
    }
    // The bone a new point lands on when no point is selected: whatever the view
    // has selected right now, falling back to the body's own default. The panel
    // used to cache this, so it could keep pointing at a bone from earlier
    // (the first bone in the skeleton, Head) while the view had moved on.
    // A bone and its mirror are one flesh bone. Picking the left humerus in the
    // view is the same as picking the right one here: the flesh is mirrored by
    // construction, so there is nothing to choose between them.
    function chosenBone() {
      const b = body();
      if (!b) return null;
      const names = b.meshes.map(mesh => mesh.name);
      const view = b.selectedBone;
      const raw = names.includes(view) ? view : (names.includes(activeBone) ? activeBone : names[0] || null);
      return raw ? SkeletonFitFlesh.fleshBoneOf(raw, b) : null;
    }
    function addPointAt(local, bone, target) {
      const b = target || body();
      if (!b) { setMessage('Spawn a body first.', 'err'); return; }
      sex = b.sex;
      const names = b.meshes.map(mesh => mesh.name);
      activeBone = names.includes(bone) ? SkeletonFitFlesh.fleshBoneOf(bone, b) : chosenBone();
      if (!activeBone) { setMessage('Select a bone in the view first.', 'err'); return; }
      run(() => {
        const made = SkeletonFitFlesh.addPoint(storeFor(b), b, activeBone, local);
        setSelection([made.id]);
        message = `Added a point on ${activeBone}.`;
        return true;
      });
    }
    function addAtSelection() {
      const b = body();
      if (!b) { setMessage('Spawn a body first.', 'err'); return; }
      if (b.sex !== sex) { setMessage(`This is the ${sex} flesh store. Spawn a ${sex} body to edit it.`, 'err'); return; }
      // a selected point is the anchor: new points start exactly on it
      const anchor = active();
      if (anchor) { addPointAt(anchor.local.slice(), anchor.bone); return; }
      const bone = chosenBone();
      if (!bone) { setMessage('Click a bone in the view first.', 'err'); return; }
      // 0 0 0 is the middle of the bone, so a new point always starts there
      addPointAt([0, 0, 0], bone);
    }
    async function addAutoShape() {
      const b = body();
      if (!b) { setMessage('Spawn a body first.', 'err'); return; }
      if (b.sex !== sex) { setMessage(`This is the ${sex} flesh store. Spawn a ${sex} body to edit it.`, 'err'); return; }
      const anchor = active();
      const shape = nodes?.shape?.value || 'hexahedron';
      const pad = Number(nodes?.pad?.value);
      const pointCountRaw = Number(nodes?.pts?.value);
      const pointCount = Number.isFinite(pointCountRaw) ? Math.max(4, Math.floor(pointCountRaw)) : 8;
      if (nodes?.pts) nodes.pts.value = String(pointCount);
      const st = storeFor(b);
      if (!st) { setMessage('Spawn a body first.', 'err'); return; }
      if (!editable()) { setMessage(`This is the ${sex} flesh store. Spawn a ${sex} body to edit it.`, 'err'); return; }

      let bones = [];
      const selected = b.selectedBones instanceof Set ? [...b.selectedBones] : (Array.isArray(b.selectedBones) ? b.selectedBones : []);
      if (selected.length > 1) {
        const seen = new Set();
        for (const name of selected) {
          const canon = SkeletonFitFlesh.fleshBoneOf(name, b);
          if (!canon || seen.has(canon)) continue;
          if (!b.meshes.some(m => m.name === canon)) continue;
          seen.add(canon);
          bones.push(canon);
        }
      }
      if (!bones.length) {
        const bone = chosenBone() || (anchor ? anchor.bone : null);
        if (!bone) { setMessage('Click a bone in the view first.', 'err'); return; }
        bones = [SkeletonFitFlesh.fleshBoneOf(bone, b)];
      }

      const btn = nodes?.addShape;
      if (btn) btn.disabled = true;
      const total = bones.length;
      const allIds = [];
      const failures = [];
      try {
        for (let i = 0; i < bones.length; i++) {
          const bone = bones[i];
          setMessage(total > 1
            ? `Fitting ${i + 1}/${total}: ${SkeletonFitFlesh.fleshBoneLabel(bone)}…`
            : 'Fitting shape… (uses server multi-core when available)', '');
          await new Promise(r => setTimeout(r, 20));
          try {
            const ids = await SkeletonFitFlesh.addShapeAsync(st, b, bone, shape, Number.isFinite(pad) ? pad : 10, pointCount);
            allIds.push(...ids);
            onChange(); render();
          } catch (err) {
            failures.push(`${SkeletonFitFlesh.fleshBoneLabel(bone)}: ${err.message}`);
          }
        }
        if (allIds.length) {
          const lastCount = Math.max(4, pointCount);
          setSelection(allIds.slice(-lastCount));
          const spec = (SkeletonFitFlesh.SHAPES || {})[shape];
          const label = spec?.label || 'shape';
          if (total === 1) {
            setMessage(`Added ${label} (${allIds.length} points) on ${SkeletonFitFlesh.fleshBoneLabel(bones[0])}.`, 'ok');
          } else {
            const okCount = total - failures.length;
            const failText = failures.length ? ` Failed: ${failures.join('; ')}` : '';
            setMessage(`Added ${label} to ${okCount}/${total} bones (${allIds.length} points).${failText}`, failures.length ? 'err' : 'ok');
          }
          onChange();
          render();
        } else {
          setMessage(failures.length ? failures.join('; ') : 'No shapes were added.', 'err');
        }
      } catch (error) {
        setMessage(error.message, 'err');
      } finally {
        if (btn) btn.disabled = !editable();
      }
    }
    // The body is mirrored about x = 0, and a flesh offset is measured from the
    // middle of its bone, so landing on that plane means local x = -centre.x.
    function snapToAxis() {
      const b = body();
      if (!b || !selected.length) { setMessage('Select a point first.', 'err'); return; }
      run(() => {
        let moved = 0;
        for (const target of selectedPoints()) {
          const frame = SkeletonFitFlesh.boneFrame(b, target.bone);
          if (!frame) continue;
          const local = target.local.slice();
          local[0] = -frame.center[0] / frame.half[0];
          SkeletonFitFlesh.movePoint(store(), target.id, local, b);
          moved++;
        }
        message = moved > 1 ? `Centred ${moved} points on the symmetry axis.` : 'Centred on the symmetry axis.';
        return moved > 0;
      });
    }
    function selectPoint(id) {
      const pickedBone = (store()?.points || []).find(point => point.id === id)?.bone;
      activeBone = pickedBone ? (SkeletonFitFlesh.fleshBoneOf(pickedBone, body()) || activeBone) : activeBone;
      if (selected.length === 1 && selected[0] === id) { clearSelection(); return true; }
      if (selected.includes(id)) { setSelection(selected.filter(item => item !== id)); message = ''; repaint(); return true; }
      toggleSelect(id, false);
      return true;
    }
    function toggleSelect(id, additive) {
      if (!additive) setSelection(selected.length === 1 && selected[0] === id ? [] : [id], id);
      else setSelection(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id], id);
      message = '';
      repaint();
    }
    function repaint() {
      render();
      onChange();
    }
    function clearSelection() {
      if (!selected.length) return;
      setSelection([]);
      message = '';
      repaint();
    }

    function render() {
      ensureNodes();
      nodes.overlay.hidden = !open;
      if (!open) return;
      const b = body();
      if (!sex) sex = b?.sex || 'male';
      const s = storeFor(b);
      const canEdit = editable();
      for (const button of [...nodes.tabs.children]) button.setAttribute('aria-pressed', String(button.dataset.sex === sex));
      const ids = ['fleshAdd', 'fleshSurface', 'fleshAxis', 'fleshConnect', 'fleshDisconnect', 'fleshDelete', 'fleshClear'];
      if (!b) {
        nodes.bone.textContent = 'No body — spawn a skeleton to add flesh.';
        nodes.list.textContent = 'Flesh belongs to a body.';
        for (const id of ids) nodes.button(id).disabled = true;
        if (nodes.addShape) { nodes.addShape.disabled = true; nodes.shape.disabled = true; nodes.pad.disabled = true; }
        return;
      }
      const boneNames = b.meshes.map(mesh => mesh.name);
      activeBone = chosenBone();
      nodes.bone.textContent = canEdit
        ? `Bone: ${activeBone ? SkeletonFitFlesh.fleshBoneLabel(activeBone) : '—'}`
        : `Editing the ${sex} store — the selected body is ${b.sex}. Spawn a ${sex} body to edit it.`;
      prune();
      nodes.list.textContent = '';
      const points = (s?.points || []).slice().sort((a, c) => a.id - c.id);
      if (!points.length) nodes.list.textContent = 'No flesh yet. Click a bone in the view, then add a point.';
      // one collapsible group per bone, so points never have to be fished out of a flat list
      const bones = new Map();
      for (const point of points) {
        const key = SkeletonFitFlesh.fleshBoneOf(point.bone, b);
        if (!bones.has(key)) bones.set(key, []);
        bones.get(key).push(point);
      }
      for (const [bone, bunch] of bones) {
        const group = el('details', 'flesh-group');
        if (bunch.some(point => selected.includes(point.id)) || bone === activeBone) group.open = true;
        const summary = el('summary', 'flesh-group-head');
        summary.append(el('b', '', SkeletonFitFlesh.fleshBoneLabel(bone)), el('small', '', `${bunch.length} pt${bunch.length === 1 ? '' : 's'}`));
        const body = el('div', 'flesh-group-body');
        for (const point of bunch) {
          const row = el('div', `flesh-row${selected.includes(point.id) ? ' on' : ''}`);
          row.append(el('span', 'flesh-dot'), (() => {
            const meta = el('span');
            meta.append(el('b', '', `P${point.id} `), el('small', '', point.local.map(n => n.toFixed(2)).join(' ')));
            return meta;
          })());
          row.addEventListener('click', event => {
            activeBone = SkeletonFitFlesh.fleshBoneOf(point.bone, b);
            const additive = Boolean(event.shiftKey || event.ctrlKey || event.metaKey);
            if (!additive && selected.length === 1 && selected[0] === point.id) { clearSelection(); return; }
            toggleSelect(point.id, additive);
          });
          body.append(row);
        }
        group.append(summary, body);
        nodes.list.append(group);
      }
      const current = active();
      for (let i = 0; i < 3; i++) {
        const input = nodes.input(i);
        input.value = current ? Number(current.local[i].toFixed(3)) : '';
        input.disabled = !current;
      }
      const count = selected.length;
      const ready = count >= 3 ? ' · triangles auto-form from closed loops' : count === 2 ? ' · connect to make a line' : '';
      nodes.button('fleshAdd').disabled = !canEdit;
      nodes.button('fleshAdd').textContent = '＋ Add point';
      nodes.button('fleshSurface').disabled = !canEdit || !current;
      nodes.button('fleshConnect').disabled = !canEdit || count < 2;
      nodes.button('fleshDisconnect').disabled = !canEdit || count < 2;
      nodes.button('fleshDelete').disabled = !canEdit || count < 1;
      nodes.button('fleshClear').disabled = !canEdit || !(s?.points.length);
      if (nodes.addShape) { nodes.addShape.disabled = !canEdit; nodes.shape.disabled = !canEdit; nodes.pad.disabled = !canEdit; }
      if (!message) setMessage(`${count} selected${ready} · ${SkeletonFitFlesh.summary(s || SkeletonFitFlesh.emptyStore())}`);
      else setMessage(message);
    }

    function setOpen(next) {
      open = Boolean(next);
      message = '';
      if (open) {
        const b = body();
        if (b) { sex = b.sex; activeBone = SkeletonFitFlesh.fleshBoneOf(b.selectedBone || b.meshes[0]?.name || null, b) || null; }
        setSelection([]);
      }
      repaint();
      if (open && canvas?.focus) canvas.focus({ preventScroll: true });
    }
    function sync() {
      if (open) render();
    }
    function pickPoint(clientX, clientY, additive) {
      if (!open) return false;
      const b = body();
      const s = storeFor(b);
      if (!b || !s || !camera) return false;
      const rect = canvas.getBoundingClientRect();
      let best = null;
      for (const point of s.points) {
        // a mirrored point is clickable on either side
        for (const world of [SkeletonFitFlesh.worldPoint(point, b), SkeletonFitFlesh.mirroredWorld(point, b)]) {
          if (!world) continue;
          const screen = SkeletonFitCamera.projectPoint(camera, world, rect);
          if (!screen) continue;
          const d = Math.hypot(screen[0] - clientX, screen[1] - clientY);
          if (d <= 14 && (!best || d < best.d)) best = { point, d };
        }
      }
      if (!best) return false;
      activeBone = SkeletonFitFlesh.fleshBoneOf(best.point.bone, body());
      // shift keeps what is already selected; it never replaces the selection
      if (additive) toggleSelect(best.point.id, true);
      else selectPoint(best.point.id);
      return true;
    }
    function setBone(name, target) {
      if (!open || !name) return;
      const b = target || body();
      activeBone = b ? SkeletonFitFlesh.fleshBoneOf(name, b) : name;
      if (b) sex = b.sex;
      message = '';
      repaint();
    }
    function noteBone(name) {
      if (!open) return;
      const nb = body();
      activeBone = nb ? SkeletonFitFlesh.fleshBoneOf(name, nb) : name;
      const b = body();
      if (b) sex = b.sex;
      const s = b ? getStore(b.sex) : null;
      if (s) {
        const own = s.points.filter(point => point.bone === name);
        if (own.length) setSelection([own[own.length - 1].id]);
      }
      message = '';
      render();
    }
    function bindKey() {
      window.addEventListener('keydown', event => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (SkeletonFitCamera.isTextEditingTarget(event.target)) return;
        const key = (event.key || '').toLowerCase();
        if (key === 'b') { event.preventDefault(); setOpen(!open); }
      });
    }
    return {
      bindKey, sync, setOpen, isOpen: () => open, noteBone, setBone, selectPoint, pickPoint, clearSelection, saveFlesh,
      // programmatic: make this point the selection's active point without toggling it off
      select: (id, additive) => {
        const next = additive ? [...selected, id] : [id];
        setSelection(next, id);
        message = '';
        repaint();
      }, activeId: () => activeId,
      // 1 = solid, lower lets the bones show through the flesh
      opacity: () => opacity,
      setOpacity: value => {
        opacity = clamp(Number.isFinite(value) ? value : 1, 0, 1);
        if (nodes) {
          nodes.fade.value = String(opacity);
          nodes.fadeText.textContent = `Opacity ${Math.round(opacity * 100)}%`;
        }
        onChange();
      },
      addPointAt, activeBone: () => activeBone, selected: () => selected.slice(), sex: () => sex, setMessage
    };
  }
  return { createFleshUI };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshUI;

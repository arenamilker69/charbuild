'use strict';

// The B-key flesh popup: point list, bone-local nudging, connecting, mirroring.
const SkeletonFitFleshUI = (() => {
  const { SEXES } = SkeletonFitFlesh;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const AXES = ['X', 'Y', 'Z'];

  function createFleshUI(deps) {
    const { canvas, getBody, getStore, setStore, onChange, camera, getSurfacePoint } = deps;
    let open = false, sex = null, activeBone = null, selected = [], card = null, message = '', nodes = null;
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
    const active = () => {
      const s = store();
      const list = (s?.points || []).filter(point => selected.includes(point.id));
      return list[list.length - 1] || null;
    };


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
          selected = [];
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
      const mirrorRow = el('label', 'flesh-check');
      const mirror = el('input');
      mirror.type = 'checkbox';
      mirror.id = 'fleshMirror';
      mirror.checked = false;
      mirrorRow.append(mirror, el('span', '', 'Mirror left / right'));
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
      mk('fleshAdd', '＋ Add point on bone', 'primary grow', addAtSelection, 'Click a bone in the view, then add a point on it');
      mk('fleshSurface', 'Snap to surface', '', snapToSurface, 'Move the selected point onto the nearest bone surface');
      mk('fleshConnect', 'Connect', '', () => run(() => {
        const s = store();
        const made = SkeletonFitFlesh.connect(s, selected, mirrorOn());
        if (!made) message = 'Those points are already connected.';
        else message = `Connected ${made} link${made === 1 ? '' : 's'}.`;
        return made > 0;
      }), 'Link every selected pair (mirrored too)');
      mk('fleshDisconnect', 'Disconnect', '', () => run(() => {
        const removed = SkeletonFitFlesh.disconnect(store(), selected);
        message = removed ? `Removed ${removed} link${removed === 1 ? '' : 's'}.` : 'No links between the selected points.';
        return removed > 0;
      }), 'Remove links between the selected points');
      mk('fleshDelete', 'Delete points', 'danger', () => run(() => {
        const s = store();
        const count = SkeletonFitFlesh.deletePoints(s, selected, mirrorOn());
        selected = [];
        message = `Deleted ${count} point${count === 1 ? '' : 's'}.`;
        return count > 0;
      }), 'Delete selected points and their links');
      mk('fleshClear', 'Clear flesh', 'danger', () => run(() => {
        SkeletonFitFlesh.clearStore(store());
        selected = [];
        message = 'Flesh cleared for this sex.';
        return true;
      }), 'Remove all flesh for the current sex');
      const msg = el('div', 'flesh-msg');
      msg.id = 'fleshMsg';
      const hint = el('p', 'flesh-hint', 'Points stick to their bone and scale with it. Click two or more rows to build a line, three for a membrane. Links between different bones stretch as joints move.');
      card.append(head, tabs, bone, list, grid, nudge, mirrorRow, actions, msg, hint);
      overlay.append(card);
      if (document.body) document.body.append(overlay);
      const widget = id => buttons.get(id);
      nodes = {
        overlay, bone, list, msg, tabs, mirror, hint,
        button: id => widget(id),
        input: axis => boxes[axis]
      };
    }

    const mirrorOn = () => Boolean(nodes?.mirror.checked);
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
    function readFields() {
      const point = active();
      if (!point) return;
      run(() => {
        const local = AXES.map((axis, i) => {
          const value = Number(nodes.input(i).value);
          return Number.isFinite(value) ? value : point.local[i];
        });
        SkeletonFitFlesh.movePoint(store(), point.id, local, mirrorOn(), body());
        return true;
      });
    }
    function nudgeAxis(index, delta) {
      const point = active();
      if (!point) { setMessage('Select a fleshy point first.', 'err'); return; }
      run(() => {
        const local = point.local.slice();
        local[index] = clamp(local[index] + delta, -SkeletonFitFlesh.LIMIT, SkeletonFitFlesh.LIMIT);
        SkeletonFitFlesh.movePoint(store(), point.id, local, mirrorOn(), body());
        return true;
      });
    }
    function snapToSurface() {
      const point = active();
      if (!point) { setMessage('Select a fleshy point first.', 'err'); return; }
      run(() => {
        const b = body();
        const mesh = b.pickMeshes.find(item => item.name === point.bone);
        const box = b.partBounds.get(point.bone);
        if (!mesh || !box) throw new Error('The bone is not available on this body.');
        const fitted = SkeletonFitFlesh.toFitted(point, b);
        let best = null, bestDistance = Infinity;
        for (const vertex of mesh.vertices) {
          const d = (vertex[0] - fitted[0]) ** 2 + (vertex[1] - fitted[1]) ** 2 + (vertex[2] - fitted[2]) ** 2;
          if (d < bestDistance) { bestDistance = d; best = vertex; }
        }
        if (!best) throw new Error('No surface found on that bone.');
        const half = [0, 1, 2].map(i => Math.max(1e-4, (box.max[i] - box.min[i]) * 0.5));
        SkeletonFitFlesh.movePoint(store(), point.id, [0, 1, 2].map(i => (best[i] - box.center[i]) / half[i]), mirrorOn(), body());
        return true;
      });
    }
    function addPointAt(local, bone, target) {
      const b = target || body();
      if (!b) { setMessage('Spawn a body first.', 'err'); return; }
      sex = b.sex;
      const names = b.meshes.map(mesh => mesh.name);
      activeBone = names.includes(bone) ? bone : activeBone;
      if (!activeBone) { setMessage('Select a bone in the view first.', 'err'); return; }
      run(() => {
        const made = SkeletonFitFlesh.addPoint(storeFor(b), b, activeBone, local, mirrorOn());
        selected = [made.id, made.pair].filter(id => id != null);
        message = `Added point ${made.pair != null ? 'pair ' : ''}on ${activeBone}.`;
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
      if (!activeBone) { setMessage('Click a bone in the view first.', 'err'); return; }
      const picked = getSurfacePoint ? getSurfacePoint(activeBone) : null;
      addPointAt(picked || [0, 0, 0], activeBone);
      if (!picked) setMessage(`Added at the centre of ${activeBone}. Click the bone in the view first to start the point where you clicked.`);
    }
    function selectPoint(id) {
      activeBone = (store()?.points || []).find(point => point.id === id)?.bone || activeBone;
      if (selected.length === 1 && selected[0] === id) { clearSelection(); return true; }
      if (selected.includes(id)) { selected = selected.filter(item => item !== id); message = ''; repaint(); return true; }
      toggleSelect(id, false);
      return true;
    }
    function toggleSelect(id, additive) {
      if (!additive) selected = selected.length === 1 && selected[0] === id ? [] : [id];
      else if (selected.includes(id)) selected = selected.filter(item => item !== id);
      else selected = [...selected, id];
      message = '';
      repaint();
    }
    function repaint() {
      render();
      onChange();
    }
    function clearSelection() {
      if (!selected.length) return;
      selected = [];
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
      const ids = ['fleshAdd', 'fleshSurface', 'fleshConnect', 'fleshDisconnect', 'fleshDelete', 'fleshClear'];
      if (!b) {
        nodes.bone.textContent = 'No body — spawn a skeleton to add flesh.';
        nodes.list.textContent = 'Flesh belongs to a body.';
        for (const id of ids) nodes.button(id).disabled = true;
        return;
      }
      const boneNames = b.meshes.map(mesh => mesh.name);
      if (!boneNames.includes(activeBone)) activeBone = b.selectedBone || boneNames[0];
      const twin = SkeletonFitBones.counterpart(activeBone);
      nodes.bone.textContent = canEdit
        ? `Bone: ${activeBone || '—'}${twin ? ` → ${twin} when mirrored` : ' (midline)'}`
        : `Editing the ${sex} store — the selected body is ${b.sex}. Spawn a ${sex} body to edit it.`;
      nodes.list.textContent = '';
      const points = (s?.points || []).slice().sort((a, c) => a.bone === c.bone ? a.id - c.id : a.bone.localeCompare(c.bone));
      if (!points.length) nodes.list.textContent = 'No flesh yet. Click a bone in the view, then add a point.';
      for (const point of points) {
        const row = el('div', `flesh-row${selected.includes(point.id) ? ' on' : ''}`);
        row.append(el('span', 'flesh-dot'), (() => {
          const meta = el('span');
          meta.append(el('b', '', `P${point.id} `), el('small', '', `· ${point.bone}${point.pair != null ? ' ⇄' : ''}`));
          return meta;
        })(), el('small', '', point.local.map(n => n.toFixed(2)).join(' ')));
        row.addEventListener('click', event => {
          activeBone = point.bone;
          const additive = Boolean(event.shiftKey || event.ctrlKey || event.metaKey);
          if (!additive && selected.length === 1 && selected[0] === point.id) { clearSelection(); return; }
          toggleSelect(point.id, additive);
        });
        nodes.list.append(row);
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
      nodes.button('fleshAdd').textContent = twin ? '＋ Add point pair' : '＋ Add point on bone';
      nodes.button('fleshSurface').disabled = !canEdit || !current;
      nodes.button('fleshConnect').disabled = !canEdit || count < 2;
      nodes.button('fleshDisconnect').disabled = !canEdit || count < 2;
      nodes.button('fleshDelete').disabled = !canEdit || count < 1;
      nodes.button('fleshClear').disabled = !canEdit || !(s?.points.length);
      if (!message) setMessage(`${count} selected${ready} · ${SkeletonFitFlesh.summary(s || SkeletonFitFlesh.emptyStore())}`);
      else setMessage(message);
    }

    function setOpen(next) {
      open = Boolean(next);
      message = '';
      if (open) {
        const b = body();
        if (b) { sex = b.sex; activeBone = b.selectedBone || b.meshes[0]?.name || null; }
        selected = [];
      }
      repaint();
      if (open && canvas?.focus) canvas.focus({ preventScroll: true });
    }
    function sync() {
      if (open) render();
    }
    function pickPoint(clientX, clientY) {
      if (!open) return false;
      const b = body();
      const s = storeFor(b);
      if (!b || !s || !camera) return false;
      const rect = canvas.getBoundingClientRect();
      let best = null;
      for (const point of s.points) {
        const world = SkeletonFitFlesh.worldPoint(point, b);
        if (!world) continue;
        const screen = SkeletonFitCamera.projectPoint(camera, world, rect);
        if (!screen) continue;
        const d = Math.hypot(screen[0] - clientX, screen[1] - clientY);
        if (d <= 14 && (!best || d < best.d)) best = { point, d };
      }
      if (!best) return false;
      selectPoint(best.point.id);
      return true;
    }
    function setBone(name, target) {
      if (!open || !name) return;
      activeBone = name;
      const b = target || body();
      if (b) sex = b.sex;
      message = '';
      repaint();
    }
    function noteBone(name) {
      if (!open) return;
      activeBone = name;
      const b = body();
      if (b) sex = b.sex;
      const s = b ? getStore(b.sex) : null;
      if (s) {
        const own = s.points.filter(point => point.bone === name);
        if (own.length) selected = [own[own.length - 1].id];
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
      bindKey, sync, setOpen, isOpen: () => open, noteBone, setBone, selectPoint, pickPoint, clearSelection,
      addPointAt, activeBone: () => activeBone, selected: () => selected.slice(), sex: () => sex, setMessage
    };
  }
  return { createFleshUI };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshUI;

'use strict';

const SkeletonFitJointsUI = (() => {
  const P = SkeletonFitPose, J = SkeletonFitJoints;
  const TYPE_TEXT = {
    hinge: ['Hinge', 'Turns about one axis, like a knee or a finger joint.'],
    ball: ['Ball', 'Turns about X, Y and Z, like a shoulder or a hip.'],
    slider: ['Slider', 'Slides along one axis without turning.'],
    fixed: ['Fixed', 'Locked. The bones cannot move at this joint.']
  };
  const MODE_TEXT = {
    add: 'Click the bone that should move, at the spot it should turn about. Dragging still turns the view. Esc cancels.',
    pivot: 'Click the spot on a bone where this joint should be. Dragging still turns the view. Esc cancels.',
    bones: 'Click a bone to add it to this joint, or to take it off. Press Done or Esc when finished.'
  };
  const POSES = [['standing', 'Standing / T-pose'], ['sitting', 'Sitting'], ['squatting', 'Squatting'], ['kneeling', 'Kneeling'], ['allfours', 'Hands and knees'],
    ['elbowsKnees', 'Elbows and knees'], ['onBelly', 'On belly'], ['onBack', 'On back'], ['armsRaised', 'Arms raised']];
  const AXIS_TEXT = ['X: left / right', 'Y: up / down', 'Z: front / back'];
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; };
  const button = (text, cls, onClick, title) => { const node = el('button', cls, text); node.type = 'button'; if (title) node.title = title; node.addEventListener('click', onClick); return node; };
  const numberInput = (step, label) => { const node = el('input'); node.type = 'number'; node.step = String(step); node.title = label; node.setAttribute('aria-label', label); return node; };
  const field = (label, ...nodes) => { const node = el('div', 'field'); node.append(el('label', '', label), ...nodes); return node; };
  const trim = (n, digits) => String(+n.toFixed(digits));
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

  function create(deps) {
    const { canvas, getBody, getBodies, rig, commit, draw, refreshView, worldHit, selectBody, onOpen } = deps;
    let open = false, selectedId = 'neck', mode = null, focus = 0, note = null, undo = null, builtKey = '', listKey = '', lastBody = null, ctl = null;

    const overlay = el('div'); overlay.id = 'jointsOverlay'; overlay.hidden = true;
    const card = el('div', 'joints-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Joint editor');
    const head = el('div', 'joints-head');
    head.append(el('h2', '', 'Joints'), el('span', 'kbd', 'J'), button('×', 'joints-x', () => setOpen(false), 'Close the joint editor (J)'));
    const status = el('div', 'joints-msg'); status.setAttribute('role', 'status');
    const statusText = el('span'), undoBtn = button('Undo', 'joints-undo', undoLast), stopBtn = button('Cancel', 'joints-undo', () => setMode(null));
    status.append(statusText, undoBtn, stopBtn);
    const main = el('div', 'joints-body');
    const list = el('select'); list.id = 'jointList'; list.setAttribute('aria-label', 'Joint to edit');
    list.addEventListener('change', () => select(list.value));
    const addBtn = button('＋ Add joint', 'primary', () => setMode(mode === 'add' ? null : 'add'), 'Then click a bone in the view');
    addBtn.id = 'jointAdd';
    const removeBtn = button('Remove', 'danger', removeSelected, 'Remove this custom joint');
    removeBtn.id = 'jointRemove';
    const pickRow = el('div', 'joints-pick'); pickRow.append(list, addBtn, removeBtn);
    const editor = el('div', 'joints-editor'); editor.id = 'jointEditor';
    const alertText = el('span'), alertBox = el('div', 'joints-alert');
    alertBox.append(alertText, button('Pull into range', '', pullIn, 'Move those joints to the nearest allowed position'));
    const pose = el('select'); pose.id = 'posePreset'; pose.setAttribute('aria-label', 'Whole-body pose');
    for (const [value, text] of POSES) pose.append(new Option(text, value));
    const poseRow = el('div', 'joints-pick');
    poseRow.append(pose, button('Apply pose', '', applyPose, 'Reset every joint, then set this whole-body pose'));
    const markers = el('input'); markers.type = 'checkbox'; markers.id = 'showJoints'; markers.checked = true;
    markers.addEventListener('change', () => draw());
    const markerLine = el('label', 'joints-check'); markerLine.append(markers, el('span', '', 'Show joint markers (click one to select it)'));
    const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
    file.addEventListener('change', loadFile);
    const copyBtn = button('Copy to other bodies', '', copyToOthers, 'Give every other body in the scene this joint setup');
    const io = el('div', 'joints-io');
    io.append(button('Save joints file', '', saveFile, 'Download this body\'s joint setup as a JSON file'), button('Load joints file', '', () => file.click(), 'Replace this body\'s joint setup with a saved file'), copyBtn);
    main.append(pickRow, editor, alertBox, field('Whole-body pose', poseRow), markerLine, io, el('p', 'joints-hint', 'Green is the allowed range, red is blocked, and the yellow needle is where the joint is now. The joint setup is also stored in the scene file.'), file);
    card.append(head, status, main);
    overlay.append(card);
    document.body.append(overlay);

    const names = b => b.meshes.map(mesh => mesh.name);
    const say = (text, kind = '', keepUndo = false) => { note = text ? { text, kind } : null; if (!keepUndo) undo = null; };
    const snapshot = b => { undo = { bodyId: b.id, data: JSON.stringify(J.serialize(b)), joints: JSON.stringify(b.joints), tilt: b.tilt }; };
    function change(b, apply, message, keepUndo = false) {
      try { apply(); } catch (error) { say(error.message, 'err', keepUndo); render(); return false; }
      if (message !== undefined) say(typeof message === 'function' ? message() : message, 'ok', keepUndo);
      commit(b);
      render();
      return true;
    }
    function edit(b, apply, message) {
      if (mode === 'bones') { change(b, apply, '', true); return; }
      snapshot(b);
      if (!change(b, apply, message, true)) { undo = null; render(); }
    }

    function setOpen(next) {
      next = Boolean(next);
      if (next === open) return;
      open = next; mode = null; note = null;
      overlay.hidden = !open;
      if (open) { onOpen(); canvas.focus({ preventScroll: true }); }
      render();
      refreshView();
    }
    function setMode(next) {
      const b = getBody(), was = mode;
      mode = next;
      if (next) say('', '', true);
      if (next === 'bones' && b) snapshot(b);
      else if (!next && was === 'bones' && b && undo) {
        if (undo.data === JSON.stringify(J.serialize(b))) undo = null;
        else say('Changed the bones this joint moves.', 'ok', true);
      }
      render();
      canvas.focus({ preventScroll: true });
    }
    function select(id) {
      const b = getBody();
      if (!b || !J.exists(J.ensure(b), id)) return;
      if (!open) setOpen(true);
      selectedId = id; focus = 0; mode = null;
      render();
      refreshView();
    }

    function render() {
      canvas.classList.toggle('picking', open && Boolean(mode));
      card.classList.toggle('picking', Boolean(mode));
      stopBtn.hidden = !mode; stopBtn.textContent = mode === 'bones' ? 'Done' : 'Cancel';
      if (!open) return;
      const b = getBody();
      card.classList.toggle('no-body', !b);
      if (!b) { status.className = 'joints-msg'; statusText.textContent = 'Spawn or select a body to edit its joints.'; undoBtn.hidden = true; builtKey = listKey = ''; lastBody = null; return; }
      J.ensure(b);
      if (lastBody !== b.id) { if (lastBody !== null) { mode = null; note = null; } lastBody = b.id; focus = 0; canvas.classList.toggle('picking', Boolean(mode)); card.classList.toggle('picking', Boolean(mode)); stopBtn.hidden = !mode; }
      if (!J.exists(b, selectedId)) selectedId = 'neck';
      const meta = J.meta(b, selectedId), isCustom = !J.isStandard(selectedId);
      const key = `${b.id}#${b.customJoints.map(joint => `${joint.id}:${joint.name}`).join('|')}`;
      if (key !== listKey) {
        const group = (label, ids) => { const node = el('optgroup'); node.label = label; for (const id of ids) node.append(new Option(J.label(b, id), id)); return node; };
        list.replaceChildren(...(b.customJoints.length ? [group('Your joints', b.customJoints.map(joint => joint.id))] : []), group('Body joints', P.JOINT_NAMES));
        listKey = key;
      }
      list.value = selectedId;
      removeBtn.disabled = !isCustom;
      addBtn.textContent = mode === 'add' ? 'Cancel' : '＋ Add joint';
      addBtn.setAttribute('aria-pressed', String(mode === 'add'));
      const structure = [key, selectedId, meta.type, mode, J.pivotBone(b, selectedId), meta.parent, meta.twin, J.children(b, selectedId).join(',')].join('~');
      if (structure !== builtKey) {
        const held = editor.contains(document.activeElement) ? document.activeElement.dataset.k : null;
        build(b); builtKey = structure;
        if (held) { const again = editor.querySelector(`[data-k="${held}"]`); if (again) again.focus(); }
      }
      refresh(b);
    }

    function build(b) {
      const id = selectedId, meta = J.meta(b, id), isCustom = !J.isStandard(id), type = meta.type, dof = J.DOF[type];
      const unit = type === 'slider' ? { k: 100, digits: 2, suffix: ' cm', step: 0.5 } : { k: 1, digits: 1, suffix: '°', step: 5 };
      ctl = { id, unit, rows: [], axis: [], pivot: [], parent: null, count: null, addSelected: null, info: null, sum: null };
      editor.replaceChildren();
      const toggle = (kind, text, active, title) => { const node = button(mode === kind ? active : text, mode === kind ? 'primary' : '', () => setMode(mode === kind ? null : kind), title); node.dataset.k = kind; return node; };
      const place = el('div', 'joints-place');
      place.append(toggle('pivot', 'Move joint', 'Cancel', 'Then click the spot on a bone where this joint should be'), toggle('bones', 'Choose bones', 'Done', 'Then click bones in the view to add them to this joint or take them off'));
      ctl.sum = el('div', 'joints-sum');
      editor.append(place, ctl.sum);
      if (isCustom) {
        const name = el('input'); name.type = 'text'; name.maxLength = 60; name.value = meta.name; name.setAttribute('aria-label', 'Joint name');
        name.addEventListener('change', () => { J.rename(b, id, name.value); say(''); render(); });
        editor.append(field('Name', name));
      }
      const typeSelect = el('select'); typeSelect.setAttribute('aria-label', 'Joint type'); typeSelect.dataset.k = 'type';
      for (const option of J.TYPES) typeSelect.append(new Option(TYPE_TEXT[option][0], option));
      typeSelect.value = type;
      typeSelect.addEventListener('change', () => change(b, () => J.setType(b, id, typeSelect.value), ''));
      editor.append(field('Type', typeSelect, el('div', 'small', TYPE_TEXT[type][1])));
      if (type === 'hinge' || type === 'slider') {
        const row = el('div', 'joints-three'), quick = el('div', 'joints-actions');
        const setAxis = axis => change(b, () => J.setAxis(b, id, axis), '');
        for (let i = 0; i < 3; i++) {
          const input = numberInput(0.1, `Axis ${'XYZ'[i]}`);
          input.addEventListener('change', () => setAxis(ctl.axis.map(node => (node.value === '' ? NaN : Number(node.value)))));
          ctl.axis.push(input); row.append(input);
          quick.append(button('XYZ'[i], '', () => setAxis([0, 1, 2].map(k => (k === i ? 1 : 0))), AXIS_TEXT[i]));
        }
        quick.append(button('Flip', '', () => setAxis(J.meta(b, id).axis.map(n => -n)), 'Reverse the direction'));
        editor.append(field(type === 'hinge' ? 'Turns about this axis' : 'Slides along this axis', row, quick));
      }
      if (dof) {
        const grid = el('div', 'joints-range');
        grid.append(el('span'), el('span', 'jr-h', 'Min'), el('span', 'jr-h', 'Move to test'), el('span', 'jr-h', 'Max'), el('span'));
        for (let i = 0; i < dof; i++) {
          const axisName = dof === 1 ? (type === 'slider' ? 'Slide' : 'Angle') : 'XYZ'[i];
          const min = numberInput(unit.step, `${axisName} minimum`), max = numberInput(unit.step, `${axisName} maximum`), range = el('input'), out = el('output');
          range.type = 'range'; range.step = 'any'; range.setAttribute('aria-label', `${axisName} test`);
          const aim = () => { if (focus !== i) { focus = i; draw(); } };
          for (const node of [min, max, range]) node.addEventListener('focus', aim);
          const limit = (side, node) => node.addEventListener('change', () => { focus = i; change(b, () => J.setLimit(b, id, i, side, node.value === '' ? 0 : Number(node.value) / unit.k), ''); });
          limit('min', min); limit('max', max);
          range.addEventListener('input', () => {
            const value = J.value(b, id);
            value[i] = Math.round(Number(range.value) * 10 ** unit.digits) / 10 ** unit.digits / unit.k;
            J.setValue(b, id, value);
            focus = i;
            commit(b);
            refresh(b);
          });
          ctl.rows.push({ min, max, range, out });
          grid.append(el('b', 'jr-axis', dof === 1 ? '' : 'XYZ'[i]), min, range, max, out);
        }
        editor.append(grid);
      }
      const actions = el('div', 'joints-actions');
      if (dof) actions.append(button('Reset joint', '', () => change(b, () => J.setValue(b, id, [0, 0, 0]), ''), 'Back to the rest position'));
      if (!isCustom) actions.append(button('Restore defaults', '', () => edit(b, () => J.restoreDefaults(b, id), `${J.label(b, id)} is back to its default type, limits, position and bones.`), 'Put the type, limits, position and bones of this body joint back'));
      const across = isCustom ? SkeletonFitBones.counterpart(meta.bone) : null;
      if (isCustom ? across && across !== meta.bone && names(b).includes(across) : J.counterpartId(id)) {
        let other = null;
        actions.append(button('Mirror to other side', '', () => edit(b, () => { other = isCustom ? J.mirrorCustom(b, id) : J.mirrorToOtherSide(b, id); }, () => `Mirrored onto ${J.label(b, other)}.`), 'Copy this joint to the other side of the body'));
      }
      editor.append(actions);
      const chips = el('div', 'joints-chips'), listed = J.children(b, id);
      const without = name => J.children(b, id).filter(other => other !== name);
      for (const name of listed) {
        const chip = el('span', 'joints-chip', name);
        chip.append(button('×', '', () => edit(b, () => J.setChildren(b, id, without(name)), `Took ${name} off this joint.`), `Stop moving ${name} with this joint`));
        chips.append(chip);
      }
      if (!listed.length) chips.append(el('span', 'small', 'No bones of its own. Press Choose bones and click some.'));
      const tools = el('div', 'joints-actions');
      ctl.addSelected = button('', '', () => edit(b, () => J.setChildren(b, id, J.children(b, id).concat([...b.selectedBones])), 'Added the selected bones to this joint.'), 'Add the bones that are selected in the view. Use Select / box to select several.');
      tools.append(ctl.addSelected, button('Clear', '', () => edit(b, () => J.setChildren(b, id, []), 'Took every bone off this joint.'), 'Take every bone off this joint'));
      const bones = field('Bones this joint moves', chips, tools);
      ctl.count = el('b'); bones.firstChild.append(ctl.count);
      ctl.parent = el('select'); ctl.parent.setAttribute('aria-label', 'Carried by'); ctl.parent.dataset.k = 'parent';
      const auto = meta.parent ? null : J.parentOf(b, id);
      ctl.parent.append(new Option(meta.parent ? (isCustom ? 'Automatic (from the bone it sits on)' : 'Automatic (as built in)') : `Automatic: ${auto ? J.label(b, auto) : 'nothing, it stays with the body'}`, ''), new Option('Nothing, it stays with the body', 'body'));
      for (const other of P.jointIds(b)) if (other !== id) ctl.parent.append(new Option(J.label(b, other), other));
      ctl.parent.addEventListener('change', () => { const to = ctl.parent.value; edit(b, () => J.setParent(b, id, to || null), to === 'body' ? 'Now carried by nothing.' : to ? `Now carried by ${J.label(b, to)}.` : 'Carried by is automatic again.'); });
      const pivotRow = el('div', 'joints-three');
      for (let i = 0; i < 3; i++) {
        const input = numberInput(0.1, `Position ${'XYZ'[i]} in cm`);
        input.addEventListener('change', () => edit(b, () => {
          const rest = ctl.pivot.map(node => (node.value === '' ? NaN : Number(node.value) / 100));
          if (rest.some(n => !Number.isFinite(n))) throw new Error('The position needs three numbers.');
          const bone = J.pivotBone(b, id);
          J.movePivot(b, id, bone, J.localFromRest(b, bone, rest));
        }, 'Moved the joint.'));
        ctl.pivot.push(input); pivotRow.append(input);
      }
      ctl.info = el('div', 'joints-readonly');
      editor.append(bones, field('Carried by', ctl.parent), field(`Position on ${J.pivotBone(b, id)} (X Y Z, cm at rest)`, pivotRow), ctl.info);
    }

    function refresh(b) {
      const id = ctl.id, meta = J.meta(b, id), value = J.value(b, id), { k, digits, suffix } = ctl.unit;
      ctl.rows.forEach((row, i) => {
        const lo = meta.limits.min[i] * k, hi = meta.limits.max[i] * k, now = value[i] * k;
        row.min.value = trim(lo, 2); row.max.value = trim(hi, 2);
        row.range.min = String(lo); row.range.max = String(hi); row.range.disabled = hi <= lo; row.range.value = String(now);
        row.out.textContent = `${trim(now, digits)}${suffix}`;
        row.out.classList.toggle('bad', now < lo - 1e-6 || now > hi + 1e-6);
      });
      ctl.axis.forEach((input, i) => { input.value = trim(meta.axis[i], 3); });
      const moved = P.movedBones(b, id).length, pivot = b.pivots[id] || [0, 0, 0], picked = b.selectedBones.size, up = J.parentOf(b, id);
      ctl.parent.value = meta.parent || '';
      ctl.pivot.forEach((input, i) => { input.value = trim(pivot[i] * 100, 2); });
      ctl.count.textContent = `${J.children(b, id).length} listed · ${moved} moving`;
      ctl.addSelected.textContent = `Add selected (${picked})`;
      ctl.addSelected.disabled = !picked;
      ctl.sum.textContent = `Sits on ${J.pivotBone(b, id)} · moves ${plural(moved, 'bone')} (purple) · carried by ${up ? J.label(b, up) : 'nothing'}`;
      ctl.info.textContent = J.isStandard(id) ? 'Body joint. Restore defaults puts its type, limits, position and bones back.'
        : meta.twin && J.custom(b, meta.twin) ? `Mirror twin: ${J.label(b, meta.twin)}. Press Mirror again after changing this joint to update it.` : 'Listed bones belong to this joint. Moving counts the bones of the joints it carries too.';
      const alerts = b.jointAlerts ? [...b.jointAlerts] : [];
      alertBox.hidden = !alerts.length;
      alertText.textContent = `${plural(alerts.length, 'joint is', 'joints are')} outside the limits (red markers): ${alerts.map(other => J.label(b, other)).join(', ')}.`;
      copyBtn.hidden = getBodies().length < 2;
      const shown = note && (note.kind === 'err' || !mode) ? note : null;
      status.className = `joints-msg ${shown ? shown.kind : mode ? 'pick' : ''}`;
      statusText.textContent = shown ? shown.text : mode ? MODE_TEXT[mode] : `${plural(b.customJoints.length, 'custom joint')} and 15 body joints on this ${b.sex} body. Pick one, then set how it moves, or move it.`;
      undoBtn.hidden = Boolean(mode) || !undo || undo.bodyId !== b.id || Boolean(shown && shown.kind === 'err');
    }

    function removeSelected() {
      const b = getBody();
      if (!b || J.isStandard(selectedId) || !J.custom(b, selectedId)) return;
      const label = J.label(b, selectedId), id = selectedId;
      snapshot(b);
      mode = null; selectedId = J.parentOf(b, id) || 'neck';
      change(b, () => J.remove(b, id), `Removed ${label}.`, true);
      refreshView();
    }
    function undoLast() {
      const b = getBody();
      if (!b || !undo || undo.bodyId !== b.id) return;
      const saved = undo;
      builtKey = '';
      change(b, () => { J.apply(b, J.validate(JSON.parse(saved.data), names(b)), 'custom'); b.joints = JSON.parse(saved.joints); b.tilt = saved.tilt; }, 'Undone.');
      refreshView();
    }
    function applyPose() {
      const b = getBody();
      if (!b) return;
      snapshot(b);
      rig.applyPosePreset(b, pose.value);
      J.resetValues(b, b.customJoints.map(joint => joint.id));
      say(`Applied ${pose.options[pose.selectedIndex].text}. Every joint was reset first.`, 'ok', true);
      commit(b);
      render();
      refreshView();
    }
    function pullIn() {
      const b = getBody();
      if (b) change(b, () => J.enforce(b), 'Every joint is back inside its limits.');
    }
    function saveFile() {
      const b = getBody();
      if (!b) return;
      SkeletonFitScene.saveText('skeleton_studio_joints.json', `${JSON.stringify(J.serialize(b, false), null, 2)}\n`, 'application/json');
      say(`Downloaded skeleton_studio_joints.json with ${plural(b.customJoints.length, 'custom joint')} and the type and limits of the 15 body joints.`, 'ok');
      render();
    }
    async function loadFile() {
      const picked = file.files[0], b = getBody();
      file.value = '';
      if (!picked || !b) return;
      try {
        let raw = null;
        try { raw = JSON.parse(await picked.text()); } catch (error) { throw new Error('That file is not valid JSON.'); }
        const data = J.validate(raw, names(b));
        snapshot(b);
        J.apply(b, data, 'none');
        mode = null; builtKey = '';
        say(`Loaded ${plural(data.custom.length, 'custom joint')} and the body joint settings from ${picked.name}.${data.skipped ? ` Skipped ${data.skipped} whose bone is not on this body.` : ''}`, 'ok', true);
        commit(b);
      } catch (error) { say(error.message, 'err'); }
      render();
      refreshView();
    }
    function copyToOthers() {
      const b = getBody();
      if (!b) return;
      const others = getBodies().filter(other => other !== b);
      for (const other of others) { J.copySetup(b, J.ensure(other)); commit(other); }
      say(`Copied this joint setup to ${plural(others.length, 'other body', 'other bodies')}. Their poses were kept.`, 'ok');
      render();
    }

    function pickAt(x, y) {
      if (!open || !mode) return false;
      const hit = worldHit(x, y), action = mode;
      let b = getBody();
      const refuse = text => { say(text, 'err', true); render(); return true; };
      if (!hit) return refuse('That click missed the bones. Click directly on a bone.');
      if (action !== 'add' && hit.body !== b) return refuse('Click a bone of the selected body.');
      if (hit.body !== b) { selectBody(hit.body.id); b = hit.body; }
      J.ensure(b);
      const span = rig.raySpan(b, hit.bone, hit.ray), depth = span ? (span.near + span.far) / 2 : hit.distance;
      const local = J.locate(b, hit.bone, rig.worldToBodyLocal(b, hit.ray.eye.map((n, i) => n + hit.ray.dir[i] * depth)));
      if (action === 'add') {
        let id = null;
        mode = null;
        change(b, () => { id = J.add(b, { bone: hit.bone, local }); selectedId = id; focus = 0; }, () => {
          const count = J.custom(b, id).children.length, more = count > 1 ? ` and ${plural(count - 1, 'bone')} further out` : '';
          return count ? `Added a hinge on ${hit.bone}. It moves that bone${more}. Set its axis and limits, then drag the slider to test it.`
            : `Added a joint on ${hit.bone}. Listing that bone would make joints carry each other in a loop, so press Choose bones to pick what it moves.`;
        });
        refreshView();
      } else if (action === 'pivot') {
        mode = null;
        edit(b, () => J.movePivot(b, selectedId, hit.bone, local), `Moved the joint onto ${hit.bone}.`);
      } else {
        const list = J.children(b, selectedId), has = list.includes(hit.bone);
        if (!has && P.movedBones(b, selectedId).includes(hit.bone)) {
          const path = P.bonePath(b, hit.bone), via = path[path.indexOf(selectedId) + 1];
          return refuse(`${hit.bone} already moves with this joint, through ${J.label(b, via)}. Select that joint to change it.`);
        }
        change(b, () => J.setChildren(b, selectedId, has ? list.filter(name => name !== hit.bone) : list.concat([hit.bone])), '', true);
        refreshView();
      }
      return true;
    }
    function bindKey() {
      window.addEventListener('keydown', event => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const key = (event.key || '').toLowerCase();
        if (key === 'escape' && open && mode) { event.preventDefault(); setMode(null); return; }
        if (event.shiftKey || SkeletonFitCamera.isTextEditingTarget(event.target)) return;
        if (key === 'j') { event.preventDefault(); if (!event.repeat) setOpen(!open); } else if (key === 'b' && open) setOpen(false);
      });
    }

    return {
      bindKey, setOpen, select, pickAt, sync: render, isOpen: () => open, isPickActive: () => open && Boolean(mode),
      activeJointId: () => (open ? selectedId : null), focusAxis: () => focus, showMarkers: () => open && markers.checked
    };
  }
  return { create };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitJointsUI;

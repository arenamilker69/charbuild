'use strict';

const SkeletonFitJointsUI = (() => {
  const P = SkeletonFitPose, J = SkeletonFitJoints, S = SkeletonFitSpine, FIRST = P.JOINT_NAMES[0];
  const TYPE_TEXT = {
    hinge: ['Hinge', 'Turns about one axis, like a knee or a finger joint.'],
    ball: ['Ball', 'Turns about X, Y and Z, like a shoulder or a hip.'],
    jaw: ['Jaw joint', 'Opens about one axis while its two knobs slide forward and down. It can also slide forward and to one side.'],
    slider: ['Slider', 'Slides along one axis without turning.'],
    fixed: ['Fixed', 'Locked. The bones cannot move at this joint.']
  };
  const MODE_TEXT = {
    add: 'Click the bone that should move, at the spot it should turn about. Dragging still turns the view. Esc cancels.',
    pivot: 'Click the spot on any bone where the point of this joint should be. Dragging still turns the view. Esc cancels.',
    bones: 'Click a bone to add it to this joint, or to take it off. Press Done or Esc when finished.'
  };
  const POSES = [['standing', 'Standing / T-pose'], ['sitting', 'Sitting'], ['squatting', 'Squatting'], ['kneeling', 'Kneeling'], ['allfours', 'Hands and knees'],
    ['elbowsKnees', 'Elbows and knees'], ['onBelly', 'On belly'], ['onBack', 'On back'], ['armsRaised', 'Arms raised']];
  const AXIS_TEXT = ['X: left / right', 'Y: up / down', 'Z: front / back'];
  const DEG = { k: 1, digits: 1, suffix: '°', step: 5 }, CM = { k: 100, digits: 2, suffix: ' cm', step: 0.5 }, MM = { k: 1000, digits: 1, suffix: ' mm', step: 1 };
  const ROWS = { jaw: ['Open', 'Forward', 'Side'] }, BENDS = ['Bend', 'Turn', 'Tilt'];
  const TRACK_TEXT = [['Knob slide of a fully open jaw', MM], ['Slope of the slide, down from level', DEG], ['Inward turn of a side slide', DEG], ['Distance between the knobs', MM]];
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; };
  const button = (text, cls, onClick, title) => { const node = el('button', cls, text); node.type = 'button'; if (title) node.title = title; node.addEventListener('click', onClick); return node; };
  const numberInput = (step, label) => { const node = el('input'); node.type = 'number'; node.step = String(step); node.title = label; node.setAttribute('aria-label', label); return node; };
  const field = (label, ...nodes) => { const node = el('div', 'field'); node.append(el('label', '', label), ...nodes); return node; };
  const trim = (n, digits) => String(+n.toFixed(digits));
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

  function create(deps) {
    const { canvas, getBody, getBodies, rig, commit, draw, refreshView, worldHit, selectBody, onOpen } = deps;
    let open = false, selectedId = FIRST, mode = null, focus = 0, note = null, undo = null, builtKey = '', listKey = '', lastBody = null, ctl = null;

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
    const mirrorBox = el('input'); mirrorBox.type = 'checkbox'; mirrorBox.id = 'jointsMirror'; mirrorBox.checked = J.mirrorOn();
    mirrorBox.addEventListener('change', () => { J.setMirror(mirrorBox.checked); say(mirrorBox.checked ? 'Left and right joints mirror each other again. The next change to a joint copies it to the other side.' : 'Mirroring is off. Changes stay on one side until you tick it again.', 'ok'); render(); });
    const mirrorLine = el('label', 'joints-check'); mirrorLine.append(mirrorBox, el('span', '', 'Mirror left and right automatically'));
    const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
    file.addEventListener('change', loadFile);
    const copyBtn = button('Copy to other bodies', '', copyToOthers, 'Give every other body in the scene this joint setup');
    const io = el('div', 'joints-io');
    io.append(button('Save joints file', '', saveFile, 'Download this body\'s joint setup as a JSON file'), button('Load joints file', '', () => file.click(), 'Replace this body\'s joint setup with a saved file'), copyBtn);
    main.append(pickRow, editor, alertBox, field('Whole-body pose', poseRow), mirrorLine, markerLine, io, el('p', 'joints-hint', 'Green is the allowed range, red is blocked, and the yellow needle is where the joint is now. The joint setup is also stored in the scene file.'), file);
    card.append(head, status, main);
    overlay.append(card);
    document.body.append(overlay);

    const names = b => b.meshes.map(mesh => mesh.name);
    const say = (text, kind = '', keepUndo = false) => { note = text ? { text, kind } : null; if (!keepUndo) undo = null; };
    const stateOf = b => ({ bodyId: b.id, data: JSON.stringify(J.serialize(b)), joints: JSON.stringify(b.joints), tilt: b.tilt });
    const snapshot = b => { undo = stateOf(b); };
    const putBack = (b, saved) => { b.joints = JSON.parse(saved.joints); J.apply(b, J.validate(JSON.parse(saved.data), names(b)), 'custom'); b.tilt = saved.tilt; };
    function change(b, apply, message, keepUndo = false) {
      try { apply(); } catch (error) { say(error.message, 'err', keepUndo); render(); return false; }
      if (message !== undefined) say(typeof message === 'function' ? message() : message, 'ok', keepUndo);
      commit(b);
      render();
      return true;
    }
    const mirrorNote = (b, id) => { const other = J.mirrorOn() ? J.pairId(b, id) : null; return other ? ` ${J.label(b, other)} was mirrored.` : ''; };
    const addedText = (b, id, name, from) => `${name} now moves with this joint${from ? `, no longer with ${J.label(b, from)}` : ''}.${mirrorNote(b, id)}`;
    const removedText = (b, id, name) => { const now = P.bonePath(b, name).slice(-1)[0]; return `Took ${name} off this joint. ${now ? `${J.label(b, now)} moves it now.` : 'No joint moves it now.'}${mirrorNote(b, id)}`; };
    function edit(b, apply, message) {
      if (mode === 'bones') { change(b, apply, message, true); return; }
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
      if (!J.exists(b, selectedId)) selectedId = FIRST;
      const meta = J.meta(b, selectedId), isCustom = !J.isStandard(selectedId);
      const key = `${b.id}#${b.customJoints.map(joint => `${joint.id}:${joint.name}`).join('|')}`;
      if (key !== listKey) {
        const group = (label, ids) => { const node = el('optgroup'); node.label = label; for (const id of ids) node.append(new Option(J.label(b, id), id)); return node; };
        list.replaceChildren(...(b.customJoints.length ? [group('Your joints', b.customJoints.map(joint => joint.id))] : []), ...SkeletonFitJointTable.GROUPS.map(([label, ids]) => group(label, ids)));
        listKey = key;
      }
      list.value = selectedId;
      removeBtn.disabled = !isCustom;
      addBtn.textContent = mode === 'add' ? 'Cancel' : '＋ Add joint';
      addBtn.setAttribute('aria-pressed', String(mode === 'add'));
      const structure = [key, selectedId, meta.type, mode, J.own(b, selectedId).join(',')].join('~');
      if (structure !== builtKey) {
        const held = editor.contains(document.activeElement) ? document.activeElement.dataset.k : null;
        build(b); builtKey = structure;
        if (held) { const again = editor.querySelector(`[data-k="${held}"]`); if (again) again.focus(); }
      }
      refresh(b);
    }

    function build(b) {
      const id = selectedId, meta = J.meta(b, id), isCustom = !J.isStandard(id), type = meta.type, dof = J.DOF[type];
      const region = type === 'ball' ? SkeletonFitJointTable.regionOf(id) : null;
      const units = type === 'slider' ? [CM] : type === 'jaw' ? [DEG, MM, MM] : [DEG, DEG, DEG], named = ROWS[type] || (region ? BENDS : null);
      ctl = { id, units, rows: [], track: [], axis: [], pivot: [], region: null, parent: null, auto: null, bone: null, count: null, addSelected: null, carries: null, info: null };
      editor.replaceChildren();
      const also = () => mirrorNote(b, id);
      const toggle = (kind, text, active, title) => { const node = button(mode === kind ? active : text, mode === kind ? 'primary' : '', () => setMode(mode === kind ? null : kind), title); node.dataset.k = kind; return node; };
      const section = (n, title, ...nodes) => { const node = el('div', 'joints-set'), h = el('h3'); h.append(el('i', '', String(n)), el('span', '', title)); node.append(h, ...nodes); return node; };
      const row = (...nodes) => { const node = el('div', 'joints-pick'); node.append(...nodes); return node; };
      const boneNames = names(b).slice().sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
      if (isCustom) {
        const name = el('input'); name.type = 'text'; name.maxLength = 60; name.value = meta.name; name.setAttribute('aria-label', 'Joint name');
        name.addEventListener('change', () => { J.rename(b, id, name.value); say(''); render(); });
        editor.append(field('Name', name));
      }
      ctl.bone = el('select'); ctl.bone.dataset.k = 'bone'; ctl.bone.setAttribute('aria-label', 'Bone the point is attached to');
      for (const name of boneNames) ctl.bone.append(new Option(name, name));
      ctl.bone.addEventListener('change', () => {
        const bone = ctl.bone.value;
        let far = false;
        edit(b, () => { far = J.attach(b, id, bone); }, () => `The point is now attached to ${bone}. ${far ? 'It was too far away, so it moved to the middle of that bone.' : 'It stayed where it was.'}${also()}`);
      });
      const xyz = el('div', 'joints-xyz');
      for (let i = 0; i < 3; i++) {
        const input = numberInput(0.5, `Position ${'XYZ'[i]} in cm`);
        input.addEventListener('change', () => edit(b, () => {
          const rest = ctl.pivot.map(node => (node.value === '' ? NaN : Number(node.value) / 100));
          if (rest.some(n => !Number.isFinite(n))) throw new Error('The position needs three numbers.');
          const bone = J.pivotBone(b, id);
          J.movePivot(b, id, bone, J.localFromRest(b, bone, rest));
        }, () => `Moved the point.${also()}`));
        ctl.pivot.push(input); xyz.append(el('b', '', 'XYZ'[i]), input);
      }
      xyz.append(el('span', '', 'cm'));
      const spot = toggle('pivot', 'Click a spot', 'Cancel', 'Then click the spot on any bone where the point of this joint should be');
      editor.append(section(1, 'Point is attached to', row(ctl.bone, spot), xyz, el('div', 'small', 'The point the bones turn about, in the rest pose. Press Enter after typing.')));
      ctl.parent = el('select'); ctl.parent.setAttribute('aria-label', 'Linked to'); ctl.parent.dataset.k = 'parent';
      ctl.auto = new Option('', '');
      ctl.parent.append(ctl.auto, new Option('Nothing: it stays with the body', 'body'));
      const group = (label, ids) => { const node = el('optgroup'); node.label = label; for (const other of ids) if (other !== id) node.append(new Option(J.label(b, other), other)); return node; };
      if (b.customJoints.some(joint => joint.id !== id)) ctl.parent.append(group('Your joints', b.customJoints.map(joint => joint.id)));
      ctl.parent.append(...SkeletonFitJointTable.GROUPS.map(([label, ids]) => group(label, ids)));
      ctl.parent.addEventListener('change', () => { const to = ctl.parent.value; edit(b, () => J.setParent(b, id, to || null), () => `${to === 'body' ? 'Now linked to nothing.' : to ? `Now linked to ${J.label(b, to)}.` : 'Linked automatically again.'}${also()}`); });
      editor.append(section(2, 'Linked to', ctl.parent, el('div', 'small', 'The joint that carries this one and its bones.')));
      const chips = el('div', 'joints-chips'), listed = J.own(b, id);
      for (const name of listed) {
        const chip = el('span', 'joints-chip', name);
        chip.append(button('×', '', () => edit(b, () => J.removeBone(b, id, name), () => removedText(b, id, name)), `Stop moving ${name} with this joint`));
        chips.append(chip);
      }
      if (!listed.length) chips.append(el('span', 'small', 'No bones yet. Add one from the list or click bones in the view.'));
      const more = el('select'); more.dataset.k = 'more'; more.setAttribute('aria-label', 'Add a bone');
      more.append(new Option('Add a bone…', ''));
      for (const name of boneNames) if (!listed.includes(name)) more.append(new Option(name, name));
      more.addEventListener('change', () => { const name = more.value; let from = null; if (name) edit(b, () => { from = J.addBone(b, id, name); }, () => addedText(b, id, name, from)); more.value = ''; });
      const addPicked = () => {
        const done = [], skipped = [];
        let why = '';
        edit(b, () => {
          for (const name of b.selectedBones) { if (J.own(b, id).includes(name)) continue; try { J.addBone(b, id, name); done.push(name); } catch (error) { skipped.push(name); why = error.message; } }
          if (!done.length) throw new Error(why || 'Those bones already move with this joint.');
        }, () => `Added ${plural(done.length, 'bone')}.${skipped.length ? ` Skipped ${skipped.join(', ')}.` : ''}${also()}`);
      };
      ctl.addSelected = button('', '', addPicked, 'Add the bones that are selected in the view. Use Select / box to select several.');
      const tools = el('div', 'joints-actions');
      tools.append(ctl.addSelected, button('Clear', '', () => edit(b, () => J.clearBones(b, id), () => `Took every bone off this joint.${also()}`), 'Take every bone off this joint'));
      ctl.carries = el('div', 'small');
      const moves = section(3, 'Moves these bones', chips, row(more, toggle('bones', 'Click bones', 'Done', 'Then click bones in the view to add them to this joint or take them off')), tools, ctl.carries);
      ctl.count = el('b'); moves.firstChild.append(ctl.count);
      editor.append(moves);
      const typeSelect = el('select'); typeSelect.setAttribute('aria-label', 'Joint type'); typeSelect.dataset.k = 'type';
      for (const option of J.TYPES) typeSelect.append(new Option(TYPE_TEXT[option][0], option));
      typeSelect.value = type;
      typeSelect.addEventListener('change', () => edit(b, () => J.setType(b, id, typeSelect.value), () => also().trim()));
      const how = section(4, 'How it moves', typeSelect, el('div', 'small', TYPE_TEXT[type][1]));
      if (type !== 'ball' && type !== 'fixed') {
        const three = el('div', 'joints-three'), quick = el('div', 'joints-actions');
        const setAxis = axis => edit(b, () => J.setAxis(b, id, axis), () => also().trim());
        for (let i = 0; i < 3; i++) {
          const input = numberInput(0.1, `Axis ${'XYZ'[i]}`);
          input.addEventListener('change', () => setAxis(ctl.axis.map(node => (node.value === '' ? NaN : Number(node.value)))));
          ctl.axis.push(input); three.append(input);
          quick.append(button('XYZ'[i], '', () => setAxis([0, 1, 2].map(k => (k === i ? 1 : 0))), AXIS_TEXT[i]));
        }
        quick.append(button('Flip', '', () => setAxis(J.meta(b, id).axis.map(n => -n)), 'Reverse the direction'));
        how.append(field(type === 'slider' ? 'Slides along this axis' : type === 'jaw' ? 'Opens about this axis, which runs through both knobs' : 'Turns about this axis', three, quick));
      }
      if (type === 'jaw') {
        const grid = el('div', 'joints-track');
        TRACK_TEXT.forEach(([text, unit], i) => {
          const input = numberInput(unit.step, text);
          input.dataset.k = `track${i}`;
          input.addEventListener('change', () => edit(b, () => J.setTrack(b, id, i, input.value === '' ? NaN : Number(input.value) / unit.k), () => also().trim()));
          ctl.track.push(input); grid.append(el('span', '', `${text} (${unit.suffix.trim()})`), input);
        });
        how.append(grid);
      }
      if (dof) {
        const grid = el('div', named ? 'joints-range named' : 'joints-range');
        grid.append(el('span'), el('span', 'jr-h', 'Min'), el('span', 'jr-h', 'Move to test'), el('span', 'jr-h', 'Max'), el('span'));
        for (let i = 0; i < dof; i++) {
          const unit = units[i], axisName = named ? named[i] : dof === 1 ? (type === 'slider' ? 'Slide' : 'Angle') : 'XYZ'[i];
          const min = numberInput(unit.step, `${axisName} minimum`), max = numberInput(unit.step, `${axisName} maximum`), range = el('input'), out = el('output');
          range.type = 'range'; range.step = 'any'; range.setAttribute('aria-label', `${axisName} test`);
          const aim = () => { if (focus !== i) { focus = i; draw(); } };
          for (const node of [min, max, range]) node.addEventListener('focus', aim);
          const limit = (side, node) => node.addEventListener('change', () => { focus = i; edit(b, () => J.setLimit(b, id, i, side, node.value === '' ? 0 : Number(node.value) / unit.k), () => also().trim()); });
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
          grid.append(el('b', 'jr-axis', named ? named[i] : dof === 1 ? '' : 'XYZ'[i]), min, range, max, out);
        }
        how.append(grid);
        if (type === 'jaw') how.append(el('div', 'small', 'Forward and Side count how far the knobs slide. A knob cannot slide farther than it does in a fully open jaw, so opening wide leaves no room to go forward or sideways.'));
      }
      const actions = el('div', 'joints-actions');
      if (region) {
        const whole = el('div', 'joints-range named'), part = region.label.toLowerCase(), both = el('div', 'joints-actions');
        ctl.region = { key: region.key, rows: [] };
        whole.append(el('span'), el('span', 'jr-h', 'Min'), el('span', 'jr-h', 'Move to test'), el('span', 'jr-h', 'Max'), el('span'));
        BENDS.forEach((name, i) => {
          const low = numberInput(0.1, `${name} minimum of the whole ${part}`), high = numberInput(0.1, `${name} maximum of the whole ${part}`), range = el('input'), out = el('output');
          range.type = 'range'; range.step = 'any'; range.dataset.k = `region${i}`; range.setAttribute('aria-label', `${name} the whole ${part}`);
          range.addEventListener('input', () => { S.bend(b, region.key, i, Math.round(Number(range.value) * 10) / 10); commit(b); refresh(b); });
          const told = shared => { const [lo, hi] = S.span(b, region.key, i); return `${name} of the whole ${part} is now ${trim(lo, 2)}° to ${trim(hi, 2)}°, shared by ${plural(shared, 'joint')} in proportion.`; };
          const limit = (side, node) => { node.dataset.k = `region${side}${i}`; node.addEventListener('change', () => { let shared = 0; edit(b, () => { shared = S.setSpan(b, region.key, i, side, node.value === '' ? 0 : Number(node.value)); }, () => told(shared)); }); };
          limit('min', low); limit('max', high);
          ctl.region.rows.push({ low, high, range, out });
          whole.append(el('b', 'jr-axis', name), low, range, high, out);
        });
        how.append(el('div', 'small', 'Bend is forward (+) and back (−), Turn is to the left (+) and right (−), Tilt is to the right (+) and left (−).'),
          el('h4', 'joints-sub', `Whole ${part}: all ${region.ids.length} joints together`), whole,
          el('div', 'small', 'Every joint takes the share of the movement that its own range allows. Change a Min or Max here and the limits of all these joints change in proportion.'), both);
        both.append(button(`Straighten the ${part}`, '', () => edit(b, () => { for (const other of region.ids) J.setValue(b, other, [0, 0, 0]); }, `The ${part} is straight again.`), 'Put every joint of this part of the spine back to rest'),
          button(`Restore ${part} limits`, '', () => edit(b, () => S.resetSpan(b, region.key), `Every joint of the ${part} has its default limits again.`), 'Give every joint of this part of the spine its default limits again'));
      }
      if (dof) actions.append(button('Reset joint', '', () => change(b, () => J.setValue(b, id, [0, 0, 0]), ''), 'Back to the rest position'));
      if (!isCustom) actions.append(button('Restore defaults', '', () => edit(b, () => J.restoreDefaults(b, id), () => `${J.label(b, id)} is back to its default point, link, bones, type and limits.${also()}`), 'Put the point, link, bones, type and limits of this body joint back'));
      ctl.info = el('div', 'joints-readonly');
      how.append(actions);
      editor.append(how, ctl.info);
    }

    function refresh(b) {
      const id = ctl.id, meta = J.meta(b, id), value = J.value(b, id), room = J.reach(meta, value);
      ctl.rows.forEach((row, i) => {
        const { k, digits, suffix } = ctl.units[i], lo = meta.limits.min[i] * k, hi = meta.limits.max[i] * k, now = value[i] * k, from = room.min[i] * k, to = room.max[i] * k;
        row.min.value = trim(lo, 2); row.max.value = trim(hi, 2);
        row.range.min = String(from); row.range.max = String(to); row.range.disabled = to <= from; row.range.value = String(now);
        row.out.textContent = `${trim(now, digits)}${suffix}`;
        row.out.classList.toggle('bad', now < lo - 1e-6 || now > hi + 1e-6);
      });
      ctl.track.forEach((input, i) => { input.value = trim(meta.track[i] * TRACK_TEXT[i][1].k, 2); });
      if (ctl.region) ctl.region.rows.forEach((row, i) => {
        const [lo, hi] = S.span(b, ctl.region.key, i), now = S.total(b, ctl.region.key, i);
        row.low.value = trim(lo, 2); row.high.value = trim(hi, 2); row.out.textContent = `${trim(now, 1)}°`;
        row.range.min = String(lo); row.range.max = String(hi); row.range.disabled = hi <= lo; row.range.value = String(now);
      });
      ctl.axis.forEach((input, i) => { input.value = trim(meta.axis[i], 3); });
      const moved = P.movedBones(b, id).length, pivot = b.pivots[id] || [0, 0, 0], picked = b.selectedBones.size, auto = J.autoParent(b, id), below = J.carried(b, id), pair = J.pairId(b, id);
      ctl.bone.value = J.pivotBone(b, id);
      ctl.auto.textContent = auto === undefined ? 'Automatic' : `Automatic: ${auto ? J.label(b, auto) : 'nothing, it stays with the body'}`;
      ctl.parent.value = meta.parent || '';
      ctl.pivot.forEach((input, i) => { input.value = trim(pivot[i] * 100, 2); });
      ctl.count.textContent = plural(J.own(b, id).length, 'bone');
      ctl.addSelected.textContent = `Add selected (${picked})`;
      ctl.addSelected.disabled = !picked;
      ctl.carries.textContent = `${below.length ? `It also carries ${below.map(other => J.label(b, other)).join(', ')}. ` : ''}${plural(moved, 'bone')} ${moved === 1 ? 'moves' : 'move'} in total, purple in the view.`;
      ctl.info.textContent = !J.mirrorOn() ? 'Mirroring is off, so only this joint changes.' : pair ? `Mirrored automatically: every change here is also made on ${J.label(b, pair)}.` : 'This joint is on the midline, so it has no other side.';
      mirrorBox.checked = J.mirrorOn();
      const alerts = b.jointAlerts ? [...b.jointAlerts] : [];
      alertBox.hidden = !alerts.length;
      alertText.textContent = `${plural(alerts.length, 'joint is', 'joints are')} outside the limits (red markers): ${alerts.map(other => J.label(b, other)).join(', ')}.`;
      copyBtn.hidden = getBodies().length < 2;
      const shown = note && (note.kind === 'err' || !mode || mode === 'bones') ? note : null;
      status.className = `joints-msg ${shown ? shown.kind : mode ? 'pick' : ''}`;
      statusText.textContent = shown ? shown.text : mode ? MODE_TEXT[mode] : `${plural(b.customJoints.length, 'custom joint')} and ${P.JOINT_NAMES.length} body joints on this ${b.sex} body. Pick one, then change its point, its link and its bones.`;
      undoBtn.hidden = Boolean(mode) || !undo || undo.bodyId !== b.id || Boolean(shown && shown.kind === 'err');
    }

    function removeSelected() {
      const b = getBody();
      if (!b || J.isStandard(selectedId) || !J.custom(b, selectedId)) return;
      const label = J.label(b, selectedId), id = selectedId, up = J.parentOf(b, id), pair = J.mirrorOn() ? J.pairId(b, id) : null;
      snapshot(b);
      mode = null; selectedId = up && up !== pair ? up : FIRST;
      change(b, () => J.remove(b, id), `Removed ${label}${pair ? ` and its mirror twin ${J.label(b, pair)}` : ''}.`, true);
      refreshView();
    }
    function undoLast() {
      const b = getBody();
      if (!b || !undo || undo.bodyId !== b.id) return;
      const saved = undo;
      builtKey = '';
      change(b, () => {
        putBack(b, saved);
        for (const more of saved.others || []) { const other = getBodies().find(o => o.id === more.bodyId); if (other) { putBack(other, more); commit(other); } }
      }, 'Undone.');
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
      if (b) edit(b, () => J.enforce(b), 'Every joint is back inside its limits.');
    }
    function saveFile() {
      const b = getBody();
      if (!b) return;
      SkeletonFitScene.saveText('skeleton_studio_joints.json', `${JSON.stringify(J.serialize(b, false), null, 2)}\n`, 'application/json');
      say(`Downloaded skeleton_studio_joints.json with ${plural(b.customJoints.length, 'custom joint')} and the type and limits of the ${P.JOINT_NAMES.length} body joints.`, 'ok');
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
      snapshot(b);
      undo.others = others.map(other => stateOf(J.ensure(other)));
      for (const other of others) { J.copySetup(b, other); commit(other); }
      say(`Copied this joint setup to ${plural(others.length, 'other body', 'other bodies')}. Their poses were kept.`, 'ok', true);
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
        const ball = SkeletonFitBalls.forBone(b, hit.bone), frame = ball && J.boneFrame(b, hit.bone);
        const spec = { bone: hit.bone, local: frame ? ball.point.map((v, i) => J.tidy((v - frame.center[i]) / frame.half[i])) : local };
        change(b, () => { id = J.add(b, spec); selectedId = id; focus = 0; }, () => {
          const count = J.custom(b, id).children.length, more = count > 1 ? ` and ${plural(count - 1, 'bone')} further out` : '', pair = J.pairId(b, id), other = pair && J.custom(b, pair);
          const twin = other ? ` Its mirror twin was added on ${other.children[0] || other.bone}.` : '', where = frame ? ` Its point is in the middle of the ball of ${ball.bone} that this bone turns around.` : '';
          return count ? `Added a hinge on ${hit.bone}.${where} It moves that bone${more}.${twin} Check its link and bones, then set how it moves.`
            : `Added a joint on ${hit.bone}.${where}${twin} Listing that bone would make joints carry each other in a loop, so pick the bones it moves under 3.`;
        });
        refreshView();
      } else if (action === 'pivot') {
        mode = null;
        const pair = J.mirrorOn() ? J.pairId(b, selectedId) : null;
        edit(b, () => J.movePivot(b, selectedId, hit.bone, local), `Moved the point onto ${hit.bone}.${pair ? ` ${J.label(b, pair)} was mirrored.` : ''}`);
      } else {
        const id = selectedId, name = hit.bone, has = J.own(b, id).includes(name);
        let from = null;
        if (change(b, () => { if (has) J.removeBone(b, id, name); else from = J.addBone(b, id, name); }, () => (has ? removedText(b, id, name) : addedText(b, id, name, from)), true)) refreshView();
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

'use strict';
const SkeletonFitFleshHistory = (() => {
  function cloneStore(store) {
    return { points: store.points.map(p => ({ id: p.id, bone: p.bone, local: p.local.slice() })), edges: store.edges.map(e => e.slice()), nextId: store.nextId };
  }
  function create(options) {
    const { sexes, getStore, setStore, getSelection, setSelection, onRestore, limit = 100 } = options;
    const stacks = Object.fromEntries(sexes.map(sex => [sex, { undo: [], redo: [] }]));
    const capture = sex => ({ store: cloneStore(getStore(sex)), selection: sex === options.currentSex() ? getSelection() : [] });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    function record(sex, before) {
      const after = capture(sex);
      if (same(before.store, after.store)) return false;
      const stack = stacks[sex];
      stack.undo.push(before);
      if (stack.undo.length > limit) stack.undo.shift();
      stack.redo.length = 0;
      return true;
    }
    function restore(sex, state) {
      setStore(sex, cloneStore(state.store));
      if (sex === options.currentSex()) setSelection(state.selection);
      onRestore();
    }
    function undo(sex) {
      const stack = stacks[sex];
      if (!stack?.undo.length) return false;
      stack.redo.push(capture(sex));
      restore(sex, stack.undo.pop());
      return true;
    }
    function redo(sex) {
      const stack = stacks[sex];
      if (!stack?.redo.length) return false;
      stack.undo.push(capture(sex));
      restore(sex, stack.redo.pop());
      return true;
    }
    function reset() { for (const stack of Object.values(stacks)) { stack.undo.length = 0; stack.redo.length = 0; } }
    return { capture, record, undo, redo, reset };
  }
  return { create };
})();
if (typeof module !== 'undefined') module.exports = SkeletonFitFleshHistory;

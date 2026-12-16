module.exports = (J, P) => {
  J.setMirror(false);
  J.children = (b, id) => { const m = J.meta(b, id); return !m ? [] : J.isStandard(id) ? b.meshes.filter(x => P.boneHome(b, x.name) === id).map(x => x.name) : m.children; };
  J.setChildren = (b, id, list) => {
    const want = [...new Set(list)].filter(n => J.boneFrame(b, n)), have = J.children(b, id), keep = JSON.stringify([b.jointMeta, b.customJoints, b.boneHome]);
    try {
      for (const n of have) if (!want.includes(n)) J.removeBone(b, id, n);
      for (const n of want) if (!have.includes(n)) {
        if (J.isStandard(id)) J.addBone(b, id, n);
        else { J.custom(b, id).children.push(n); J.touch(b); if (P.hasCycle(b)) throw new Error('That would make joints carry each other in a loop. Pick another bone or parent.'); }
      }
    } catch (e) { [b.jointMeta, b.customJoints, b.boneHome] = JSON.parse(keep); J.touch(b); throw e; }
  };
  J.mirrorToOtherSide = (b, id) => { if (!J.counterpartId(id)) throw new Error('This joint has no mirror side.'); J.setMirror(true); try { const m = J.meta(b, id); J.setLimit(b, id, 0, 'max', m.limits.max[0]); } finally { J.setMirror(false); } return J.counterpartId(id); };
  J.mirrorCustom = (b, id) => { const j = J.custom(b, id); if (!j) return null; if (!/_[LR]$/.test(j.bone)) throw new Error('This joint sits on a midline bone, so it has no other side.'); J.setMirror(true); try { J.setLimit(b, id, 0, 'max', j.limits.max[0]); J.rename(b, id, j.name); } finally { J.setMirror(false); } return J.pairId(b, id); };
};
